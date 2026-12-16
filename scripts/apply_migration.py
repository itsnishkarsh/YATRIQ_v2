import os
from pathlib import Path
from dotenv import load_dotenv
import psycopg

load_dotenv(override=True)
db_url = os.getenv("DATABASE_URL")
sql = Path("database/migrations/001_initial_schema.sql").read_text(encoding="utf-8-sig")

with psycopg.connect(db_url, autocommit=True) as conn:
    with conn.cursor() as cur:
        cur.execute(sql)

print("SUCCESS: PostGIS enabled and all YATRIQ tables created on Neon!")
