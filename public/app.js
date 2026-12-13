if (location.protocol === 'file:') {
  const box = document.createElement('div');
  box.className = 'w';
  box.append(Object.assign(document.createElement('h1'), { textContent: 'Aplikasi harus dibuka lewat server' }),
    Object.assign(document.createElement('p'), { textContent: 'Jalankan "npm start" di folder aplikasi, lalu buka http://127.0.0.1:3000 di browser. Membuka index.html langsung dari folder tidak akan berfungsi.' }));
  document.getElementById('app').append(box);
  throw new Error('Dibuka dari file://');
}

const app = document.getElementById('app');
const KUNCI = 'alergicek.alergen';
const state = { alergen: [], saya: new Set(), qDaftar: '', risikoDaftar: 'semua' };

const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
};

async function api(path) {
  const res = await fetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}

const errBox = (e) => h('div', { class: 'err', role: 'alert' }, e.message || 'Terjadi kesalahan.');
const amanTautan = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
const tundaPanggil = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function muatSaya() {
  try {
    const a = JSON.parse(localStorage.getItem(KUNCI) || '[]');
    return new Set(Array.isArray(a) ? a.filter((k) => typeof k === 'string') : []);
  } catch { return new Set(); }
}
function simpanSaya() {
  try { localStorage.setItem(KUNCI, JSON.stringify([...state.saya])); return true; } catch { return false; }
}
async function siapkan() {
  if (state.alergen.length) return;
  state.alergen = await api('/api/alergen');
  const kode = new Set(state.alergen.map((a) => a.kode));
  state.saya = new Set([...muatSaya()].filter((k) => kode.has(k)));
}
const paramAlergi = () => (state.saya.size ? `&alergi=${encodeURIComponent([...state.saya].join(','))}` : '');

const RISIKO = {
  'KONFLIK': ['r-tinggi', 'Risiko tinggi'],
  'MUNGKIN MENGANDUNG': ['r-sedang', 'Mungkin mengandung'],
  'INFORMASI TIDAK CUKUP': ['r-sedang', 'Bahan belum jelas'],
  'TIDAK DITEMUKAN': ['r-nol', 'Tidak ada temuan'],
};
const KETERANGAN = {
  'KONFLIK': 'Ditemukan alergen pasti dari daftar Anda pada bahan.',
  'MUNGKIN MENGANDUNG': 'Ada kaitan dengan alergen dari daftar Anda, tetapi belum pasti.',
  'INFORMASI TIDAK CUKUP': 'Tidak ada temuan, tetapi ada bahan yang belum jelas. Jangan dibaca sebagai aman.',
  'TIDAK DITEMUKAN': 'Tidak ada alergen dari daftar Anda pada bahan yang dikenali. Ini bukan jaminan aman, periksa juga label kemasan.',
};
const jenisSumber = (id) => (id.startsWith('SRC-DS-') ? 'Dataset, belum dipastikan per bahan'
  : id === 'SRC-TEKS-JELAS' ? 'Teks resep (internal)' : 'Rujukan');

function legenda() {
  return h('div', { class: 'legenda' },
    h('span', {}, h('span', { class: 'sw r-tinggi' }), 'Merah: risiko tinggi'),
    h('span', {}, h('span', { class: 'sw r-sedang' }), 'Oranye: mungkin atau bahan belum jelas'),
    h('span', {}, h('span', { class: 'sw r-nol' }), 'Putih: tidak ada temuan'));
}
function tanpaAlergenBox() {
  return h('div', { class: 'bx dashed' },
    h('div', { class: 'b' }, 'Anda belum memilih alergen'),
    h('div', { class: 't' }, 'Pilih alergen Anda di halaman daftar resep agar hasil menunjukkan risiko untuk Anda.'),
    h('a', { class: 'btn', href: '#/resep' }, 'Pilih alergen'));
}

