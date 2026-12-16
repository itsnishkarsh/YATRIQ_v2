import json
import os
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import psycopg
from dotenv import load_dotenv
from lightgbm import LGBMRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, median_absolute_error

load_dotenv(override=True)
DB_URL = os.getenv("DATABASE_URL")
ARTIFACT_DIR = Path("ml/inference/artifacts")
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)


def load_data() -> pd.DataFrame:
    print("Fetching WR/CR observations from Neon...")
    query = """
        SELECT
            ao.train_number,
            ao.service_date,
            ao.station_code,
            ao.sch_arrival,
            ao.arr_delay_min,
            ss.stop_sequence,
            ss.distance_km
        FROM actual_observations ao
        JOIN scheduled_stops ss
          ON ao.train_number = ss.train_number
         AND ao.station_code = ss.station_code
        WHERE ao.arr_delay_min IS NOT NULL
          AND ao.arr_delay_min BETWEEN -60 AND 600
        ORDER BY ao.train_number, ao.service_date, ss.stop_sequence;
    """
    with psycopg.connect(DB_URL) as conn:
        df = pd.read_sql(query, conn)
    print(f"Loaded {len(df):,} valid observations.")
    return df


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["service_date"] = pd.to_datetime(df["service_date"])
    df = df.sort_values(["train_number", "service_date", "stop_sequence"])

    grp = df.groupby(["train_number", "service_date"])
    df["prev_station_delay"] = grp["arr_delay_min"].shift(1).fillna(0.0)
    df["distance_km"] = df["distance_km"].fillna(0.0)
    df["segment_distance_km"] = (df["distance_km"] - grp["distance_km"].shift(1).fillna(0.0)).clip(lower=0.0)

    # Residual target: how much delay is gained/recovered on this segment
    df["delay_delta"] = df["arr_delay_min"] - df["prev_station_delay"]

    df["sch_arr_hour"] = pd.to_datetime(
        df["sch_arrival"].astype(str), format="%H:%M:%S", errors="coerce"
    ).dt.hour.fillna(12)
    df["day_of_week"] = df["service_date"].dt.day_of_week
    df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)
    return df


def evaluate(name: str, y_true, y_pred) -> dict:
    return {
        "model": name,
        "mae_min": round(float(mean_absolute_error(y_true, y_pred)), 2),
        "rmse_min": round(float(root_mean_squared_error(y_true, y_pred)), 2),
        "median_ae_min": round(float(median_absolute_error(y_true, y_pred)), 2),
    }


def main():
    df = engineer_features(load_data())

    unique_dates = sorted(df["service_date"].unique())
    cutoff_date = unique_dates[int(len(unique_dates) * 0.8)]

    train_df = df[df["service_date"] < cutoff_date].copy()
    test_df = df[df["service_date"] >= cutoff_date].copy()

    # Leak-free historical medians (train split only)
    pair_median = train_df.groupby(["train_number", "station_code"])["arr_delay_min"].median()
    station_median = train_df.groupby("station_code")["arr_delay_min"].median()
    station_delta_median = train_df.groupby("station_code")["delay_delta"].median()
    global_median = float(train_df["arr_delay_min"].median())

    for split in (train_df, test_df):
        split["hist_pair_median"] = split.set_index(["train_number", "station_code"]).index.map(pair_median)
        split["hist_station_median"] = split["station_code"].map(station_median).fillna(global_median)
        split["hist_pair_median"] = split["hist_pair_median"].fillna(split["hist_station_median"])
        split["hist_station_delta"] = split["station_code"].map(station_delta_median).fillna(0.0)

    features = [
        "stop_sequence",
        "distance_km",
        "segment_distance_km",
        "sch_arr_hour",
        "day_of_week",
        "is_weekend",
        "prev_station_delay",
        "hist_pair_median",
        "hist_station_median",
        "hist_station_delta",
    ]

    print("Training YATRIQ LightGBM v2 (Residual + L1 Loss)...")
    model = LGBMRegressor(
        objective="regression_l1",
        n_estimators=400,
        learning_rate=0.05,
        num_leaves=31,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    model.fit(train_df[features], train_df["delay_delta"])

    pred_delta = model.predict(test_df[features])
    lgbm_preds = test_df["prev_station_delay"].values + pred_delta

    results = [
        evaluate("Baseline A: Historical Median", test_df["arr_delay_min"], test_df["hist_pair_median"]),
        evaluate("Baseline B: Upstream Carryover", test_df["arr_delay_min"], test_df["prev_station_delay"]),
        evaluate("YATRIQ LightGBM v2 (Residual)", test_df["arr_delay_min"], lgbm_preds),
    ]

    print("\n=== EVALUATION ON UNSEEN FUTURE DATES ===")
    for r in results:
        print(f"{r['model']:32s} | MAE: {r['mae_min']:6.2f} min | RMSE: {r['rmse_min']:6.2f} min | Median AE: {r['median_ae_min']:5.2f} min")

    joblib.dump(model, ARTIFACT_DIR / "delay_lgbm_v2.joblib")
    metadata = {
        "model_version": "delay_lgbm_v2",
        "target_type": "residual_delta",
        "features": features,
        "train_rows": len(train_df),
        "test_rows": len(test_df),
        "cutoff_date": str(cutoff_date.date()),
        "global_median_min": round(global_median, 2),
        "metrics": results,
    }
    (ARTIFACT_DIR / "model_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"\nSaved v2 model & metadata to {ARTIFACT_DIR}")


if __name__ == "__main__":
    main()
