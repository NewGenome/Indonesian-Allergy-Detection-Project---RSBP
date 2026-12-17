"""
Accuracy of the system against the Mendeley annotation: 200 random recipes x 12 allergens.

uv run --no-project --with neo4j --with openpyxl python evaluation/annotation_eval.py

Output: results/annotation_pairs.csv dan results/annotation_summary.json.
"""
import collections, csv, json, random, re
from pathlib import Path
from neo4j import GraphDatabase
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SEED = 20261217
TAG = {'CHICKEN': 'CHICKEN', 'BOVINE': 'BOVINE', 'CEREALS': 'GLUTEN', 'FISH': 'FISH', 'PEANUTS': 'PEANUT', 'SOYBEANS': 'SOY',
       'CRUSTACEANS': 'CRUSTACEAN', 'MOLLUSCS': 'MOLLUSC', 'CELERY': 'CELERY', 'MILK': 'MILK', 'EGGS': 'EGG', 'SESAME': 'SESAME'}
ALLERGENS = list(TAG.values())

REVIEW_DATA = {}
def review(ids, allergen, correct, kategori, reason):
    for i in ids.split():
        REVIEW_DATA[(i, allergen)] = (correct, kategori, reason)

A, K, O, M, S = 'anotasi terlewat', 'di luar daftar bahan', 'aturan opsional', 'mungkin disengaja', 'celah KB'
review('12', 'BOVINE', 'MENGANDUNG', A, '"Cingur Sapi" tidak dilabeli')
review('61 71', 'SOY', 'MENGANDUNG', A, '"Kecap" atau "Kecap manis" tidak dilabeli, padahal anotasi melabeli kecap di resep lain')
review('85', 'CRUSTACEAN', 'MENGANDUNG', A, '"ebi" (udang kering) tidak dilabeli')
review('339', 'BOVINE', 'MENGANDUNG', A, '"kaldu sapi bubuk" tidak dilabeli')
review('157', 'BOVINE', 'MENGANDUNG', A, '"Royco sapi" tidak dilabeli')
review('218', 'CHICKEN', 'TIDAK', A, '"ajinomoto" adalah merek MSG, bukan ayam (keputusan penyedap, REFERENSI bagian H)')
review('148 241', 'CELERY', 'MENGANDUNG', A, 'komposisi Royco ayam memuat seledri (SRC-ROYCO), anotasi hanya melabeli nama hewan')
review('148 241', 'EGG', 'MENGANDUNG', A, 'komposisi Royco ayam memuat telur (SRC-ROYCO)')
review('157', 'CELERY', 'MENGANDUNG', A, 'komposisi Royco sapi memuat seledri (SRC-ROYCO)')
review('157', 'MILK', 'MENGANDUNG', A, 'komposisi Royco sapi memuat susu (SRC-ROYCO)')
review('107', 'CHICKEN', 'MENGANDUNG', K, 'Pindang Ayam: ayam ditulis di judul, tidak ada di daftar bahan yang dianotasi')
review('107', 'SOY', 'MENGANDUNG', K, 'kecap manis disebut di cara memasak')
review('298', 'MOLLUSC', 'MENGANDUNG', K, 'saus tiram disebut di cara memasak')
review('330', 'PEANUT', 'MENGANDUNG', K, 'bumbu kacang disebut di cara memasak')
review('254', 'SOY', 'TIDAK', O, '"tahu putih (opsional)", sistem sengaja mengabaikan bahan opsional')
for i in '50 51 61 77 170 187 267'.split():
    for a in ('CHICKEN', 'BOVINE', 'FISH', 'CRUSTACEAN', 'EGG'):
        review(i, a, 'MUNGKIN', M, 'bakso tanpa jenis (SRC-KBBI)')