function kartu(r) {
  const [kelas, label] = r.hasil ? RISIKO[r.hasil] : ['r-nol', null];
  return h('a', { class: `rc ${kelas}`, href: `#/lihat/${encodeURIComponent(r.id)}` },
    h('span', { class: 'b' }, r.nama), label ? h('span', { class: 'tag' }, label) : null);
}

function buatDaftar(ambil, saatHitung) {
  const info = h('div', { class: 't rl-info', 'aria-live': 'polite' });
  const list = h('div', { class: 'rl' });
  const lagi = h('button', { type: 'button', class: 'btn', hidden: true }, 'Muat lebih banyak');
  let skip = 0; let token = 0;
  async function muat(ulang) {
    const saya = ++token;
    if (ulang) { skip = 0; list.replaceChildren(); }
    const { q, risiko } = ambil();
    try {
      const r = await api(`/api/resep?q=${encodeURIComponent(q)}&risiko=${risiko}&skip=${skip}${paramAlergi()}`);
      if (saya !== token) return;
      skip += r.items.length;
      list.append(...r.items.map(kartu));
      info.textContent = r.total ? `${r.total} resep ditemukan` : 'Tidak ada resep yang cocok.';
      lagi.hidden = !r.ada_lagi;
      saatHitung?.(r.hitung);
    } catch (e) { info.replaceChildren(errBox(e)); }
  }
  lagi.addEventListener('click', () => muat(false));
  const kosongkan = (teks) => { token++; list.replaceChildren(); lagi.hidden = true; info.textContent = teks ?? ''; };
  return { el: h('div', { class: 'rl' }, info, list, lagi), muat, kosongkan };
}

function panelAlergen(saatUbah) {
  const status = h('div', { class: 't', role: 'status', 'aria-live': 'polite' });
  const kotak = [];
  const tulisStatus = (simpanOk) => {
    status.textContent = !simpanOk
      ? 'Tidak bisa menyimpan di browser ini (penyimpanan dinonaktifkan). Pilihan hanya berlaku selama halaman terbuka.'
      : state.saya.size ? `${state.saya.size} alergen dipilih. Tersimpan di browser ini.` : 'Belum ada alergen dipilih.';
  };
  const label = state.alergen.map((a) => {
    const kotakCentang = h('input', { type: 'checkbox', checked: state.saya.has(a.kode), onchange: (ev) => {
      if (ev.target.checked) state.saya.add(a.kode); else state.saya.delete(a.kode);
      tulisStatus(simpanSaya());
      saatUbah();
    } });
    kotak.push(kotakCentang);
    return h('label', { class: 'ck' }, kotakCentang, a.nama);
  });
  const hapus = h('button', { class: 'btn', type: 'button', onclick: () => {
    state.saya = new Set();
    kotak.forEach((k) => { k.checked = false; });
    tulisStatus(simpanSaya());
    saatUbah();
  } }, 'Hapus semua');
  tulisStatus(true);
  return h('aside', { class: 'bx a-side', 'aria-label': 'Alergen saya' },
    h('div', { class: 'b' }, 'Alergen saya'),
    h('div', { class: 't' }, 'Centang alergen yang perlu Anda hindari. Daftar resep langsung diberi warna.'),
    h('div', { class: 'grid' }, label),
    hapus, status,
    h('div', { class: 't' }, 'Hasil berasal dari basis pengetahuan dan tidak menggantikan label kemasan atau saran dokter.'));
}

