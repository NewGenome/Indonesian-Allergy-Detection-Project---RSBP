"""
    Normalize recipe ingredient names by longest n-gram match against a dictionary.
    Writes data/recipes.jsonl, neo4j/2_recipes.cypher, and the Bahan list in neo4j/1_knowledge.cypher.
    Use: python3 scripts/match_ingredients.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JSONL = ROOT / "data" / "recipes.jsonl"
KNOWLEDGE_FILE = ROOT / "neo4j" / "1_knowledge.cypher"
RECIPE_FILE = ROOT / "neo4j" / "2_recipes.cypher"

# Descriptor words (units, cooking methods, sizes) removed before matching.
DESCRIPTORS = set("""
genggam baskom bj btg h bahannya sepasang beberapa helai ml gr kg cm sdm sdt bungkus sachet bh buah biji butir siung
ruas jari kira masing secukup secukupnya nya saya pakai menggunakan pake gak apa-apa apa aja mau juga bebas lain jenis
biasa biasanya klo beli dipasar sdh langsung di icip dulu jangan sampai dapat dengan hingga lemas sebentar agar tidak bau
amis buat taburan bisa ditambahkan untuk u marinasi berukuran sedang besar kecil kotak potong potongan lalu
gunting-gunting digiling sama ini skip krn lg kosong setengah matang bersama lembar beri dn merk cemplung foodprep
menyimpan homemade segar beku murni no msg frozen chili mba anif khas banjar burung dikukus tambah sedikit dingin yg ya
atau resep semangkuk pejantan kampung
""".split())

SPELLINGS = {"saos": "saus", "baso": "bakso", "ydang": "udang", "ikqn": "ikan", "kriting": "keriting",
         "cabe": "cabai", "gengam": "genggam"}

# Phrase in the text -> ingredient name.
CORRECTIONS = {
    "tiga sapi susu evaporasi": "susu evaporasi",   # Tiga Sapi is a milk brand name
    "ikan ayam ayam": "ikan",                       # ikan ayam-ayam is a type of ikan
    "pempek lenjer": "pempek ikan",
    "menyesua ikan ikan": "",
    "menyesuaikan ikan": "",
    "saus tiram vegan": "saus tiram vegan",         # vegan version has no tanpa moluska
    "kental manis": "skm",
    "kacang hijau": "kacang hijau",
    "gabus": "ikan",
    "haruan": "ikan",
    "jambal": "ikan asin",
    "iga sapi": "sapi",
    "tulang sapi": "sapi",
    "adonan roti": "tepung terigu",
    "opak": "opak",
    "bakso": "bakso",
    "kuah bakso": "kuah bakso",
    "pliek u": "pliek u",
    "daun sup": "daun sop",
    "ceker": "ceker",                               # KBBI: cakar ayam, itik, dsb.
    "kaldu ceker": "ceker",
    "ceker ayam": "ayam",
}

# Lines the general rules cannot resolve.
WHOLE_LINES = {
    "agar": "agar-agar",
    "chili flakes": "cabai bubuk",
    "kuini matang": "kuini",
    "kecil taoge / kecambah": "taoge",
    "limau kuit peras sarinya dan kulitnya jangan dibuang": "limau kuit",
    "lt full power coconut oil": "minyak kelapa",
    "pliek u / patarana": "pliek u",
    "rawit atau sckpy": "cabai rawit",
    "saos abc pedas manis": "saus sambal",
    "genggam capar": "taoge",                       # capar = taoge (Jawa Timur)
    "sayap biar gampang goreng nya": "ayam",
}

NOT_INGREDIENT = {
    "bisa tambah", "buat batang nya", "di dadar", "di icip dulu jangan sampai dapat", "gerus atau", "kondisi dingin",
    "lemas kan di atas pan panas", "sebagian diutuhkan sesuai selera tk pedasny", "uk sedang", "ukr sedang",
}

CHOICE_RE = re.compile(r"\s*/\s*|\s+atau\s+")
COMBINE_RE = re.compile(r"\s*\+\s*|\s+dan\s+|\s*&\s*|\s+sama\s+")
N_MAX = 4

STRING_RE = re.compile(r'"(?:\\.|[^"\\])*"')


def literal_to_json(s):
    """Convert a Cypher map literal to JSON. String contents are left untouched."""
    result, start = [], 0
    for m in STRING_RE.finditer(s):
        result.append(re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', s[start:m.start()]))
        result.append(m.group())
        start = m.end()
    result.append(re.sub(r"([{,]\s*)([A-Za-z_]\w*)\s*:", r'\1"\2":', s[start:]))
    return json.loads("".join(result))


def literal(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, list):
        return "[" + ", ".join(literal(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ", ".join(f"{k}: {literal(x)}" for k, x in v.items()) + "}"
    raise TypeError(type(v))


def split_unwind(line):
    """Split one UNWIND line into (data, command tail)."""
    i = line.index("] AS ")
    return literal_to_json(line[len("UNWIND "):i + 1]), line[i + 1:]


def read_knowledge():
    line = KNOWLEDGE_FILE.read_text(encoding="utf-8").split("\n")
    block = {}
    for no, b in enumerate(line):
        if not b.startswith("UNWIND ["):
            continue
        data, tail = split_unwind(b)
        if "MERGE (:Bahan" in tail:
            kind = "bahan"
        elif ":ALERGEN]" in tail:
            kind = "alergen_rel"
        elif ":ADALAH]" in tail:
            kind = "adalah"
        elif ":MENGANDUNG]" in tail:
            kind = "mengandung"
        elif "(s:Sumber" in tail:
            kind = "sumber"
        else:
            kind = "alergen"
        block[kind] = (no, data, tail)
    return line, block


def clean(name):
    word = name.split()
    return (bool(re.fullmatch(r"[a-z\- ]+", name)) and len(word) <= 3
            and not set(word) & DESCRIPTORS and len(set(word)) == len(word))


def build_dictionary(ingredient_name):
    dictionary = {b: b for b in ingredient_name if clean(b)}
    start = set(dictionary)
    # "ikan nila segar" becomes "ikan nila" once the descriptor is dropped. A combination of existing names is not a new name.
    for b in ingredient_name:
        if b in start:
            continue
        st = " ".join(SPELLINGS.get(w, w) for w in b.split() if w not in DESCRIPTORS)
        if clean(st) and " " in st and st not in dictionary:
            w = st.split()
            if not any(" ".join(w[:k]) in start and " ".join(w[k:]) in start for k in range(1, len(w))):
                dictionary[st] = st
    dictionary.update(CORRECTIONS)
    return dictionary


def match_name(text, dictionary):
    t = [SPELLINGS.get(w, w) for w in re.findall(r"[a-z\-]+", text.lower())]
    t = [w for w in t if w not in DESCRIPTORS]
    result, i = [], 0
    while i < len(t):
        for n in range(min(N_MAX, len(t) - i), 0, -1):
            g = " ".join(t[i:i + n])
            if g in dictionary:
                if dictionary[g] and not (i > 0 and t[i - 1] == "tanpa"):
                    result.append(dictionary[g])
                i += n
                break
        else:
            i += 1
    return list(dict.fromkeys(result))


def parse(text, dictionary):
    """Turn one ingredient line into ('pilih' | 'semua', ingredient list). An empty list means not an ingredient."""
    text = text.lower().strip()
    if text in WHOLE_LINES:
        return "semua", [WHOLE_LINES[text]]
    if text in NOT_INGREDIENT:
        return "semua", []
    text = re.sub(r"\d+\s*/\s*\d+", " ", text)               # pecahan seperti 1/2 bukan pilihan
    part = [b for b in CHOICE_RE.split(text) if b.strip()]
    each = [[x for p in COMBINE_RE.split(b) for x in match_name(p, dictionary)] for b in part]
    each = [list(dict.fromkeys(x)) for x in each]
    if len(part) > 1 and all(len(x) == 1 for x in each):
        choices = list(dict.fromkeys(x[0] for x in each))
        return ("pilih" if len(choices) > 1 else "semua"), choices
    # A part without an ingredient is a descriptor of the ingredient next to it. A choice containing a combination counts as all used.
    return "semua", list(dict.fromkeys(x for b in each for x in b))


BAKSO_SAPI_RE = re.compile(r"\b(bakso|baso)\s+sapi\b", re.I)


def migrasi_bakso(b):
    """One-time step: bakso without a type was rewritten to bakso sapi. Restore the dataset text."""
    original = b.get("teks_asli")
    if original and "sapi" not in original.lower() and BAKSO_SAPI_RE.sub(r"\1", b["teks"]) == original:
        b["teks"] = original
        del b["teks_asli"]
        return True
    return False


def process(recipe, dictionary):
    report = {"dirapikan": {}, "pilihan": [], "dibuang": [], "migrasi": 0}
    renames = {}                                               # nama lama -> daftar nama baru
    for r in recipe:
        new_lines, previous = [], None
        for b in sorted(r["bahan"], key=lambda x: x["urutan"]):
            if migrasi_bakso(b):
                report["migrasi"] += 1
                if previous and previous["teks"] == b["teks"]:
                    continue                                 # satu baris teks yang dulu dipecah dua
                mode, name = parse(b["teks"], dictionary)
            elif dictionary.get(b["nama"]) == b["nama"]:
                mode, name = "semua", [b["nama"]]
            else:
                mode, name = parse(b["nama"], dictionary)
                renames[b["nama"]] = name
                report["dirapikan"][b["nama"]] = (mode, name)
            previous = b
            if not name:
                report["dibuang"].append((r["id"], b["teks"]))
                continue
            if mode == "pilih":
                report["pilihan"].append((r["id"], b["teks"], name))
            new_lines.append((mode, name, b))
        # Ingredients that already share an urutan stay in one group.
        merged = []
        for mode, name, b in new_lines:
            if merged and merged[-1][2]["urutan"] == b["urutan"]:
                m0, n0, b0 = merged[-1]
                one = m0 == "pilih" or len(n0) == 1
                merged[-1] = ("pilih" if one and len(name) == 1 else "semua",
                              list(dict.fromkeys(n0 + name)), b0)
            else:
                merged.append((mode, name, b))
        new_lines = merged
        ingredient, order = [], 0
        for mode, name, b in new_lines:
            for j, n in enumerate(name):
                e = {"nama": n, "teks": b["teks"]}
                if b.get("teks_asli"):
                    e["teks_asli"] = b["teks_asli"]
                e["opsional"] = b["opsional"]
                e["urutan"] = order if mode == "pilih" else order + j
                ingredient.append(e)
            order += 1 if mode == "pilih" else len(name)
        unique = {(e["nama"], e["urutan"]): e for e in ingredient}
        r["bahan"] = list(unique.values())
    return report, renames


def align_knowledge(line, block, recipe, renames, old_name):
    """The Bahan list holds ingredients used by recipes or linked via ADALAH/MENGANDUNG.
    Old-name relations move to the new name, unless the old name was split or merged into an existing name."""
    used = {b["nama"] for r in recipe for b in r["bahan"]}
    moved = {old: new[0] for old, new in renames.items() if len(new) == 1 and new[0] not in old_name}
    direction_to = {old: new[0] for old, new in renames.items() if len(new) == 1}
    notes = []

    def unique(items, key):
        return list({key(x): x for x in items}.values())

    allergen_rels = []
    for x in block["alergen_rel"][1]:
        b = moved.get(x["bahan"], x["bahan"])
        if x["bahan"] in renames and x["bahan"] not in moved:
            notes.append(f"ALERGEN dihapus: {x['bahan']} -> {x['kode']}")
            continue
        allergen_rels.append({**x, "bahan": b})
    allergen_rels = unique(allergen_rels, lambda x: (x["bahan"], x["kode"]))

    rel = {}
    for kind in ("adalah", "mengandung"):
        items = []
        for x in block[kind][1]:
            if x["dari"] in renames and x["dari"] not in moved:
                notes.append(f"{kind.upper()} dihapus: {x['dari']} -> {x['ke']}")
                continue
            src = moved.get(x["dari"], x["dari"])
            dst = direction_to.get(x["ke"], x["ke"])
            if src != dst:
                items.append({**x, "dari": src, "ke": dst})
        rel[kind] = unique(items, lambda x: (x["dari"], x["ke"]))

    exit_code = {}
    for kind in ("adalah", "mengandung"):
        for x in rel[kind]:
            exit_code.setdefault(x["dari"], set()).add(x["ke"])
    reachable, stack = set(used), list(used)
    while stack:
        for m in exit_code.get(stack.pop(), ()):
            if m not in reachable:
                reachable.add(m)
                stack.append(m)

    allergen_rels = [x for x in allergen_rels if x["bahan"] in reachable]
    for kind in rel:
        rel[kind] = [x for x in rel[kind] if x["dari"] in reachable]
    old_order = [x["nama"] for x in block["bahan"][1] if x["nama"] in reachable]
    new = sorted(reachable - set(old_order))
    ingredient_list = [{"nama": n} for n in old_order + new]

    referenced = {s for x in allergen_rels + rel["adalah"] + rel["mengandung"] for s in x["sumber"]}
    sources = [x for x in block["sumber"][1] if x["id"] in referenced]
    missing = referenced - {x["id"] for x in block["sumber"][1]}
    if missing:
        raise SystemExit(f"Sumber dirujuk tetapi tidak ada di 1_knowledge.cypher: {sorted(missing)}")
    for x in block["sumber"][1]:
        if x["id"] not in referenced:
            notes.append(f"Sumber tidak dirujuk lagi, dikeluarkan dari graph: {x['id']}")

    content = {"bahan": ingredient_list, "alergen_rel": allergen_rels, "adalah": rel["adalah"],
           "mengandung": rel["mengandung"], "sumber": sources}
    line = list(line)
    for kind, data in content.items():
        no, _, tail = block[kind]
        line[no] = "UNWIND " + literal(data) + tail
    return "\n".join(line), notes, len(new)


def write_recipes(recipe):
    head = ["// %d resep hasil kurasi. MEMAKAI.teks = tulisan yang dipakai, teks_asli hanya ada bila tulisan"
              " dataset berbeda." % len(recipe),
              "// Bahan dengan urutan sama dalam satu resep adalah pilihan (A / B). Dibangun oleh scripts/match_ingredients.py."]
    tail = (" AS r MERGE (x:Resep {id: r.id}) SET x.nama = r.nama WITH x, r UNWIND r.bahan AS b"
            " MATCH (bh:Bahan {nama: b.nama}) MERGE (x)-[m:MEMAKAI {urutan: b.urutan}]->(bh)"
            " SET m.teks = b.teks, m.teks_asli = b.teks_asli, m.opsional = b.opsional;")
    exit_code = head + [""]
    for i in range(0, len(recipe), 25):
        exit_code.append("UNWIND " + literal(recipe[i:i + 25]) + tail)
        exit_code.append("")
    return "\n".join(exit_code)


def main():
    check = "--cek" in sys.argv
    recipe = [json.loads(b) for b in JSONL.read_text(encoding="utf-8").splitlines() if b.strip()]
    line, block = read_knowledge()
    old_name = {x["nama"] for x in block["bahan"][1]}
    dictionary = build_dictionary(sorted(old_name))
    report, renames = process(recipe, dictionary)
    kb_text, notes, n_baru = align_knowledge(line, block, recipe, renames, old_name)

    print(f"Resep: {len(recipe)}")
    print(f"Nama bahan dirapikan: {len(report['dirapikan'])}")
    print(f"Baris bakso dikembalikan ke teks dataset: {report['migrasi']}")
    print(f"Baris berisi pilihan: {len(report['pilihan'])}")
    print(f"Baris dibuang (bukan bahan): {len(report['dibuang'])}")
    print(f"Nama bahan baru di kamus: {n_baru}")
    print(f"MEMAKAI: {sum(len(r['bahan']) for r in recipe)}")
    for c in notes:
        print("  " + c)
    if check:
        print("Mode --cek: tidak ada file yang ditulis.")
        return
    JSONL.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in recipe), encoding="utf-8")
    RECIPE_FILE.write_text(write_recipes(recipe), encoding="utf-8")
    KNOWLEDGE_FILE.write_text(kb_text, encoding="utf-8")
    print("Write: data/recipes.jsonl, neo4j/2_recipes.cypher, neo4j/1_knowledge.cypher")


if __name__ == "__main__":
    main()
