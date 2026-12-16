import json
import urllib.request

PATHS = [
    "maharashtra",
    "maharashtra/mumbai",
    "india",
]

for path in PATHS:
    url = f"https://api.github.com/repos/reclaimchennai/India_GTFS/contents/{path}"
    print(f"\n=== {path} ===")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "YATRIQ-Audit"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            items = json.loads(resp.read().decode("utf-8"))
            for item in items:
                size_kb = round(item.get("size", 0) / 1024, 1)
                print(f"  [{item['type']:4s}] {item['name']:35s} ({size_kb} KB)")
    except Exception as exc:
        print(f"  Error: {exc}")
