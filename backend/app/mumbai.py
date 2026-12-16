from fastapi import APIRouter, HTTPException, Query
from .db import get_db_connection

router = APIRouter(prefix="/api/mumbai", tags=["Mumbai Suburban (2026 GTFS)"])

TIME_WINDOWS = {
    "morning_peak": (480, 660, 180, "Morning Peak (08:00–11:00)"),
    "evening_peak": (1020, 1260, 240, "Evening Peak (17:00–21:00)"),
    "midday": (660, 1020, 360, "Midday (11:00–17:00)"),
    "all_day": (0, 1440, 1440, "Full Day (00:00–24:00)"),
}


@router.get("/overview")
def get_mumbai_overview():
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    (SELECT COUNT(*) FROM mumbai_routes) AS total_routes,
                    (SELECT COUNT(*) FROM mumbai_stops) AS total_stations,
                    (SELECT COUNT(*) FROM mumbai_trips) AS total_daily_trips,
                    (SELECT COUNT(*) FROM mumbai_stop_times) AS total_stop_times;
            """)
            counts = cur.fetchone()
            cur.execute("""
                SELECT r.route_id, r.short_name, r.long_name, r.color_hex,
                       COUNT(t.trip_id) AS daily_trips
                FROM mumbai_routes r
                LEFT JOIN mumbai_trips t ON r.route_id = t.route_id
                GROUP BY r.route_id, r.short_name, r.long_name, r.color_hex
                ORDER BY daily_trips DESC;
            """)
            routes = cur.fetchall()
    return {
        "feed_version": "2026-12-04 (Valid through Dec 2027)",
        "counts": counts,
        "routes": routes,
    }


@router.get("/stations")
def list_mumbai_stations(q: str = Query("", description="Optional station search")):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            if q.strip():
                cur.execute(
                    """
                    SELECT stop_id, stop_name, stop_name_mr, stop_name_hi, lat, lon
                    FROM mumbai_stops
                    WHERE stop_name ILIKE %s OR stop_id ILIKE %s
                    ORDER BY stop_name
                    LIMIT 30;
                    """,
                    (f"%{q.strip()}%", f"%{q.strip()}%"),
                )
            else:
                cur.execute("""
                    SELECT stop_id, stop_name, stop_name_mr, stop_name_hi, lat, lon
                    FROM mumbai_stops
                    ORDER BY stop_name;
                """)
            rows = cur.fetchall()
    return {"count": len(rows), "stations": rows}


@router.get("/headways")
def get_peak_headways(
    window: str = Query("morning_peak", description="morning_peak | evening_peak | midday | all_day"),
    route_id: str = Query("", description="Optional route_id e.g. wr, cr"),
    limit: int = Query(15, ge=5, le=50),
):
    if window not in TIME_WINDOWS:
        raise HTTPException(status_code=400, detail=f"Invalid window. Choose from {list(TIME_WINDOWS.keys())}")

    start_min, end_min, span_min, label = TIME_WINDOWS[window]
    hours = span_min / 60.0
    route_filter = route_id.strip() or None

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    s.stop_id,
                    s.stop_name,
                    s.stop_name_mr,
                    s.lat,
                    s.lon,
                    COUNT(DISTINCT mst.trip_id) AS train_count,
                    ROUND((COUNT(DISTINCT mst.trip_id)::numeric / %s::numeric), 1) AS trains_per_hour,
                    ROUND((%s::numeric / NULLIF(COUNT(DISTINCT mst.trip_id), 0)), 1) AS avg_headway_min
                FROM mumbai_stop_times mst
                JOIN mumbai_stops s ON mst.stop_id = s.stop_id
                JOIN mumbai_trips t ON mst.trip_id = t.trip_id
                WHERE mst.dep_minutes >= %s AND mst.dep_minutes < %s
                  AND (%s::text IS NULL OR t.route_id = %s)
                GROUP BY s.stop_id, s.stop_name, s.stop_name_mr, s.lat, s.lon
                ORDER BY train_count DESC
                LIMIT %s;
                """,
                (hours, span_min, start_min, end_min, route_filter, route_filter, limit),
            )
            rows = cur.fetchall()

    return {
        "window": window,
        "window_label": label,
        "route_filter": route_filter or "ALL",
        "stations": rows,
    }


@router.get("/stations/{stop_id}/departures")
def get_station_departures(
    stop_id: str,
    hour: int = Query(9, ge=0, le=23, description="Hour of day (0-23)"),
    limit: int = Query(15, ge=5, le=40),
):
    start_min = hour * 60
    end_min = start_min + 90  # 90-minute lookahead window

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT stop_id, stop_name, stop_name_mr, lat, lon FROM mumbai_stops WHERE stop_id = %s;",
                (stop_id,),
            )
            station = cur.fetchone()
            if not station:
                raise HTTPException(status_code=404, detail="Mumbai station not found")

            cur.execute(
                """
                SELECT
                    t.train_number,
                    t.headsign,
                    r.short_name AS line_short,
                    r.long_name AS line_name,
                    r.color_hex,
                    mst.departure_time,
                    mst.dep_minutes
                FROM mumbai_stop_times mst
                JOIN mumbai_trips t ON mst.trip_id = t.trip_id
                JOIN mumbai_routes r ON t.route_id = r.route_id
                WHERE mst.stop_id = %s
                  AND mst.dep_minutes >= %s AND mst.dep_minutes < %s
                ORDER BY mst.dep_minutes ASC
                LIMIT %s;
                """,
                (stop_id, start_min, end_min, limit),
            )
            departures = cur.fetchall()

    return {
        "station": station,
        "hour": hour,
        "departures": departures,
    }
