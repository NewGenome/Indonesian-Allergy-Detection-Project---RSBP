"""
Compare Cypher, the Python engine, and the recipe-list API for 878 recipes x (12 allergens + 4 combinations).
Output: results/crosscheck.json
"""
import json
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

def tidy_safe(items):
    return sorted((p["urutan"], tuple(sorted(p["pakai"])), tuple(sorted(p["hindari"]))) for p in items)
from run_cases import start_server, call_api
from rules import RuleEngine, load


def main():
    t = time.time()
    engine = RuleEngine(load())
    t_load = time.time() - t
    cases = [[k] for k in CODES] + COMBINATIONS
    diffs, n, count, beda_api = [], 0, {}, []
    server = start_server()
    t_cypher = t_py = 0.0
    try:
        with driver() as drv, drv.session() as s:
            for allergies in cases:
                key = ",".join(allergies)
                count[key] = {"MENGANDUNG": 0, "MUNGKIN MENGANDUNG": 0, "TIDAK MENGANDUNG": 0}
                api, skip = {}, 0
                while True:
                    _, d = call_api(f"/api/resep?alergi={key}&skip={skip}")
                    api.update({x["id"]: x["hasil"] for x in d["items"]}); skip += len(d["items"])
                    if not d["ada_lagi"]:
                        break
                for rec_id in sorted(engine.kb.recipe, key=int):
                    t = time.time(); c = s.run(CHECK_QUERY, resep=rec_id, alergi=allergies).single(); t_cypher += time.time() - t
                    t = time.time(); p = engine.check(rec_id, allergies); t_py += time.time() - t
                    n += 1
                    count[key][c["hasil"]] += 1
                    if api.get(rec_id) != c["hasil"]:
                        beda_api.append({"resep": rec_id, "alergi": key, "cypher": c["hasil"], "api": api.get(rec_id)})
                    if c["hasil"] != p["hasil"] or tidy_safe(c["pilihan_aman"]) != tidy_safe(p["pilihan_aman"]):
                        diffs.append({"resep": rec_id, "alergi": key, "cypher": c["hasil"], "python": p["hasil"]})
    finally:
        server.terminate(); server.wait()
    result = {"pasangan": n, "beda": len(diffs), "contoh_beda": diffs[:20], "beda_api_daftar": len(beda_api),
             "contoh_beda_api": beda_api[:20], "sebaran_per_alergi": count,
             "detik": {"muat_mesin_python": round(t_load, 3), "cypher_total": round(t_cypher, 2), "python_total": round(t_py, 2)}}
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    (RESULTS_DIR / "crosscheck.json").write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"{n} pasangan, {len(diffs)} beda Cypher dan Python, {len(beda_api)} beda Cypher dan API daftar. Cypher {t_cypher:.1f} s, Python {t_py:.2f} s (muat {t_load:.2f} s)")
    return 1 if diffs or beda_api else 0


if __name__ == "__main__":
    raise SystemExit(main())
