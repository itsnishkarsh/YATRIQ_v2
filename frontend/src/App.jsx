import { useEffect, useRef, useState } from "react";
import "./App.css";
import MumbaiRealMap from "./components/MumbaiRealMap";
import RailAssistant from "./components/RailAssistant";
import PinnedCommuteBar from "./components/PinnedCommuteBar";

import { API } from "./api";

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
  const [activeView, setActiveView] = useState("story");
  const [mumbaiIntent, setMumbaiIntent] = useState(null); // 'story' | 'mumbai' | 'india'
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
  const [autoForecast, setAutoForecast] = useState(null);
  const [routeProfile, setRouteProfile] = useState([]);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [useLiveOverride, setUseLiveOverride] = useState(false);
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

  const handleAssistantAction = (action) => {
    if (!action) return;
    if (action.type === "open_mumbai_plan" || action.type === "open_mumbai_station") {
      setMumbaiIntent({ ...action, ts: Date.now() });
      navigate("mumbai");
    } else if (action.type === "open_india_train" && action.train_number) {
      handleSearch(null, action.train_number);
    }
  };

  const navigate = (view) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const computeAutoForecast = async (trainObj, stopCode, dow, stopsList) => {
    if (!trainObj || !stopCode) return;
    setLoadingForecast(true);
    try {
      // 1. Probe target stop to fetch its real Neon historical pair median
      const probeRes = await fetch(`${API}/api/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          train_number: trainObj.train_number,
          station_code: stopCode,
          prev_station_delay: 0,
          day_of_week: Number(dow),
        }),
      });
      const probe = await probeRes.json();
      const histMed = Math.max(0, Number(probe.historical_pair_median_min || 0));

      // 2. Run Typical (seeded with historical median) & Busy-Day forecast automatically
      const [typRes, busyRes] = await Promise.all([
        fetch(`${API}/api/predict`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            train_number: trainObj.train_number,
            station_code: stopCode,
            prev_station_delay: histMed,
            day_of_week: Number(dow),
          }),
        }).then((r) => r.json()),
        fetch(`${API}/api/predict`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            train_number: trainObj.train_number,
            station_code: stopCode,
            prev_station_delay: Math.round(Math.max(15, histMed * 1.85)),
            day_of_week: Number(dow),
          }),
        }).then((r) => r.json()),
      ]);

      setAutoForecast({
        typical: typRes,
        busy: busyRes,
        histMedian: histMed,
      });
      setPrediction(typRes);

      // 3. Build Full-Route Reliability Strip across key stops
      if (stopsList && stopsList.length > 1) {
        const step = Math.max(1, Math.floor(stopsList.length / 8));
        const sampled = stopsList.filter((_, idx) => idx % step === 0 || idx === stopsList.length - 1).slice(0, 9);
        const strip = await Promise.all(
          sampled.map(async (st) => {
            const r = await fetch(`${API}/api/predict`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                train_number: trainObj.train_number,
                station_code: st.station_code,
                prev_station_delay: 0,
                day_of_week: Number(dow),
              }),
            }).then((x) => x.json());
            return {
              ...st,
              histMed: Number(r.historical_pair_median_min || 0),
              delta: Number(r.predicted_segment_delta_min || 0),
              risk: r.risk_tier,
            };
          })
        );
        setRouteProfile(strip);
      }
    } catch {
      setAutoForecast(null);
    } finally {
      setLoadingForecast(false);
    }
  };

  const selectTrain = async (train) => {
    setSelectedTrain(train);
    setPrediction(null);
    setAutoForecast(null);
    setRouteProfile([]);
    setSimResult(null);
    setUseLiveOverride(false);
    const res = await fetch(`${API}/api/trains/${train.train_number}/route`);
    const data = await res.json();
    const stops = data.stops || [];
    setRouteStops(stops);
    if (stops.length > 0) {
      const defaultStop = stops[Math.min(3, stops.length - 1)].station_code;
      setPredStation(defaultStop);
      setSimStation(stops[0].station_code);
      computeAutoForecast(train, defaultStop, dayOfWeek, stops);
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
                  <video preload="metadata" playsInline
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

            <PinnedCommuteBar onOpenRoute={(from, to, hour) => handleAssistantAction({ type: "open_mumbai_plan", from_stop: from, to_stop: to, hour })} />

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
            <MumbaiRealMap initialIntent={mumbaiIntent} />
          </section>
        )}

        {/* VIEW 3: ALL-INDIA TRUNK DELAY AI LAB */}
        {activeView === "india" && (
          <section className="container-wide workspace-wrap">
            <div className="workspace-head">
              <div>
                <span className="kicker">PILLAR 02 ? ALL-INDIA EXPRESS DELAY INTELLIGENCE</span>
                <h2>Will Your Express Train Be Late?</h2>
                <p className="muted-lead">
                  No confusing inputs needed. Just pick a Western or Central express train to see its
                  typical delay, where on the route delays usually happen, and how much buffer to keep.
                </p>
              </div>
            </div>

            {/* Plain-English 3-Step Guide */}
            <div className="lab-explainer-strip">
              <div className="explainer-pill">
                <span>1</span>
                <div>
                  <strong>Pick Your Train</strong>
                  <small>Search by train number or click a quick pick below.</small>
                </div>
              </div>
              <div className="explainer-pill">
                <span>2</span>
                <div>
                  <strong>Check Normal vs. Busy Day</strong>
                  <small>Our AI uses 3.54 lakh real past runs ? zero manual delay entry needed.</small>
                </div>
              </div>
              <div className="explainer-pill">
                <span>3</span>
                <div>
                  <strong>Test a &ldquo;What-If&rdquo; Hold-Up</strong>
                  <small>Optional right-side tool shows if a late train recovers time before your stop.</small>
                </div>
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
              <span className="muted-note" style={{ alignSelf: "center" }}>Popular trains:</span>
              {[
                { code: "12951", label: "12951 ? Mumbai Rajdhani" },
                { code: "12961", label: "12961 ? Avantika Express" },
                { code: "12809", label: "12809 ? Howrah Mail" },
                { code: "12009", label: "12009 ? Shatabdi Express" },
              ].map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className={`filter-pill ${selectedTrain?.train_number === item.code ? "active" : ""}`}
                  onClick={() => handleSearch(null, item.code)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {searchResults.length > 1 && (
              <div className="pill-group" style={{ marginTop: "0.75rem" }}>
                {searchResults.map((t) => (
                  <button
                    key={t.train_number}
                    type="button"
                    className={`filter-pill ${
                      selectedTrain?.train_number === t.train_number ? "active" : ""
                    }`}
                    onClick={() => selectTrain(t)}
                  >
                    <strong>{t.train_number}</strong> ? {t.train_name}
                  </button>
                ))}
              </div>
            )}

            {selectedTrain && routeStops.length > 0 ? (
              <div className="lab-two-col">
                {/* LEFT CARD: AUTOMATIC COMMUTER VERDICT */}
                <div className="surface-panel">
                  <span className="kicker">AUTOMATIC AI FORECAST ? NO MANUAL DELAY NEEDED</span>
                  <h3>{selectedTrain.train_number} ? {selectedTrain.train_name}</h3>

                  <div className="form-row-2">
                    <div className="form-field">
                      <label htmlFor="pred-stop">Station You Are Checking</label>
                      <select
                        id="pred-stop"
                        className="clean-select"
                        value={predStation}
                        onChange={(e) => {
                          setPredStation(e.target.value);
                          computeAutoForecast(selectedTrain, e.target.value, dayOfWeek, routeStops);
                        }}
                      >
                        {routeStops.map((s) => (
                          <option key={s.station_code} value={s.station_code}>
                            Stop {s.stop_sequence}: {s.station_name} ({s.station_code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="dow">Day of Travel</label>
                      <select
                        id="dow"
                        className="clean-select"
                        value={dayOfWeek}
                        onChange={(e) => {
                          const d = Number(e.target.value);
                          setDayOfWeek(d);
                          computeAutoForecast(selectedTrain, predStation, d, routeStops);
                        }}
                      >
                        {DAYS.map((d, idx) => (
                          <option key={d} value={idx}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {loadingForecast ? (
                    <div className="outcome-box">Calculating expected arrival window from Neon history...</div>
                  ) : autoForecast && friendlyRisk ? (
                    <div className={`outcome-box ${friendlyRisk.cls}`}>
                      <div className="outcome-top">
                        <span className="kicker" style={{ marginBottom: 0 }}>PLAIN-ENGLISH ARRIVAL VERDICT</span>
                        <span className={`risk-tag ${friendlyRisk.cls}`}>
                          {friendlyRisk.label}
                        </span>
                      </div>

                      <div className="verdict-cards-2">
                        <div className="verdict-tile">
                          <small>Normal Day</small>
                          <strong>+{autoForecast.typical.predicted_delay_min} min</strong>
                          <span>Most common arrival</span>
                        </div>
                        <div className="verdict-tile busy">
                          <small>Busy / Bad Day</small>
                          <strong>+{autoForecast.busy.predicted_delay_min} min</strong>
                          <span>Keep this much pickup buffer</span>
                        </div>
                      </div>

                      <p style={{ margin: "0.75rem 0 0.4rem" }}>
                        <strong>What to do:</strong> {friendlyRisk.note}
                      </p>
                      <small className="muted-note">
                        {Number(autoForecast.typical.predicted_segment_delta_min) < 0
                          ? `This train usually makes up about ${Math.abs(autoForecast.typical.predicted_segment_delta_min)} min on the stretch right before this station.`
                          : `This train usually loses about ${autoForecast.typical.predicted_segment_delta_min} min on the stretch right before this station.`}
                      </small>
                    </div>
                  ) : null}

                  {routeProfile.length > 0 && (
                    <div className="route-strip-wrap">
                      <span className="kicker">JOURNEY DELAY TIMELINE (CLICK ANY STOP TO INSPECT)</span>
                      <div className="route-timeline">
                        {routeProfile.map((st) => {
                          const dotColor =
                            st.histMed <= 5 ? "#147047" : st.histMed <= 15 ? "#d97706" : "#b91c1c";
                          return (
                            <button
                              key={st.station_code}
                              type="button"
                              className={`timeline-stop ${predStation === st.station_code ? "active" : ""}`}
                              onClick={() => {
                                setPredStation(st.station_code);
                                computeAutoForecast(selectedTrain, st.station_code, dayOfWeek, routeStops);
                              }}
                            >
                              <i style={{ background: dotColor }} />
                              <div>
                                <strong>{st.station_name}</strong>
                                <span>{st.station_code} ? Typical +{st.histMed}m</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: "1rem" }}>
                    <button
                      type="button"
                      className="filter-pill"
                      onClick={() => setUseLiveOverride((v) => !v)}
                    >
                      {useLiveOverride ? "Hide Live Onboard Override ?" : "Already on this train? Enter current delay ?"}
                    </button>

                    {useLiveOverride && (
                      <div className="override-box">
                        <div className="form-field">
                          <label htmlFor="prev-del">How late was it at the last station? (minutes)</label>
                          <input
                            id="prev-del"
                            type="number"
                            className="clean-input"
                            value={prevDelay}
                            onChange={(e) => setPrevDelay(e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn-maroon-solid full-w"
                          onClick={runPrediction}
                        >
                          Update Forecast With Live Delay
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* RIGHT CARD: SIMPLE WHAT-IF DELAY RIPPLE CHECKER */}
                <div className="surface-panel">
                  <span className="kicker">OPTIONAL &ldquo;WHAT-IF&rdquo; PLANNING TOOL</span>
                  <h3>&ldquo;What-If&rdquo; Delay Ripple Checker</h3>
                  <p className="muted-note" style={{ marginTop: 0 }}>
                    Curious what happens if this train gets stuck early in its journey? Pick a
                    starting delay below to see how much of it recovers stop-by-stop downstream.
                  </p>

                  <div className="form-field">
                    <label htmlFor="sim-stop">Where does the hold-up start?</label>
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
                    <label htmlFor="sim-min">Suppose it gets delayed by:</label>
                    <div className="pill-group" style={{ marginBottom: "0.5rem" }}>
                      {[15, 30, 60, 90].map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`filter-pill ${Number(simDelay) === m ? "active" : ""}`}
                          onClick={() => setSimDelay(m)}
                        >
                          +{m} min
                        </button>
                      ))}
                    </div>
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
                    See Downstream Ripple Effect
                  </button>

                  {simResult && (
                    <div className="outcome-box">
                      <div className="sim-label">WHAT-IF SIMULATION ? NOT LIVE TRACKING</div>
                      <div className="departure-list">
                        {simResult.downstream_impact.slice(0, 8).map((s) => {
                          const pct = Math.min(100, Math.round((s.simulated_delay_min / Math.max(1, Number(simDelay))) * 100));
                          return (
                            <div key={s.station_code} className="dep-row ripple-row">
                              <div className="dep-info">
                                <strong>{s.station_name} ({s.station_code})</strong>
                                <div className="compare-track" style={{ height: "7px", marginTop: "4px" }}>
                                  <div className="compare-fill best-bar" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                              <span className="dep-time">+{s.simulated_delay_min}m</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="empty-box">
                Click one of the popular trains above (like <strong>12951 ? Mumbai Rajdhani</strong>) or search any WR/CR train number to see its automatic delay forecast and route timeline.
              </div>
            )}

            <div className="lab-two-col" style={{ marginTop: "1.5rem" }}>
              <div className="surface-panel">
                <div className="panel-head-row">
                  <div>
                    <span className="kicker">HISTORICAL BOTTLENECKS (3.54 LAKH PAST RUNS)</span>
                    <h3>Slowest Express Junctions by Zone</h3>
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
                          <span>Avg +{s.avg_delay_min}m ? Typical +{s.median_delay_min}m</span>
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
                <span className="kicker">HOW ACCURATE IS OUR AI?</span>
                <h3>Tested on Unseen Future Dates</h3>
                <p className="muted-note">
                  On 88,711 future train arrivals the AI had never seen before, its typical error
                  was just <strong>2.66 minutes</strong> ? beating simple historical averages by over 69%.
                </p>
                <button
                  type="button"
                  className="filter-pill"
                  onClick={() => setShowTechMetrics((v) => !v)}
                >
                  {showTechMetrics ? "Hide Technical Benchmark Table ?" : "For Data Nerds: Show MAE / RMSE Table ?"}
                </button>
                {showTechMetrics && modelInfo && (
                  <table className="clean-table">
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th>Avg Error</th>
                        <th>RMSE</th>
                        <th>Typical Error</th>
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
      <RailAssistant onAction={handleAssistantAction} />
    </div>
  );
}