async function viewDaftar() {
  const input = h('input', { id: 'cr', class: 'inp grow', type: 'search', autocomplete: 'off',
    placeholder: 'Cari resep, mis. ren untuk rendang', value: state.qDaftar });
  const chips = h('div', { class: 'fl', role: 'group', 'aria-label': 'Saring menurut risiko' });
  const petunjuk = h('div', { class: 't' }, 'Centang alergen Anda agar resep diberi warna menurut risikonya.');
  const kunci = legenda();
  let hitung = null;
  const daftar = buatDaftar(() => ({ q: input.value.trim(), risiko: state.risikoDaftar }), (hh) => { hitung = hh; gambarChips(); });
  const pilihan = [['semua', 'Semua'], ['tinggi', 'Risiko tinggi'], ['sedang', 'Mungkin / belum jelas'], ['nol', 'Tidak ada temuan']];
  function gambarChips() {
    chips.replaceChildren(...pilihan.map(([k, n]) => h('button', {
      type: 'button', class: `chip f-${k}${state.risikoDaftar === k ? ' on' : ''}`, 'aria-pressed': String(state.risikoDaftar === k),
      onclick: () => { state.risikoDaftar = k; gambarChips(); daftar.muat(true); } },
      hitung && k !== 'semua' ? `${n} (${hitung[k]})` : n)));
  }
  function segarkan() {
    const ada = state.saya.size > 0;
    if (!ada) state.risikoDaftar = 'semua';
    hitung = null;
    petunjuk.hidden = ada; chips.hidden = !ada; kunci.hidden = !ada;
    gambarChips();
    daftar.muat(true);
  }
  input.addEventListener('input', tundaPanggil(() => { state.qDaftar = input.value.trim(); daftar.muat(true); }, 300));
  if (!state.saya.size) state.risikoDaftar = 'semua';
  petunjuk.hidden = state.saya.size > 0; chips.hidden = !state.saya.size; kunci.hidden = !state.saya.size;
  gambarChips();
  daftar.muat(true);
  return h('div', { class: 'w' },
    h('div', {}, h('h1', {}, 'Daftar resep'),
      h('div', { class: 't' }, 'Ketik sebagian nama untuk mencari. Warna menunjukkan risiko menurut alergen yang Anda centang.')),
    h('div', { class: 'cols pg' },
      h('div', { class: 'm' },
        h('div', { class: 'fl' }, h('label', { for: 'cr', class: 'b' }, 'Cari resep'), input),
        petunjuk, chips, kunci, daftar.el),
      panelAlergen(segarkan)));
}

function rantai(t) {
  const el = [];
  t.jalur.forEach((n, i) => {
    el.push(h('span', { class: `nd${i === t.jalur.length - 1 ? ' end' : ''}` }, n));
    const r = t.relasi[i];
    if (r) el.push(h('span', { class: 'ed' }, `↓ ${r.tipe === 'ALERGEN' ? `ALERGEN (${t.pasti ? 'pasti' : 'mungkin'})` : r.tipe}`));
  });
  return h('div', { class: 'rantai' }, el);
}

function panelAlasan(d) {
  const grup = new Map();
  for (const t of d.temuan) {
    if (!grup.has(t.alergen)) grup.set(t.alergen, { kode: t.alergen, nama: t.nama, item: [] });
    grup.get(t.alergen).item.push(t);
  }
  const urut = [...grup.values()].sort((a, b) =>
    (state.saya.has(b.kode) - state.saya.has(a.kode)) || a.nama.localeCompare(b.nama, 'id'));
  return h('div', { class: 'bx' },
    h('div', { class: 'b' }, 'Kenapa terdeteksi?'),
    h('div', { class: 't' }, 'Jalur dari bahan resep ke alergen di basis pengetahuan.'),
    urut.map((g) => h('details', { open: state.saya.has(g.kode) },
      h('summary', {}, g.nama, ' ', h('span', { class: 'tag' }, state.saya.has(g.kode) ? 'Alergi Anda' : 'Di luar daftar Anda')),
      g.item.map((t) => h('div', { class: 'bx dashed kecil' },
        h('div', { class: 't' }, `Teks resep: ${t.teks ?? t.bahan}`),
        rantai(t),
        h('div', { class: 'fl' }, [...new Set(t.relasi.flatMap((r) => r.sumber))].map((s) => h('span', { class: 'chip' }, s))))))));
}

