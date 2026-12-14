// Memuat ulang graph RSBP dari snapshot neo4j/6_kondisi_terkini.cypher.
// PERINGATAN: menghapus seluruh isi database sebelum memuat. Jalankan hanya di database yang memang mau diganti.
// Pemakaian: node --env-file=.env scripts/muat-graph.js
const fs = require('fs');
const path = require('path');
const neo4j = require('neo4j-driver');

const { NEO4J_URI = 'bolt://127.0.0.1:7687', NEO4J_USER = 'neo4j', NEO4J_PASSWORD } = process.env;
if (!NEO4J_PASSWORD) { console.error('NEO4J_PASSWORD belum diisi di .env'); process.exit(1); }

const berkas = path.join(__dirname, '..', 'neo4j', '6_kondisi_terkini.cypher');
const statement = fs.readFileSync(berkas, 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'))
  .map((l) => l.replace(/;$/, ''));

(async () => {
  const driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));
  const session = driver.session({ database: 'neo4j' });
  try {
    await session.run('MATCH (n) DETACH DELETE n');
    for (const q of statement) await session.run(q);
    const hasil = await session.run('MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n ORDER BY label');
    console.log(`Selesai: ${statement.length} statement.`);
    for (const r of hasil.records) console.log(`${r.get('label')}: ${r.get('n')}`);
  } finally {
    await session.close();
    await driver.close();
  }
})().catch((e) => { console.error('GAGAL:', e.message); process.exit(1); });
