import json
from pathlib import Path
from typing import Optional
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from .config import settings
from .db import get_db_connection
from .mumbai import router as mumbai_router
from .assistant import router as assistant_router

app = FastAPI(title=settings.app_name, version=settings.app_version)
app.include_router(mumbai_router)
app.include_router(assistant_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)

ARTIFACT_DIR = Path("ml/inference/artifacts")
MODEL_PATH = ARTIFACT_DIR / "delay_lgbm_v2.joblib"
META_PATH = ARTIFACT_DIR / "model_metadata.json"

model = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None
model_meta = json.loads(META_PATH.read_text(encoding="utf-8")) if META_PATH.exists() else {}


class PredictRequest(BaseModel):
    train_number: str
    station_code: str
    prev_station_delay: float = Field(0.0, ge=-60, le=600)
    day_of_week: int = Field(0, ge=0, le=6, description="0=Mon, 6=Sun")


class SimulateRequest(BaseModel):
    train_number: str
    start_station_code: str
    initial_delay_min: float = Field(..., ge=0, le=300)
    recovery_per_stop_min: float = Field(1.5, ge=0, le=15)


@app.get("/ping")
def ping():
    return {"ok": True}


@app.get("/health")
def health_check():
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT PostGIS_Version() AS postgis_version;")
                row = cur.fetchone()
        return {
            "status": "ok",
            "service": settings.app_name,
            "database": "connected",
            "postgis": row["postgis_version"],
            "model_loaded": model is not None,
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}")


@app.get("/api/overview")
def get_overview():
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    (SELECT COUNT(*) FROM stations) AS total_stations,
                    (SELECT COUNT(*) FROM network_edges) AS total_edges,
                    (SELECT COUNT(*) FROM train_services) AS total_trains,
                    (SELECT COUNT(*) FROM actual_observations) AS total_observations;
            """)
            counts = cur.fetchone()
            cur.execute("""
                SELECT source_name, dataset_version, license, record_count, imported_at
                FROM dataset_imports
                ORDER BY imported_at DESC
                LIMIT 5;
            """)
            imports = cur.fetchall()
    return {"counts": counts, "provenance": imports}


@app.get("/api/analytics/stations")
def get_top_delayed_stations(
    zone: Optional[str] = Query(None, description="Filter by zone e.g. WR or CR"),
    limit: int = Query(15, ge=5, le=50),
):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            sql = """
                SELECT
                    s.station_code,
                    s.station_name,
                    s.zone_code,
                    COUNT(ao.id) AS observations,
                    ROUND(AVG(ao.arr_delay_min)::numeric, 1) AS avg_delay_min,
                    ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ao.arr_delay_min)::numeric, 1) AS median_delay_min
                FROM actual_observations ao
                JOIN stations s ON ao.station_code = s.station_code
                WHERE ao.arr_delay_min IS NOT NULL
                  AND ao.arr_delay_min BETWEEN -60 AND 600
                  AND (%s::text IS NULL OR s.zone_code = %s)
                GROUP BY s.station_code, s.station_name, s.zone_code
                HAVING COUNT(ao.id) >= 50
                ORDER BY avg_delay_min DESC
                LIMIT %s;
            """
            cur.execute(sql, (zone, zone, limit))
            rows = cur.fetchall()
    return {"zone_filter": zone or "ALL", "stations": rows}


@app.get("/api/trains/search")
def search_trains(q: str = Query(..., min_length=2)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT DISTINCT ts.train_number, ts.train_name, ts.zone_code
                FROM train_services ts
                JOIN actual_observations ao ON ts.train_number = ao.train_number
                WHERE ts.train_number ILIKE %s OR ts.train_name ILIKE %s
                LIMIT 20;
                """,
                (f"%{q}%", f"%{q}%"),
            )
            trains = cur.fetchall()
    return {"results": trains}


