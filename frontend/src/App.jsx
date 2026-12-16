import { useEffect, useRef, useState } from "react";
import "./App.css";
import MumbaiRealMap from "./components/MumbaiRealMap";

const API = "http://127.0.0.1:8000";

const HERO_CLIPS = [
  "/media/hero-1.mp4",
  "/media/hero-2.mp4",
  "/media/hero-3.mp4",
  "/media/hero-4.mp4",
];

const HERO_PHRASES = [
  "honest rail clarity.",
  "catching the 8:14, not the 8:22.",
  "your cutting chai buffer, calculated.",
  "zero fake live dots.",
  "one less sprint at Dadar.",
];

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function getFriendlyRisk(tier) {
  if (tier === "ON_TIME") {
    return {
      label: "Smooth Arrival",
      note: "Running close to schedule — standard buffer is enough.",
      cls: "smooth",
    };
  }
  if (tier === "MINOR_DELAY") {
    return {
      label: "Moderate Hold-up",
      note: "Expect a short wait at the platform; keep a 10–15 minute buffer.",
      cls: "slight",
    };
  }
  return {
    label: "Heavy Delay",
    note: "Significant delay expected. Adjust your connecting travel accordingly.",
    cls: "heavy",
  };
}

export default function App() {
  const [activeView, setActiveView] = useState("story"); // 'story' | 'mumbai' | 'india'
  const [overview, setOverview] = useState(null);
  const [mumbaiOverview, setMumbaiOverview] = useState(null);
  const [stations, setStations] = useState([]);
  const [zone, setZone] = useState("WR");
  const [modelInfo, setModelInfo] = useState(null);
  const [apiOnline, setApiOnline] = useState(true);

  const [largeText, setLargeText] = useState(false);
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const [failedMedia, setFailedMedia] = useState({});
  const [showTechMetrics, setShowTechMetrics] = useState(false);

  // Typewriter animation state
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [typedText, setTypedText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const heroVideoRefs = useRef([]);

  // All-India Trunk AI Lab states
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [selectedTrain, setSelectedTrain] = useState(null);
  const [routeStops, setRouteStops] = useState([]);
  const [predStation, setPredStation] = useState("");
  const [prevDelay, setPrevDelay] = useState(10);
  const [dayOfWeek, setDayOfWeek] = useState(0);
  const [prediction, setPrediction] = useState(null);
  const [simStation, setSimStation] = useState("");
  const [simDelay, setSimDelay] = useState(20);
  const [simResult, setSimResult] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/overview`)
      .then((r) => r.json())
      .then((d) => {
        setOverview(d);
        setApiOnline(true);
      })
      .catch(() => setApiOnline(false));

    fetch(`${API}/api/mumbai/overview`)
      .then((r) => r.json())
      .then(setMumbaiOverview)
      .catch(() => {});

    fetch(`${API}/api/model/info`)
      .then((r) => r.json())
      .then(setModelInfo)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const url =
      zone === "ALL"
        ? `${API}/api/analytics/stations?limit=10`
        : `${API}/api/analytics/stations?zone=${zone}&limit=10`;
    fetch(url)
      .then((r) => r.json())
      .then((d) => setStations(d.stations || []))
      .catch(() => {});
  }, [zone]);

  // Smooth typewriter loop for Hero headline
  useEffect(() => {
    if (activeView !== "story") return;
    const currentPhrase = HERO_PHRASES[phraseIdx];

    if (!isDeleting && typedText === currentPhrase) {
      const holdTimer = setTimeout(() => setIsDeleting(true), 2100);
      return () => clearTimeout(holdTimer);
    }

    if (isDeleting && typedText === "") {
      const nextTimer = setTimeout(() => {
        setIsDeleting(false);
        setPhraseIdx((prev) => (prev + 1) % HERO_PHRASES.length);
      }, 320);
      return () => clearTimeout(nextTimer);
    }

    const speed = isDeleting ? 34 : 62;
    const stepTimer = setTimeout(() => {
      const nextLen = isDeleting ? typedText.length - 1 : typedText.length + 1;
      setTypedText(currentPhrase.slice(0, nextLen));
    }, speed);

    return () => clearTimeout(stepTimer);
  }, [typedText, isDeleting, phraseIdx, activeView]);

  // Enforce silent, continuous autoplay on all background videos
  useEffect(() => {
    if (activeView !== "story") return;
    const allVideos = document.querySelectorAll("video[data-bg-video='true']");
    allVideos.forEach((vid) => {
      vid.muted = true;
      vid.defaultMuted = true;
      vid.volume = 0;
      const isHero = vid.dataset.heroIdx !== undefined;
      if (!isHero || Number(vid.dataset.heroIdx) === activeHeroIdx) {
        vid.play().catch(() => {});
      }
    });
  }, [activeHeroIdx, activeView]);

  const markMediaFailed = (src) => {
    setFailedMedia((prev) => ({ ...prev, [src]: true }));
  };

  const handleHeroEnded = (idx) => {
    let nextIdx = (idx + 1) % HERO_CLIPS.length;
    for (let step = 0; step < HERO_CLIPS.length; step++) {
      const candidate = (idx + 1 + step) % HERO_CLIPS.length;
      if (!failedMedia[HERO_CLIPS[candidate]]) {
        nextIdx = candidate;
        break;
      }
    }
    const targetVid = heroVideoRefs.current[nextIdx];
    if (targetVid) {
      targetVid.currentTime = 0;
      targetVid.muted = true;
      targetVid.volume = 0;
      targetVid.play().catch(() => {});
    }
    setActiveHeroIdx(nextIdx);
  };

  const allHeroFailed = HERO_CLIPS.every((src) => failedMedia[src]);

  const navigate = (view) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectTrain = async (train) => {
    setSelectedTrain(train);
    setPrediction(null);
    setSimResult(null);
    const res = await fetch(`${API}/api/trains/${train.train_number}/route`);
    const data = await res.json();
    const stops = data.stops || [];
    setRouteStops(stops);
    if (stops.length > 0) {
      setPredStation(stops[Math.min(2, stops.length - 1)].station_code);
      setSimStation(stops[0].station_code);
    }
  };

  const handleSearch = async (e, customQuery) => {
    if (e) e.preventDefault();
    const q = (customQuery ?? query).trim();
    if (q.length < 2) return;
    setQuery(q);
    setActiveView("india");
    try {
      const res = await fetch(`${API}/api/trains/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      const results = data.results || [];
      setSearchResults(results);
      if (results.length > 0) selectTrain(results[0]);
    } catch {
      setApiOnline(false);
    }
  };

  const runPrediction = async () => {
    if (!selectedTrain || !predStation) return;
    const res = await fetch(`${API}/api/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        train_number: selectedTrain.train_number,
        station_code: predStation,
        prev_station_delay: Number(prevDelay),
        day_of_week: Number(dayOfWeek),
      }),
    });
    setPrediction(await res.json());
  };

  const runSimulation = async () => {
    if (!selectedTrain || !simStation) return;
    const res = await fetch(`${API}/api/simulate/propagation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        train_number: selectedTrain.train_number,
        start_station_code: simStation,
        initial_delay_min: Number(simDelay),
        recovery_per_stop_min: 1.5,
      }),
    });
    setSimResult(await res.json());
  };

  const maxStationDelay = Math.max(
    ...stations.map((s) => Number(s.avg_delay_min) || 1),
    1
  );
  const friendlyRisk = prediction ? getFriendlyRisk(prediction.risk_tier) : null;

  return (
    <div className={`app-root ${largeText ? "large-text" : ""}`}>
      <div className="amber-hairline" aria-hidden="true" />

      <header className="topbar">
        <button
          type="button"
          className="brand-mark"
          onClick={() => navigate("story")}
        >
          <span className="brand-title">YATRIQ</span>
          <span className="brand-sub" lang="mr">
            यात्रीक्यू
          </span>
        </button>

        <nav className="view-switcher" aria-label="Main sections">
          <button
            type="button"
            className={activeView === "story" ? "active" : ""}
            onClick={() => navigate("story")}
          >
            Overview
          </button>
          <button
            type="button"
            className={activeView === "mumbai" ? "active" : ""}
            onClick={() => navigate("mumbai")}
          >
            Mumbai Suburban
          </button>
          <button
            type="button"
            className={activeView === "india" ? "active" : ""}
            onClick={() => navigate("india")}
          >
            All-India AI Lab
          </button>
        </nav>

        <div className="topbar-right">
          <button
            type="button"
            className="text-size-btn"
            onClick={() => setLargeText((v) => !v)}
          >
            {largeText ? "A−" : "A+"}
          </button>
          <span className={`conn-badge ${apiOnline ? "ok" : "down"}`}>
            <i />
            {apiOnline ? "Live DB" : "Offline"}
          </span>
        </div>
      </header>

      <main key={activeView} className="view-fade">
        {/* VIEW 1: SCROLLABLE CINEMATIC OVERVIEW (7-VIDEO LAYOUT) */}
        {activeView === "story" && (
          <>
            <section className="cinematic-hero">
              {HERO_CLIPS.map((src, idx) =>
                !failedMedia[src] ? (
                  <video
                    key={src}
                    ref={(el) => {
                      heroVideoRefs.current[idx] = el;
                    }}
                    data-bg-video="true"
                    data-hero-idx={idx}
                    className={`hero-bg-video ${activeHeroIdx === idx ? "is-active" : ""}`}
                    src={src}
                    autoPlay={idx === 0}
                    muted
                    playsInline
                    preload={idx < 2 ? "auto" : "metadata"}
                    onEnded={() => handleHeroEnded(idx)}
                    onError={() => {
                      markMediaFailed(src);
                      if (idx === activeHeroIdx) {
                        setActiveHeroIdx((idx + 1) % HERO_CLIPS.length);
                      }
                    }}
                  />
                ) : null
              )}
              <div className="hero-vignette" aria-hidden="true" />

              <div className="hero-container">
                <div className="hero-meta-row">
                  <span className="hero-eyebrow">
                    MUMBAI SUBURBAN &amp; INDIAN RAILWAYS INTELLIGENCE
                  </span>
                  {!allHeroFailed && (
                    <div className="clip-dots" aria-label="Hero reel selector">
                      {HERO_CLIPS.map((src, idx) =>
                        !failedMedia[src] ? (
                          <button
                            key={src}
                            type="button"
                            className={`clip-dot ${activeHeroIdx === idx ? "active" : ""}`}
                            onClick={() => {
                              const v = heroVideoRefs.current[idx];
                              if (v) {
                                v.currentTime = 0;
                                v.muted = true;
                                v.volume = 0;
                                v.play().catch(() => {});
                              }
                              setActiveHeroIdx(idx);
                            }}
                            aria-label={`Play hero reel ${idx + 1}`}
                          />
                        ) : null
                      )}
                    </div>
                  )}
                </div>

                <h1 className="hero-headline">
                  A city that moves at 80 km/h deserves{" "}
                  <span className="typewriter-slot">
                    {typedText}
                    <span className="type-caret" aria-hidden="true">|</span>
                  </span>
                </h1>

                <p className="hero-paragraph">
                  Every day, millions cross Mumbai&apos;s corridors and India&apos;s
                  express lines guessing whether a train will hold up their
                  evening. YATRIQ brings together verified 2026 Mumbai suburban
                  timetables and real machine learning — with zero fake live
                  dots.
                </p>

                <div className="hero-cta-row">
                  <button
                    type="button"
                    className="btn-primary-gold"
                    onClick={() => navigate("mumbai")}
                  >
                    Open Real Mumbai Map →
                  </button>
                  <button
                    type="button"
                    className="btn-outline-light"
                    onClick={() => navigate("india")}
                  >
                    Predict an Express Train Delay
                  </button>
                </div>

                <a href="#how-it-works" className="scroll-cue">
                  Scroll to explore how YATRIQ works ↓
                </a>
              </div>
            </section>

            {/* Real Database Scale Bar */}
            <section className="metric-band">
              <div className="container-narrow metric-grid">
                <div>
                  <strong>
                    {mumbaiOverview
                      ? mumbaiOverview.counts.total_daily_trips.toLocaleString()
                      : "3,721"}
                  </strong>
                  <span>2026 Mumbai Daily Locals</span>
                </div>
                <div>
                  <strong>
                    {mumbaiOverview
                      ? mumbaiOverview.counts.total_stations
                      : "123"}
                  </strong>
                  <span>Mumbai Stations (EN + मराठी)</span>
                </div>
                <div>
                  <strong>
                    {overview
                      ? overview.counts.total_observations.toLocaleString()
                      : "4,42,882"}
                  </strong>
                  <span>Verified Trunk Delay Logs</span>
                </div>
                <div>
                  <strong>2.66 min</strong>
                  <span>Median AI Forecast Error</span>
                </div>
              </div>
            </section>

            {/* Graphical Scroll Story: How YATRIQ Works */}
            <section id="how-it-works" className="story-block">
              <div className="container-narrow">
                <span className="kicker">HOW YATRIQ WORKS</span>
                <h2 className="section-title">
                  Complex railway data, translated into three clear steps.
                </h2>
                <p className="muted-lead">
                  You don&apos;t need to read engineering spreadsheets to plan a
                  smarter commute. Here is what runs under the hood every time
                  you search a station or train.
                </p>

                <div className="diagram-flow">
                  <div className="diagram-node">
                    <span className="node-step">01</span>
                    <h3>Verified Schedules &amp; History</h3>
                    <p>
                      We ingest real 2026 Mumbai suburban GTFS schedules and
                      4.42 lakh real WR/CR arrival records into PostGIS — never
                      synthetic or invented numbers.
                    </p>
                    <div className="node-tag">PostgreSQL + PostGIS on Neon</div>
                  </div>

                  <div className="diagram-arrow" aria-hidden="true">→</div>

                  <div className="diagram-node highlight">
                    <span className="node-step">02</span>
                    <h3>Two Specialized Engines</h3>
                    <p>
                      Our <strong>Mumbai Engine</strong> measures real peak-hour
                      train density per station, while our{" "}
                      <strong>LightGBM v2 AI</strong> learns how delays grow or
                      recover between stops.
                    </p>
                    <div className="node-tag">FastAPI + LightGBM Residual AI</div>
                  </div>

                  <div className="diagram-arrow" aria-hidden="true">→</div>

                  <div className="diagram-node">
                    <span className="node-step">03</span>
                    <h3>Plain-English Clarity</h3>
                    <p>
                      Instead of raw jargon, you see real trains per hour,
                      upcoming departures, honest arrival estimates, and
                      clearly-marked what-if simulations.
                    </p>
                    <div className="node-tag">Zero Fake Live GPS</div>
                  </div>
                </div>
              </div>
            </section>

            {/* Two Real Pillars Video Showcase */}
            <section className="story-block alt-surface">
              <div className="container-narrow">
                <span className="kicker">TWO DEDICATED WORKSPACES</span>
                <h2 className="section-title">
                  One platform. Separate truth for Mumbai locals and All-India
                  express trains.
                </h2>

                <div className="pillar-cards">
                  <article className="pillar-card">
                    <div className="pillar-media mumbai-photo">
                      {!failedMedia["/media/mumbai-pillar.mp4"] && (
                        <video
                          data-bg-video="true"
                          className="pillar-bg-video"
                          src="/media/mumbai-pillar.mp4"
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          onError={() => markMediaFailed("/media/mumbai-pillar.mp4")}
                        />
                      )}
                      <div className="pillar-scrim" aria-hidden="true" />
                      <div className="pillar-media-text">
                        <span className="pillar-badge">PILLAR 01 · 2026 SCHEDULE DATA</span>
                        <h3>Mumbai Suburban Corridor</h3>
                      </div>
                    </div>
                    <div className="pillar-body">
                      <p>
                        Explore all 9 Mumbai suburban lines — Western, Central,
                        Harbour, Trans-Harbour, and Uran. Compare Morning Rush
                        vs. Evening Rush pressure across 123 stations with
                        Marathi names and real departure boards.
                      </p>
                      <ul>
                        <li>Real trains-per-hour map on OpenStreetMap</li>
                        <li>Average waiting gap (headway) per station</li>
                        <li>Hour-by-hour 2026 scheduled departure board</li>
                      </ul>
                      <button
                        type="button"
                        className="btn-dark-solid"
                        onClick={() => navigate("mumbai")}
                      >
                        Explore Mumbai Map →
                      </button>
                    </div>
                  </article>

                  <article className="pillar-card">
                    <div className="pillar-media india-photo">
                      {!failedMedia["/media/indian-pillar.mp4"] && (
                        <video
                          data-bg-video="true"
                          className="pillar-bg-video"
                          src="/media/indian-pillar.mp4"
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          onError={() => markMediaFailed("/media/indian-pillar.mp4")}
                        />
                      )}
                      <div className="pillar-scrim" aria-hidden="true" />
                      <div className="pillar-media-text">
                        <span className="pillar-badge">PILLAR 02 · TRAINED LIGHTGBM V2</span>
                        <h3>All-India Trunk Delay AI</h3>
                      </div>
                    </div>
                    <div className="pillar-body">
                      <p>
                        Long-distance trains connecting Mumbai to Delhi,
                        Ahmedabad, Howrah, and Bengaluru face cascading delays.
                        Search any WR/CR train to run a real ML arrival
                        prediction or test a what-if hold-up scenario.
                      </p>
                      <ul>
                        <li>Trained on 3.54 lakh historical runs, tested on future dates</li>
                        <li>Ranks the busiest WR &amp; CR delay bottlenecks</li>
                        <li>Opt-in what-if corridor propagation simulator</li>
                      </ul>
                      <button
                        type="button"
                        className="btn-maroon-solid"
                        onClick={() => navigate("india")}
                      >
                        Open All-India AI Lab →
                      </button>
                    </div>
                  </article>
                </div>
              </div>
            </section>

            {/* Accuracy & Integrity Proof with Ambient Video Backdrop */}
            <section className="story-block ambient-section">
              {!failedMedia["/media/story-ambient.mp4"] && (
                <video
                  data-bg-video="true"
                  className="ambient-bg-video"
                  src="/media/story-ambient.mp4"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onError={() => markMediaFailed("/media/story-ambient.mp4")}
                />
              )}
              <div className="ambient-scrim" aria-hidden="true" />

              <div className="container-narrow accuracy-layout ambient-content">
                <div className="ambient-copy">
                  <span className="kicker light-kicker">PROVEN ON UNSEEN FUTURE DATES</span>
                  <h2 className="section-title">
                    Why our AI beats simple guesswork — shown visually.
                  </h2>
                  <p className="ambient-lead">
                    Lower bars mean smaller prediction errors. When tested on
                    future dates the model had never seen before, YATRIQ cut
                    average error by <strong>15%</strong> compared to assuming
                    previous delays simply carry over unchanged.
                  </p>
                  <div className="integrity-box dark-glass">
                    <strong>Our Strict No-Fake Rule:</strong> Public real-time
                    GPS for Mumbai locals is not openly licensed. Rather than
                    faking live moving trains, YATRIQ uses verified 2026
                    schedules for Mumbai and real historical observations for
                    AI forecasting.
                  </div>
                </div>

                <div className="visual-bars-card">
                  <h4>Average Prediction Error (Lower is Better)</h4>

                  <div className="compare-row">
                    <div className="compare-meta">
                      <span>Simple Historical Average</span>
                      <strong>27.68 min</strong>
                    </div>
                    <div className="compare-track">
                      <div className="compare-fill muted-bar" style={{ width: "100%" }} />
                    </div>
                  </div>

                  <div className="compare-row">
                    <div className="compare-meta">
                      <span>Assume Previous Delay Repeats</span>
                      <strong>9.86 min</strong>
                    </div>
                    <div className="compare-track">
                      <div className="compare-fill mid-bar" style={{ width: "36%" }} />
                    </div>
                  </div>

                  <div className="compare-row">
                    <div className="compare-meta">
                      <span><strong>YATRIQ AI (LightGBM v2)</strong></span>
                      <strong className="accent-text">8.38 min avg · 2.66 min typical</strong>
                    </div>
                    <div className="compare-track">
                      <div className="compare-fill best-bar" style={{ width: "30%" }} />
                    </div>
                  </div>

                  <p className="muted-note" style={{ marginTop: "1rem" }}>
                    Evaluated on 88,711 unseen chronological test arrivals on
                    Western &amp; Central Railway trunk routes.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {/* VIEW 2: REAL 2026 MUMBAI SUBURBAN MAP */}
        {activeView === "mumbai" && (
          <section className="container-wide">
            <MumbaiRealMap />
          </section>
        )}

        {/* VIEW 3: ALL-INDIA TRUNK DELAY AI LAB */}
        {activeView === "india" && (
          <section className="container-wide workspace-wrap">
            <div className="workspace-head">
              <div>
                <span className="kicker">PILLAR 02 · LIVE LIGHTGBM V2 &amp; NEON POSTGRESQL</span>
                <h2>All-India Trunk Delay Predictor &amp; Bottleneck Analytics</h2>
                <p className="muted-lead">
                  Search any Western or Central corridor train to predict
                  arrival delay with our trained ML model or run an explicit
                  what-if disruption check.
                </p>
              </div>
            </div>

            <form onSubmit={handleSearch} className="search-row">
              <input
                type="text"
                placeholder="Search train number or name (e.g. 12951, 12961, 12809, Rajdhani)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button type="submit" className="btn-maroon-solid">
                Search Train
              </button>
            </form>

            <div className="pill-group" style={{ marginTop: "0.75rem" }}>
              <span className="muted-note" style={{ alignSelf: "center" }}>Quick picks:</span>
              {["12951", "12961", "12809", "12009"].map((code) => (
                <button
                  key={code}
                  type="button"
                  className="filter-pill"
                  onClick={() => handleSearch(null, code)}
                >
                  Train {code}
                </button>
              ))}
            </div>

            {searchResults.length > 0 && (
              <div className="pill-group" style={{ marginTop: "1rem" }}>
                {searchResults.map((t) => (
                  <button
                    key={t.train_number}
                    type="button"
                    className={`filter-pill ${
                      selectedTrain?.train_number === t.train_number ? "active" : ""
                    }`}
                    onClick={() => selectTrain(t)}
                  >
                    <strong>{t.train_number}</strong> · {t.train_name}
                  </button>
                ))}
              </div>
            )}

            {selectedTrain && routeStops.length > 0 ? (
              <div className="lab-two-col">
                <div className="surface-panel">
                  <span className="kicker">ML DELAY FORECAST</span>
                  <h3>{selectedTrain.train_number} — {selectedTrain.train_name}</h3>

                  <div className="form-field">
                    <label htmlFor="pred-stop">Target Station</label>
                    <select
                      id="pred-stop"
                      className="clean-select"
                      value={predStation}
                      onChange={(e) => setPredStation(e.target.value)}
                    >
                      {routeStops.map((s) => (
                        <option key={s.station_code} value={s.station_code}>
                          Stop {s.stop_sequence}: {s.station_name} ({s.station_code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="prev-del">Delay at previous station (minutes)</label>
                    <div className="pill-group" style={{ marginBottom: "0.4rem" }}>
                      {[0, 10, 25, 45].map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`filter-pill ${Number(prevDelay) === m ? "active" : ""}`}
                          onClick={() => setPrevDelay(m)}
                        >
                          {m === 0 ? "On time" : `+${m} min`}
                        </button>
                      ))}
                    </div>
                    <input
                      id="prev-del"
                      type="number"
                      className="clean-input"
                      value={prevDelay}
                      onChange={(e) => setPrevDelay(e.target.value)}
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="dow">Day of Travel</label>
                    <select
                      id="dow"
                      className="clean-select"
                      value={dayOfWeek}
                      onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    >
                      {DAYS.map((d, idx) => (
                        <option key={d} value={idx}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn-maroon-solid full-w"
                    onClick={runPrediction}
                  >
                    Run LightGBM v2 Prediction
                  </button>

                  {prediction && friendlyRisk && (
                    <div className={`outcome-box ${friendlyRisk.cls}`}>
                      <div className="outcome-top">
                        <div>
                          <span className="kicker">PREDICTED ARRIVAL DELAY</span>
                          <div className="outcome-big">
                            {prediction.predicted_delay_min} min
                          </div>
                        </div>
                        <span className={`risk-tag ${friendlyRisk.cls}`}>
                          {friendlyRisk.label}
                        </span>
                      </div>
                      <p>{friendlyRisk.note}</p>
                      <small className="muted-note">
                        Segment change: {prediction.predicted_segment_delta_min}m ·
                        Historical median at this stop: {prediction.historical_pair_median_min}m
                      </small>
                    </div>
                  )}
                </div>

                <div className="surface-panel">
                  <span className="kicker">EXPLICIT WHAT-IF TOOL (SIMULATION)</span>
                  <h3>Downstream Delay Propagation Check</h3>
                  <p className="muted-note">
                    Test how a hypothetical delay at one stop tapers down across
                    upcoming stations. Always marked clearly as a planning
                    simulation.
                  </p>

                  <div className="form-field">
                    <label htmlFor="sim-stop">Disruption Starting Station</label>
                    <select
                      id="sim-stop"
                      className="clean-select"
                      value={simStation}
                      onChange={(e) => setSimStation(e.target.value)}
                    >
                      {routeStops.map((s) => (
                        <option key={s.station_code} value={s.station_code}>
                          Stop {s.stop_sequence}: {s.station_name} ({s.station_code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="sim-min">Initial Delay (minutes)</label>
                    <input
                      id="sim-min"
                      type="number"
                      className="clean-input"
                      value={simDelay}
                      onChange={(e) => setSimDelay(e.target.value)}
                    />
                  </div>

                  <button
                    type="button"
                    className="btn-dark-solid full-w"
                    onClick={runSimulation}
                  >
                    Simulate Downstream Impact
                  </button>

                  {simResult && (
                    <div className="outcome-box">
                      <div className="sim-label">HYPOTHETICAL SIMULATION · NOT LIVE DATA</div>
                      <div className="departure-list">
                        {simResult.downstream_impact.slice(0, 8).map((s) => (
                          <div key={s.station_code} className="dep-row">
                            <div className="dep-info">
                              <strong>{s.station_name}</strong>
                              <span>{s.station_code}</span>
                            </div>
                            <span className="dep-time">+{s.simulated_delay_min}m</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="empty-box">
                Select or search a train above to run live LightGBM v2 delay
                predictions against your Neon database.
              </div>
            )}

            <div className="lab-two-col" style={{ marginTop: "1.5rem" }}>
              <div className="surface-panel">
                <div className="panel-head-row">
                  <div>
                    <span className="kicker">VERIFIED HISTORICAL LOGS</span>
                    <h3>Highest Delay Trunk Stations</h3>
                  </div>
                  <select
                    className="clean-select"
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                  >
                    <option value="WR">Western (WR)</option>
                    <option value="CR">Central (CR)</option>
                    <option value="ALL">All Zones</option>
                  </select>
                </div>

                <div className="bar-stack">
                  {stations.map((s) => {
                    const pct = Math.min(
                      100,
                      Math.round((Number(s.avg_delay_min) / maxStationDelay) * 100)
                    );
                    return (
                      <div key={s.station_code}>
                        <div className="compare-meta">
                          <span><strong>{s.station_name}</strong> ({s.station_code})</span>
                          <span>{s.avg_delay_min}m avg · {s.median_delay_min}m med</span>
                        </div>
                        <div className="compare-track">
                          <div className="compare-fill best-bar" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="surface-panel">
                <span className="kicker">MODEL EVALUATION</span>
                <h3>Chronological Benchmark Details</h3>
                <p className="muted-note">
                  Strictly split by date so future unseen runs evaluate real
                  generalization without data leakage.
                </p>
                <button
                  type="button"
                  className="filter-pill"
                  onClick={() => setShowTechMetrics((v) => !v)}
                >
                  {showTechMetrics ? "Hide Full Metrics Table ▲" : "Show Full MAE / RMSE Table ▼"}
                </button>
                {showTechMetrics && modelInfo && (
                  <table className="clean-table">
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th>MAE</th>
                        <th>RMSE</th>
                        <th>Median AE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modelInfo.metrics?.map((m) => (
                        <tr
                          key={m.model}
                          className={m.model.includes("YATRIQ") ? "win-row" : ""}
                        >
                          <td>{m.model}</td>
                          <td>{m.mae_min}m</td>
                          <td>{m.rmse_min}m</td>
                          <td>{m.median_ae_min}m</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="container-wide footer-flex">
          <div>
            <strong>YATRIQ (यात्रीक्यू)</strong> — Independent Railway Intelligence Platform for Mumbai &amp; India.
          </div>
          <div className="muted-note">
            Not affiliated with Indian Railways, WR, CR, or CRIS. Zero synthetic live feeds.
          </div>
        </div>
      </footer>
    </div>
  );
}
