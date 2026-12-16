import csv
from pathlib import Path

base = Path(r"data\interim\mumbai_suburban_gtfs")
files = sorted(base.glob("*.txt"))
print(f"Found {len(files)} GTFS files:")

for fpath in files:
    with open(fpath, "r", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.reader(f)
        rows = list(reader)
    print(f"\n=== {fpath.name} ({max(0, len(rows) - 1):,} rows) ===")
    for i, r in enumerate(rows[:3]):
        print(f"  Row {i}: {r}")
