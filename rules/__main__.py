"""
    Usage:
    python -m rules cek <id_resep> <KODE[,KODE...]>   menilai satu resep dan menjelaskan alasannya
    python -m rules aturan                            menampilkan daftar aturan
    python -m rules alergen                           menampilkan kode alergen
"""
import sys

from . import RULES, RuleEngine, load


def main(argv):
    if not argv or argv[0] not in ("cek", "aturan", "alergen"):
        print(__doc__.strip())
        return 2
    if argv[0] == "aturan":
        for k, v in RULES.items():
            print(f"{k:>3}: {v}")
        return 0
    kb = load()
    if argv[0] == "alergen":
        for k, v in sorted(kb.allergen.items()):
            print(f"{k:<11} {v}")
        return 0
    if len(argv) != 3:
        print(__doc__.strip())
        return 2
    code = [k.strip().upper() for k in argv[2].split(",") if k.strip()]
    unknown = [k for k in code if k not in kb.allergen]
    if unknown:
        print(f"kode alergen tidak dikenal: {', '.join(unknown)}. Lihat: python -m rules alergen")
        return 2
    engine = RuleEngine(kb)
    try:
        print(engine.explain(engine.check(argv[1], code)))
    except KeyError as e:
        print(e.args[0])
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
