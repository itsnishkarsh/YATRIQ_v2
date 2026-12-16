import time
from datetime import datetime
from zoneinfo import ZoneInfo
import httpx
from fastapi import APIRouter, HTTPException, Query
from .db import get_db_connection

router = APIRouter(prefix="/api/mumbai", tags=["Mumbai Suburban (2026 GTFS)"])

TIME_WINDOWS = {
    "morning_peak": (480, 660, 180, "Morning Peak (08:00–11:00)"),
    "evening_peak": (1020, 1260, 240, "Evening Peak (17:00–21:00)"),
    "midday": (660, 1020, 360, "Midday (11:00–17:00)"),
    "all_day": (0, 1440, 1440, "Full Day (00:00–24:00)"),
}

MAJOR_HUBS = {
    "dadar", "andheri", "kurla", "thane", "borivali", "borivli", "kalyan",
    "csmt", "chhatrapati shivaji maharaj terminus", "churchgate",
    "bandra", "ghatkopar", "vashi", "panvel", "wadala",
}
INTERCHANGE_HUB_PATTERNS = [
    "Dadar%", "Kurla%", "Wadala%", "Bandra%", "Thane%",
    "Vashi%", "Andheri%", "Ghatkopar%", "Panvel%", "Boriv%",
]
BUSY_STATIONS = {
    "kandivali", "kandivli", "malad", "goregaon", "virar", "nalasopara",
    "vasai road", "bhayandar", "mulund", "dombivli", "mira road",
    "santacruz", "vile parle", "wadala road", "chembur", "nerul",
}
SOUTHBOUND_KEYWORDS = ("churchgate", "csmt", "mumbai central", "dadar", "bandra", "wadala", "mahalaxmi")
NORTHBOUND_KEYWORDS = ("virar", "borivali", "borivli", "bhayandar", "vasai", "dahanu", "kalyan", "thane", "dombivli", "kasara", "karjat", "ambernath", "badlapur", "panvel", "vashi", "belapur", "goregaon", "andheri")

WMO_LABELS = {
    0: "Clear Sky", 1: "Mainly Clear", 2: "Partly Cloudy", 3: "Overcast",
    45: "Foggy", 48: "Hazy Fog", 51: "Light Drizzle", 53: "Drizzle", 55: "Heavy Drizzle",
    61: "Light Rain", 63: "Moderate Rain", 65: "Heavy Rain",
    80: "Rain Showers", 81: "Moderate Showers", 82: "Heavy Monsoon Showers",
    95: "Thunderstorm", 96: "Storm with Gusts", 99: "Severe Storm",
}

_weather_cache = {"ts": 0.0, "data": None}


def fetch_mumbai_weather() -> dict:
    now = time.time()
    if _weather_cache["data"] and (now - _weather_cache["ts"] < 600):
        return _weather_cache["data"]

    fallback = {
        "temperature_c": None,
        "rain_mm": 0.0,
        "wind_kmh": None,
        "condition": "Weather Unavailable",
        "rail_impact": "Normal Operations",
        "rain_penalty": 0,
        "source": "Open-Meteo (fallback)",
    }
    try:
        url = (
            "https://api.open-meteo.com/v1/forecast"
            "?latitude=19.0760&longitude=72.8777"
            "&current=temperature_2m,rain,precipitation,weather_code,wind_speed_10m"
            "&timezone=Asia%2FKolkata"
        )
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(url)
            resp.raise_for_status()
            cur = resp.json().get("current", {})

        rain_mm = float(cur.get("rain") or cur.get("precipitation") or 0.0)
        code = int(cur.get("weather_code") or 0)
        condition = WMO_LABELS.get(code, "Humid / Cloudy")

        if rain_mm >= 10.0 or code in {65, 82, 95, 96, 99}:
            impact, penalty = "Heavy Monsoon Alert — Expect Longer Platform Dwell & Crowding", 18
        elif rain_mm >= 1.5 or code in {61, 63, 80, 81}:
            impact, penalty = "Active Rain — Elevated Platform Crowding Likely", 10
        elif rain_mm > 0 or code in {51, 53, 55}:
            impact, penalty = "Light Drizzle — Mild Slowdowns Possible", 5
        else:
            impact, penalty = "Dry Corridor — Normal Rail Conditions", 0

        data = {
            "temperature_c": round(float(cur.get("temperature_2m", 0)), 1),
            "rain_mm": round(rain_mm, 1),
            "wind_kmh": round(float(cur.get("wind_speed_10m", 0)), 1),
            "condition": condition,
            "rail_impact": impact,
            "rain_penalty": penalty,
            "observed_at": cur.get("time"),
            "source": "Open-Meteo Live",
        }
        _weather_cache["ts"] = now
        _weather_cache["data"] = data
        return data
    except Exception:
        return fallback


