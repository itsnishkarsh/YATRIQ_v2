import csv
import os
from pathlib import Path
from dotenv import load_dotenv
import psycopg

load_dotenv(override=True)
DB_URL = os.getenv("DATABASE_URL")
BASE_DIR = Path(r"data\interim\mumbai_suburban_gtfs")
MIGRATION_PATH = Path(r"database\migrations\002_mumbai_suburban_gtfs.sql")


def to_minutes(t_str: str):
    if not t_str:
        return None
    parts = t_str.strip().split(":")
    if len(parts) < 2:
        return None
    try:
        return int(parts[0]) * 60 + int(parts[1])
    except ValueError:
        return None


def main():
    print("Connecting to Neon PostgreSQL...")
    migration_sql = MIGRATION_PATH.read_text(encoding="utf-8-sig")

    with psycopg.connect(DB_URL) as conn:
        with conn.cursor() as cur:
            print("Applying 002_mumbai_suburban_gtfs.sql...")
            cur.execute(migration_sql)

            # Reset suburban tables so re-runs are idempotent
            cur.execute(
                "TRUNCATE TABLE mumbai_stop_times, mumbai_trips, mumbai_stops, mumbai_routes RESTART IDENTITY;"
            )

            # 1. Load routes
            routes = []
            with open(BASE_DIR / "routes.txt", "r", encoding="utf-8-sig") as f:
                for row in csv.DictReader(f):
                    color = row.get("route_color", "").strip()
                    if color and not color.startswith("#"):
                        color = f"#{color}"
                    routes.append((
                        row["route_id"].strip(),
                        row["route_short_name"].strip(),
                        row["route_long_name"].strip(),
                        color or "#7a1c24",
                    ))
            cur.executemany(
                "INSERT INTO mumbai_routes (route_id, short_name, long_name, color_hex) VALUES (%s, %s, %s, %s);",
                routes,
            )

            # 2. Load Marathi & Hindi stop name translations
            trans = {}
            with open(BASE_DIR / "translations.txt", "r", encoding="utf-8-sig") as f:
                for row in csv.DictReader(f):
                    if row.get("table_name") == "stops" and row.get("field_name") == "stop_name":
                        rec_id = row["record_id"].strip()
                        lang = row["language"].strip()
                        trans.setdefault(rec_id, {})[lang] = row["translation"].strip()

            # 3. Load stops with PostGIS coordinates + Marathi/Hindi names
            stops = []
            with open(BASE_DIR / "stops.txt", "r", encoding="utf-8-sig") as f:
                for row in csv.DictReader(f):
                    sid = row["stop_id"].strip()
                    lat = float(row["stop_lat"])
                    lon = float(row["stop_lon"])
                    t = trans.get(sid, {})
                    stops.append((
                        sid,
                        row["stop_name"].strip(),
                        t.get("mr"),
                        t.get("hi"),
                        lat,
                        lon,
                        lon,
                        lat,
                    ))
            cur.executemany(
                """
                INSERT INTO mumbai_stops (stop_id, stop_name, stop_name_mr, stop_name_hi, lat, lon, location)
                VALUES (%s, %s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography);
                """,
                stops,
            )

            # 4. Load trips via COPY
            trip_count = 0
            with open(BASE_DIR / "trips.txt", "r", encoding="utf-8-sig") as f:
                with cur.copy(
                    "COPY mumbai_trips (trip_id, route_id, service_id, headsign, train_number, direction_id, shape_id) FROM STDIN"
                ) as copy:
                    for row in csv.DictReader(f):
                        dir_id = int(row["direction_id"]) if row.get("direction_id", "").isdigit() else None
                        copy.write_row((
                            row["trip_id"].strip(),
                            row["route_id"].strip(),
                            row.get("service_id", "").strip(),
                            row.get("trip_headsign", "").strip(),
                            row.get("trip_short_name", "").strip(),
                            dir_id,
                            row.get("shape_id", "").strip(),
                        ))
                        trip_count += 1

            # 5. Load stop_times via COPY
            st_count = 0
            with open(BASE_DIR / "stop_times.txt", "r", encoding="utf-8-sig") as f:
                with cur.copy(
                    "COPY mumbai_stop_times (trip_id, stop_id, stop_sequence, arrival_time, departure_time, dep_minutes) FROM STDIN"
                ) as copy:
                    for row in csv.DictReader(f):
                        dep = row.get("departure_time", "").strip()
                        arr = row.get("arrival_time", "").strip()
                        copy.write_row((
                            row["trip_id"].strip(),
                            row["stop_id"].strip(),
                            int(row["stop_sequence"]),
                            arr,
                            dep,
                            to_minutes(dep or arr),
                        ))
                        st_count += 1

            # 6. Record dataset provenance
            cur.execute(
                """
                INSERT INTO dataset_imports (source_name, source_url, dataset_version, license, record_count)
                VALUES (%s, %s, %s, %s, %s);
                """,
                (
                    "reclaimchennai/India_GTFS (Mumbai Suburban)",
                    "https://github.com/reclaimchennai/India_GTFS/blob/main/maharashtra/mumbai/suburban-rail.zip",
                    "20261204",
                    "Open GTFS (reclaim.city)",
                    st_count,
                ),
            )
        conn.commit()

    print(
        f"SUCCESS: Loaded {len(routes)} Mumbai routes, {len(stops)} stations (with Marathi/Hindi names), "
        f"{trip_count:,} local train trips, and {st_count:,} stop times into Neon!"
    )


if __name__ == "__main__":
    main()
