import os
import re
from datetime import datetime
from difflib import SequenceMatcher
from zoneinfo import ZoneInfo
import httpx
from dotenv import load_dotenv
from fastapi import APIRouter
from pydantic import BaseModel, Field
from .db import get_db_connection
from .mumbai import (
    fetch_mumbai_weather,
    get_peak_headways,
    get_station_congestion,
    plan_mumbai_journey,
)

load_dotenv(override=True)
router = APIRouter(prefix="/api/assistant", tags=["YATRIQ AI Assistant (Groq)"])

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODELS = ["openai/gpt-oss-20b", "openai/gpt-oss-120b"]

STATION_ALIASES = {
    "csmt": "chhatrapati shivaji maharaj terminus",
    "cst": "chhatrapati shivaji maharaj terminus",
    "vt": "chhatrapati shivaji maharaj terminus",
    "ccg": "churchgate",
    "bct": "mumbai central",
    "mmct": "mumbai central",
    "bvi": "borivli",
    "kile": "kandivli",
    "adh": "andheri",
    "ddr": "dadar",
    "ba": "bandra",
    "tna": "thane",
    "kyn": "kalyan",
    "vr": "virar",
    "pnvl": "panvel",
    "santa cruz": "santacruz",
    "nalla sopara": "nalasopara",
    "nallasopara": "nalasopara",
    "bhayander": "bhayandar",
    "mira rd": "mira road",
    "vasai": "vasai road",
    "elphinstone": "prabhadevi",
}

_stops_cache = []


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=600)
    history: list[dict] = Field(default_factory=list)


def _norm_name(text: str) -> str:
    s = re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\b(\w+)vali\b", r"\1vli", s)
    s = re.sub(r"\b(\w+)ander\b", r"\1andar", s)
    s = s.replace("nalla sopara", "nalasopara").replace("nallasopara", "nalasopara")
    s = s.replace("santa cruz", "santacruz")
    return s


def _load_mumbai_stops():
    global _stops_cache
    if _stops_cache:
        return _stops_cache
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT stop_id, stop_name FROM mumbai_stops ORDER BY LENGTH(stop_name) DESC;")
            rows = cur.fetchall()
            _stops_cache = [
                {"stop_id": r["stop_id"], "stop_name": r["stop_name"], "norm": _norm_name(r["stop_name"])}
                for r in rows
            ]
    return _stops_cache


def _find_stations_in_text(norm_msg: str) -> list[tuple[int, dict, str]]:
    stops = _load_mumbai_stops()
    hits = []

    for alias, target in STATION_ALIASES.items():
        m = re.search(rf"\b{re.escape(alias)}\b", norm_msg)
        if m:
            target_norm = _norm_name(target)
            for s in stops:
                if target_norm in s["norm"] or s["norm"] in target_norm:
                    hits.append((m.start(), s, alias))
                    break

    for s in stops:
        n = s["norm"]
        if len(n) < 4:
            continue
        m = re.search(rf"\b{re.escape(n)}\b", norm_msg)
        if m:
            hits.append((m.start(), s, n))

    for m in re.finditer(r"[a-z]{5,}", norm_msg):
        pos, w = m.start(), m.group(0)
        if any(abs(pos - h[0]) < 4 for h in hits):
            continue
        best_s, best_ratio = None, 0.0
        for s in stops:
            for part in s["norm"].split():
                if len(part) >= 5:
                    ratio = SequenceMatcher(None, w, part).ratio()
                    if ratio > best_ratio:
                        best_ratio, best_s = ratio, s
        if best_s and best_ratio >= 0.84:
            hits.append((pos, best_s, w))

    hits.sort(key=lambda x: x[0])
    unique, seen = [], set()
    for pos, s, phrase in hits:
        if s["stop_id"] not in seen:
            seen.add(s["stop_id"])
            unique.append((pos, s, phrase))
    return unique


