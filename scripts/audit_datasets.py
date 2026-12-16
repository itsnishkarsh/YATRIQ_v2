import json
import urllib.request

def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "YATRIQ-Audit/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))

print("=== 1. AUDITING HUGGING FACE: pjay-in/indian-railways-delays ===")
try:
    hf_url = "https://datasets-server.huggingface.co/first-rows?dataset=pjay-in/indian-railways-delays&config=default&split=train"
    data = fetch_json(hf_url)
    features = [f["name"] for f in data.get("features", [])]
    print("Columns:", features)
    rows = data.get("rows", [])
    print(f"\nShowing first 2 of {len(rows)} preview rows:")
    for item in rows[:2]:
        print(json.dumps(item["row"], indent=2))
except Exception as e:
    print("Error auditing Hugging Face dataset:", e)

print("\n=== 2. AUDITING GITHUB: KoyenaChowdhury/RSTGCN ===")
try:
    gh_url = "https://api.github.com/repos/KoyenaChowdhury/RSTGCN/contents"
    items = fetch_json(gh_url)
    print("Root files/folders:", [item["name"] for item in items])
except Exception as e:
    print("Error inspecting RSTGCN repo:", e)
