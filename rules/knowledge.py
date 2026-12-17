"""Read facts from the Cypher files into Python structures (no Neo4j needed)."""
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STRING_RE = re.compile(r'"(?:\\.|[^"\\])*"')


def literal_to_json(s):
    result, start = [], 0
    for m in STRING_RE.finditer(s):
        result.append(re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', s[start:m.start()]))
        result.append(m.group())
        start = m.end()
    result.append(re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', s[start:]))
    return json.loads("".join(result))


def unwind_block(path):
    for line in Path(path).read_text(encoding="utf-8").split("\n"):
        if line.startswith("UNWIND ["):
            i = line.rindex("] AS ")
            yield literal_to_json(line[len("UNWIND "):i + 1]), line[i + 1:]


@dataclass
class KnowledgeBase:
    allergen: dict = field(default_factory=dict)       # kode -> nama
    sources: dict = field(default_factory=dict)        # id -> {judul, tautan}
    ingredient: set = field(default_factory=set)
    allergen_facts: list = field(default_factory=list)  # (bahan, kode, pasti, sumber)
    is_a: list = field(default_factory=list)         # (dari, ke, sumber)
    contains: list = field(default_factory=list)     # (dari, ke, sumber)
    recipe: dict = field(default_factory=dict)          # id -> {nama, memakai: [{bahan, teks, opsional, urutan}]}


def load(knowledge=ROOT / "neo4j/1_knowledge.cypher", recipe_file=ROOT / "neo4j/2_recipes.cypher"):
    kb = KnowledgeBase()
    for data, command in unwind_block(knowledge):
        if "(a:Alergen {kode: x.kode}) SET" in command:
            kb.allergen.update({x["kode"]: x["nama"] for x in data})
        elif "(s:Sumber" in command:
            kb.sources.update({x["id"]: {"judul": x["judul"], "tautan": x.get("tautan")} for x in data})
        elif "MERGE (:Bahan" in command:
            kb.ingredient.update(x["nama"] for x in data)
        elif ":ALERGEN]" in command:
            kb.allergen_facts += [(x["bahan"], x["kode"], x["pasti"], tuple(x["sumber"])) for x in data]
        elif ":ADALAH]" in command:
            kb.is_a += [(x["dari"], x["ke"], tuple(x["sumber"])) for x in data]
        elif ":MENGANDUNG]" in command:
            kb.contains += [(x["dari"], x["ke"], tuple(x["sumber"])) for x in data]
        else:
            raise ValueError(f"blok tidak dikenal: {command[:80]}")
    for data, command in unwind_block(recipe_file):
        for r in data:
            kb.recipe[r["id"]] = {"nama": r["nama"], "memakai": [
                {"bahan": b["nama"], "teks": b["teks"], "opsional": b["opsional"], "urutan": b["urutan"]} for b in r["bahan"]]}
    return kb
