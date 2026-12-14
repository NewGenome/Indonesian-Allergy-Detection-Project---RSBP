// AlergiCek: server web untuk memeriksa alergen resep di knowledge base Neo4j.
// Semua query memakai parameter (tidak ada penyambungan string ke Cypher).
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

const driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));

async function run(cypher, params = {}) {
  const session = driver.session({ defaultAccessMode: neo4j.session.READ });
  try {
    const res = await session.run(cypher, params);
    return res.records.map((r) => r.toObject());
  } finally {
    await session.close();
  }
}

const uniq = (a) => [...new Set(a)];
const UKURAN_HALAMAN = 40;

// Kelompok warna: merah = tinggi, oranye = mungkin atau belum jelas, putih = tidak ada temuan.
const KELOMPOK = {
  'KONFLIK': 'tinggi',
  'MUNGKIN MENGANDUNG': 'sedang',
  'INFORMASI TIDAK CUKUP': 'sedang',
  'TIDAK DITEMUKAN': 'nol',
};

// Aturan sama dengan neo4j/3_cek_alergen.cypher:
// KONFLIK > MUNGKIN MENGANDUNG > INFORMASI TIDAK CUKUP > TIDAK DITEMUKAN.
function hitungHasil(temuan, belumJelas, jumlahKemungkinan = 0) {
  if (temuan.some((t) => t.pasti === true)) return 'KONFLIK';
  if (temuan.length > 0 || jumlahKemungkinan > 0) return 'MUNGKIN MENGANDUNG';
  if (belumJelas.length > 0) return 'INFORMASI TIDAK CUKUP';
  return 'TIDAK DITEMUKAN';
}

// ---- Alergen (daftar tetap, disimpan di memori) ----
let cacheAlergen = null;
async function daftarAlergen() {
  cacheAlergen ??= await run('MATCH (a:Alergen) RETURN a.kode AS kode, a.nama AS nama ORDER BY a.nama');
  return cacheAlergen;
}
async function bacaAlergi(mentah) {
  const dikenal = (await daftarAlergen()).map((a) => a.kode);
  return uniq(String(mentah ?? '').split(',').map((s) => s.trim()).filter((k) => dikenal.includes(k)));
}

// ---- Penilaian risiko untuk daftar resep ----
// Tahap 1: bahan mana yang terhubung ke alergen pilihan (lewat ADALAH / MENGANDUNG, maksimal 5 langkah).
// Tahap 2: tiap resep dinilai dari daftar bahan non-opsionalnya. Hasilnya sama dengan query pemeriksaan satu resep.
const BAHAN_BERALERGEN = `
MATCH (b:Bahan)-[:ADALAH|MENGANDUNG*0..5]->(:Bahan)-[t:ALERGEN]->(a:Alergen)
WHERE a.kode IN $alergi
WITH b, collect(t.pasti) AS ps
RETURN b.nama AS nama, any(x IN ps WHERE x = true) AS pasti`;

const DAFTAR_NILAI = `
MATCH (r:Resep) WHERE $q = '' OR toLower(r.nama) CONTAINS toLower($q)
OPTIONAL MATCH (r)-[m:MEMAKAI]->(b:Bahan) WHERE NOT m.opsional
WITH r, collect(b.nama) AS bahan
RETURN r.id AS id, r.nama AS nama,
  CASE WHEN any(x IN bahan WHERE x IN $pasti) THEN 'KONFLIK'
       WHEN any(x IN bahan WHERE x IN $mungkin) THEN 'MUNGKIN MENGANDUNG'
       WHEN any(x IN bahan WHERE x IN $belum) THEN 'INFORMASI TIDAK CUKUP'
       ELSE 'TIDAK DITEMUKAN' END AS hasil`;

const cacheRisiko = new Map(); // kunci: kode alergi terurut. Isi basis pengetahuan tetap, jadi aman di-cache.
async function petaRisiko(alergi) {
  const kunci = [...alergi].sort().join(',');
  const ada = cacheRisiko.get(kunci);
  if (ada && Date.now() - ada.t < 5 * 60 * 1000) return ada.data;
  const kena = await run(BAHAN_BERALERGEN, { alergi });
  const belum = await run('MATCH (b:Bahan) WHERE b.jelas = false RETURN b.nama AS nama');
  // Bahan labil (tanpa jenis) yang kandidatnya termasuk alergi pengguna: dihitung sebagai "mungkin".
  const labil = await run(
    `MATCH (b:Bahan) WHERE NOT (b)-[:ALERGEN]->() AND NOT (b)-[:ADALAH|MENGANDUNG*1..5]->()-[:ALERGEN]->() AND coalesce(b.bebas_labil, false) = false
     MATCH (l:Labil) WHERE any(t IN split(b.nama, ' ') WHERE t = l.teks)
     MATCH (l)-[:MUNGKIN_DARI]->(a:Alergen) WHERE a.kode IN $alergi
     RETURN DISTINCT b.nama AS nama`, { alergi });
  const data = {
    pasti: kena.filter((k) => k.pasti).map((k) => k.nama),
    mungkin: [...kena.map((k) => k.nama), ...labil.map((k) => k.nama)],
    belum: belum.map((b) => b.nama),
  };
  if (cacheRisiko.size > 50) cacheRisiko.clear();
  cacheRisiko.set(kunci, { t: Date.now(), data });
  return data;
}