def _resolve_origin_dest(norm_msg: str, hits: list[tuple[int, dict, str]]) -> tuple[dict, dict]:
    origin, dest = None, None
    for pos, stop, _ in hits:
        prefix = norm_msg[max(0, pos - 24):pos]
        if re.search(r"\b(from|leaving|boarding at|starting at|at)\s+$", prefix):
            origin = stop
        elif re.search(r"\b(to|towards|for|reach|reaching|go to|going to)\s+$", prefix):
            dest = stop

    if origin and dest and origin["stop_id"] != dest["stop_id"]:
        return origin, dest
    if origin and not dest:
        other = next((s for _, s, _ in hits if s["stop_id"] != origin["stop_id"]), hits[1][1])
        return origin, other
    if dest and not origin:
        other = next((s for _, s, _ in hits if s["stop_id"] != dest["stop_id"]), hits[0][1])
        return other, dest
    return hits[0][1], hits[1][1]


def _extract_hour(text: str) -> tuple[int, bool]:
    t = text.lower()
    m = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", t)
    if m:
        hr, ap = int(m.group(1)), m.group(3)
        if ap == "pm" and hr < 12:
            hr += 12
        if ap == "am" and hr == 12:
            hr = 0
        return max(0, min(23, hr)), True
    m24 = re.search(r"\b([01]?\d|2[0-3]):(\d{2})\b", t)
    if m24:
        return int(m24.group(1)), True
    if "morning" in t:
        return 9, True
    if "evening" in t:
        return 18, True
    if "afternoon" in t or "midday" in t:
        return 13, True
    if "night" in t:
        return 21, True
    return datetime.now(ZoneInfo("Asia/Kolkata")).hour, False


