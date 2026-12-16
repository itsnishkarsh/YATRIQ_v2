# YATRIQ — Data Source Audit & Integrity Policy

## 1. Source Comparison Matrix

| Source                                                                                | Publisher / Lead                | Coverage                                  | Actual vs. Scheduled             | Format               | Classification                                       | Verification Status & Notes                                                                                                                  |
| :------------------------------------------------------------------------------------ | :------------------------------ | :---------------------------------------- | :------------------------------- | :------------------- | :--------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| **WR Mumbai Suburban Timetable** (`wr.indianrailways.gov.in`)                         | Western Railway                 | Mumbai WR (Churchgate–Dahanu Rd)          | **Scheduled only**               | PDF / HTML           | **Verified usable (Schedules)**                      | Requires custom parser; zero actual delay data.                                                                                              |
| **CR Mumbai Suburban Timetable** (`cr.indianrailways.gov.in`)                         | Central Railway                 | Mumbai CR / Harbour / Trans-Harbour       | **Scheduled only**               | PDF / HTML           | **Verified usable (Schedules)**                      | Requires custom parser; zero actual delay data.                                                                                              |
| **Geofabrik OSM India** (`download.geofabrik.de`)                                     | OpenStreetMap                   | Pan-India / Mumbai                        | Static infrastructure            | `.osm.pbf` / GeoJSON | **Verified usable (Topology)**                       | ODbL license. Provides station coordinates, track geometry, and junctions for PostGIS.                                                       |
| **RSTGCN Repository** (`github.com/KoyenaChowdhury/RSTGCN`)                           | IIT KGP / IIIT BBSR Researchers | Indian Railways (17 zones, trunk network) | **Actual delays** + graph edges  | CSV                  | **Verified usable (ML / Research)**                  | Contains station-level delay data and `IRN_edges.csv`. Covers long-distance IR, not Mumbai local EMUs. Verify license before commercial use. |
| **Indian Railways Delays** (`huggingface.co/datasets/pjay-in/indian-railways-delays`) | Community (Hugging Face)        | Pan-India IR Network                      | **Actual delays**                | Parquet              | **Potentially usable — requires local schema audit** | Large tabular dataset (10M+ rows). Must verify exact columns, date range, missing values, and license via local audit script.                |
| **IMD Public API** (`api.imd.gov.in`)                                                 | India Meteorological Dept       | India / Mumbai                            | Weather observations & forecasts | JSON                 | **Useful for supporting info**                       | Exogenous feature for monsoon/rainfall correlation with delays.                                                                              |
| **Mumbai Local Historical Actuals** (CRIS / COA / GTFS-RT)                            | Indian Railways / CRIS          | Mumbai Suburban                           | Actuals                          | N/A                  | **Unavailable**                                      | No public, legal dataset or open live API exists.                                                                                            |

---

## 2. Minimum Viable Dataset (MVD)

To build the Two-Pillar MVP without over-collecting data, we require only:

1. **Infrastructure:** Station codes, names, lat/lon coordinates, and line/corridor edges (from OSM + RSTGCN `IRN_edges.csv`).
2. **Pillar 1 (Mumbai Suburban):** Parsed official WR and CR suburban timetables (train number, fast/slow class, direction, station sequence, scheduled arrival/departure).
3. **Pillar 2 (Trunk-Route ML):** Verified historical actual arrival/departure delay records for WR/CR trunk trains from `pjay-in/indian-railways-delays` and/or `RSTGCN`.
4. **Supporting (Optional for v1):** Indian public holiday calendar and Mumbai daily rainfall/weather records.

---

## 3. Mandatory Data Integrity Rules

1. **No Fabricated Actuals:** Never generate synthetic delay values and label them as historical facts or use them to train supervised ML models.
2. **Scheduled != Actual:** Store scheduled timetables and actual observations in strictly separate database tables.
3. **Full Provenance:** Every ingested dataset must record `source_name`, `source_url`, `ingested_at`, `dataset_version`, and `license`.
4. **Immutable Raw Layer:** Files in `data/raw/` are read-only. All cleaning and transformations output to `data/interim/` and `data/processed/`.
5. **Temporal Leakage Prevention:** All ML splits must be strictly chronological (train on earlier dates, validate/test on unseen future dates).
6. **Simulation Labeling:** Any output from Pillar 1's disruption engine must carry an explicit `is_simulation: true` flag in the API and UI.
