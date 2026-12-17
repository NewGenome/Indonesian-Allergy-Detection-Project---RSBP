// AlergiCek API
import express from 'express';
import neo4j from 'neo4j-driver';

const {
  NEO4J_URI = 'bolt://127.0.0.1:7687',
  NEO4J_USER = 'neo4j',
  NEO4J_PASSWORD,
  PORT = '3000',
} = process.env;

if (!NEO4J_PASSWORD) {
  console.error('NEO4J_PASSWORD belum diisi. Salin .env.example ke .env dan isi kata sandinya.');
  process.exit(1);
}

const driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD), { disableLosslessIntegers: true });

async function run(cypher, params = {}) {
  const session = driver.session({ defaultAccessMode: neo4j.session.READ });
  try {
    const res = await session.run(cypher, params);
    return res.records.map((r) => r.toObject());
  } finally {
    await session.close();
  }
}

const unique = (items) => [...new Set(items)];
const PAGE_SIZE = 40;
const CACHE_TTL = 5 * 60 * 1000;

const RISK_GROUP = {
  'MENGANDUNG': 'tinggi',
  'MUNGKIN MENGANDUNG': 'sedang',
  'TIDAK MENGANDUNG': 'nol',
};

// Score one recipe. A line is hit only if all its choices are hit.
function scoreLine(lines) {
  const hit = lines.filter((line) => line.choices.every((x) => x.hit));
  const result = hit.some((line) => line.choices.every((x) => x.pasti)) ? 'MENGANDUNG'
    : hit.length ? 'MUNGKIN MENGANDUNG' : 'TIDAK MENGANDUNG';
  const safeChoices = lines
    .filter((line) => !line.choices.every((x) => x.hit) && line.choices.some((x) => x.hit))
    .map((line) => ({
      urutan: line.urutan,
      pakai: line.choices.filter((x) => !x.hit).map((x) => x.bahan),
      hindari: line.choices.filter((x) => x.hit).map((x) => x.bahan),
    }));
  return { result, safeChoices };
}

// Same urutan means choices (A / B). Optional ingredients are ignored.
function groupLines(usages, ingredientStatus) {
  const linesByUrutan = new Map();
  for (const m of usages) {
    if (m.opsional) continue;
    if (!linesByUrutan.has(m.urutan)) linesByUrutan.set(m.urutan, []);
    const choices = linesByUrutan.get(m.urutan);
    if (choices.some((x) => x.bahan === m.bahan)) continue;
    choices.push({ bahan: m.bahan, ...ingredientStatus(m) });
  }
  return [...linesByUrutan].sort((a, b) => a[0] - b[0]).map(([urutan, choices]) => ({ urutan, choices }));
}

function cache() {
  const store = new Map();
  return async (key, fetch) => {
    const cached = store.get(key);
    if (cached && Date.now() - cached.t < CACHE_TTL) return cached.data;
    const data = await fetch();
    if (store.size > 50) store.clear();
    store.set(key, { t: Date.now(), data });
    return data;
  };
}
const cacheAllergen = cache();
const cacheStructure = cache();
const cacheIngredient = cache();

const listAllergens = () => cacheAllergen('all',
  () => run('MATCH (a:Alergen) RETURN a.kode AS kode, a.nama AS nama ORDER BY a.nama'));

async function readAllergies(raw) {
  const known = (await listAllergens()).map((a) => a.kode);
  return unique(String(raw ?? '').split(',').map((s) => s.trim()).filter((k) => known.includes(k)));
}

// Recipe structure is cached. Ingredients linked to allergens are cached per allergen combination.
const STRUCTURE_QUERY = `
MATCH (r:Resep)
OPTIONAL MATCH (r)-[m:MEMAKAI]->(b:Bahan)
RETURN r.id AS id, r.nama AS nama,
       collect(CASE WHEN m IS NULL THEN null ELSE {urutan: m.urutan, bahan: b.nama, opsional: m.opsional} END) AS memakai`;

const INGREDIENT_ALLERGEN_QUERY = `
MATCH (b:Bahan)-[:ADALAH|MENGANDUNG*0..5]->(:Bahan)-[t:ALERGEN]->(a:Alergen)
WHERE a.kode IN $allergies
WITH b, collect(t.pasti) AS flags
RETURN b.nama AS nama, any(x IN flags WHERE x = true) AS pasti`;

async function scoreAll(allergies) {
  const structure = await cacheStructure('all', () => run(STRUCTURE_QUERY));
  const key = [...allergies].sort().join(',');
  const ingredientFlags = await cacheIngredient(key, async () =>
    new Map((await run(INGREDIENT_ALLERGEN_QUERY, { allergies })).map((k) => [k.nama, k.pasti])));
  return structure.map((r) => {
    const lines = groupLines(r.memakai, (m) => ({
      hit: ingredientFlags.has(m.bahan),
      pasti: ingredientFlags.get(m.bahan) === true,
    }));
    return { id: r.id, nama: r.nama, hasil: scoreLine(lines).result };
  });
}