// ---- Detail satu resep: semua alergen yang terdeteksi, lengkap dengan jalurnya ----
const CEK = `
MATCH (r:Resep {id: $resep})
OPTIONAL MATCH (r)-[m:MEMAKAI]->(b:Bahan) WHERE NOT m.opsional
OPTIONAL MATCH p = (b)-[:ADALAH|MENGANDUNG*0..5]->(:Bahan)-[t:ALERGEN]->(a:Alergen)
  WHERE a.kode IN $alergi
WITH r, b, m, collect(CASE WHEN p IS NULL THEN null ELSE {
    alergen: a.kode, nama: a.nama, pasti: t.pasti, bahan: b.nama, teks: m.teks_asli,
    jalur: [n IN nodes(p) | coalesce(n.nama, n.kode)],
    relasi: [x IN relationships(p) | {tipe: type(x), sumber: coalesce(x.sumber, [])}]
  } END) AS temuan
WITH r, collect(temuan) AS semua,
     collect(CASE WHEN b.jelas = false THEN {nama: b.nama, teks: m.teks_asli} END) AS belum_jelas
RETURN r.nama AS resep, reduce(x = [], t IN semua | x + t) AS temuan, belum_jelas`;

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
  res.json(await daftarAlergen());
}));

// Daftar resep, dinilai terhadap alergi pengguna.
// Parameter: q (nama mengandung), alergi (kode dipisah koma), risiko (semua|tinggi|sedang|nol), skip.
app.get('/api/resep', wrap(async (req, res) => {
  const q = String(req.query.q ?? '').trim().slice(0, 80);
  const alergi = await bacaAlergi(req.query.alergi);
  const risiko = ['tinggi', 'sedang', 'nol'].includes(req.query.risiko) ? req.query.risiko : 'semua';
  const skip = Math.max(0, Number.parseInt(req.query.skip, 10) || 0);

  let items;
  if (!alergi.length) {
    items = (await run(
      `MATCH (r:Resep) WHERE $q = '' OR toLower(r.nama) CONTAINS toLower($q)
       RETURN r.id AS id, r.nama AS nama`, { q })).map((r) => ({ ...r, hasil: null }));
  } else {
    items = await run(DAFTAR_NILAI, { q, ...(await petaRisiko(alergi)) });
  }
  items.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  let hitung = null;
  if (alergi.length) {
    hitung = { tinggi: 0, sedang: 0, nol: 0 };
    for (const it of items) hitung[KELOMPOK[it.hasil]]++;
  }
  const tersaring = risiko === 'semua' || !alergi.length ? items : items.filter((it) => KELOMPOK[it.hasil] === risiko);
  res.json({
    total: tersaring.length,
    ada_lagi: skip + UKURAN_HALAMAN < tersaring.length,
    hitung,
    items: tersaring.slice(skip, skip + UKURAN_HALAMAN),
  });
}));

app.get('/api/resep/:id', wrap(async (req, res) => {
  const id = String(req.params.id).slice(0, 20);
  const alergi = await bacaAlergi(req.query.alergi);
  const semuaKode = (await daftarAlergen()).map((a) => a.kode);

  const [info] = await run(
    `MATCH (r:Resep {id: $id})
     OPTIONAL MATCH (r)-[m:MEMAKAI]->(b:Bahan)
     WITH r, m, b ORDER BY m.urutan
     RETURN r.nama AS nama,
            coalesce(r.langkah, []) AS langkah,
            [(r)-[:TERMASUK_KELAS]->(k:Kelas) | k.kode][0] AS kelas,
            collect(CASE WHEN b IS NULL THEN null ELSE {
              nama: b.nama, teks_asli: m.teks_asli, opsional: m.opsional, jelas: b.jelas } END) AS bahan`, { id });
  if (!info) return res.status(404).json({ error: 'Resep tidak ditemukan.' });

  const [cek] = await run(CEK, { resep: id, alergi: semuaKode });

  // Hilangkan temuan kembar (bahan yang sama muncul di beberapa baris resep).
  const lihat = new Set();
  const temuan = cek.temuan.filter((t) => {
    const k = `${t.alergen}|${t.bahan}|${t.jalur.join('>')}`;
    return lihat.has(k) ? false : lihat.add(k);
  });
  const belumJelas = [...new Map(cek.belum_jelas.map((b) => [b.nama, b])).values()];

  // Bahan labil (tanpa jenis) yang belum terhubung ke alergen: tampilkan kandidatnya saja, bukan klaim.
  const kemungkinan = await run(
    `MATCH (r:Resep {id: $id})-[:MEMAKAI]->(b:Bahan)
     WHERE NOT (b)-[:ALERGEN]->() AND NOT (b)-[:ADALAH|MENGANDUNG*1..5]->()-[:ALERGEN]->() AND coalesce(b.bebas_labil, false) = false
     MATCH (l:Labil) WHERE any(t IN split(b.nama, ' ') WHERE t = l.teks)
     MATCH (l)-[rel:MUNGKIN_DARI]->(a:Alergen)
     WITH b, l, collect(DISTINCT {kode: a.kode, nama: a.nama, sumber: rel.sumber}) AS kandidat
     RETURN b.nama AS bahan, l.teks AS kata, kandidat
     ORDER BY bahan, kata`, { id });

  const idSumber = uniq(temuan.flatMap((t) => t.relasi.flatMap((r) => r.sumber)));
  const sumber = idSumber.length
    ? await run('MATCH (s:Sumber) WHERE s.id IN $ids RETURN s.id AS id, s.judul AS judul, s.tautan AS tautan ORDER BY s.id',
        { ids: idSumber })
    : [];

  // Status untuk alergi pengguna saja (null jika pengguna belum memilih alergen).
  const hasil = alergi.length
    ? hitungHasil(temuan.filter((t) => alergi.includes(t.alergen)), belumJelas,
        kemungkinan.filter((k) => k.kandidat.some((a) => alergi.includes(a.kode))).length)
    : null;

  res.json({ id, nama: info.nama, kelas: info.kelas, langkah: info.langkah, bahan: info.bahan, temuan, belum_jelas: belumJelas, kemungkinan, sumber, hasil });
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