def _gather_live_context(message: str) -> tuple[str, list[str], dict | None, dict | None]:
    msg_l = message.lower()
    norm_msg = _norm_name(message)
    facts, sources = [], []
    chart = None
    action = None
    hour, has_explicit_time = _extract_hour(message)

    # Show a chart ONLY when visual comparison/trend/crowd genuinely helps
    wants_comfort = any(w in msg_l for w in ("comfort", "quiet", "less crowd", "empty", "seat", "best time", "avoid rush", "peaceful"))
    wants_chart = wants_comfort or any(
        w in msg_l
        for w in ("graph", "chart", "plot", "visual", "curve", "trend", "compare", "hourly", "how crowded", "crowd", "congest", "busiest", "most crowded", "rush hour")
    )

    hits = _find_stations_in_text(norm_msg)

    # 1. Two Mumbai stations -> Direct Planner OR 2-Leg Cross-Line Interchange
    if len(hits) >= 2:
        orig, dest = _resolve_origin_dest(norm_msg, hits)
        action = {
            "type": "open_mumbai_plan",
            "label": f"Open {orig['stop_name']} → {dest['stop_name']} in Planner →",
            "from_stop": orig["stop_id"],
            "to_stop": dest["stop_id"],
            "hour": hour,
        }
        try:
            plan = plan_mumbai_journey(orig["stop_id"], dest["stop_id"], hour=hour, minute=0, limit=8)
            sources.append("2026 Mumbai GTFS Planner")
            if plan["trains"]:
                lines = [
                    f"- {tr['dep_time'][:5]} -> {tr['arr_time'][:5]} ({tr['duration_min']}m, {tr['service_type']}, "
                    f"{tr['line_short']} towards {tr['headsign']}, Comfort {tr['comfort_score']}/100 · {tr['crowd_score']}% full)"
                    for tr in plan["trains"][:5]
                ]
                facts.append(
                    f"Direct 2026 Mumbai locals FROM {orig['stop_name']} TO {dest['stop_name']} starting {hour:02d}:00:\n"
                    + "\n".join(lines)
                )
            elif plan["interchanges"]:
                sources.append("Cross-Line Interchange Engine")
                ic_lines = [
                    f"- Total {ic['total_duration_min']}m via {ic['interchange_hub']} ({ic['transfer_walk_note']}, {ic['transfer_wait_min']}m wait): "
                    f"Leg 1 {ic['leg1']['dep_time'][:5]}->{ic['leg1']['arr_time'][:5]} ({ic['leg1']['line_short']}) + "
                    f"Leg 2 {ic['leg2']['dep_time'][:5]}->{ic['leg2']['arr_time'][:5]} ({ic['leg2']['line_short']}) · "
                    f"Comfort {ic['comfort_score']}/100 ({ic['crowd_score']}% full)"
                    for ic in plan["interchanges"][:3]
                ]
                facts.append(
                    f"No direct single train, but verified 2-leg interchange connections FROM {orig['stop_name']} TO {dest['stop_name']} starting {hour:02d}:00:\n"
                    + "\n".join(ic_lines)
                )
            else:
                facts.append(f"No direct or interchange trains found between {orig['stop_name']} and {dest['stop_name']} at {hour:02d}:00.")

            # Only build 24h comfort optimization chart when comfort/visual comparison is asked
            if wants_chart and plan["trains"]:
                if wants_comfort or not has_explicit_time:
                    window_summaries, chart_items = [], []
                    for check_hr, short_lbl, label in [
                        (7, "07:00", "07:00 Early"), (9, "09:00", "09:00 Morning"),
                        (12, "12:00", "12:00 Midday"), (15, "15:00", "15:00 Afternoon"),
                        (18, "18:00", "18:00 Evening"), (21, "21:00", "21:00 Night"),
                    ]:
                        p_hr = plan_mumbai_journey(orig["stop_id"], dest["stop_id"], hour=check_hr, minute=0, limit=5)
                        if p_hr["trains"]:
                            best_tr = min(p_hr["trains"], key=lambda x: (x["crowd_score"], 0 if x["service_type"] == "Slow" else 1))
                            window_summaries.append(
                                f"- {label}: {best_tr['dep_time'][:5]}->{best_tr['arr_time'][:5]} ({best_tr['duration_min']}m) — "
                                f"Comfort {best_tr['comfort_score']}/100 ({best_tr['crowd_score']}% full)"
                            )
                            chart_items.append({
                                "label": best_tr["dep_time"][:5],
                                "sublabel": short_lbl,
                                "value": best_tr["comfort_score"],
                                "display": f"{best_tr['comfort_score']}",
                                "detail": f"{label} ({best_tr['dep_time'][:5]} → {best_tr['arr_time'][:5]}, {best_tr['duration_min']}m) · Comfort {best_tr['comfort_score']}/100 ({best_tr['crowd_score']}% full)",
                                "color": best_tr["crowd_color"],
                                "highlight": False,
                            })
                    if chart_items:
                        sources.append("24h Comfort Optimizer")
                        facts.append("Best Comfort Windows across the day:\n" + "\n".join(window_summaries))
                        best_val = max(it["value"] for it in chart_items)
                        for it in chart_items:
                            if it["value"] == best_val:
                                it["highlight"] = True
                                break
                        chart = {
                            "title": f"{orig['stop_name']} → {dest['stop_name']} · Best Comfort Across Day",
                            "subtitle": "Higher green bar = more comfortable ride (Comfort / 100)",
                            "kind": "comfort",
                            "items": chart_items,
                        }
                else:
                    chart = {
                        "title": f"{orig['stop_name']} → {dest['stop_name']} · Train Comfort ({hour:02d}:00)",
                        "subtitle": "Higher bar = more comfortable ride (Comfort / 100)",
                        "kind": "comfort",
                        "items": [
                            {
                                "label": tr["dep_time"][:5],
                                "sublabel": f"{tr['duration_min']}m",
                                "value": tr["comfort_score"],
                                "display": f"{tr['comfort_score']}",
                                "detail": f"{tr['dep_time'][:5]} → {tr['arr_time'][:5]} ({tr['service_type']}) · Comfort {tr['comfort_score']}/100 ({tr['crowd_score']}% full)",
                                "color": tr["crowd_color"],
                                "highlight": False,
                            }
                            for tr in plan["trains"][:6]
                        ],
                    }
        except Exception as exc:
            facts.append(f"Planner error: {exc}")

    # 2. Single Mumbai station -> Station Crowd Index (+ Hourly Chart ONLY if crowd/chart asked)
    elif len(hits) == 1:
        st = hits[0][1]
        action = {
            "type": "open_mumbai_station",
            "label": f"Inspect {st['stop_name']} on Live Map →",
            "stop_id": st["stop_id"],
            "hour": hour,
        }
        try:
            cong = get_station_congestion(st["stop_id"], hour=hour)
            sources.append("2026 Mumbai Crowd Index")
            cur = cong["current"]
            facts.append(
                f"Station {cong['station']['stop_name']} at {cur['label']}: "
                f"{cur['trains']} scheduled locals/hr, Comfort {cur['comfort_score']}/100 "
                f"({cur['score']}% full · {cur['tier']}). {cong['smarter_tip']}"
            )
            if wants_chart:
                chart = {
                    "title": f"{cong['station']['stop_name']} · Hourly Crowd Curve (% Full)",
                    "subtitle": "Shorter green bars = quieter hours · Highlighted = selected hour",
                    "kind": "hourly_crowd",
                    "items": [
                        {
                            "label": f"{pt['hour']:02d}",
                            "sublabel": pt["label"],
                            "value": pt["score"],
                            "display": f"{pt['score']}%",
                            "detail": f"{pt['label']} · {pt['score']}% full (Comfort {pt['comfort_score']}/100 · {pt['tier']}) · {pt['trains']} trains/hr",
                            "color": pt["color"],
                            "highlight": pt["hour"] == hour,
                        }
                        for pt in cong["hourly_curve"]
                    ],
                }
        except Exception:
            pass

    # 3. General Mumbai busiest stations
    if any(w in msg_l for w in ("busiest", "most crowded", "top station", "rush hour")):
        try:
            win = "evening_peak" if "evening" in msg_l else "morning_peak"
            hw = get_peak_headways(window=win, route_id="", limit=5)
            sources.append("2026 Peak Headways")
            facts.append(
                f"Top 5 Busiest Mumbai Stations ({hw['window_label']}):\n"
                + "\n".join(f"- {s['stop_name']}: {s['trains_per_hour']} locals/hr (every {s['avg_headway_min']}m)" for s in hw["stations"])
            )
            if chart is None and wants_chart and hw["stations"]:
                max_tph = max(float(s["trains_per_hour"]) for s in hw["stations"]) or 1.0
                chart = {
                    "title": f"Busiest Stations · {hw['window_label']}",
                    "subtitle": "Scheduled Mumbai locals per hour (2026 GTFS)",
                    "kind": "frequency",
                    "items": [
                        {
                            "label": s["stop_name"].split()[0][:8],
                            "sublabel": f"{s['trains_per_hour']}/hr",
                            "value": round((float(s["trains_per_hour"]) / max_tph) * 100),
                            "display": f"{s['trains_per_hour']}",
                            "detail": f"{s['stop_name']}: {s['trains_per_hour']} locals/hr (avg wait {s['avg_headway_min']} min)",
                            "color": "#6e1a22" if idx == 0 else "#d97706" if idx < 3 else "#0f766e",
                            "highlight": idx == 0,
                        }
                        for idx, s in enumerate(hw["stations"])
                    ],
                }
        except Exception:
            pass

    # 4. Live Mumbai Weather (only when weather/rain/monsoon or Mumbai journey context)
    if hits or any(w in msg_l for w in ("weather", "rain", "monsoon")):
        w = fetch_mumbai_weather()
        sources.append("Open-Meteo Live Weather")
        facts.append(f"Live Mumbai Weather: {w['condition']}, {w['temperature_c']}°C, Rain {w['rain_mm']} mm. {w['rail_impact']}")

    # 5. All-India Express Train lookup -> returns Click-to-Act button for AI Lab
    train_nums = re.findall(r"\b\d{5}\b", message)
    name_keywords = [k for k in ("rajdhani", "shatabdi", "avantika", "duronto", "howrah", "deccan", "karnavati", "paschim", "august kranti") if k in msg_l]
    if train_nums or name_keywords:
        try:
            with get_db_connection() as conn:
                with conn.cursor() as cur:
                    if train_nums:
                        cur.execute("SELECT train_number, train_name FROM trains WHERE train_number = %s LIMIT 3;", (train_nums[0],))
                    else:
                        cur.execute("SELECT train_number, train_name FROM trains WHERE train_name ILIKE %s LIMIT 3;", (f"%{name_keywords[0]}%",))
                    trs = cur.fetchall()
                    if trs:
                        sources.append("Neon Trunk Train DB")
                        first = trs[0]
                        action = {
                            "type": "open_india_train",
                            "label": f"Inspect {first['train_number']} in All-India AI Lab →",
                            "train_number": first["train_number"],
                        }
                        tr_list = ", ".join(f"{t['train_number']} ({t['train_name']})" for t in trs)
                        facts.append(f"Matched All-India WR/CR Express Trains: {tr_list}. Use the button below to view its full LightGBM v2 delay timeline.")
        except Exception:
            pass

    if not facts:
        sources.append("YATRIQ Platform")
        facts.append(
            "YATRIQ covers Mumbai Suburban (2026 GTFS: 9 lines, 123 stations, direct + cross-line interchange planner, Comfort Index, live weather) "
            "and All-India Express AI (LightGBM v2, 2.66 min median error). Zero fake live GPS."
        )

    return "\n\n".join(facts), list(dict.fromkeys(sources)), chart, action


