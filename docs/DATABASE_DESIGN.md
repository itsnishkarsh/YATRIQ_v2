# YATRIQ — Database Design (PostgreSQL + PostGIS)

## 1. Design Principles

- **Scheduled vs. Actual Separation:** Scheduled timetables (`scheduled_stops`) and actual operational logs (`actual_observations`) are strictly separated.
- **Full Provenance:** Every ingested batch references `dataset_imports` to track source, version, and import date.
- **Geospatial Ready:** `stations` includes a PostGIS `GEOGRAPHY(POINT, 4326)` column (nullable until OSM coordinates are joined) for map rendering and corridor queries.
- **Two-Pillar Support:** `train_services.service_type` distinguishes `TRUNK` (IR long-distance) from `SUBURBAN` (Mumbai WR/CR EMUs).

## 2. Core Entities & Schema (SQL)

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Data Provenance
CREATE TABLE dataset_imports (
    id              SERIAL PRIMARY KEY,
    source_name     VARCHAR(100) NOT NULL,
    source_url      TEXT,
    dataset_version VARCHAR(50),
    license         VARCHAR(100),
    record_count    INTEGER DEFAULT 0,
    imported_at     TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Railway Infrastructure
CREATE TABLE stations (
    station_code    VARCHAR(10) PRIMARY KEY,
    station_name    VARCHAR(150) NOT NULL,
    zone_code       VARCHAR(10),
    location        GEOGRAPHY(POINT, 4326),
    is_mumbai_suburban BOOLEAN DEFAULT FALSE
);

CREATE TABLE network_edges (
    id              SERIAL PRIMARY KEY,
    from_station    VARCHAR(10) NOT NULL REFERENCES stations(station_code),
    to_station      VARCHAR(10) NOT NULL REFERENCES stations(station_code),
    distance_km     NUMERIC(8, 2),
    train_count     INTEGER DEFAULT 0,
    UNIQUE (from_station, to_station)
);

-- 3. Train Services & Schedules
CREATE TABLE train_services (
    train_number    VARCHAR(15) PRIMARY KEY,
    train_name      VARCHAR(150),
    service_type    VARCHAR(20) NOT NULL DEFAULT 'TRUNK', -- 'TRUNK' | 'SUBURBAN'
    zone_code       VARCHAR(10),
    import_id       INTEGER REFERENCES dataset_imports(id)
);

CREATE TABLE scheduled_stops (
    id              BIGSERIAL PRIMARY KEY,
    train_number    VARCHAR(15) NOT NULL REFERENCES train_services(train_number),
    station_code    VARCHAR(10) NOT NULL REFERENCES stations(station_code),
    stop_sequence   INTEGER NOT NULL,
    distance_km     NUMERIC(8, 2),
    sch_arrival     TIME,
    sch_departure   TIME,
    timetable_ver   VARCHAR(30) DEFAULT 'Sep2024',
    UNIQUE (train_number, stop_sequence, timetable_ver)
);

-- 4. Verified Actual Operational Observations
CREATE TABLE actual_observations (
    id              BIGSERIAL PRIMARY KEY,
    train_number    VARCHAR(15) NOT NULL REFERENCES train_services(train_number),
    service_date    DATE NOT NULL,
    station_code    VARCHAR(10) NOT NULL REFERENCES stations(station_code),
    sch_arrival     TIME,
    act_arrival     TIME,
    arr_delay_min   NUMERIC(6, 1),
    sch_departure   TIME,
    act_departure   TIME,
    dep_delay_min   NUMERIC(6, 1),
    import_id       INTEGER REFERENCES dataset_imports(id)
);

-- 5. ML Model Predictions & Evaluation
CREATE TABLE model_predictions (
    id              BIGSERIAL PRIMARY KEY,
    model_version   VARCHAR(50) NOT NULL,
    train_number    VARCHAR(15) NOT NULL REFERENCES train_services(train_number),
    station_code    VARCHAR(10) NOT NULL REFERENCES stations(station_code),
    service_date    DATE NOT NULL,
    predicted_delay_min NUMERIC(6, 1) NOT NULL,
    ci_lower_min    NUMERIC(6, 1),
    ci_upper_min    NUMERIC(6, 1),
    risk_tier       VARCHAR(20), -- 'ON_TIME' | 'MINOR' | 'MAJOR'
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for fast analytical & time-series queries
CREATE INDEX idx_obs_train_date ON actual_observations (train_number, service_date);
CREATE INDEX idx_obs_station_date ON actual_observations (station_code, service_date);
CREATE INDEX idx_stops_station ON scheduled_stops (station_code);
```
