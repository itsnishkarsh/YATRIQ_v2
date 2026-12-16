import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function interpolateAlongStations(stations, t) {
  if (!stations || stations.length < 2) {
    return { lat: 19.076, lng: 72.8777, prevStation: stations?.[0], nextStation: stations?.[0] };
  }
  const clamped = Math.max(0, Math.min(0.9999, t));
  const totalSegs = stations.length - 1;
  const scaled = clamped * totalSegs;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  const a = stations[idx];
  const b = stations[Math.min(idx + 1, stations.length - 1)];
  return {
    lat: a.lat + (b.lat - a.lat) * localT,
    lng: a.lng + (b.lng - a.lng) * localT,
    prevStation: a,
    nextStation: b,
  };
}

function getStatusMeta(delayMin) {
  if (delayMin <= 5) return { label: "Smooth Ride", color: "#157a4b", cls: "smooth" };
  if (delayMin <= 18) return { label: "Slight Hold-up", color: "#d97706", cls: "slight" };
  return { label: "Heavy Delay", color: "#c62828", cls: "heavy" };
}

export default function RailRadarMap({
  mode,
  title,
  subtitle,
  center,
  zoom,
  corridors,
  initialTrains,
  onInspectInLab,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const trainsRef = useRef(
    initialTrains.map((t) => ({ ...t, extraDelay: 0 }))
  );

  const [paused, setPaused] = useState(false);
  const [speedMult, setSpeedMult] = useState(1);
  const [selectedId, setSelectedId] = useState(initialTrains[0]?.id || null);
  const [hudSnapshot, setHudSnapshot] = useState(null);
  const [activeLineFilter, setActiveLineFilter] = useState("ALL");

  const pausedRef = useRef(paused);
  const speedRef = useRef(speedMult);
  const selectedIdRef = useRef(selectedId);

  pausedRef.current = paused;
  speedRef.current = speedMult;
  selectedIdRef.current = selectedId;

  const corridorMap = useMemo(() => {
    const m = {};
    corridors.forEach((c) => {
      m[c.id] = c;
    });
    return m;
  }, [corridors]);

  // Reset trains if mode changes
  useEffect(() => {
    trainsRef.current = initialTrains.map((t) => ({ ...t, extraDelay: 0 }));
    setSelectedId(initialTrains[0]?.id || null);
    setActiveLineFilter("ALL");
  }, [mode, initialTrains]);

  // Initialize Leaflet Map & Animation Loop
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center,
      zoom,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    mapRef.current = map;

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    // Draw corridors & stations
    corridors.forEach((corridor) => {
      const latlngs = corridor.stations.map((s) => [s.lat, s.lng]);
      L.polyline(latlngs, {
        color: corridor.color,
        weight: 4.5,
        opacity: 0.85,
      }).addTo(map);

      corridor.stations.forEach((s) => {
        L.circleMarker([s.lat, s.lng], {
          radius: 5.5,
          color: "#ffffff",
          weight: 2,
          fillColor: corridor.color,
          fillOpacity: 1,
        })
          .bindTooltip(`<strong>${s.name}</strong> (${s.code})`, {
            direction: "top",
            offset: [0, -6],
          })
          .addTo(map);
      });
    });

    // Create animated moving train markers
    markersRef.current = {};
    trainsRef.current.forEach((train) => {
      const corridor = corridorMap[train.lineId];
      const pos = interpolateAlongStations(corridor.stations, train.progress);
      const totalDelay = train.baseDelayMin + train.extraDelay;
      const st = getStatusMeta(totalDelay);

      const icon = L.divIcon({
        className: "radar-train-wrapper",
        html: `<div class="radar-train-pill" style="background:${st.color}">
                 <span class="train-dot"></span>
                 <span>${train.number}</span>
               </div>`,
        iconSize: [86, 26],
        iconAnchor: [43, 13],
      });

      const marker = L.marker([pos.lat, pos.lng], { icon }).addTo(map);
      marker.on("click", () => {
        setSelectedId(train.id);
      });
      markersRef.current[train.id] = marker;
    });

    let lastTime = performance.now();
    let frameId;
    let uiTick = 0;

    const animate = (now) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      trainsRef.current.forEach((train) => {
        const corridor = corridorMap[train.lineId];
        if (!corridor) return;

        const totalDelay = train.baseDelayMin + train.extraDelay;
        // Delayed trains visibly crawl slower on the overhead map
        const delayPenalty = totalDelay > 18 ? 0.45 : totalDelay > 6 ? 0.75 : 1.0;

        if (!pausedRef.current) {
          train.progress += train.direction * train.speed * speedRef.current * delayPenalty * dt;
          if (train.progress >= 1) {
            train.progress = 1;
            train.direction = -1;
          } else if (train.progress <= 0) {
            train.progress = 0;
            train.direction = 1;
          }
        }

        const pos = interpolateAlongStations(corridor.stations, train.progress);
        const marker = markersRef.current[train.id];
        if (marker) {
          marker.setLatLng([pos.lat, pos.lng]);
          const isSelected = train.id === selectedIdRef.current;
          const st = getStatusMeta(totalDelay);
          const el = marker.getElement();
          if (el) {
            const pill = el.querySelector(".radar-train-pill");
            if (pill) {
              pill.style.background = st.color;
              pill.classList.toggle("selected", isSelected);
            }
          }
        }
      });

      uiTick += dt;
      if (uiTick > 0.25) {
        uiTick = 0;
        const active = trainsRef.current.find((t) => t.id === selectedIdRef.current);
        if (active) {
          const corridor = corridorMap[active.lineId];
          const pos = interpolateAlongStations(corridor.stations, active.progress);
          const nextSt = active.direction === 1 ? pos.nextStation : pos.prevStation;
          const prevSt = active.direction === 1 ? pos.prevStation : pos.nextStation;
          setHudSnapshot({
            ...active,
            corridorName: corridor.name,
            totalDelay: active.baseDelayMin + active.extraDelay,
            prevStation: prevSt,
            nextStation: nextSt,
            pct: Math.round(active.progress * 100),
          });
        }
      }

      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      map.remove();
    };
  }, [corridors, corridorMap, center, zoom]);

  const adjustDelay = (delta) => {
    const target = trainsRef.current.find((t) => t.id === selectedId);
    if (!target) return;
    target.extraDelay = Math.max(0, target.extraDelay + delta);
    const corridor = corridorMap[target.lineId];
    const pos = interpolateAlongStations(corridor.stations, target.progress);
    setHudSnapshot({
      ...target,
      corridorName: corridor.name,
      totalDelay: target.baseDelayMin + target.extraDelay,
      prevStation: target.direction === 1 ? pos.prevStation : pos.nextStation,
      nextStation: target.direction === 1 ? pos.nextStation : pos.prevStation,
      pct: Math.round(target.progress * 100),
    });
  };

  const focusTrain = (train) => {
    setSelectedId(train.id);
    const liveTrain = trainsRef.current.find((t) => t.id === train.id);
    const corridor = corridorMap[train.lineId];
    if (liveTrain && corridor && mapRef.current) {
      const pos = interpolateAlongStations(corridor.stations, liveTrain.progress);
      mapRef.current.flyTo([pos.lat, pos.lng], Math.max(zoom, mode === "mumbai" ? 12 : 6), {
        duration: 0.7,
      });
    }
  };

  const visibleTrains = initialTrains.filter(
    (t) => activeLineFilter === "ALL" || t.lineId === activeLineFilter
  );

  const hudStatus = hudSnapshot ? getStatusMeta(hudSnapshot.totalDelay) : null;

  return (
    <div className="radar-page">
      <div className="radar-header">
        <div>
          <span className="kicker">
            {mode === "mumbai" ? "MUMBAI SUBURBAN OVERHEAD RADAR" : "ALL-INDIA TRUNK CORRIDOR RADAR"}
          </span>
          <h2>{title}</h2>
          <p className="section-sub">{subtitle}</p>
        </div>

        <div className="radar-controls">
          <button
            type="button"
            className="ctrl-btn"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "▶ Resume Radar" : "⏸ Pause Radar"}
          </button>
          {[1, 2, 5].map((spd) => (
            <button
              key={spd}
              type="button"
              className={`ctrl-btn ${speedMult === spd ? "active" : ""}`}
              onClick={() => setSpeedMult(spd)}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>

      <div className="radar-honesty-bar">
        <span className="sim-dot" />
        <strong>Interactive Schedule Simulation:</strong> Click any moving train on the map to inspect its status, slow it down with a signal hold-up, or check AI delay predictions. (Not a live GPS feed.)
      </div>

      {/* Corridor Filter Pills */}
      <div className="chip-tray" style={{ marginBottom: "1rem" }}>
        <button
          type="button"
          className={`train-pill ${activeLineFilter === "ALL" ? "active" : ""}`}
          onClick={() => setActiveLineFilter("ALL")}
        >
          All Corridors
        </button>
        {corridors.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`train-pill ${activeLineFilter === c.id ? "active" : ""}`}
            onClick={() => setActiveLineFilter(c.id)}
          >
            <span className="legend-swatch" style={{ background: c.color }} />
            {c.name}
          </button>
        ))}
      </div>

      <div className="radar-layout">
        {/* Live Interactive Overhead Map */}
        <div className="map-shell">
          <div ref={mapContainerRef} className="leaflet-canvas" />
        </div>

        {/* Game-Style Train Inspector HUD */}
        <aside className="hud-panel">
          <div className="hud-top">
            <span className="kicker">ACTIVE TRAIN INSPECTOR</span>
            <h3>Select a Moving Train</h3>
          </div>

          <div className="hud-train-list">
            {visibleTrains.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`hud-train-btn ${selectedId === t.id ? "selected" : ""}`}
                onClick={() => focusTrain(t)}
              >
                <div>
                  <strong>{t.name}</strong>
                  <span>{t.number} · {t.type}</span>
                </div>
                <span className="hud-arrow">→</span>
              </button>
            ))}
          </div>

          {hudSnapshot && hudStatus && (
            <div className={`hud-card ${hudStatus.cls}`}>
              <div className="hud-card-head">
                <div>
                  <span className="hud-code">{hudSnapshot.number}</span>
                  <h4>{hudSnapshot.name}</h4>
                  <p className="hud-line">{hudSnapshot.corridorName}</p>
                </div>
                <span className={`verdict-pill ${hudStatus.cls}`}>{hudStatus.label}</span>
              </div>

              <div className="hud-metrics">
                <div>
                  <span>Current Segment</span>
                  <strong>
                    {hudSnapshot.prevStation?.name} → {hudSnapshot.nextStation?.name}
                  </strong>
                </div>
                <div>
                  <span>Simulated Delay</span>
                  <strong>+{hudSnapshot.totalDelay} mins</strong>
                </div>
                <div>
                  <span>Corridor Load</span>
                  <strong>{hudSnapshot.crowd}</strong>
                </div>
              </div>

              <div className="hud-progress-wrap">
                <div className="hud-progress-label">
                  <span>Corridor Position</span>
                  <span>{hudSnapshot.pct}%</span>
                </div>
                <div className="track-bg">
                  <div className="track-fill" style={{ width: `${hudSnapshot.pct}%` }} />
                </div>
              </div>

              {/* Game-style Interactive Disruption Buttons */}
              <div className="game-actions">
                <button
                  type="button"
                  className="game-btn warn"
                  onClick={() => adjustDelay(15)}
                >
                  ⚡ Inject +15m Signal Hold-up
                </button>
                {hudSnapshot.extraDelay > 0 && (
                  <button
                    type="button"
                    className="game-btn clear"
                    onClick={() => adjustDelay(-hudSnapshot.extraDelay)}
                  >
                    ✓ Clear Signal Hold-up
                  </button>
                )}
                {mode === "india" && onInspectInLab && (
                  <button
                    type="button"
                    className="game-btn ai-jump"
                    onClick={() => onInspectInLab(hudSnapshot.number)}
                  >
                    Open in Live AI Predictor →
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
