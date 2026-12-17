// Check one recipe against the user's allergy list.
// Example parameters: :param resep => '0' and :param alergi => ['CHICKEN', 'PEANUT']
// Optional ingredients are ignored. Ingredients with the same urutan are choices (A / B).
// A hit line that has a safe choice is returned as pilihan_aman.
MATCH (r:Resep {id: $resep})
OPTIONAL MATCH (r)-[m:MEMAKAI]->(b:Bahan) WHERE NOT m.opsional
OPTIONAL MATCH p = (b)-[:ADALAH|MENGANDUNG*0..5]->(:Bahan)-[t:ALERGEN]->(a:Alergen)
  WHERE a.kode IN $alergi
WITH r, m.urutan AS urutan, b, collect(CASE WHEN p IS NULL THEN null ELSE {
       alergen: a.kode, pasti: t.pasti, jalur: [n IN nodes(p) | coalesce(n.nama, n.kode)], sumber: t.sumber} END) AS temuan
WITH r, urutan, collect({bahan: b.nama, temuan: temuan}) AS pilihan
WITH r, urutan, pilihan,
     all(x IN pilihan WHERE size(x.temuan) > 0) AS kena,
     all(x IN pilihan WHERE any(t IN x.temuan WHERE t.pasti)) AS pasti
WITH r,
     collect(CASE WHEN urutan IS NOT NULL AND kena THEN {urutan: urutan, pasti: pasti, pilihan: pilihan} END) AS baris_kena,
     collect(CASE WHEN urutan IS NOT NULL AND NOT kena AND any(x IN pilihan WHERE size(x.temuan) > 0) THEN {
       urutan: urutan,
       pakai: [x IN pilihan WHERE size(x.temuan) = 0 | x.bahan],
       hindari: [x IN pilihan WHERE size(x.temuan) > 0 | x.bahan]} END) AS pilihan_aman
RETURN r.nama AS resep,
       CASE WHEN any(k IN baris_kena WHERE k.pasti) THEN 'MENGANDUNG'
            WHEN size(baris_kena) > 0 THEN 'MUNGKIN MENGANDUNG'
            ELSE 'TIDAK MENGANDUNG' END AS hasil,
       baris_kena AS temuan,
       pilihan_aman;
