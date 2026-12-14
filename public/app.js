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
const PESAN_GAGAL_SIMPAN = 'Tidak bisa menyimpan di browser ini (penyimpanan dinonaktifkan). Pilihan hanya berlaku selama halaman terbuka.';
const state = { alergen: [], saya: new Set(), alasanTerbuka: new Map(), qDaftar: '', risikoDaftar: 'semua' };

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
const namaAlergen = (a) => ({ 'Serealia mengandung gluten': 'Serealia', 'Susu, termasuk laktosa': 'Susu' }[a.nama] || a.nama);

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
    h('span', {}, h('span', { class: 'sw legenda-merah' }), 'Merah: alergen pasti dari daftar Anda'),
    h('span', {}, h('span', { class: 'sw legenda-oranye' }), 'Oranye: mungkin mengandung, atau bahan belum jelas'),
    h('span', {}, h('span', { class: 'sw legenda-putih' }), 'Putih: tidak ada temuan'));
}
function kartu(r) {
  const [kelas, label] = r.hasil ? RISIKO[r.hasil] : ['r-nol', null];
  const labelTampil = r.hasil === 'TIDAK DITEMUKAN' ? null : label;
  return h('a', { class: `rc ${kelas}`, href: `#/lihat/${encodeURIComponent(r.id)}` },
    h('span', { class: 'b' }, r.nama), labelTampil ? h('span', { class: 'tag' }, labelTampil) : null);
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
      ? PESAN_GAGAL_SIMPAN
      : state.saya.size ? `${state.saya.size} alergen dipilih. Tersimpan di browser ini.` : 'Belum ada alergen dipilih.';
  };
  const label = state.alergen.map((a) => {
    const kotakCentang = h('input', { type: 'checkbox', checked: state.saya.has(a.kode), onchange: (ev) => {
      if (ev.target.checked) state.saya.add(a.kode); else state.saya.delete(a.kode);
      tulisStatus(simpanSaya());
      saatUbah();
    } });
    kotak.push(kotakCentang);
    return h('label', { class: 'ck' }, kotakCentang, namaAlergen(a));
  });
  const hapus = h('button', { class: 'btn hapus-semua', type: 'button', onclick: () => {
    state.saya = new Set();
    kotak.forEach((k) => { k.checked = false; });
    tulisStatus(simpanSaya());
    saatUbah();
  } }, 'Hapus Semua');
  tulisStatus(true);
  return h('aside', { class: 'bx a-side', 'aria-label': 'Alergen saya' },
    h('div', { class: 'b' }, 'Alergen saya'),
    h('div', { class: 't' }, 'Centang alergen yang perlu Anda hindari. Daftar resep langsung diberi warna.'),
    h('div', { class: 'grid' }, label),
    hapus, status,
    h('div', { class: 't' }, 'Hasil berasal dari basis pengetahuan dan tidak menggantikan label kemasan atau saran dokter.'));
}

function panelAlergenDetail(saatUbah) {
  const status = h('div', { class: 't detail-alergen-status', role: 'status', 'aria-live': 'polite', hidden: true });
  const pilihan = state.alergen.map((a) => h('label', { class: 'detail-alergen-option' },
    h('input', {
      type: 'checkbox',
      checked: state.saya.has(a.kode),
      'data-kode': a.kode,
      onchange: (ev) => {
        if (ev.target.checked) state.saya.add(a.kode); else state.saya.delete(a.kode);
        saatUbah(a.kode, simpanSaya());
      },
    }),
    namaAlergen(a)));
  return h('div', { class: 'detail-alergen', role: 'group', 'aria-label': 'Pilih alergen untuk penilaian risiko' },
    h('div', { class: 'detail-alergen-title' }, 'Sesuaikan alergen:'),
    h('div', { class: 'detail-alergen-options' }, pilihan),
    status);
}

