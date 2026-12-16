---

### File 2: `docs/ROADMAP.md`

```markdown
# YATRIQ — Development Roadmap

| Phase         | Goal                               | Key Deliverables                                                                                                         | Completion Criteria                                                                                     |
| :------------ | :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| **Phase 0–2** | Investigation, Data Audit & Design | `PROJECT_REEVALUATION.md`, `DATA_SOURCE_AUDIT.md`, `DATABASE_DESIGN.md`, `DECISION_LOG.md`                               | Verified real dataset locally; schema & stack approved. _(Done)_                                        |
| **Phase 3**   | Project Foundation                 | `docker-compose.yml` (PostGIS), FastAPI skeleton (`backend/`), React + Vite skeleton (`frontend/`), SQL migrations       | `docker compose up` starts DB + API + UI cleanly with `/health` returning 200.                          |
| **Phase 4**   | Data Engineering (ETL)             | Reproducible ingestion scripts for `RSTGCN` CSVs/JSON into PostgreSQL                                                    | All 4,735 stations, edges, routes, and Sep 2024 delay records loaded with zero duplicate/schema errors. |
| **Phase 5**   | Intelligence & ML Engine           | Statistical baseline + LightGBM delay predictor (chronological train/val/test split) + Mumbai suburban simulation engine | ML model beats historical-median baseline on unseen dates (MAE/RMSE logged in `MODEL_EVALUATION.md`).   |
| **Phase 6**   | Backend & Frontend Integration     | REST APIs for Network Explorer, Delay Analytics, ML Risk Forecast, and Disruption Simulator + React UI                   | All MVP screens display real DB metrics & validated predictions; zero fake data.                        |
| **Phase 7**   | Testing & Validation               | Pytest (backend/data/ML), frontend flow checks, data-freshness audit                                                     | All automated tests pass; honest empty states verified.                                                 |
```