function panelSumber(d) {
  return h('div', { class: 'bx' },
    h('div', { class: 'b' }, 'Sumber yang dipakai'),
    h('div', { class: 'src-grid', tabindex: '0', role: 'region', 'aria-label': 'Daftar sumber, geser ke samping jika panjang' },
      d.sumber.map((s) => {
        const url = amanTautan(s.tautan);
        return h('div', { class: 'src' },
          h('b', {}, s.id), h('div', { class: 't' }, s.judul),
          h('span', { class: 'tag' }, jenisSumber(s.id)),
          url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 't' }, 'Buka tautan') : null);
      })));
}

async function viewLihat(id) {
  const d = await api(`/api/resep/${encodeURIComponent(id)}?${paramAlergi().slice(1)}`);
  const alergenBahan = new Map();
  for (const t of d.temuan) {
    if (!alergenBahan.has(t.bahan)) alergenBahan.set(t.bahan, new Set());
    alergenBahan.get(t.bahan).add(t.nama);
  }
  const alergenAda = new Map(d.temuan.map((t) => [t.alergen, t.nama]));

  let banner;
  if (d.hasil) {
    const [kelas, label] = RISIKO[d.hasil];
    banner = h('div', { class: `banner ${kelas}`, role: 'status' },
      h('div', { class: 'lbl' }, 'RISIKO UNTUK ANDA'), h('div', { class: 'st' }, label.toUpperCase()), h('div', {}, KETERANGAN[d.hasil]));
  } else banner = tanpaAlergenBox();

  const kiri = h('div', { class: 'm' }, banner,
    h('div', { class: 'bx' }, h('div', { class: 'b' }, 'Alergen dalam hidangan'),
      alergenAda.size
        ? h('div', { class: 'fl' }, [...alergenAda].map(([kode, nama]) =>
            h('span', { class: `chip${state.saya.has(kode) ? ' alergi-anda' : ''}` }, state.saya.has(kode) ? `${nama} (alergi Anda)` : nama)))
        : h('div', { class: 't' }, 'Tidak ada alergen terdeteksi pada bahan yang dikenali.'),
      d.belum_jelas.length ? h('div', { class: 't' }, `Bahan belum jelas: ${d.belum_jelas.map((b) => b.nama).join(', ')}. Isinya belum diketahui, jangan dibaca sebagai aman.`) : null),
    h('div', { class: 'bx' }, h('div', { class: 'b' }, `Bahan (${d.bahan.length})`),
      d.bahan.map((b) => h('div', { class: 'row' },
        h('span', {}, b.teks_asli || b.nama),
        h('span', { class: 'fl' },
          [...(alergenBahan.get(b.nama) ?? [])].map((n) => h('span', { class: 'tag' }, n)),
          b.opsional ? h('span', { class: 't' }, 'opsional, diabaikan') : null,
          b.jelas === false ? h('span', { class: 'tag' }, 'belum jelas') : null)))));

  return h('div', { class: 'w' },
    h('div', {},
      h('a', { class: 'back', href: '#/resep', onclick: (ev) => { ev.preventDefault(); history.length > 1 ? history.back() : (location.hash = '#/resep'); } }, '← Kembali'),
      h('h1', {}, d.nama)),
    h('div', { class: 'cols' }, kiri, d.temuan.length ? h('div', { class: 'a' }, panelAlasan(d)) : null),
    d.sumber.length ? panelSumber(d) : null);
}

async function route() {
  const [, nama, param] = location.hash.split('/');
  app.replaceChildren(h('p', { class: 'w t' }, 'Memuat…'));
  try {
    await siapkan();
    app.replaceChildren(nama === 'lihat' && param ? await viewLihat(decodeURIComponent(param)) : await viewDaftar());
  } catch (e) { app.replaceChildren(h('div', { class: 'w' }, errBox(e))); }
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
