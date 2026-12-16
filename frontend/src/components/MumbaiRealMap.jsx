import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { API } from "../api";

const WINDOWS = [
  { id: "morning_peak", label: "Morning Rush (08:00–11:00)", defaultHour: 9 },
  { id: "evening_peak", label: "Evening Rush (17:00–21:00)", defaultHour: 18 },
  { id: "midday", label: "Midday (11:00–17:00)", defaultHour: 13 },
  { id: "all_day", label: "Full Day (00:00–24:00)", defaultHour: 9 },
];

function getPressureStyle(trainsPerHour) {
  const tph = Number(trainsPerHour) || 0;
  if (tph >= 45) return { color: "#b91c1c", label: "Ultra-High Frequency", radius: 13 };
  if (tph >= 25) return { color: "#d97706", label: "High Corridor Load", radius: 10 };
  if (tph >= 12) return { color: "#0f766e", label: "Steady Frequency", radius: 8 };
  return { color: "#475569", label: "Moderate / Branch", radius: 6.5 };
}

export default function MumbaiRealMap({ initialIntent }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [overview, setOverview] = useState(null);
  const [weather, setWeather] = useState(null);
  const [allStops, setAllStops] = useState([]);

  const savedPin = (() => {
    try {
      return JSON.parse(localStorage.getItem("yatriq_pinned_commute") || "null");
    } catch {
      return null;
    }
  })();

  const [fromStop, setFromStop] = useState(savedPin?.from || "borivali");
  const [toStop, setToStop] = useState(savedPin?.to || "dadar");
  const [planHour, setPlanHour] = useState(9);
  const [planResult, setPlanResult] = useState(null);
  const [planning, setPlanning] = useState(false);
  const [pinSavedMsg, setPinSavedMsg] = useState(false);

  const [windowId, setWindowId] = useState("morning_peak");
  const [routeFilter, setRouteFilter] = useState("");
  const [stations, setStations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStation, setSelectedStation] = useState(null);
  const [boardHour, setBoardHour] = useState(9);
  const [departures, setDepartures] = useState([]);
  const [congestion, setCongestion] = useState(null);
  const [loadingBoard, setLoadingBoard] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/mumbai/overview`).then((r) => r.json()).then(setOverview).catch(() => {});
    fetch(`${API}/api/mumbai/weather`).then((r) => r.json()).then(setWeather).catch(() => {});
    fetch(`${API}/api/mumbai/stations`).then((r) => r.json()).then((d) => setAllStops(d.stations || [])).catch(() => {});
  }, []);

  const runPlanner = async (f = fromStop, t = toStop, h = planHour) => {
    if (!f || !t || f === t) return;
    setPlanning(true);
    try {
      const res = await fetch(
        `${API}/api/mumbai/plan?from_stop=${encodeURIComponent(f)}&to_stop=${encodeURIComponent(t)}&hour=${h}&limit=10`
      );
      if (res.ok) setPlanResult(await res.json());
    } catch {
      setPlanResult(null);
    } finally {
      setPlanning(false);
    }
  };

  useEffect(() => {
    if (initialIntent?.type === "open_mumbai_plan") {
      setFromStop(initialIntent.from_stop);
      setToStop(initialIntent.to_stop);
      setPlanHour(initialIntent.hour ?? 9);
      runPlanner(initialIntent.from_stop, initialIntent.to_stop, initialIntent.hour ?? 9);
    } else if (initialIntent?.type === "open_mumbai_station") {
      setBoardHour(initialIntent.hour ?? 9);
      setSelectedStation({ stop_id: initialIntent.stop_id, stop_name: initialIntent.stop_id });
    } else {
      runPlanner();
    }
  }, [initialIntent]);

  // Sync full station object once allStops loads if triggered by AI button
  useEffect(() => {
    if (initialIntent?.type === "open_mumbai_station" && allStops.length > 0) {
      const match = allStops.find((s) => s.stop_id === initialIntent.stop_id);
      if (match) {
        setSelectedStation(match);
        mapRef.current?.flyTo([match.lat, match.lon], 13, { duration: 0.7 });
      }
    }
  }, [initialIntent, allStops]);

  const pinDailyCommute = () => {
    localStorage.setItem("yatriq_pinned_commute", JSON.stringify({ from: fromStop, to: toStop }));
    setPinSavedMsg(true);
    setTimeout(() => setPinSavedMsg(false), 2200);
  };

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ window: windowId, limit: "50" });
    if (routeFilter) params.set("route_id", routeFilter);

    fetch(`${API}/api/mumbai/headways?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        const list = data.stations || [];
        setStations(list);
        if (list.length > 0 && !selectedStation) {
          setSelectedStation(list[0]);
        }
      })
      .catch(() => setStations([]))
      .finally(() => setLoading(false));
  }, [windowId, routeFilter]);

  useEffect(() => {
    if (!selectedStation) return;
    setLoadingBoard(true);
    Promise.all([
      fetch(`${API}/api/mumbai/stations/${encodeURIComponent(selectedStation.stop_id)}/departures?hour=${boardHour}&limit=15`).then((r) => r.json()),
      fetch(`${API}/api/mumbai/congestion/${encodeURIComponent(selectedStation.stop_id)}?hour=${boardHour}`).then((r) => r.json()),
    ])
      .then(([depData, congData]) => {
        setDepartures(depData.departures || []);
        setCongestion(congData);
      })
      .catch(() => {
        setDepartures([]);
        setCongestion(null);
      })
      .finally(() => setLoadingBoard(false));
  }, [selectedStation, boardHour]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, { center: [19.12, 72.93], zoom: 11, zoomControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!layerGroupRef.current || !mapRef.current) return;
    layerGroupRef.current.clearLayers();
    stations.forEach((s) => {
      const style = getPressureStyle(s.trains_per_hour);
      const isSelected = selectedStation?.stop_id === s.stop_id;
      const marker = L.circleMarker([s.lat, s.lon], {
        radius: isSelected ? style.radius + 3 : style.radius,
        color: isSelected ? "#141414" : "#ffffff",
        weight: isSelected ? 3 : 2,
        fillColor: style.color,
        fillOpacity: 0.9,
      });
      marker.bindTooltip(
        `<strong>${s.stop_name}</strong> ${s.stop_name_mr ? `(${s.stop_name_mr})` : ""}<br/>${s.trains_per_hour} trains/hr · Every ${s.avg_headway_min} min`,
        { direction: "top", offset: [0, -8] }
      );
      marker.on("click", () => setSelectedStation(s));
      marker.addTo(layerGroupRef.current);
    });
  }, [stations, selectedStation]);

  return (
    <div className="workspace-wrap">
      <div className="workspace-head">
        <div>
          <span className="kicker">PILLAR 01 · VERIFIED 2026 GTFS + CROSS-LINE INTERCHANGE ENGINE</span>
          <h2>Mumbai Suburban Planner, Crowd Forecast &amp; Map</h2>
          <p className="muted-lead">
            Plan direct or cross-line connecting Mumbai locals, check Comfort Scores (higher = better),
            and inspect 123 stations live from Neon PostgreSQL.
          </p>
        </div>

        {weather && (
          <div className="weather-pill">
            <div>
              <strong>
                Mumbai Live: {weather.temperature_c !== null ? `${weather.temperature_c}°C` : "Live"} · {weather.condition}
              </strong>
              <span>Rain: {weather.rain_mm} mm · {weather.rail_impact}</span>
            </div>
          </div>
        )}
      </div>

      {/* Point-to-Point + Cross-Line Journey Planner */}
      <div className="surface-panel planner-card">
        <div className="panel-head-row">
          <div>
            <span className="kicker">DIRECT + 2-LEG INTERCHANGE LOCAL FINDER</span>
            <h3>From → To Commute &amp; Comfort Predictor</h3>
          </div>
          <button type="button" className="filter-pill" onClick={pinDailyCommute}>
            {pinSavedMsg ? "✓ Pinned (Live Countdown Active)" : "Pin as My Daily Commute"}
          </button>
        </div>

        <div className="planner-controls">
          <div className="form-field">
            <label htmlFor="from-st">From Station</label>
            <select id="from-st" className="clean-select" value={fromStop} onChange={(e) => setFromStop(e.target.value)}>
              {allStops.map((s) => (
                <option key={s.stop_id} value={s.stop_id}>
                  {s.stop_name} {s.stop_name_mr ? `(${s.stop_name_mr})` : ""}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="swap-btn"
            onClick={() => {
              setFromStop(toStop);
              setToStop(fromStop);
            }}
            title="Swap stations"
          >
            ⇄
          </button>

          <div className="form-field">
            <label htmlFor="to-st">To Station</label>
            <select id="to-st" className="clean-select" value={toStop} onChange={(e) => setToStop(e.target.value)}>
              {allStops.map((s) => (
                <option key={s.stop_id} value={s.stop_id}>
                  {s.stop_name} {s.stop_name_mr ? `(${s.stop_name_mr})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="plan-hr">Departure Hour</label>
            <select id="plan-hr" className="clean-select" value={planHour} onChange={(e) => setPlanHour(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>{String(h).padStart(2, "0")}:00 onwards</option>
              ))}
            </select>
          </div>

          <button type="button" className="btn-maroon-solid planner-go" onClick={() => runPlanner()} disabled={planning}>
            {planning ? "Searching..." : "Find Trains & Comfort"}
          </button>
        </div>

        {planResult && (
          <div className="planner-results">
            {planResult.trains.length > 0 ? (
              <div className="train-cards-grid">
                {planResult.trains.slice(0, 6).map((tr) => (
                  <div key={tr.trip_id} className="local-trip-card">
                    <div className="local-trip-top">
                      <span className="trip-times">
                        {tr.dep_time?.slice(0, 5)} → {tr.arr_time?.slice(0, 5)}
                      </span>
                      <span className="crowd-chip" style={{ background: tr.crowd_color }}>
                        {tr.crowd_tier} · {tr.comfort_score ?? (100 - tr.crowd_score)}/100 Comfort
                      </span>
                    </div>
                    <div className="local-trip-meta">
                      <strong>{tr.duration_min} min</strong> · {tr.service_type} · {tr.stop_hops} stops
                    </div>
                    <div className="local-trip-sub">
                      {tr.line_short} · Towards {tr.headsign} (Train {tr.train_number})
                    </div>
                  </div>
                ))}
              </div>
            ) : planResult.interchanges?.length > 0 ? (
              <div>
                <div className="interchange-banner">
                  No direct single-train local between <strong>{planResult.from_station.stop_name}</strong> and{" "}
                  <strong>{planResult.to_station.stop_name}</strong> — here are real 2-leg interchange connections:
                </div>
                <div className="train-cards-grid">
                  {planResult.interchanges.map((ic, idx) => (
                    <div key={idx} className="local-trip-card interchange-card">
                      <div className="local-trip-top">
                        <span className="trip-times">
                          {ic.dep_time?.slice(0, 5)} → {ic.arr_time?.slice(0, 5)}
                        </span>
                        <span className="crowd-chip" style={{ background: ic.crowd_color }}>
                          {ic.comfort_score}/100 Comfort
                        </span>
                      </div>
                      <div className="local-trip-meta">
                        <strong>{ic.total_duration_min} min total</strong> · Change at <strong>{ic.interchange_hub}</strong> ({ic.transfer_wait_min}m buffer)
                      </div>
                      <div className="interchange-legs">
                        <div><span>Leg 1:</span> {ic.leg1.dep_time?.slice(0, 5)} → {ic.leg1.arr_time?.slice(0, 5)} ({ic.leg1.line_short} towards {ic.leg1.headsign})</div>
                        <div><span>Leg 2:</span> {ic.leg2.dep_time?.slice(0, 5)} → {ic.leg2.arr_time?.slice(0, 5)} ({ic.leg2.line_short} towards {ic.leg2.headsign})</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="muted-note">
                No direct or 1-change connections found in this 2-hour window between{" "}
                <strong>{planResult.from_station.stop_name}</strong> and{" "}
                <strong>{planResult.to_station.stop_name}</strong>.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Time Window & Line Filter */}
      <div className="filter-bar" style={{ marginTop: "1.5rem" }}>
        <div className="pill-group">
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`filter-pill ${windowId === w.id ? "active" : ""}`}
              onClick={() => {
                setWindowId(w.id);
                setBoardHour(w.defaultHour);
              }}
            >
              {w.label}
            </button>
          ))}
        </div>

        <select className="clean-select" value={routeFilter} onChange={(e) => setRouteFilter(e.target.value)}>
          <option value="">All 9 Mumbai Lines</option>
          {overview?.routes?.map((r) => (
            <option key={r.route_id} value={r.route_id}>
              {r.short_name} — {r.long_name} ({r.daily_trips} trips)
            </option>
          ))}
        </select>
      </div>

      {/* Map + Station Inspector */}
      <div className="map-grid">
        <div className="map-card">
          <div ref={mapContainerRef} className="leaflet-frame" />
          <div className="map-legend">
            <span><i style={{ background: "#b91c1c" }} /> 45+ trains/hr</span>
            <span><i style={{ background: "#d97706" }} /> 25–44 trains/hr</span>
            <span><i style={{ background: "#0f766e" }} /> 12–24 trains/hr</span>
            <span><i style={{ background: "#475569" }} /> Under 12 trains/hr</span>
          </div>
        </div>

        <aside className="inspector-card">
          {selectedStation ? (
            <>
              <div className="inspector-top">
                <div>
                  <span className="kicker">STATION CROWD &amp; SCHEDULE</span>
                  <h3>
                    {congestion?.station?.stop_name || selectedStation.stop_name}{" "}
                    {(congestion?.station?.stop_name_mr || selectedStation.stop_name_mr) && (
                      <span className="marathi-name" lang="mr">
                        {congestion?.station?.stop_name_mr || selectedStation.stop_name_mr}
                      </span>
                    )}
                  </h3>
                </div>
                {congestion?.current && (
                  <span className="crowd-chip" style={{ background: congestion.current.color }}>
                    {congestion.current.tier} · {congestion.current.comfort_score ?? (100 - congestion.current.score)}/100 Comfort
                  </span>
                )}
              </div>

              {congestion && (
                <div className="crowd-curve-box">
                  <div className="crowd-tip-line">
                    <strong>Smarter Timing:</strong> {congestion.smarter_tip}
                  </div>
                  <div className="curve-caption">Hourly Crowd Level (% Full — shorter green bars = more comfortable)</div>
                  <div className="mini-curve" aria-label="Hourly crowd curve 05:00 to 23:00">
                    {congestion.hourly_curve.map((pt) => (
                      <button
                        key={pt.hour}
                        type="button"
                        className={`curve-bar-wrap ${pt.hour === boardHour ? "active" : ""}`}
                        onClick={() => setBoardHour(pt.hour)}
                        title={`${pt.label}: ${pt.score}% full (Comfort ${pt.comfort_score ?? (100 - pt.score)}/100 · ${pt.tier}) · ${pt.trains} trains`}
                      >
                        <span className="curve-bar" style={{ height: `${Math.max(12, pt.score)}%`, background: pt.color }} />
                        <small>{pt.hour % 3 === 0 ? pt.hour : ""}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="board-controls">
                <label htmlFor="hour-picker">Departures starting:</label>
                <select id="hour-picker" className="clean-select" value={boardHour} onChange={(e) => setBoardHour(Number(e.target.value))}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, "0")}:00 – {String((h + 1) % 24).padStart(2, "0")}:30
                    </option>
                  ))}
                </select>
              </div>

              <div className="departure-list">
                {loadingBoard ? (
                  <p className="muted-note">Loading real 2026 departures...</p>
                ) : departures.length === 0 ? (
                  <p className="muted-note">No scheduled trains in this slot.</p>
                ) : (
                  departures.map((d, i) => (
                    <div key={`${d.train_number}-${i}`} className="dep-row">
                      <span className="line-dot" style={{ background: d.color_hex || "#7a1c24" }} />
                      <div className="dep-info">
                        <strong>Towards {d.headsign}</strong>
                        <span>
                          {d.line_short} · {d.train_number} ·{" "}
                          <em style={{ color: d.crowd_color, fontStyle: "normal", fontWeight: 700 }}>
                            {d.crowd_tier} ({d.comfort_score ?? (100 - d.crowd_score)}/100)
                          </em>
                        </span>
                      </div>
                      <span className="dep-time">{d.departure_time?.slice(0, 5)}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <p className="muted-note">
              {loading ? "Loading Mumbai stations..." : "Click any station circle on the map."}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