def score_congestion(
    hour: int,
    stop_name: str,
    trains_in_hour: int,
    headsign: str = "",
    rain_penalty: int = 0,
) -> dict:
    name_l = (stop_name or "").lower()
    head_l = (headsign or "").lower()

    is_south = any(k in head_l for k in SOUTHBOUND_KEYWORDS)
    is_north = any(k in head_l for k in NORTHBOUND_KEYWORDS)

    if 8 <= hour <= 10:
        time_base = 46 if (is_south or not headsign) else 22
    elif hour == 7 or hour == 11:
        time_base = 34 if (is_south or not headsign) else 18
    elif 18 <= hour <= 20:
        time_base = 48 if (is_north or not headsign) else 24
    elif hour == 17 or hour == 21:
        time_base = 36 if (is_north or not headsign) else 20
    elif 12 <= hour <= 16:
        time_base = 17
    else:
        time_base = 11

    if any(h in name_l for h in MAJOR_HUBS):
        hub_bonus = 20
    elif any(b in name_l for b in BUSY_STATIONS):
        hub_bonus = 13
    else:
        hub_bonus = 6

    density_bonus = min(22, int(trains_in_hour * 0.45))
    score = max(12, min(98, time_base + hub_bonus + density_bonus + rain_penalty))

    if score >= 79:
        tier, color, tip = "Peak Crush", "#b91c1c", "Super-dense boarding. Board middle coaches or shift by 30 mins."
    elif score >= 60:
        tier, color, tip = "Heavy Squeeze", "#d97706", "Standing room only. Expect tight doorways at major junctions."
    elif score >= 38:
        tier, color, tip = "Brisk", "#0f766e", "Steady crowd — manageable standing space, seats may open mid-route."
    else:
        tier, color, tip = "Comfortable", "#147047", "Light load — good chance of finding a seat."

    return {"score": score, "comfort_score": 100 - score, "tier": tier, "color": color, "tip": tip}


