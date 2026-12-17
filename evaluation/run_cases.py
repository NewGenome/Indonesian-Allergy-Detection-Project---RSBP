"""
Run cases.csv. 'cek' cases are scored by Cypher and the Python engine, 'api' cases test the server on
Output: results/cases_results.csv
"""
import csv
import json
import os
import subprocess
import time
import urllib.error
import urllib.request

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESULTS_DIR = ROOT / "evaluation" / "results"
sys.path.insert(0, str(ROOT))

def env():
    return dict(l.split("=", 1) for l in (ROOT / ".env").read_text().splitlines() if "=" in l and not l.lstrip().startswith("#"))


def driver():
    from neo4j import GraphDatabase
    e = env()
    return GraphDatabase.driver(e.get("NEO4J_URI", "bolt://127.0.0.1:7687").strip(),
                                auth=(e.get("NEO4J_USER", "neo4j").strip(), e["NEO4J_PASSWORD"].strip()))


CHECK_QUERY = "\n".join(l for l in (ROOT / "neo4j/3_check_allergen.cypher").read_text(encoding="utf-8").splitlines()
                if not l.strip().startswith("//")).strip().rstrip(";")
from rules import RuleEngine, load

PORT = 3999


def expected_safe(text):
    if text == "*":
        return None
    return sorted((p.split(">")[0].strip(), p.split(">")[1].strip()) for p in text.split("|") if p.strip())


def safe_from(items):
    return sorted((" atau ".join(sorted(p["pakai"])), ", ".join(sorted(p["hindari"]))) for p in items)


def call_api(path):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}{path}") as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e)


def start_server():
    p = subprocess.Popen(["node", "--env-file=.env", "server.js"], cwd=ROOT, env={**os.environ, "PORT": str(PORT)},
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            call_api("/api/alergen")
            return p
        except OSError:
            time.sleep(0.2)
    p.terminate()
    raise RuntimeError("server AlergiCek tidak menyala")


def main():
    cases = list(csv.DictReader(open(ROOT / "evaluation/cases.csv", encoding="utf-8")))
    engine = RuleEngine(load())
    server = start_server() if any(k["type"] == "api" for k in cases) else None
    result = []
    try:
        with driver() as drv, drv.session() as s:
            for k in cases:
                allergies = [a for a in k["allergens"].split(";") if a]
                if k["type"] == "cek":
                    c = s.run(CHECK_QUERY, resep=k["recipe"], alergi=allergies).single()
                    p = engine.check(k["recipe"], allergies)
                    aman = expected_safe(k["safe_choices"])
                    passed = (c["hasil"] == p["hasil"] == k["expected"] and
                             (aman is None or safe_from(c["pilihan_aman"]) == aman == safe_from(p["pilihan_aman"])))
                    got = c["hasil"] if c["hasil"] == p["hasil"] else f"cypher {c['hasil']}, python {p['hasil']}"
                    if c["pilihan_aman"]:
                        got += " | aman: " + " | ".join(f"{a}>{b}" for a, b in safe_from(c["pilihan_aman"]))
                    agreed = c["hasil"] == p["hasil"] and safe_from(c["pilihan_aman"]) == safe_from(p["pilihan_aman"])
                elif k["type"] == "api":
                    status, data = call_api(k["recipe"])
                    key, value = k["expected"].split("=")
                    actual = {"status": status, "hasil": data.get("hasil") if isinstance(data, dict) else None,
                             "total": data.get("total") if isinstance(data, dict) else None,
                             "jumlah": len(data) if isinstance(data, list) else None}[key]
                    passed = str(actual).lower() if actual is not None else "null"
                    passed = passed == value
                    got, agreed = f"{key}={'null' if actual is None else actual}", ""
                else:
                    try:
                        engine.check(k["recipe"], allergies); got = "tanpa error"
                    except KeyError:
                        got = "error"
                    passed, agreed = got == k["expected"], ""
                result.append({**k, "got": got, "engine_agrees": agreed, "passed": passed})
    finally:
        if server:
            server.terminate(); server.wait()
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_DIR / "cases_results.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(result[0])); w.writeheader(); w.writerows(result)
    for h in result:
        if not h["passed"]:
            print(f"GAGAL {h['id']} ({h['category']}) resep {h['recipe']} {h['allergens']}: harapan {h['expected']}, didapat {h['got']}")
    print(f"{sum(h['passed'] for h in result)} dari {len(result)} kasus lulus")


if __name__ == "__main__":
    main()