@app.get("/api/trains/{train_number}/route")
def get_train_route(train_number: str):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT ss.stop_sequence, ss.station_code, s.station_name, s.zone_code,
                       ss.distance_km, ss.sch_arrival, ss.sch_departure,
                       ROUND(AVG(ao.arr_delay_min)::numeric, 1) AS avg_delay_min
                FROM scheduled_stops ss
                JOIN stations s ON ss.station_code = s.station_code
                LEFT JOIN actual_observations ao
                  ON ao.train_number = ss.train_number AND ao.station_code = ss.station_code
                WHERE ss.train_number = %s
                GROUP BY ss.stop_sequence, ss.station_code, s.station_name, s.zone_code,
                         ss.distance_km, ss.sch_arrival, ss.sch_departure
                ORDER BY ss.stop_sequence;
                """,
                (train_number,),
            )
            stops = cur.fetchall()
    if not stops:
        raise HTTPException(status_code=404, detail="Train not found")
    return {"train_number": train_number, "stops": stops}


@app.get("/api/model/info")
def get_model_info():
    if not model_meta:
        raise HTTPException(status_code=404, detail="Model metadata not found")
    return model_meta


@app.post("/api/predict")
def predict_delay(req: PredictRequest):
    if model is None:
        raise HTTPException(status_code=503, detail="ML model artifact not loaded")

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT stop_sequence, distance_km, sch_arrival
                FROM scheduled_stops
                WHERE train_number = %s AND station_code = %s
                LIMIT 1;
                """,
                (req.train_number, req.station_code),
            )
            stop = cur.fetchone()
            if not stop:
                raise HTTPException(status_code=404, detail="Train/station stop not found in schedule")

            # Previous stop distance
            cur.execute(
                """
                SELECT distance_km FROM scheduled_stops
                WHERE train_number = %s AND stop_sequence < %s
                ORDER BY stop_sequence DESC LIMIT 1;
                """,
                (req.train_number, stop["stop_sequence"]),
            )
            prev_stop = cur.fetchone()
            dist_km = float(stop["distance_km"] or 0.0)
            prev_dist = float(prev_stop["distance_km"] or 0.0) if prev_stop else 0.0
            seg_dist = max(0.0, dist_km - prev_dist)

            # Historical medians from DB
            cur.execute(
                """
                SELECT
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY arr_delay_min) AS pair_med
                FROM actual_observations
                WHERE train_number = %s AND station_code = %s AND arr_delay_min IS NOT NULL;
                """,
                (req.train_number, req.station_code),
            )
            pair_row = cur.fetchone()
            cur.execute(
                """
                SELECT
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY arr_delay_min) AS stn_med
                FROM actual_observations
                WHERE station_code = %s AND arr_delay_min IS NOT NULL;
                """,
                (req.station_code,),
            )
            stn_row = cur.fetchone()

    global_med = float(model_meta.get("global_median_min", 5.0))
    stn_med = float(stn_row["stn_med"]) if stn_row and stn_row["stn_med"] is not None else global_med
    pair_med = float(pair_row["pair_med"]) if pair_row and pair_row["pair_med"] is not None else stn_med
    sch_hour = stop["sch_arrival"].hour if stop["sch_arrival"] else 12

    X = pd.DataFrame([{
        "stop_sequence": stop["stop_sequence"],
        "distance_km": dist_km,
        "segment_distance_km": seg_dist,
        "sch_arr_hour": sch_hour,
        "day_of_week": req.day_of_week,
        "is_weekend": 1 if req.day_of_week >= 5 else 0,
        "prev_station_delay": req.prev_station_delay,
        "hist_pair_median": pair_med,
        "hist_station_median": stn_med,
        "hist_station_delta": 0.0,
    }])

    pred_delta = float(model.predict(X)[0])
    predicted_delay = round(req.prev_station_delay + pred_delta, 1)

    if predicted_delay <= 5:
        risk_tier = "ON_TIME"
    elif predicted_delay <= 20:
        risk_tier = "MINOR_DELAY"
    else:
        risk_tier = "MAJOR_DELAY"

    return {
        "train_number": req.train_number,
        "station_code": req.station_code,
        "predicted_delay_min": predicted_delay,
        "predicted_segment_delta_min": round(pred_delta, 1),
        "risk_tier": risk_tier,
        "model_version": model_meta.get("model_version", "delay_lgbm_v2"),
        "historical_pair_median_min": round(pair_med, 1),
    }


@app.post("/api/simulate/propagation")
def simulate_propagation(req: SimulateRequest):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT ss.stop_sequence, ss.station_code, s.station_name, ss.distance_km
                FROM scheduled_stops ss
                JOIN stations s ON ss.station_code = s.station_code
                WHERE ss.train_number = %s
                ORDER BY ss.stop_sequence;
                """,
                (req.train_number,),
            )
            stops = cur.fetchall()

    if not stops:
        raise HTTPException(status_code=404, detail="Train not found")

    start_idx = next((i for i, s in enumerate(stops) if s["station_code"] == req.start_station_code), None)
    if start_idx is None:
        raise HTTPException(status_code=404, detail="Start station not on this train's route")

    simulated_stops = []
    current_delay = req.initial_delay_min
    for offset, s in enumerate(stops[start_idx:]):
        if offset > 0:
            current_delay = max(0.0, round(current_delay - req.recovery_per_stop_min, 1))
        simulated_stops.append({
            "stop_sequence": s["stop_sequence"],
            "station_code": s["station_code"],
            "station_name": s["station_name"],
            "simulated_delay_min": current_delay,
        })

    return {
        "is_simulation": True,
        "note": "Hypothetical what-if propagation model; not a live operational feed.",
        "train_number": req.train_number,
        "start_station_code": req.start_station_code,
        "initial_delay_min": req.initial_delay_min,
        "downstream_impact": simulated_stops,
    }
