# YATRIQ — Project Reevaluation & MVP Definition

## 1. Executive Verdict

YATRIQ’s long-term vision—building an AI-powered railway intelligence platform for India—is strong and differentiated. However, the original MVP concept (**supervised ML delay prediction for Mumbai suburban local trains**) is **not currently feasible** because no public, legally usable historical dataset of _actual_ Mumbai EMU arrival/departure timestamps exists.

Rather than fabricating training data or scraping consumer apps, YATRIQ pivots to a **Two-Pillar MVP**:

1. **Pillar 1 (Mumbai Suburban):** Graph-based Timetable, Headway & Disruption Simulation Engine using official WR/CR schedules and OpenStreetMap topology (100% verified data, non-ML).
2. **Pillar 2 (Indian Railways Trunk Routes):** Supervised ML Delay Analytics & Forecasting Engine trained on verified Indian Railways historical delay datasets, with a dedicated focus on WR/CR corridors connecting Mumbai hubs (CSMT, LTT, Dadar, Mumbai Central, Bandra Terminus).

---

## 2. Problem Analysis

| Problem Area                         | Primary Users          | Required Data                       | Publicly Available?             | ML Needed?       | MVP Fit             |
| :----------------------------------- | :--------------------- | :---------------------------------- | :------------------------------ | :--------------- | :------------------ |
| **A. Mumbai Local Delay Prediction** | Commuters, Operators   | Historical actual EMU timestamps    | **No**                          | Yes              | **Postpone**        |
| **B. Trunk-Route Delay Prediction**  | Passengers, Planners   | Historical IR actuals + schedules   | **Yes** (Hugging Face / RSTGCN) | Yes              | **Keep (Pillar 2)** |
| **C. Timetable & Headway Fragility** | Planners, Researchers  | Official WR/CR schedules + topology | **Yes**                         | No (Graph/Stats) | **Keep (Pillar 1)** |
| **D. Delay Propagation Simulation**  | Operators, Researchers | Schedules + track graph + rules     | **Yes** (for what-if scenarios) | Optional         | **Keep (Pillar 1)** |
| **E. Passenger Crowd Density**       | Commuters              | UTS/ticketing or turnstile counts   | **No**                          | Yes              | **Remove**          |

---

## 3. Existing Solution Analysis

- **m-Indicator & Yatri (Official WR/CR):** Excel at reactive commuter lookup (static timetables, platform info, crowdsourced/GPS live train locations). They do **not** provide headway compression analytics, timetable fragility scoring, or disruption propagation modeling.
- **NTES / Where is my Train / RailYatri:** Excel at live tracking and PNR alerts for long-distance trains. They do **not** expose open analytical dashboards, explainable ML delay-risk models, or corridor-level bottleneck comparisons.
- **Verified Gap:** No open, developer- or researcher-friendly platform combines **structural timetable analysis** for Mumbai suburban lines with **transparent, benchmarked ML delay intelligence** for connected Indian Railways corridors.

---

## 4. Technical Feasibility & Risks

- **Data Risk (High):** Official WR/CR timetables are published as unstructured PDFs/HTML tables and change periodically. _Mitigation:_ Versioned ingestion pipeline with strict schema validation.
- **ML Generalization Risk (Medium):** Public long-distance delay datasets may have missing dates, seasonal bias (monsoon vs. non-monsoon), or noisy timestamps. _Mitigation:_ Strict time-based train/val/test splits and benchmarking against a historical-median baseline.
- **Scope Creep Risk (High):** A 3-person team can easily stall if building microservices, live scraping, and deep learning simultaneously. _Mitigation:_ Unified FastAPI + React + PostgreSQL/PostGIS stack; no Kafka/Kubernetes.

---

## 5. Feature Scope Decisions

### Features to Keep (MVP)

1. **Interactive Railway Network Explorer:** PostGIS + Leaflet/MapLibre map of Mumbai Suburban (WR/CR) and connected trunk hubs.
2. **Mumbai Timetable & Headway Intelligence:** Peak-hour train frequency heatmaps, fast vs. slow corridor load, and zero-buffer station bottleneck scoring.
3. **Honest Disruption Simulator (Mumbai Suburban):** Discrete-event "What-If" simulator showing how a hypothetical delay at a junction cascades downstream (explicitly labeled _Simulation_).
4. **Verified ML Delay Analytics & Forecasting (Trunk Routes):** Historical delay distributions + LightGBM/XGBoost delay-risk predictions trained on real IR delay data, compared against a statistical baseline.
5. **Data Provenance & System Status Page:** Displays dataset sources, date ranges, last import timestamps, and model evaluation metrics.

### Features to Remove

- Fake live train positions or invented real-time ETAs.
- Passenger crowd-density claims (we measure _train/track density_, not passenger headcount).
- Unofficial scraping of m-Indicator, NTES, or private APIs.

### Features to Postpone (Post-MVP)

- Live Mumbai local ETA predictions (requires official CRIS/COA feed or opt-in crowdsourcing).
- Automated timetable optimization.
- Full Spatiotemporal GNN deployment (scheduled as Phase 5 stretch goal after tabular ML beats baseline).

---

## 6. MVP Definition of Done

The MVP is complete when a user can:

1. Explore Mumbai WR/CR lines and inspect real scheduled headway bottlenecks by station and time window.
2. Run a clearly labeled disruption simulation on a Mumbai suburban corridor and view downstream service impacts.
3. Query a supported Indian Railways trunk corridor/train, view verified historical delay analytics, and inspect a validated ML delay-risk prediction alongside its baseline comparison and confidence interval.