review('120 144 230 245', 'FISH', 'MUNGKIN', M, 'terasi bisa dari udang rebon atau ikan (SRC-KBBI)')
review('120 144 230 245', 'CRUSTACEAN', 'MUNGKIN', M, 'terasi bisa dari udang rebon atau ikan, anotasi memilih krustasea')
review('5', 'BOVINE', 'MUNGKIN', M, 'tunjang: KB mencatat pasti=false, anotasi memilih sapi')
review('76', 'CHICKEN', 'MUNGKIN', M, 'ceker tanpa jenis: KBBI menyebut ayam, itik, dan sebagainya')
review('161', 'EGG', 'MUNGKIN', M, 'pentol sapi bisa memakai telur (aturan bakso)')
review('136', 'BOVINE', 'MENGANDUNG', S, '"Daging giling" di resep Pais Mentog dicocokkan ke daging bebek, anotasi menyebut sapi. Ambigu, dihitung salah sistem')
review('215 224 226', 'CHICKEN', 'MENGANDUNG', S, 'Royco tanpa varian tidak terhubung ke alergen, anotasi menyebut ayam')
review('222', 'CHICKEN', 'MENGANDUNG', S, 'Masako tanpa varian tidak terhubung ke alergen, anotasi menyebut ayam')
review('286', 'PEANUT', 'MENGANDUNG', S, '"kalileungkong" tidak dikenal KB, arti belum ditemukan, dihitung salah sistem')


def read_annotation():
    ws = openpyxl.load_workbook(ROOT / 'data/raw/training_POS_Alergen.xlsx', read_only=True)['training_CARBO_PROTEIN_FAT_SPIC']
    recipe, cur = collections.OrderedDict(), None
    for row in list(ws.iter_rows(values_only=True))[1:]:
        if row[0]: cur = str(row[0]).strip(); recipe[cur] = []
        if row[1] is not None: recipe[cur].append((str(row[1]).strip(), (row[3] or 'O').strip()))
    return recipe


def build_map(annotation, graph):
    """The annotation has no recipe id, so recipes are matched by ingredient-list similarity (Jaccard >= 0.5)."""
    raw = json.load(open(ROOT / 'data/raw/dataset.json'))['data']
    tok = lambda s: re.findall(r'[a-z]+|[0-9]+', s.lower())
    raw_c = {r['id']: collections.Counter(tok(r['ingredient'])) for r in raw}
    mapping = {}
    for k, t in annotation.items():
        c = collections.Counter(tok(' '.join(w for w, _ in t)))
        sk = sorted(((sum((c & rc).values()) / max(1, sum((c | rc).values())), i) for i, rc in raw_c.items()), reverse=True)
        top = [i for s, i in sk if s >= sk[0][0] - 0.02 and s >= 0.5]
        ig = [str(i) for i in top if str(i) in graph]
        if ig: mapping.setdefault(ig[0], k)   # resep 331 dianotasi dua kali dengan label sama, ambil yang pertama
    return mapping


def metrik(pairs, positive):
    tp = sum(1 for e, h in pairs if e and positive(h)); fp = sum(1 for e, h in pairs if not e and positive(h))
    fn = sum(1 for e, h in pairs if e and not positive(h)); tn = len(pairs) - tp - fp - fn
    p = tp / (tp + fp) if tp + fp else 0; r = tp / (tp + fn) if tp + fn else 0
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, akurasi=(tp + tn) / len(pairs), presisi=p, recall=r, f1=2 * p * r / (p + r) if p + r else 0)