async function viewDaftar() {
  const input = h('input', { id: 'cr', class: 'inp', type: 'search', autocomplete: 'off',
    placeholder: 'Cari resep, mis. ren untuk rendang', value: state.qDaftar });
  const chips = h('div', { class: 'fl', role: 'group', 'aria-label': 'Saring menurut risiko' });
  const petunjuk = h('div', { class: 't' }, state.saya.size
    ? 'Resep diberi warna menurut alergen yang Anda pilih.'
    : 'Belum ada alergen dipilih; pilih alergen untuk mengaktifkan filter risiko.');
  const kunci = legenda();
  let hitung = null;
  const daftar = buatDaftar(() => ({ q: input.value.trim(), risiko: state.risikoDaftar }), (hh) => { hitung = hh; gambarChips(); });
  const pilihan = [['semua', 'Semua'], ['tinggi', 'Risiko tinggi'], ['sedang', 'Mungkin / belum jelas'], ['nol', 'Tidak ada temuan']];
  function gambarChips() {
    const adaAlergen = state.saya.size > 0;
    chips.replaceChildren(...pilihan.map(([k, n]) => h('button', {
      type: 'button', class: `chip f-${k}${state.risikoDaftar === k ? ' on' : ''}`, 'aria-pressed': String(state.risikoDaftar === k),
      disabled: k !== 'semua' && !adaAlergen,
      onclick: () => { state.risikoDaftar = k; gambarChips(); daftar.muat(true); } },
      hitung && k !== 'semua' ? `${n} (${hitung[k]})` : n)));
  }
  function segarkan() {
    const ada = state.saya.size > 0;
    if (!ada) state.risikoDaftar = 'semua';
    petunjuk.textContent = ada
      ? 'Resep diberi warna menurut alergen yang Anda pilih.'
      : 'Belum ada alergen dipilih; pilih alergen untuk mengaktifkan filter risiko.';
    hitung = null;
    petunjuk.hidden = ada;
    gambarChips();
    daftar.muat(true);
  }
  input.addEventListener('input', tundaPanggil(() => { state.qDaftar = input.value.trim(); daftar.muat(true); }, 300));
  if (!state.saya.size) state.risikoDaftar = 'semua';
  petunjuk.hidden = state.saya.size > 0;
  gambarChips();
  daftar.muat(true);
  return h('div', { class: 'w' },
    h('div', {}, h('h1', {}, 'Daftar Resep'),
      h('div', { class: 't' }, 'Ketik sebagian nama untuk mencari. Warna menunjukkan risiko menurut alergen yang Anda centang.')),
    h('div', { class: 'cols pg' },
      h('div', { class: 'm' },
      h('div', { class: 'fl' }, h('div', { class: 'search-box grow' }, input)),
        petunjuk, chips, kunci, daftar.el),
      panelAlergen(segarkan)));
}

