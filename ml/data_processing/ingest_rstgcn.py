import csv
import json
import os
from datetime import datetime
from pathlib import Path
from dotenv import load_dotenv
import psycopg

load_dotenv(override=True)
DB_URL = os.getenv("DATABASE_URL")
BASE_DIR = Path(r"data\interim\rstgcn\Indian-Railway-Network-and-Delays")
TARGET_ZONES = {"WR", "CR"}  # Focus on Mumbai-connected trunk zones


def parse_time(val: str):
    if not val:
        return None
    val = val.strip()
    if val in {"--", "SRC", "DST", "N/A", "None", ""}:
        return None
    for fmt in ("%I:%M %p", "%H:%M:%S", "%H:%M"):
        try:
            return datetime.strptime(val, fmt).strftime("%H:%M:%S")
        except ValueError:
            continue
    return None


def parse_float(val: str):
    if not val:
        return None
    try:
        return float(val.strip())
    except ValueError:
        return None


def main():
    print("Connecting to Neon PostgreSQL...")
    with psycopg.connect(DB_URL) as conn:
        with conn.cursor() as cur:
            # 1. Record dataset provenance
            cur.execute(
                """
                INSERT INTO dataset_imports (source_name, source_url, dataset_version, license)
                VALUES (%s, %s, %s, %s) RETURNING id;
                """,
                (
                    "KoyenaChowdhury/RSTGCN",
                    "https://github.com/KoyenaChowdhury/RSTGCN",
                    "Sep2024",
                    "Research/Academic (Verify before commercial use)",
                ),
            )
            import_id = cur.fetchone()[0]

            # 2. Load stations from zones JSON + routes CSV + edges CSV
            with open(BASE_DIR / "stations_zones_mapping.json", "r", encoding="utf-8") as f:
                zone_map = json.load(f)

            stations = {}
            for code, zone in zone_map.items():
                stations[code.strip()] = {"name": code.strip(), "zone": zone.strip()}

            # Enrich station names from train_routes_Sep2024.csv
            trains = {}
            scheduled_rows = []
            wr_cr_trains = set()

            with open(BASE_DIR / "train_routes_Sep2024.csv", "r", encoding="utf-8", errors="replace") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    tno = row["trainNumber"].strip()
                    tname = row["trainName"].strip()
                    scode = row["station_code"].strip()
                    sname = row["station_name"].strip() or scode
                    seq = int(row["stnSerialNumber"])
                    dist = parse_float(row["distance"])
                    arr = parse_time(row["arrivalTime"])
                    dep = parse_time(row["departureTime"])

                    if scode not in stations:
                        stations[scode] = {"name": sname, "zone": None}
                    else:
                        stations[scode]["name"] = sname

                    st_zone = stations[scode]["zone"]
                    if st_zone in TARGET_ZONES:
                        wr_cr_trains.add(tno)

                    if tno not in trains:
                        trains[tno] = {"name": tname, "zone": st_zone}

                    scheduled_rows.append((tno, scode, seq, dist, arr, dep, "Sep2024"))

            # Ensure all edge endpoints exist in stations
            edges = []
            with open(BASE_DIR / "IRN_edges.csv", "r", encoding="utf-8", errors="replace") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    u = row["from"].strip()
                    v = row["to"].strip()
                    dist = parse_float(row["distance"])
                    ntrains = int(row["ntrains"]) if row["ntrains"].isdigit() else 0
                    for s in (u, v):
                        if s not in stations:
                            stations[s] = {"name": s, "zone": None}
                    edges.append((u, v, dist, ntrains))

            print(f"Upserting {len(stations)} stations...")
            cur.executemany(
                """
                INSERT INTO stations (station_code, station_name, zone_code)
                VALUES (%s, %s, %s)
                ON CONFLICT (station_code) DO UPDATE SET
                    station_name = EXCLUDED.station_name,
                    zone_code = COALESCE(EXCLUDED.zone_code, stations.zone_code);
                """,
                [(code, d["name"], d["zone"]) for code, d in stations.items()],
            )

            print(f"Upserting {len(edges)} network edges...")
            cur.executemany(
                """
                INSERT INTO network_edges (from_station, to_station, distance_km, train_count)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (from_station, to_station) DO NOTHING;
                """,
                edges,
            )

            print(f"Upserting {len(trains)} train services ({len(wr_cr_trains)} touch WR/CR)...")
            cur.executemany(
                """
                INSERT INTO train_services (train_number, train_name, service_type, zone_code, import_id)
                VALUES (%s, %s, 'TRUNK', %s, %s)
                ON CONFLICT (train_number) DO NOTHING;
                """,
                [(tno, d["name"], d["zone"], import_id) for tno, d in trains.items()],
            )

            # Clear previous Sep2024 stops/observations to keep script idempotent
            cur.execute("TRUNCATE TABLE scheduled_stops, actual_observations RESTART IDENTITY;")

            print(f"Bulk-loading {len(scheduled_rows)} scheduled stops via COPY...")
            with cur.copy(
                "COPY scheduled_stops (train_number, station_code, stop_sequence, distance_km, sch_arrival, sch_departure, timetable_ver) FROM STDIN"
            ) as copy:
                seen_stops = set()
                for r in scheduled_rows:
                    key = (r[0], r[2], r[6])
                    if key not in seen_stops:
                        seen_stops.add(key)
                        copy.write_row(r)

            print("Bulk-loading actual WR/CR delay observations via COPY...")
            obs_count = 0
            with open(BASE_DIR / "train_routes_delays_Sep2024.csv", "r", encoding="utf-8", errors="replace") as f:
                reader = csv.DictReader(f)
                with cur.copy(
                    "COPY actual_observations (train_number, service_date, station_code, sch_arrival, act_arrival, arr_delay_min, sch_departure, act_departure, dep_delay_min, import_id) FROM STDIN"
                ) as copy:
                    for row in reader:
                        tno = row["train"].strip()
                        scode = row["station"].strip()
                        if tno not in wr_cr_trains or tno not in trains or scode not in stations:
                            continue
                        sdate = row["date"].strip()
                        if not sdate:
                            continue
                        copy.write_row((
                            tno,
                            sdate,
                            scode,
                            parse_time(row["sch_arr"]),
                            parse_time(row["act_arr"]),
                            parse_float(row["arr_delay"]),
                            parse_time(row["sch_dep"]),
                            parse_time(row["act_dep"]),
                            parse_float(row["dep_delay"]),
                            import_id,
                        ))
                        obs_count += 1

            cur.execute(
                "UPDATE dataset_imports SET record_count = %s WHERE id = %s;",
                (obs_count, import_id),
            )
        conn.commit()
    print(f"SUCCESS: Loaded {len(stations)} stations, {len(edges)} edges, {len(trains)} trains, and {obs_count} WR/CR delay observations!")


if __name__ == "__main__":
    main()