def main():
    env = dict(l.split('=', 1) for l in (ROOT / '.env').read_text().splitlines() if '=' in l and not l.startswith('#'))
    drv = GraphDatabase.driver(env['NEO4J_URI'].strip(), auth=(env['NEO4J_USER'].strip(), env['NEO4J_PASSWORD'].strip()))
    check = '\n'.join(l for l in (ROOT / 'neo4j/3_check_allergen.cypher').read_text().splitlines() if not l.strip().startswith('//')).strip().rstrip(';')
    graph = {json.loads(l)['id'] for l in open(ROOT / 'data/recipes.jsonl')}
    annotation = read_annotation()
    mapping = build_map(annotation, graph)
    sample = sorted(random.Random(SEED).sample(sorted(mapping, key=int), 200), key=int)
    print(f'anotasi {len(annotation)} resep, cocok ke graph {len(mapping)}, sampel {len(sample)}')

    line = []
    with drv.session() as s:
        for i in sample:
            tok = annotation[mapping[i]]
            gold = {TAG[t[2:]] for _, t in tok if t[:2] in ('B_', 'I_')}
            for a in ALLERGENS:
                r = s.run(check, resep=i, alergi=[a]).single()
                route = sorted({' > '.join(t['jalur']) for k in r['temuan'] for p in k['pilihan'] for t in p['temuan']})
                diffs = (a in gold) != (r['hasil'] == 'MENGANDUNG') or r['hasil'] == 'MUNGKIN MENGANDUNG'
                if diffs: assert (i, a) in REVIEW_DATA, f'belum ditinjau: resep {i} {a} {r["hasil"]} {route}'
                correct, kategori, reason = REVIEW_DATA[(i, a)] if diffs else ('MENGANDUNG' if a in gold else 'TIDAK', '', '')
                line.append(dict(id=i, anotasi=mapping[i], resep=r['resep'], alergen=a, anotasi_label=int(a in gold),
                                  hasil=r['hasil'], benar_tinjauan=correct, kategori=kategori, alasan=reason, jalur=' | '.join(route)))
    drv.close()

    out = ROOT / 'evaluation' / 'results'; out.mkdir(parents=True, exist_ok=True)
    # Column titles of the CSV, in English. The row keys stay Indonesian for the calculations above.
    csv_header = {'id': 'id', 'anotasi': 'annotation', 'resep': 'recipe', 'alergen': 'allergen', 'anotasi_label': 'annotation_label',
                  'hasil': 'result', 'benar_tinjauan': 'correct_after_review', 'kategori': 'category', 'alasan': 'reason', 'jalur': 'path'}
    with open(out / 'annotation_pairs.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=[csv_header[k] for k in line[0]]); w.writeheader()
        w.writerows({csv_header[k]: v for k, v in row.items()} for row in line)

    strict = lambda h: h == 'MENGANDUNG'
    lenient = lambda h: h != 'TIDAK MENGANDUNG'
    P = [(b['anotasi_label'] == 1, b['hasil']) for b in line]
    result = {'A_ketat': metrik(P, strict), 'A_longgar': metrik(P, lenient)}
    # Key B uses only the pairs that the review marked as certain.
    certain = [b for b in line if b['benar_tinjauan'] != 'MUNGKIN']
    result['B_ketat'] = metrik([(b['benar_tinjauan'] == 'MENGANDUNG', b['hasil']) for b in certain], strict)
    result['B_longgar'] = metrik([(b['benar_tinjauan'] == 'MENGANDUNG', b['hasil']) for b in certain], lenient)
    maybe = [b for b in line if b['benar_tinjauan'] == 'MUNGKIN']
    result['B_mungkin'] = dict(jumlah=len(maybe), dijawab_mungkin=sum(b['hasil'] == 'MUNGKIN MENGANDUNG' for b in maybe))
    three_class = sum((b['benar_tinjauan'] == 'MUNGKIN' and b['hasil'] == 'MUNGKIN MENGANDUNG') or
                 (b['benar_tinjauan'] == 'MENGANDUNG' and b['hasil'] == 'MENGANDUNG') or
                 (b['benar_tinjauan'] == 'TIDAK' and b['hasil'] == 'TIDAK MENGANDUNG') for b in line)
    result['B_tiga_kelas'] = dict(benar=three_class, total=len(line), akurasi=three_class / len(line))

    def per_recipe(matched):
        g = collections.defaultdict(list)
        for b in line: g[b['id']].append(matched(b))
        return sum(all(v) for v in g.values())
    result['resep_persis_A_ketat'] = per_recipe(lambda b: (b['anotasi_label'] == 1) == strict(b['hasil']))
    result['resep_persis_B_tiga_kelas'] = per_recipe(lambda b: {'MUNGKIN': 'MUNGKIN MENGANDUNG', 'MENGANDUNG': 'MENGANDUNG', 'TIDAK': 'TIDAK MENGANDUNG'}[b['benar_tinjauan']] == b['hasil'])

    per = {}
    for a in ALLERGENS:
        bb = [b for b in line if b['alergen'] == a]
        per[a] = dict(anotasi=metrik([(b['anotasi_label'] == 1, b['hasil']) for b in bb], strict),
                      tinjauan=metrik([(b['benar_tinjauan'] == 'MENGANDUNG', b['hasil']) for b in bb if b['benar_tinjauan'] != 'MUNGKIN'], strict),
                      mungkin=sum(b['hasil'] == 'MUNGKIN MENGANDUNG' for b in bb))
    result['per_alergen'] = per
    result['kategori'] = collections.Counter(b['kategori'] for b in line if b['kategori'])
    result['sebaran_hasil'] = collections.Counter(b['hasil'] for b in line)
    (out / 'annotation_summary.json').write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({k: result[k] for k in ('A_ketat', 'A_longgar', 'B_ketat', 'B_tiga_kelas', 'kategori')}, ensure_ascii=False))


if __name__ == '__main__':
    main()