def _find_interchanges(cur, from_stop: str, to_stop: str, start_min: int, weather: dict, limit: int = 4) -> list[dict]:
    """Find real 2-leg connecting Mumbai locals via major interchange hubs (supports Dadar WR <-> CR walk transfers)."""
    cur.execute(
        """
        SELECT
            t.trip_id, t.train_number, t.headsign,
            r.short_name AS line_short, r.color_hex,
            dep.departure_time AS dep_time, dep.dep_minutes AS dep_min,
            arr.arrival_time AS arr_time, arr.dep_minutes AS arr_min,
            (arr.dep_minutes - dep.dep_minutes) AS duration_min,
            (arr.stop_sequence - dep.stop_sequence) AS stop_hops,
            h.stop_id AS hub_id, h.stop_name AS hub_name, h.lat AS hub_lat, h.lon AS hub_lon
        FROM mumbai_stop_times dep
        JOIN mumbai_stop_times arr
            ON dep.trip_id = arr.trip_id AND arr.stop_sequence > dep.stop_sequence
        JOIN mumbai_stops h ON arr.stop_id = h.stop_id
        JOIN mumbai_trips t ON dep.trip_id = t.trip_id
        JOIN mumbai_routes r ON t.route_id = r.route_id
        WHERE dep.stop_id = %s
          AND dep.dep_minutes >= %s AND dep.dep_minutes < %s
          AND arr.stop_id <> %s
          AND h.stop_name ILIKE ANY(%s)
        ORDER BY dep.dep_minutes ASC
        LIMIT 80;
        """,
        (from_stop, start_min, start_min + 75, to_stop, INTERCHANGE_HUB_PATTERNS),
    )
    leg1_rows = cur.fetchall()
    if not leg1_rows:
        return []

    cur.execute(
        """
        SELECT
            t.trip_id, t.train_number, t.headsign,
            r.short_name AS line_short, r.color_hex,
            dep.departure_time AS dep_time, dep.dep_minutes AS dep_min,
            arr.arrival_time AS arr_time, arr.dep_minutes AS arr_min,
            (arr.dep_minutes - dep.dep_minutes) AS duration_min,
            (arr.stop_sequence - dep.stop_sequence) AS stop_hops,
            h.stop_id AS hub_id, h.stop_name AS hub_name, h.lat AS hub_lat, h.lon AS hub_lon
        FROM mumbai_stop_times dep
        JOIN mumbai_stop_times arr
            ON dep.trip_id = arr.trip_id AND arr.stop_sequence > dep.stop_sequence
        JOIN mumbai_stops h ON dep.stop_id = h.stop_id
        JOIN mumbai_trips t ON dep.trip_id = t.trip_id
        JOIN mumbai_routes r ON t.route_id = r.route_id
        WHERE arr.stop_id = %s
          AND dep.dep_minutes >= %s AND dep.dep_minutes < %s
          AND dep.stop_id <> %s
          AND h.stop_name ILIKE ANY(%s)
        ORDER BY dep.dep_minutes ASC
        LIMIT 120;
        """,
        (to_stop, start_min + 8, start_min + 175, from_stop, INTERCHANGE_HUB_PATTERNS),
    )
    leg2_rows = cur.fetchall()
    if not leg2_rows:
        return []

    candidates = []
    seen_slots = set()
    for l1 in leg1_rows:
        for l2 in leg2_rows:
            if l1["trip_id"] == l2["trip_id"]:
                continue
            same_stop = l1["hub_id"] == l2["hub_id"]
            nearby_hub = (
                l1["hub_lat"] is not None
                and l2["hub_lat"] is not None
                and abs(float(l1["hub_lat"]) - float(l2["hub_lat"])) < 0.0045
                and abs(float(l1["hub_lon"]) - float(l2["hub_lon"])) < 0.0045
            )
            if not (same_stop or nearby_hub):
                continue

            wait_min = int(l2["dep_min"]) - int(l1["arr_min"])
            min_buf = 6 if same_stop else 9
            if wait_min < min_buf or wait_min > 28:
                continue

            total_min = int(l2["arr_min"]) - int(l1["dep_min"])
            slot_key = (l1["dep_min"], l1["hub_name"])
            if slot_key in seen_slots:
                continue
            seen_slots.add(slot_key)

            dep_hr = int(l1["dep_min"] // 60) % 24
            c1 = score_congestion(dep_hr, l1["hub_name"], 12, l1.get("headsign", ""), weather["rain_penalty"])
            c2 = score_congestion(dep_hr, l2["hub_name"], 12, l2.get("headsign", ""), weather["rain_penalty"])
            avg_crowd = round((c1["score"] + c2["score"]) / 2)
            comfort = 100 - avg_crowd
            tier = "Peak Crush" if avg_crowd >= 79 else "Heavy Squeeze" if avg_crowd >= 60 else "Brisk" if avg_crowd >= 38 else "Comfortable"
            color = "#b91c1c" if avg_crowd >= 79 else "#d97706" if avg_crowd >= 60 else "#0f766e" if avg_crowd >= 38 else "#147047"

            candidates.append({
                "interchange_hub": l1["hub_name"],
                "transfer_walk_note": "Same station" if same_stop else f"Footbridge walk ({l1['hub_name']} ↔ {l2['hub_name']})",
                "transfer_wait_min": wait_min,
                "total_duration_min": total_min,
                "dep_time": l1["dep_time"],
                "arr_time": l2["arr_time"],
                "dep_min": l1["dep_min"],
                "crowd_score": avg_crowd,
                "comfort_score": comfort,
                "crowd_tier": tier,
                "crowd_color": color,
                "leg1": {
                    "train_number": l1["train_number"],
                    "line_short": l1["line_short"],
                    "headsign": l1["headsign"],
                    "dep_time": l1["dep_time"],
                    "arr_time": l1["arr_time"],
                    "duration_min": l1["duration_min"],
                    "stop_hops": l1["stop_hops"],
                },
                "leg2": {
                    "train_number": l2["train_number"],
                    "line_short": l2["line_short"],
                    "headsign": l2["headsign"],
                    "dep_time": l2["dep_time"],
                    "arr_time": l2["arr_time"],
                    "duration_min": l2["duration_min"],
                    "stop_hops": l2["stop_hops"],
                },
            })

    candidates.sort(key=lambda x: (x["total_duration_min"], x["dep_min"]))
    return candidates[:limit]


@router.get("/weather")
def get_mumbai_weather():
    return fetch_mumbai_weather()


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
                    s.stop_id, s.stop_name, s.stop_name_mr, s.lat, s.lon,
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
    hour: int = Query(9, ge=0, le=23),
    limit: int = Query(15, ge=5, le=40),
):
    start_min = hour * 60
    end_min = start_min + 90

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
                    t.train_number, t.headsign,
                    r.short_name AS line_short, r.long_name AS line_name, r.color_hex,
                    mst.departure_time, mst.dep_minutes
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

    weather = fetch_mumbai_weather()
    enriched = []
    for d in departures:
        c = score_congestion(hour, station["stop_name"], len(departures), d.get("headsign", ""), weather["rain_penalty"])
        enriched.append({**d, "crowd_score": c["score"], "comfort_score": c["comfort_score"], "crowd_tier": c["tier"], "crowd_color": c["color"]})

    return {"station": station, "hour": hour, "departures": enriched}