@router.post("/chat")
def chat_with_yatriq(req: ChatRequest):
    msg_clean = req.message.strip().lower()
    # Save Groq tokens on simple greetings!
    if msg_clean in {"hi", "hello", "hey", "namaste", "namaskar", "hii", "yo"}:
        return {
            "reply": "Namaskar! Tell me a **From → To Mumbai route** (even across lines like Borivali → Thane), a **station name**, or an **express train number** like `12951`.",
            "sources_used": ["YATRIQ Buddy"],
            "chart": None,
            "action": None,
            "model": "instant-greeting",
        }

    context_text, sources, chart, action = _gather_live_context(req.message)
    api_key = os.getenv("GROQ_API_KEY", "").strip()

    if not api_key or api_key.startswith("gsk_your_"):
        return {
            "reply": f"Live YATRIQ data:\n\n{context_text}",
            "sources_used": sources,
            "chart": chart,
            "action": action,
            "model": "database-direct",
        }

    configured_model = os.getenv("GROQ_MODEL", DEFAULT_MODELS[0]).strip()
    models_to_try = list(dict.fromkeys([configured_model, *DEFAULT_MODELS]))

    system_prompt = (
        "You are YATRIQ Rail Buddy inside the YATRIQ website. NEVER tell users to 'check the YATRIQ app'. "
        "Answer strictly from the VERIFIED DATA below. Express comfort clearly as **Comfort XX/100 (YY% full)** "
        "where higher comfort = better. Keep replies concise (3–5 short bullets). Never invent times or platforms.\n\n"
        f"VERIFIED DATA:\n{context_text}"
    )

    messages = [{"role": "system", "content": system_prompt}]
    for h in req.history[-2:]:
        if h.get("role") in {"user", "assistant"} and isinstance(h.get("content"), str):
            messages.append({"role": h["role"], "content": h["content"][:350]})
    messages.append({"role": "user", "content": req.message})

    with httpx.Client(timeout=25.0) as client:
        for model_id in models_to_try:
            try:
                resp = client.post(
                    GROQ_URL,
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json={"model": model_id, "messages": messages, "temperature": 0.35, "max_tokens": 480},
                )
                if resp.status_code == 200:
                    reply = (resp.json()["choices"][0]["message"].get("content") or "").strip()
                    if reply:
                        return {
                            "reply": reply,
                            "sources_used": [*sources, f"Groq ({model_id})"],
                            "chart": chart,
                            "action": action,
                            "model": model_id,
                        }
            except Exception:
                pass

    return {
        "reply": f"Live schedule data from YATRIQ:\n\n{context_text}",
        "sources_used": sources,
        "chart": chart,
        "action": action,
        "model": "fallback-db",
    }
