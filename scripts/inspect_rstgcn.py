import csv
import json
from pathlib import Path

base = Path(r"data\interim\rstgcn\Indian-Railway-Network-and-Delays")

for fname in ["IRN_edges.csv", "train_routes_Sep2024.csv", "train_routes_delays_Sep2024.csv"]:
    print(f"\n=== {fname} ===")
    with open(base / fname, "r", encoding="utf-8", errors="replace") as f:
        reader = csv.reader(f)
        for i in range(3):
            row = next(reader, None)
            if row:
                print(f"Row {i}: {row}")

print("\n=== stations_zones_mapping.json ===")
with open(base / "stations_zones_mapping.json", "r", encoding="utf-8") as f:
    sz = json.load(f)
    print(f"Type: {type(sz).__name__}, Total entries: {len(sz)}")
    if isinstance(sz, dict):
        for k in list(sz.keys())[:3]:
            print(f"  {k}: {sz[k]}")
    elif isinstance(sz, list):
        print("  Sample:", sz[:2])

print("\n=== train_delays_Sep2024.json (first 600 chars) ===")
with open(base / "train_delays_Sep2024.json", "r", encoding="utf-8", errors="replace") as f:
    print(f.read(600))