function rantai(t) {
  const el = [];
  t.jalur.forEach((n, i) => {
    el.push(h('span', { class: `nd${i === t.jalur.length - 1 ? ' end' : ''}` }, n));
    const r = t.relasi[i];
    if (r) el.push(h('span', { class: 'ed' },
      h('span', { class: 'ed-label' }, r.tipe === 'ALERGEN' ? `ALERGEN (${t.pasti ? 'pasti' : 'mungkin'})` : r.tipe)));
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
  const detail = urut.map((g) => {
    const alergiAnda = state.saya.has(g.kode);
    if (!state.alasanTerbuka.has(g.kode) && alergiAnda) state.alasanTerbuka.set(g.kode, true);
    const open = state.alasanTerbuka.has(g.kode) ? state.alasanTerbuka.get(g.kode) : alergiAnda;
    return h('details', {
      open,
      'data-kode': g.kode,
      ontoggle: (ev) => state.alasanTerbuka.set(g.kode, ev.currentTarget.open),
    },
    h('summary', {}, g.nama, ' ', h('span', { class: `tag${alergiAnda ? ' alergi-anda' : ''}` }, alergiAnda ? 'Alergi Anda' : 'Di luar daftar Anda')),
    g.item.map((t) => {
      const sumber = [...new Set(t.relasi.flatMap((r) => r.sumber))];
      return h('div', { class: 'alasan-langkah' },
        h('div', { class: 't' }, `Teks resep: ${t.teks ?? t.bahan}`),
        rantai(t),
        h('div', { class: 'rantai-sumber' },
          sumber.map((s) => h('span', { class: 'rantai-sumber-item' }, s))));
    }));
  });
  const belum = (d.kemungkinan ?? []).map((k) => h('details', { class: 'alasan-belum' },
    h('summary', {}, `Bahan "${k.bahan}" `, h('span', { class: 'tag' }, 'Belum jelas jenisnya')),
    k.kandidat.map((a) => {
      const alergiAnda = state.saya.has(a.kode);
      return h('div', { class: 'alasan-langkah' },
        h('div', { class: 't' }, `Kandidat: ${a.nama}${alergiAnda ? ' (alergi Anda)' : ''}`),
        h('div', { class: 'rantai' }, [
          h('span', { class: 'nd' }, k.bahan),
          h('span', { class: 'ed' }, h('span', { class: 'ed-label' }, 'mengandung kata')),
          h('span', { class: 'nd' }, k.kata),
          h('span', { class: 'ed' }, h('span', { class: 'ed-label' }, 'MUNGKIN_DARI')),
          h('span', { class: 'nd end' }, a.nama)]),
        h('div', { class: 'rantai-sumber' },
          h('span', { class: 'rantai-sumber-item' }, a.sumber || 'SRC-MENDELEY')));
    })));
  return h('div', { class: 'bx panel-alasan' },
    h('div', { class: 'b' }, 'Kenapa terdeteksi?'),
    h('div', { class: 't' }, 'Jalur dari bahan resep ke alergen di basis pengetahuan.'),
    detail,
    belum.length ? h('div', { class: 'b' }, 'Kenapa mungkin?') : null,
    ...belum);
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
  let tokenPerubahan = 0;
  const segarkanHasil = async (kode, simpanOk) => {
    const token = ++tokenPerubahan;
    const posisiScroll = window.scrollY;
    try {
      app.querySelectorAll('.panel-alasan details[data-kode]').forEach((detail) => {
        state.alasanTerbuka.set(detail.getAttribute('data-kode'), detail.open);
      });
      const halaman = await viewLihat(id);
      if (token !== tokenPerubahan) return;
      app.replaceChildren(halaman);
      window.scrollTo(0, posisiScroll);
      if (!simpanOk) {
        const status = app.querySelector('.detail-alergen-status');
        if (status) {
          status.hidden = false;
          status.textContent = PESAN_GAGAL_SIMPAN;
        }
      }
      const kotak = [...app.querySelectorAll('.detail-alergen-option input')]
        .find((el) => el.getAttribute('data-kode') === kode);
      kotak?.focus({ preventScroll: true });
    } catch (e) {
      if (token === tokenPerubahan) app.replaceChildren(h('div', { class: 'w' }, errBox(e)));
    }
  };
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
  } else banner = h('div', { class: 'banner r-nol', role: 'status' },
    h('div', { class: 'lbl' }, 'RISIKO UNTUK ANDA'),
    h('div', { class: 'st' }, 'BELUM DINILAI'),
    h('div', {}, 'Belum ada alergen dipilih, sehingga risiko belum dapat dinilai.'));

  const belumAnotasi = d.kelas === 'U_belum_diketahui'
    ? h('div', { class: 'banner r-sedang', role: 'note' },
        h('div', { class: 'lbl' }, 'BELUM DIANOTASI'),
        h('div', {}, 'Resep ini belum punya anotasi alergen. Hasil cek hanya dari bahan yang sudah dikenali, jangan dibaca sebagai aman.'))
    : null;

  const kemungkinanTampil = (d.kemungkinan ?? []).filter((k) => k.kandidat.some((a) => state.saya.has(a.kode)));

  const kiri = h('div', { class: 'm' }, belumAnotasi, banner, panelAlergenDetail(segarkanHasil),
    h('div', { class: 'bx' }, h('div', { class: 'b' }, 'Alergen dalam hidangan'),
      alergenAda.size
        ? h('div', { class: 'fl' }, [...alergenAda].map(([kode, nama]) =>
            h('span', { class: `chip${state.saya.has(kode) ? ' alergi-anda' : ''}` }, state.saya.has(kode) ? `${nama} (alergi Anda)` : nama)))
        : h('div', { class: 't' }, 'Tidak ada alergen terdeteksi pada bahan yang dikenali.'),
      kemungkinanTampil.length ? h('div', { class: 't' }, kemungkinanTampil.map((k) =>
        h('div', {}, `Bahan "${k.bahan}" belum jelas jenisnya (kata "${k.kata}"). Bisa mengandung: ${k.kandidat.filter((a) => state.saya.has(a.kode)).map((a) => a.nama).join(', ')}. Jangan dibaca sebagai aman.`))) : null,
      d.belum_jelas.length ? h('div', { class: 't' }, `Bahan belum jelas: ${d.belum_jelas.map((b) => b.nama).join(', ')}. Isinya belum diketahui, jangan dibaca sebagai aman.`) : null),
    h('div', { class: 'bx' }, h('div', { class: 'b' }, `Bahan (${d.bahan.length})`),
      d.bahan.map((b) => h('div', { class: 'row' },
        h('span', {}, b.teks_asli || b.nama),
        h('span', { class: 'fl' },
          [...(alergenBahan.get(b.nama) ?? [])].map((n) => h('span', { class: 'tag' }, n)),
          b.opsional ? h('span', { class: 't' }, 'opsional, diabaikan') : null,
          b.jelas === false ? h('span', { class: 'tag' }, 'belum jelas') : null)))),
    d.langkah?.length
      ? h('div', { class: 'bx' }, h('div', { class: 'b' }, `Langkah memasak (${d.langkah.length})`),
          h('ol', { class: 'langkah' }, d.langkah.map((s) => h('li', {}, s))))
      : h('div', { class: 'bx' }, h('div', { class: 'b' }, 'Langkah memasak'),
          h('div', { class: 't' }, 'Langkah untuk resep ini belum tersedia.')));

  return h('div', { class: 'w' },
    h('div', {},
      h('a', { class: 'back', href: '#/resep', 'aria-label': 'Kembali ke daftar resep', title: 'Kembali', onclick: (ev) => { ev.preventDefault(); history.length > 1 ? history.back() : (location.hash = '#/resep'); } }, '←'),
      h('h1', { class: 'judul-resep' }, d.nama)),
    h('div', { class: 'cols' }, kiri, d.temuan.length || d.kemungkinan?.length ? h('div', { class: 'a' }, panelAlasan(d)) : null),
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
