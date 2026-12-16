from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_health_and_model_loaded():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["model_loaded"] is True


def test_trunk_overview_and_model_info():
    ov = client.get("/api/overview")
    assert ov.status_code == 200
    counts = ov.json()["counts"]
    assert counts["total_stations"] > 0
    assert counts["total_observations"] > 400_000

    info = client.get("/api/model/info")
    assert info.status_code == 200
    meta = info.json()
    assert meta["model_version"] == "delay_lgbm_v2"
    assert len(meta["metrics"]) == 3


def test_station_delay_analytics():
    res = client.get("/api/analytics/stations?zone=WR&limit=5")
    assert res.status_code == 200
    data = res.json()
    assert data["zone_filter"] == "WR"
    assert len(data["stations"]) == 5


def test_train_search_predict_and_simulate_flow():
    search = client.get("/api/trains/search?q=12951")
    assert search.status_code == 200
    results = search.json()["results"]
    assert len(results) > 0
    train_no = results[0]["train_number"]

    route = client.get(f"/api/trains/{train_no}/route")
    assert route.status_code == 200
    stops = route.json()["stops"]
    assert len(stops) >= 2

    target_stop = stops[1]["station_code"]
    pred = client.post(
        "/api/predict",
        json={
            "train_number": train_no,
            "station_code": target_stop,
            "prev_station_delay": 15.0,
            "day_of_week": 1,
        },
    )
    assert pred.status_code == 200
    p_body = pred.json()
    assert p_body["model_version"] == "delay_lgbm_v2"
    assert p_body["risk_tier"] in {"ON_TIME", "MINOR_DELAY", "MAJOR_DELAY"}

    sim = client.post(
        "/api/simulate/propagation",
        json={
            "train_number": train_no,
            "start_station_code": stops[0]["station_code"],
            "initial_delay_min": 25.0,
            "recovery_per_stop_min": 1.5,
        },
    )
    assert sim.status_code == 200
    s_body = sim.json()
    assert s_body["is_simulation"] is True
    assert len(s_body["downstream_impact"]) == len(stops)


def test_mumbai_suburban_2026_gtfs_endpoints():
    ov = client.get("/api/mumbai/overview")
    assert ov.status_code == 200
    counts = ov.json()["counts"]
    assert counts["total_routes"] == 9
    assert counts["total_stations"] == 123
    assert counts["total_daily_trips"] == 3721

    hw = client.get("/api/mumbai/headways?window=morning_peak&limit=5")
    assert hw.status_code == 200
    stations = hw.json()["stations"]
    assert len(stations) == 5
    top_stop_id = stations[0]["stop_id"]

    dep = client.get(f"/api/mumbai/stations/{top_stop_id}/departures?hour=9&limit=10")
    assert dep.status_code == 200
    d_body = dep.json()
    assert d_body["station"]["stop_id"] == top_stop_id
    assert len(d_body["departures"]) > 0


def test_error_handling_edges():
    bad_win = client.get("/api/mumbai/headways?window=midnight_express")
    assert bad_win.status_code == 400

    bad_stop = client.get("/api/mumbai/stations/nonexistent_stop_xyz/departures")
    assert bad_stop.status_code == 404
