"""Production-rule engine with forward chaining and explanations.

Base facts (from the knowledge base):
    alergen(B, A, pasti)         ingredient B belongs to allergen A, certain or possible
    adalah(X, Y)                 X is a kind of Y (kecap manis is a kecap)
    mengandung(X, Y)             X is made from or contains Y (bumbu pecel contains kacang tanah)
    memakai(R, B, u, opsional)   recipe R uses ingredient B on line u

Rules (same meaning as neo4j/3_check_allergen.cypher):
"""
from collections import defaultdict

MAX_STEPS = 5  # sama dengan pola Cypher [:ADALAH|MENGANDUNG*0..5]

RULES = {
    "R1": "IF alergen(B, A, p) THEN terhubung(B, A, p)",
    "R2": "IF adalah(X, Y) AND terhubung(Y, A, p) THEN terhubung(X, A, p)",
    "R3": "IF mengandung(X, Y) AND terhubung(Y, A, p) THEN terhubung(X, A, p)",
    "R4": "IF memakai(R, B, u, opsional) AND opsional THEN B diabaikan",
    "R5": "IF terhubung(B, A, p) AND A ada di daftar alergi pengguna THEN kena(B), dan pasti(B) bila p benar",
    "R6": "IF setiap pilihan B pada baris u kena(B) THEN baris_kena(R, u)",
    "R7": "IF baris_kena(R, u) AND setiap pilihan B pada baris u pasti(B) THEN baris_pasti(R, u)",
    "R8": "IF ada baris_pasti(R, u) THEN hasil(R) = MENGANDUNG",
    "R9": "IF ada baris_kena(R, u) AND tidak ada baris_pasti THEN hasil(R) = MUNGKIN MENGANDUNG",
    "R10": "IF tidak ada baris_kena THEN hasil(R) = TIDAK MENGANDUNG",
    "R11": "IF sebagian pilihan baris u kena AND sebagian tidak THEN pilihan_aman(R, u): pakai yang tidak kena, hindari yang kena",
}
__doc__ += "\n".join(f"    {k}: {v}" for k, v in RULES.items())


class RuleEngine:
    def __init__(self, kb):
        self.kb = kb
        self.linked = self._forward_chain()

    def _forward_chain(self):
        """Run R1 to R3 until no new facts appear. Result: {ingredient: {(allergen, certain): proof}}, proof = shortest chain."""
        facts = defaultdict(dict)
        for b, a, p, s in self.kb.allergen_facts:                       # R1
            facts[b].setdefault((a, p), [("R1", b, a, s)])
        edges = [("R2", x, y, s) for x, y, s in self.kb.is_a] + [("R3", x, y, s) for x, y, s in self.kb.contains]
        while True:
            new = 0
            for rule, x, y, s in edges:                                 # R2, R3
                for key, evidence in list(facts.get(y, {}).items()):
                    candidate = [(rule, x, y, s)] + evidence
                    if len(candidate) - 1 > MAX_STEPS:
                        continue
                    old = facts[x].get(key)
                    if old is None or len(candidate) < len(old):
                        facts[x][key] = candidate
                        new += 1
            if not new:
                return facts

    def check(self, recipe_id, allergies):
        """Check one recipe against a list of allergen codes."""
        r = self.kb.recipe.get(recipe_id)
        if r is None:
            raise KeyError(f"resep {recipe_id} tidak ada")
        allergies = set(allergies)
        line = defaultdict(list)
        for m in r["memakai"]:
            if m["opsional"]:                                            # R4
                continue
            findings = {k: v for k, v in self.linked.get(m["bahan"], {}).items() if k[0] in allergies}   # R5
            line[m["urutan"]].append({"bahan": m["bahan"], "teks": m["teks"],
                                       "kena": bool(findings), "pasti": any(p for _, p in findings), "temuan": findings})
        hit_lines, safe_choices = [], []
        for u in sorted(line):
            opts = line[u]
            if all(x["kena"] for x in opts):                              # R6
                hit_lines.append({"urutan": u, "pasti": all(x["pasti"] for x in opts), "pilihan": opts})   # R7
            elif any(x["kena"] for x in opts):                            # R11
                safe_choices.append({"urutan": u, "pakai": [x["bahan"] for x in opts if not x["kena"]],
                                     "hindari": [x["bahan"] for x in opts if x["kena"]]})
        if any(k["pasti"] for k in hit_lines):
            result, rule = "MENGANDUNG", "R8"
        elif hit_lines:
            result, rule = "MUNGKIN MENGANDUNG", "R9"
        else:
            result, rule = "TIDAK MENGANDUNG", "R10"
        return {"resep": r["nama"], "hasil": result, "aturan": rule, "baris_kena": hit_lines, "pilihan_aman": safe_choices}

    def explain(self, output):
        """Text explanation of one check result."""
        out = [f"{output['resep']}: {output['hasil']} ({output['aturan']})"]
        for k in output["baris_kena"]:
            out.append(f"  baris {k['urutan']} kena ({'R7 pasti' if k['pasti'] else 'R6 tidak pasti'}): {k['pilihan'][0]['teks']}")
            for x in k["pilihan"]:
                for (a, p), evidence in x["temuan"].items():
                    out.append(f"    {x['bahan']} -> {self.kb.allergen[a]} ({'pasti' if p else 'mungkin'})")
                    for rule, src, dst, sources in evidence:
                        rel = {"R1": "ALERGEN", "R2": "ADALAH", "R3": "MENGANDUNG"}[rule]
                        out.append(f"      {rule}: {src} {rel} {self.kb.allergen.get(dst, dst)} [{', '.join(sources)}]")
        for p in output["pilihan_aman"]:
            out.append(f"  R11 baris {p['urutan']}: pakai {' atau '.join(p['pakai'])}, hindari {', '.join(p['hindari'])}")
        return "\n".join(out)