const DETAIL_QUERY = `
MATCH (r:Resep {id: $id})
OPTIONAL MATCH (r)-[m:MEMAKAI]->(b:Bahan)
OPTIONAL MATCH p = (b)-[:ADALAH|MENGANDUNG*0..5]->(:Bahan)-[t:ALERGEN]->(a:Alergen)
WITH r, m, b, collect(CASE WHEN p IS NULL THEN null ELSE {
    alergen: a.kode, nama: a.nama, pasti: t.pasti,
    jalur: [n IN nodes(p) | coalesce(n.nama, n.kode)],
    relasi: [x IN relationships(p) | {tipe: type(x), sumber: coalesce(x.sumber, [])}]
  } END) AS temuan
ORDER BY m.urutan, b.nama
RETURN r.nama AS nama,
       collect(CASE WHEN m IS NULL THEN null ELSE {
         urutan: m.urutan, bahan: b.nama, teks: m.teks, teks_asli: m.teks_asli, opsional: m.opsional, temuan: temuan
       } END) AS memakai`;

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});
app.use(express.static('public'));

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

app.get('/api/alergen', wrap(async (req, res) => {
  res.json(await listAllergens());
}));

// Query params: q (name), alergi (comma-separated), risiko (semua|tinggi|sedang|nol), skip.
app.get('/api/resep', wrap(async (req, res) => {
  const q = String(req.query.q ?? '').trim().slice(0, 80).toLowerCase();
  const allergies = await readAllergies(req.query.alergi);
  const risk = ['tinggi', 'sedang', 'nol'].includes(req.query.risiko) ? req.query.risiko : 'semua';
  const skip = Math.max(0, Number.parseInt(req.query.skip, 10) || 0);

  const all = allergies.length
    ? await scoreAll(allergies)
    : (await cacheStructure('all', () => run(STRUCTURE_QUERY))).map((r) => ({ id: r.id, nama: r.nama, hasil: null }));
  const items = all.filter((r) => !q || r.nama.toLowerCase().includes(q))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  let counts = null;
  if (allergies.length) {
    counts = { tinggi: 0, sedang: 0, nol: 0 };
    for (const it of items) counts[RISK_GROUP[it.hasil]]++;
  }
  const filtered = risk === 'semua' || !allergies.length ? items : items.filter((it) => RISK_GROUP[it.hasil] === risk);
  res.json({
    total: filtered.length,
    ada_lagi: skip + PAGE_SIZE < filtered.length,
    hitung: counts,
    items: filtered.slice(skip, skip + PAGE_SIZE),
  });
}));

app.get('/api/resep/:id', wrap(async (req, res) => {
  const id = String(req.params.id).slice(0, 20);
  const allergies = await readAllergies(req.query.alergi);

  const [info] = await run(DETAIL_QUERY, { id });
  if (!info) return res.status(404).json({ error: 'Resep tidak ditemukan.' });

  const ingredients = info.memakai.map(({ temuan: _findings, bahan: name, ...m }) => ({ nama: name, ...m }));

  // null when the user has not picked any allergen.
  let result = null;
  let safeChoices = [];
  if (allergies.length) {
    const lines = groupLines(info.memakai, (m) => {
      const matches = m.temuan.filter((x) => allergies.includes(x.alergen));
      return { hit: matches.length > 0, pasti: matches.some((x) => x.pasti === true) };
    });
    ({ result, safeChoices } = scoreLine(lines));
  }
  const textByLine = new Map(ingredients.map((b) => [b.urutan, b.teks]));
  const safeOrder = new Set(safeChoices.map((p) => p.urutan));

  // All allergens are returned, including ones outside the user's list. Duplicate findings are dropped.
  const seen = new Set();
  const findings = [];
  for (const m of info.memakai) {
    if (m.opsional) continue;
    for (const t of m.temuan) {
      const k = `${t.alergen}|${m.bahan}|${t.jalur.join('>')}`;
      if (seen.has(k)) continue;
      seen.add(k);
      findings.push({ ...t, bahan: m.bahan, teks: m.teks, urutan: m.urutan,
        bisa_dihindari: allergies.includes(t.alergen) && safeOrder.has(m.urutan) });
    }
  }

  const sourceIds = unique(findings.flatMap((t) => t.relasi.flatMap((r) => r.sumber)));
  const sources = sourceIds.length
    ? await run('MATCH (s:Sumber) WHERE s.id IN $ids RETURN s.id AS id, s.judul AS judul, s.tautan AS tautan ORDER BY s.id',
        { ids: sourceIds })
    : [];

  res.json({
    id,
    nama: info.nama,
    bahan: ingredients,
    temuan: findings,
    pilihan_aman: safeChoices.map((p) => ({ ...p, teks: textByLine.get(p.urutan) })),
    sumber: sources,
    hasil: result,
  });
}));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Gagal membaca basis pengetahuan. Pastikan Neo4j berjalan dan kata sandi benar.' });
});

const server = app.listen(Number(PORT), '127.0.0.1', () => {
  console.log(`AlergiCek berjalan di http://127.0.0.1:${PORT}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => { server.close(); await driver.close(); process.exit(0); });
}
