"""
Response times in milliseconds (median and p95) for Cypher, the Python engine, and the API, measured on one laptop.
Output: results/performance.csv
"""
import csv
import statistics
import time

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESULTS_DIR = ROOT / "evaluation" / "results"
sys.path.insert(0, str(ROOT))

CODES = ["BOVINE", "CELERY", "CHICKEN", "CRUSTACEAN", "EGG", "FISH", "GLUTEN", "MILK", "MOLLUSC", "PEANUT", "SESAME", "SOY"]
COMBINATIONS = [["CHICKEN", "FISH"], ["BOVINE", "CHICKEN"], ["GLUTEN", "MILK", "EGG"], CODES]

def env():
    return dict(l.split("=", 1) for l in (ROOT / ".env").read_text().splitlines() if "=" in l and not l.lstrip().startswith("#"))


def driver():
    from neo4j import GraphDatabase
    e = env()
    return GraphDatabase.driver(e.get("NEO4J_URI", "bolt://127.0.0.1:7687").strip(),
                                auth=(e.get("NEO4J_USER", "neo4j").strip(), e["NEO4J_PASSWORD"].strip()))


CHECK_QUERY = "\n".join(l for l in (ROOT / "neo4j/3_check_allergen.cypher").read_text(encoding="utf-8").splitlines()
                if not l.strip().startswith("//")).strip().rstrip(";")
from run_cases import start_server, call_api
from rules import RuleEngine, load


def summarize_timing(name, seconds, n_runs=None):
    ms = sorted(x * 1000 for x in seconds)
    return {"ukuran": name, "n": n_runs or len(ms), "median_ms": round(statistics.median(ms), 3),
            "p95_ms": round(ms[int(0.95 * (len(ms) - 1))], 3), "maks_ms": round(ms[-1], 3)}


def timing(fn):
    t = time.perf_counter(); fn(); return time.perf_counter() - t


def main():
    line = []
    t = time.perf_counter(); kb = load(); engine = RuleEngine(kb); load_s = time.perf_counter() - t
    line.append(summarize_timing("python: muat berkas dan rantai maju", [load_s]))
    ids = sorted(kb.recipe, key=int)
    for allergies in (["FISH"], CODES):
        name = "1 alergen" if len(allergies) == 1 else "12 alergen"
        line.append(summarize_timing(f"python: cek satu resep, {name}", [timing(lambda i=i: engine.check(i, allergies)) for i in ids]))
        with driver() as drv, drv.session() as s:
            s.run(CHECK_QUERY, resep="1", alergi=allergies).consume()  # pemanasan
            line.append(summarize_timing(f"cypher: cek satu resep, {name}",
                                 [timing(lambda i=i: s.run(CHECK_QUERY, resep=i, alergi=allergies).consume()) for i in ids]))
    server = start_server()
    try:
        line.append(summarize_timing("api: daftar 878 resep dinilai, pertama kali (cache kosong)",
                             [timing(lambda: call_api("/api/resep?alergi=FISH,EGG,SOY"))]))
        line.append(summarize_timing("api: daftar 878 resep dinilai, berikutnya (cache)",
                             [timing(lambda: call_api("/api/resep?alergi=FISH,EGG,SOY")) for _ in range(30)]))
        line.append(summarize_timing("api: detail satu resep dengan jalur dan sumber",
                             [timing(lambda i=i: call_api(f"/api/resep/{i}?alergi=FISH,EGG,SOY")) for i in ids[:100]]))
    finally:
        server.terminate(); server.wait()
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_DIR / "performance.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(line[0])); w.writeheader(); w.writerows(line)
    for b in line:
        print(f"{b['ukuran']:<62} n={b['n']:<4} median {b['median_ms']:>9} ms  p95 {b['p95_ms']:>9} ms")


if __name__ == "__main__":
    main()
