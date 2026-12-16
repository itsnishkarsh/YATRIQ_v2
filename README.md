<div align="center">

# 🚆 YATRIQ (यात्रीक्यू)

### Mumbai Suburban Intelligence & All-India Express Delay AI

**A city that moves at 80 km/h deserves one less sprint to the platform.**

[![Live App](https://img.shields.io/badge/Live%20App-railsetu--plum.vercel.app-6e1a22?style=for-the-badge&logo=vercel&logoColor=e2a21b)](https://railsetu-plum.vercel.app)
[![API Status](https://img.shields.io/badge/API-yatriq.onrender.com-171412?style=for-the-badge&logo=fastapi&logoColor=22c55e)](https://yatriq.onrender.com/health)
[![ML Engine](https://img.shields.io/badge/LightGBM%20v2-2.66m%20Median%20Error-0f766e?style=for-the-badge)](https://railsetu-plum.vercel.app)
[![Zero Fake GPS](https://img.shields.io/badge/Data%20Policy-Zero%20Fake%20Live%20Dots-e2a21b?style=for-the-badge&logoColor=171412)](https://railsetu-plum.vercel.app)

_Real 2026 Mumbai GTFS timetables • Cross-line 2-leg interchanges • Transparent Comfort Scores • LightGBM v2 express delay forecasts • Groq-powered AI Rail Buddy with live inline charts & voice input_

</div>

---

## 🎯 Why YATRIQ Exists

Every day, millions of commuters board Mumbai locals or wait for WR/CR express trains playing the same guessing game:

- _"Will the 09:12 Fast leave me hanging off the footboard at Dadar, or is leaving 20 minutes earlier actually breathable?"_
- _"How do I get from Borivali to Thane without checking three different apps?"_
- _"My express train hasn't even left yet — how late is it **actually** going to be at my stop?"_

Most student rail projects fake live train pins with `Math.random()`. **YATRIQ refuses to do that.**

> ### 🧭 The Zero-Fake-Data Manifesto
>
> 1. **No simulated live GPS dots.** If a train's live transponder isn't publicly open, we don't pretend it is.
> 2. **Real schedules & real history.** Every Mumbai local comes from a verified **2026 GTFS feed** stored in Neon PostgreSQL/PostGIS; every express forecast comes from **3.54 lakh real historical WR/CR runs**.
> 3. **Honest crowd modeling.** Mumbai local crowd scores openly combine directional rush-hour flows, junction interchange loads, scheduled headway density, and **live Mumbai rainfall** from Open-Meteo — never fake "coach weight sensors."

---

## 📊 YATRIQ by the Numbers

| Metric                          | Verified Value                                                | Source                                             |
| :------------------------------ | :------------------------------------------------------------ | :------------------------------------------------- |
| **Mumbai Suburban Lines**       | **9 lines** (WR, CR, Harbour, Trans-Harbour & branches)       | 2026 GTFS (`2026-12-04`)                           |
| **Mumbai Stations Mapped**      | **123 stations** (English + Marathi names + Lat/Lon)          | Neon PostgreSQL + PostGIS 3.6                      |
| **Daily Local Trips Indexed**   | **3,721 trips / day** across **53,554 stop times**            | `mumbai_trips` & `mumbai_stop_times`               |
| **Express Delay Training Data** | **3.54 lakh historical runs** (Western & Central Railways)    | Neon Trunk Delay DB                                |
| **Unseen Future Test Accuracy** | **2.66 min median error** across **88,711 future arrivals**   | LightGBM v2 (>69% better than historical averages) |
| **Live Weather Feed**           | Real-time temp, wind & rainfall penalty (10-min cache)        | Open-Meteo API                                     |
| **Cloud Infrastructure Cost**   | **₹0 / month** (Vercel + Render + Neon + Groq + cron-job.org) | Production live stack                              |

---

## ✨ What's Inside (Three Core Pillars)

### 1. 🗺️ Mumbai Suburban Planner, Comfort Engine & Live Map

- **Direct + Cross-Line 2-Leg Interchange Planner:** Search any two stations (e.g., _Kandivali → Virar_ for direct Fast/Slow locals, or _Borivali → Thane_ across Western ↔ Central). When no single train exists, the SQL interchange engine finds real 2-leg connections via **Dadar (including WR ↔ CR footbridge walks), Kurla, Wadala, Bandra, Thane, Vashi, Andheri, Ghatkopar, Panvel, or Borivali** with realistic transfer buffers.
- **Intuitive Comfort Score (`Higher = Better`):** Instead of confusing raw crowd numbers, every train and station shows **`Comfort XX/100 (YY% full)`** across four colour-coded tiers: **Comfortable**, **Brisk**, **Heavy Squeeze**, and **Peak Crush**.
- **24-Hour Interactive Crowd Curve & Smarter Timing:** Click any of the 123 stations on the Leaflet map to inspect departures, hover through the 05:00–23:00 rush curve, and get concrete shift-your-departure tips.
- **Live Mumbai Monsoon Radar:** Pulls live Mumbai precipitation from Open-Meteo and automatically adjusts dwell-time and crowding risk when rain hits the corridor.
- **Pinned Daily Commute Bar:** Pin your daily home ↔ work route (`localStorage`) to unlock a live ticking IST countdown (_"Next Fast local in 6 min · Comfort 68/100"_) right on the Overview screen.

### 2. 🤖 All-India Express Delay AI Lab (Zero Manual Input)

- **Zero-Input Auto-Forecast:** You shouldn't have to know how late a train was at the _previous_ station just to plan your trip tomorrow. Pick any WR/CR express train (like `12951 Mumbai Rajdhani`, `12961 Avantika Express`, `12809 Howrah Mail`, or `12009 Shatabdi`), pick your stop and travel day, and YATRIQ automatically pulls Neon historical pair medians to run **Normal Day vs. Busy Day** LightGBM v2 forecasts.
- **Full-Route Reliability Timeline:** A clickable stop-by-stop strip with colour-coded delay hotspots so you can spot _where_ delays build up and _where_ trains recover time.
- **"What-If" Delay Ripple Checker:** Simulate an early-route hold-up (+15m, +30m, +60m, +90m) and watch how much delay propagates or recovers downstream.
- **Optional Live Onboard Override:** Already sitting on a delayed train? Expand the onboard drawer to plug in the last passed station's delay for an updated arrival forecast.

### 3. 💬 YATRIQ Rail Buddy (Grounded Groq AI + Voice + Inline Graphs)

- **DB-First Grounding (Zero Hallucinated Timetables):** Before Groq (`openai/gpt-oss-20b`, auto-fallback to `openai/gpt-oss-120b`) writes a single word, FastAPI parses your route, queries Neon PostgreSQL and Open-Meteo, and feeds verified schedule facts directly into the prompt.
- **Fuzzy Mumbai Spelling & Direction Resolver:** Understands `Kandivali` ↔ `Kandivli`, `Borivali` ↔ `Borivli`, `CSMT`/`VT`, `CCG`, minor typos, and reversed phrasing like _"comfortable train to Virar from Kandivali"_.
- **Smart On-Demand Mini-Charts:** Renders interactive animated bar charts _inside_ the chat bubble — triggered **only** when comparing comfort windows, hourly station curves, or busiest hubs (saving tokens and keeping simple lookups crisp).
- **Click-to-Act App Control:** Replies attach 1-click buttons (`Open Borivali → Thane in Planner →`, `Inspect Dadar on Live Map →`, `Inspect 12951 in AI Lab →`) that jump directly to and preload that workspace.
- **Voice Input (`en-IN`) & Animated Mascot:** Speak your commute using the Web Speech API, watch the YATRIQ train mascot glide across an animated loading track while thinking, resize the chat freely on desktop, or use it as a native bottom-sheet drawer on mobile.

---

## 🏗️ System Architecture

```text
                      ┌─────────────────────────────────────────┐
                      │         React + Vite Frontend           │
                      │   Leaflet Map • 7-Video Hero • Voice    │
                      │    Hosted on Vercel (Mobile + PC)       │
                      └───────────────────┬─────────────────────┘
                                          │ HTTPS (VITE_API_URL)
                                          ▼
┌────────────────────┐        ┌─────────────────────────────────────────┐
│   cron-job.org     │ /ping  │      FastAPI Backend (Python 3.11)      │
│  (Every 14 mins)   ├───────►│         Hosted on Render (Free)         │
│ Zero-DB Keep-Alive │        └───┬────────────────┬───────────────┬────┘
└────────────────────┘            │                │               │
                        SQL / GTFS│     LightGBM v2│     Live HTTP │
                                  ▼                ▼               ▼
                      ┌───────────────────┐ ┌────────────┐ ┌──────────────────┐
                      │ Neon PostgreSQL   │ │ Local .pkl │ │ Groq AI API      │
                      │ + PostGIS 3.6     │ │ ML Model   │ │ + Open-Meteo     │
                      │ (Scales to Zero)  │ │ (2.66m MAE)│ │ Live Weather     │
                      └───────────────────┘ └────────────┘ └──────────────────┘
```

**Why `/ping` instead of `/health` for the keep-alive cron?**
Render's free web service spins down after 15 minutes of inactivity, while Neon's free PostgreSQL scales to zero after 5 minutes to conserve free compute hours. Pinging a zero-DB `/ping` route every 14 minutes keeps Render warm with zero cold starts while letting Neon sleep at ₹0 cost until a real commuter opens the app.

---

## 🛠️ Tech Stack

| Layer                | Technologies                                                                            |
| :------------------- | :-------------------------------------------------------------------------------------- |
| **Frontend**         | React, Vite, Leaflet (`OpenStreetMap`), Custom Responsive CSS, Web Speech API (`en-IN`) |
| **Backend**          | Python 3.11, FastAPI, Uvicorn, Pydantic v2, `psycopg` (v3), `httpx`                     |
| **Database**         | Neon Serverless PostgreSQL + PostGIS 3.6                                                |
| **Machine Learning** | LightGBM, NumPy, Pandas, Joblib                                                         |
| **AI & Live Feeds**  | Groq OpenAI-Compatible API (`openai/gpt-oss-20b`), Open-Meteo Live Weather API          |
| **Testing & DevOps** | Pytest (6 end-to-end API tests), Vercel, Render, `cron-job.org`                         |

---

## 🔌 Key API Endpoints

| Endpoint                                    | Method | Purpose                                                            |
| :------------------------------------------ | :----- | :----------------------------------------------------------------- |
| `/ping`                                     | `GET`  | Lightweight zero-DB keep-alive probe (`{"ok": true}`)              |
| `/health`                                   | `GET`  | Full DB, PostGIS version & LightGBM model readiness check          |
| `/api/mumbai/overview`                      | `GET`  | Network totals + daily trip counts across all 9 Mumbai lines       |
| `/api/mumbai/weather`                       | `GET`  | Cached live Mumbai temperature, wind, rainfall & rail impact       |
| `/api/mumbai/stations`                      | `GET`  | All 123 Mumbai stations with EN/Marathi names & coordinates        |
| `/api/mumbai/headways`                      | `GET`  | Peak/midday/all-day frequency & average wait times per station     |
| `/api/mumbai/stations/{stop_id}/departures` | `GET`  | Scheduled 2026 departures enriched with Comfort Scores             |
| `/api/mumbai/congestion/{stop_id}`          | `GET`  | 05:00–23:00 hourly crowd curve + Smarter Timing tip                |
| `/api/mumbai/plan`                          | `GET`  | Direct Fast/Slow locals **or** 2-leg cross-line interchange finder |
| `/api/trains/{train_number}/route`          | `GET`  | Ordered stop list for All-India WR/CR express trains               |
| `/api/predict`                              | `POST` | LightGBM v2 arrival delay prediction + historical pair median      |
| `/api/assistant/chat`                       | `POST` | Grounded Groq Rail Buddy with on-demand charts & UI actions        |

---

## 🚀 Run Locally in 3 Minutes

### Prerequisites

- Python **3.11+**
- Node.js **18+**
- A Neon PostgreSQL `DATABASE_URL` (populated with the YATRIQ schema) and a free Groq API key from [console.groq.com](https://console.groq.com)

### 1. Clone & Set Up Environment Variables

```bash
git clone [https://github.com/itsnishkarsh/YATRIQ_v2.git](https://github.com/itsnishkarsh/YATRIQ_v2.git)
cd YATRIQ_v2
```

Create a `.env` file in the project root:

```env
DATABASE_URL=postgresql://user:password@ep-your-neon-host.aws.neon.tech/neondb?sslmode=require
GROQ_API_KEY=gsk_your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-20b
```

### 2. Start the FastAPI Backend (Terminal 1)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn backend.app.main:app --port 8000
```

Verify at `http://127.0.0.1:8000/health` → should return `"database": "connected"` and `"model_loaded": true`.

### 3. Start the React + Vite Frontend (Terminal 2)

```powershell
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

### 4. Run the Automated Test Suite

```powershell
python -m pytest -v
```

Runs 6 end-to-end tests covering health/ML loading, trunk overview, station delay analytics, train search/predict/simulate flows, 2026 Mumbai GTFS endpoints, and edge-case error handling.

---

## 📱 Mobile-First Polish

- All hero and story videos use `playsInline`, `muted`, and `preload="metadata"` so mobile browsers never force fullscreen popups or stall on cellular data.
- **YATRIQ Rail Buddy** automatically transforms from a resizable floating desktop window into an `86dvh` native mobile bottom sheet with `16px` inputs (preventing iOS Safari auto-zoom).
- Custom maroon-and-gold SVG train favicon and mobile address-bar theming (`#6e1a22`).

---

## 🗺️ Future Roadmap

- [ ] Optional live WR/CR express running-status integration (free-tier rail status API) for automatic onboard delay seeding.
- [ ] Marathi & Hindi conversational voice toggle inside YATRIQ Rail Buddy.
- [ ] Multi-commute saved profiles (Home, College, Office) with one-tap swap.

---

<div align="center">

Built with ☕, Mumbai local survival instincts, and zero fake GPS dots by **Nishkarsh Jha**.

**[Try YATRIQ Live →](https://railsetu-plum.vercel.app)**

</div>
