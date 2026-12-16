import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const API = "http://127.0.0.1:8000";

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

export default function MumbaiRealMap() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [overview, setOverview] = useState(null);
  const [windowId, setWindowId] = useState("morning_peak");
  const [routeFilter, setRouteFilter] = useState("");
  const [stations, setStations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedStation, setSelectedStation] = useState(null);
  const [boardHour, setBoardHour] = useState(9);
  const [departures, setDepartures] = useState([]);
  const [loadingBoard, setLoadingBoard] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/mumbai/overview`)
      .then((r) => r.json())
      .then(setOverview)
      .catch(() => {});
  }, []);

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
    fetch(
      `${API}/api/mumbai/stations/${encodeURIComponent(
        selectedStation.stop_id
      )}/departures?hour=${boardHour}&limit=15`
    )
      .then((r) => r.json())
      .then((data) => setDepartures(data.departures || []))
      .catch(() => setDepartures([]))
      .finally(() => setLoadingBoard(false));
  }, [selectedStation, boardHour]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [19.12, 72.93],
      zoom: 11,
      zoomControl: true,
    });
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
        `<strong>${s.stop_name}</strong> ${s.stop_name_mr ? `(${s.stop_name_mr})` : ""}<br/>
         ${s.trains_per_hour} trains/hr · Every ${s.avg_headway_min} min`,
        { direction: "top", offset: [0, -8] }
      );

      marker.on("click", () => {
        setSelectedStation(s);
      });

      marker.addTo(layerGroupRef.current);
    });
  }, [stations, selectedStation]);

  const handleWindowChange = (w) => {
    setWindowId(w.id);
    setBoardHour(w.defaultHour);
  };

  return (
    <div className="workspace-wrap">
      <div className="workspace-head">
        <div>
          <span className="kicker">PILLAR 01 · VERIFIED DECEMBER 2026 GTFS SCHEDULE</span>
          <h2>Mumbai Suburban Frequency &amp; Station Pressure Map</h2>
          <p className="muted-lead">
            Every dot below is a real Mumbai suburban station queried live from
            Neon PostgreSQL. Circle size and colour show actual trains per hour
            — zero fake live dots.
          </p>
        </div>

        {overview && (
          <div className="mini-kpi-strip">
            <div>
              <strong>{overview.counts.total_routes}</strong>
              <span>Lines</span>
            </div>
            <div>
              <strong>{overview.counts.total_stations}</strong>
              <span>Stations</span>
            </div>
            <div>
              <strong>{overview.counts.total_daily_trips.toLocaleString()}</strong>
              <span>Daily Locals</span>
            </div>
          </div>
        )}
      </div>

      <div className="filter-bar">
        <div className="pill-group">
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`filter-pill ${windowId === w.id ? "active" : ""}`}
              onClick={() => handleWindowChange(w)}
            >
              {w.label}
            </button>
          ))}
        </div>

        <select
          className="clean-select"
          value={routeFilter}
          onChange={(e) => setRouteFilter(e.target.value)}
          aria-label="Filter by Mumbai suburban line"
        >
          <option value="">All 9 Mumbai Lines</option>
          {overview?.routes?.map((r) => (
            <option key={r.route_id} value={r.route_id}>
              {r.short_name} — {r.long_name} ({r.daily_trips} trips)
            </option>
          ))}
        </select>
      </div>

      <div className="map-grid">
        <div className="map-card">
          <div ref={mapContainerRef} className="leaflet-frame" />
          <div className="map-legend">
            <span><i style={{ background: "#b91c1c" }} /> 45+ trains/hr (Major Junction)</span>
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
                  <span className="kicker">REAL STATION SCHEDULE</span>
                  <h3>
                    {selectedStation.stop_name}{" "}
                    {selectedStation.stop_name_mr && (
                      <span className="marathi-name" lang="mr">
                        {selectedStation.stop_name_mr}
                      </span>
                    )}
                  </h3>
                </div>
                <span className="freq-badge">
                  Every {selectedStation.avg_headway_min} min
                </span>
              </div>

              <div className="station-stats-row">
                <div>
                  <span>Trains / Hour</span>
                  <strong>{selectedStation.trains_per_hour}</strong>
                </div>
                <div>
                  <span>Trains in Window</span>
                  <strong>{selectedStation.train_count}</strong>
                </div>
                <div>
                  <span>Pressure Tier</span>
                  <strong>{getPressureStyle(selectedStation.trains_per_hour).label}</strong>
                </div>
              </div>

              <div className="board-controls">
                <label htmlFor="hour-picker">Scheduled departures starting at:</label>
                <select
                  id="hour-picker"
                  className="clean-select"
                  value={boardHour}
                  onChange={(e) => setBoardHour(Number(e.target.value))}
                >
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
                  <p className="muted-note">No scheduled trains in this 90-minute slot.</p>
                ) : (
                  departures.map((d, i) => (
                    <div key={`${d.train_number}-${i}`} className="dep-row">
                      <span
                        className="line-dot"
                        style={{ background: d.color_hex || "#7a1c24" }}
                      />
                      <div className="dep-info">
                        <strong>Towards {d.headsign}</strong>
                        <span>
                          {d.line_short} · Train {d.train_number}
                        </span>
                      </div>
                      <span className="dep-time">
                        {d.departure_time?.slice(0, 5)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <p className="muted-note">
              {loading
                ? "Loading Mumbai suburban stations from Neon..."
                : "Click any station circle on the map to inspect its real schedule."}
            </p>
          )}
        </aside>
      </div>

      {stations.length > 0 && (
        <div className="surface-panel" style={{ marginTop: "1.5rem" }}>
          <span className="kicker">CLICK ANY STATION TO INSPECT ON MAP</span>
          <h3>Busiest Mumbai Stations in Selected Window</h3>
          <div className="station-rank-grid">
            {stations.slice(0, 12).map((s) => (
              <button
                key={s.stop_id}
                type="button"
                className={`rank-tile ${
                  selectedStation?.stop_id === s.stop_id ? "active" : ""
                }`}
                onClick={() => {
                  setSelectedStation(s);
                  mapRef.current?.flyTo([s.lat, s.lon], 13, { duration: 0.6 });
                }}
              >
                <div className="rank-head">
                  <strong>{s.stop_name}</strong>
                  <span>{s.trains_per_hour}/hr</span>
                </div>
                <div className="rank-sub">
                  {s.stop_name_mr || s.stop_id} · Avg gap {s.avg_headway_min} min
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
