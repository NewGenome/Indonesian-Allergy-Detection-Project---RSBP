# AlergiCek (aplikasi web)

Web untuk memeriksa alergen resep di atas knowledge base Neo4j proyek RSBP.
Backend Node.js (Express + neo4j-driver), frontend HTML/JS biasa tanpa build.

## Letak folder

Taruh folder ini sebagai `app/` di samping `docker-compose.yml` dan `neo4j/` milik proyek.

## Menjalankan

1. Nyalakan Neo4j dan muat data (lihat README proyek):

       docker compose up -d
       cypher-shell -u neo4j -p <sandi> -f neo4j/1_pengetahuan.cypher
       cypher-shell -u neo4j -p <sandi> -f neo4j/2_resep.cypher

2. Jalankan aplikasi (Node.js 20.6 atau lebih baru):

       cd app
       cp .env.example .env      # Windows: copy .env.example .env. Isi NEO4J_PASSWORD dengan sandi yang sama
       npm install
       npm start

3. Buka http://127.0.0.1:3000 di browser. Jangan membuka index.html langsung dari folder (alamat diawali C:/ atau file://), karena halaman akan kosong.

Server hanya mendengarkan `127.0.0.1`. Aplikasi ini tidak punya login, jadi jangan dibuka ke jaringan tanpa lapisan otentikasi.

## Halaman (3 tab)

| Tab | Isi |
|---|---|
| Beranda | Kolom cari: ketik sebagian nama (mis. "ren" menampilkan rendang). Hasil diberi warna menurut risiko |
| Daftar Resep | Semua resep, bisa disaring menurut nama dan tingkat risiko |
| Alergen Saya | Pilih alergen yang dihindari. Disimpan di browser (localStorage) dan dipakai Beranda dan Daftar Resep |

Klik resep untuk melihat bahan dan alergen di dalamnya. Jika ada alergen terdeteksi, panel di sisi kanan ("Kenapa terdeteksi?") menampilkan jalur dari bahan ke alergen beserta sumbernya.

Warna kartu: merah = risiko tinggi (KONFLIK), oranye = mungkin mengandung atau bahan belum jelas (MUNGKIN MENGANDUNG, INFORMASI TIDAK CUKUP), putih = tidak ada temuan (TIDAK DITEMUKAN). Putih berarti tidak ada temuan di basis pengetahuan, bukan jaminan aman. Bahan yang belum jelas sengaja diberi warna oranye, bukan putih.

## API

| Endpoint | Fungsi |
|---|---|
| `GET /api/alergen` | 12 kategori alergen |
| `GET /api/resep?q=&alergi=&risiko=&skip=` | Daftar resep dinilai terhadap `alergi` (kode dipisah koma). `risiko`: semua, tinggi, sedang, nol |
| `GET /api/resep/:id?alergi=` | Bahan, semua alergen terdeteksi beserta jalur dan sumber, dan status untuk `alergi` |

## Aturan penilaian

Sama dengan `neo4j/3_cek_alergen.cypher`: bahan opsional diabaikan; urutan KONFLIK, MUNGKIN MENGANDUNG,
INFORMASI TIDAK CUKUP, TIDAK DITEMUKAN. Untuk daftar resep, bahan yang terhubung ke alergen pilihan dihitung
sekali (lalu disimpan sementara di memori), kemudian tiap resep dinilai dari daftar bahannya.

## Catatan

- Belum diuji terhadap Neo4j yang berjalan. Yang sudah diuji: sintaks, server tanpa database, dan tampilan dengan API tiruan (cari, warna, simpan alergen, detail, panel alasan).
  Coba satu resep yang hasilnya sudah Anda ketahui dan bandingkan dengan `3_cek_alergen.cypher`.
- Jika koneksi gagal dengan pesan versi protokol, sesuaikan versi `neo4j-driver` di `package.json`
  dengan versi server Neo4j.
