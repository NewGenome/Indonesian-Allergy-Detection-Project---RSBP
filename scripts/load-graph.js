// Usage: node --env-file=.env scripts/load-graph.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import neo4j from 'neo4j-driver';

const { NEO4J_URI = 'bolt://127.0.0.1:7687', NEO4J_USER = 'neo4j', NEO4J_PASSWORD } = process.env;
if (!NEO4J_PASSWORD) { console.error('NEO4J_PASSWORD belum diisi di .env'); process.exit(1); }

const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'neo4j');
const statement = ['1_knowledge.cypher', '2_recipes.cypher'].flatMap((nama) =>
  fs.readFileSync(path.join(folder, nama), 'utf8')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'))
    .map((l) => l.replace(/;$/, '')));

const driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));
const session = driver.session({ database: 'neo4j' });
try {
  await session.run('MATCH (n) CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 5000 ROWS');
  for (const q of statement) await session.run(q);
  const hasil = await session.run('MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n ORDER BY label');
  console.log(`Selesai: ${statement.length} statement.`);
  for (const r of hasil.records) console.log(`${r.get('label')}: ${r.get('n')}`);
} catch (e) {
  console.error('GAGAL:', e.message);
  process.exitCode = 1;
} finally {
  await session.close();
  await driver.close();
}