@router.get("/congestion/{stop_id}")
def get_station_congestion(
    stop_id: str,
    hour: int = Query(-1, ge=-1, le=23),
):
    target_hour = hour if hour >= 0 else datetime.now(ZoneInfo("Asia/Kolkata")).hour
    weather = fetch_mumbai_weather()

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
                SELECT (dep_minutes / 60) AS hr, COUNT(DISTINCT trip_id) AS train_count
                FROM mumbai_stop_times
                WHERE stop_id = %s AND dep_minutes >= 0 AND dep_minutes < 1440
                GROUP BY (dep_minutes / 60)
                ORDER BY hr;
                """,
                (stop_id,),
            )
            hourly_counts = {int(r["hr"]): int(r["train_count"]) for r in cur.fetchall()}

    curve = []
    for h in range(5, 24):
        cnt = hourly_counts.get(h, 0)
        c = score_congestion(h, station["stop_name"], cnt, "", weather["rain_penalty"])
        curve.append({"hour": h, "label": f"{h:02d}:00", "trains": cnt, **c})

    selected = next((x for x in curve if x["hour"] == target_hour), None)
    if not selected:
        cnt = hourly_counts.get(target_hour, 0)
        selected = {"hour": target_hour, "label": f"{target_hour:02d}:00", "trains": cnt, **score_congestion(target_hour, station["stop_name"], cnt, "", weather["rain_penalty"])}

    nearby = [x for x in curve if abs(x["hour"] - target_hour) in (1, 2)]
    smarter_tip = "Current slot is already among the lighter travel windows."
    if nearby and selected["score"] >= 58:
        best_alt = min(nearby, key=lambda x: x["score"])
        if best_alt["score"] + 8 < selected["score"]:
            smarter_tip = (
                f"Traveling around {best_alt['label']} boosts comfort from "
                f"{selected['comfort_score']}/100 ({selected['score']}% full) to "
                f"{best_alt['comfort_score']}/100 ({best_alt['score']}% full)."
            )

    return {
        "station": station,
        "selected_hour": target_hour,
        "current": selected,
        "smarter_tip": smarter_tip,
        "weather": weather,
        "methodology": "Composite index from 2026 GTFS directional rush flow, junction interchange load, hourly frequency, and live Open-Meteo rainfall.",
        "hourly_curve": curve,
    }


@router.get("/plan")
def plan_mumbai_journey(
    from_stop: str = Query(...),
    to_stop: str = Query(...),
    hour: int = Query(9, ge=0, le=23),
    minute: int = Query(0, ge=0, le=59),
    limit: int = Query(12, ge=3, le=25),
):
    if from_stop == to_stop:
        raise HTTPException(status_code=400, detail="Origin and destination must be different stations.")

    start_min = hour * 60 + minute
    end_min = start_min + 120
    weather = fetch_mumbai_weather()

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT stop_id, stop_name, stop_name_mr FROM mumbai_stops WHERE stop_id IN (%s, %s);",
                (from_stop, to_stop),
            )
            found = {r["stop_id"]: r for r in cur.fetchall()}
            if from_stop not in found or to_stop not in found:
                raise HTTPException(status_code=404, detail="One or both Mumbai stations were not found.")

            cur.execute(
                """
                SELECT
                    t.trip_id, t.train_number, t.headsign,
                    r.short_name AS line_short, r.long_name AS line_name, r.color_hex,
                    dep.departure_time AS dep_time, arr.arrival_time AS arr_time,
                    dep.dep_minutes AS dep_min, arr.dep_minutes AS arr_min,
                    (arr.dep_minutes - dep.dep_minutes) AS duration_min,
                    (arr.stop_sequence - dep.stop_sequence) AS stop_hops
                FROM mumbai_stop_times dep
                JOIN mumbai_stop_times arr
                    ON dep.trip_id = arr.trip_id AND arr.stop_sequence > dep.stop_sequence
                JOIN mumbai_trips t ON dep.trip_id = t.trip_id
                JOIN mumbai_routes r ON t.route_id = r.route_id
                WHERE dep.stop_id = %s
                  AND arr.stop_id = %s
                  AND dep.dep_minutes >= %s AND dep.dep_minutes < %s
                ORDER BY dep.dep_minutes ASC
                LIMIT %s;
                """,
                (from_stop, to_stop, start_min, end_min, limit),
            )
            trips = cur.fetchall()
            interchanges = [] if trips else _find_interchanges(cur, from_stop, to_stop, start_min, weather, limit=4)

    hops_list = [int(t["stop_hops"]) for t in trips if t["stop_hops"] is not None]
    min_hops = min(hops_list) if hops_list else 0
    max_hops = max(hops_list) if hops_list else 0

    results = []
    for t in trips:
        hops = int(t["stop_hops"] or 0)
        service_type = ("Fast" if hops <= min_hops + 1 else "Slow") if (max_hops - min_hops >= 2) else "Direct Local"
        dep_hr = int((t["dep_min"] or start_min) // 60) % 24
        crowd = score_congestion(dep_hr, found[from_stop]["stop_name"], len(trips), t.get("headsign", ""), weather["rain_penalty"])
        if service_type == "Fast" and crowd["score"] >= 50:
            crowd["score"] = min(98, crowd["score"] + 5)
            crowd["comfort_score"] = 100 - crowd["score"]

        results.append({
            **t,
            "service_type": service_type,
            "crowd_score": crowd["score"],
            "comfort_score": crowd["comfort_score"],
            "crowd_tier": crowd["tier"],
            "crowd_color": crowd["color"],
            "crowd_tip": crowd["tip"],
        })

    return {
        "from_station": found[from_stop],
        "to_station": found[to_stop],
        "search_from": f"{hour:02d}:{minute:02d}",
        "weather": weather,
        "count": len(results),
        "trains": results,
        "interchanges": interchanges,
    }
