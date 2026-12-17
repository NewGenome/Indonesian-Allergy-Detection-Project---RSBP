if (location.protocol === 'file:') {
  const box = document.createElement('div');
  box.className = 'w';
  box.append(Object.assign(document.createElement('h1'), { textContent: 'Aplikasi harus dibuka lewat server' }),
    Object.assign(document.createElement('p'), { textContent: 'Jalankan "npm start" di folder aplikasi, lalu buka http://127.0.0.1:3000 di browser. Membuka index.html langsung dari folder tidak akan berfungsi.' }));
  document.getElementById('app').append(box);
  throw new Error('Dibuka dari file://');
}

const app = document.getElementById('app');
const STORAGE_KEY = 'alergicek.alergen';
const SAVE_FAILED_MSG = 'Tidak bisa menyimpan di browser ini (penyimpanan dinonaktifkan). Pilihan hanya berlaku selama halaman terbuka.';
const state = { alergen: [], mine: new Set(), openReasons: new Map(), listQuery: '', listRisk: 'semua' };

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
const safeLink = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function loadMine() {
  try {
    const a = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return new Set(Array.isArray(a) ? a.filter((k) => typeof k === 'string') : []);
  } catch { return new Set(); }
}
function saveMine() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.mine])); return true; } catch { return false; }
}
async function prepare() {
  if (state.alergen.length) return;
  state.alergen = await api('/api/alergen');
  const kode = new Set(state.alergen.map((a) => a.kode));
  state.mine = new Set([...loadMine()].filter((k) => kode.has(k)));
}
const allergyParam = () => (state.mine.size ? `&alergi=${encodeURIComponent([...state.mine].join(','))}` : '');
const allergenName = (a) => ({ 'Serealia mengandung gluten': 'Serealia', 'Susu, termasuk laktosa': 'Susu' }[a.nama] || a.nama);

const RISK = {
  'MENGANDUNG': ['r-tinggi', 'Mengandung'],
  'MUNGKIN MENGANDUNG': ['r-sedang', 'Mungkin mengandung'],
  'TIDAK MENGANDUNG': ['r-nol', 'Tidak mengandung'],
};
const NOTES = {
  'MENGANDUNG': 'Ada bahan yang pasti mengandung alergen dari daftar Anda.',
  'MUNGKIN MENGANDUNG': 'Ada bahan yang jenisnya tidak disebut dan bisa mengandung alergen dari daftar Anda, misalnya bakso tanpa keterangan jenis. Periksa bahannya sebelum makan.',
  'TIDAK MENGANDUNG': 'Tidak ada alergen dari daftar Anda pada bahan yang dikenali. Ini bukan jaminan aman, periksa juga label kemasan.',
};
const NOTE_CHOICE = 'Hasil ini berlaku jika Anda memakai pilihan bahan yang aman di bawah.';
const sourceType = (id) => (id.startsWith('SRC-DS-') ? 'Dataset, belum dipastikan per bahan'
  : id === 'SRC-TEKS-JELAS' ? 'Teks resep (internal)' : 'Rujukan');

function legend() {
  return h('div', { class: 'legenda' },
    h('span', {}, h('span', { class: 'sw legenda-merah' }), 'Merah: mengandung alergen dari daftar Anda'),
    h('span', {}, h('span', { class: 'sw legenda-oranye' }), 'Oranye: mungkin mengandung'),
    h('span', {}, h('span', { class: 'sw legenda-putih' }), 'Putih: tidak mengandung'));
}
function card(r) {
  const [cls, label] = r.hasil ? RISK[r.hasil] : ['r-nol', null];
  const shownLabel = r.hasil === 'TIDAK MENGANDUNG' ? null : label;
  return h('a', { class: `rc ${cls}`, href: `#/lihat/${encodeURIComponent(r.id)}` },
    h('span', { class: 'b' }, r.nama), shownLabel ? h('span', { class: 'tag' }, shownLabel) : null);
}

function buildList(take, onCount) {
  const info = h('div', { class: 't rl-info', 'aria-live': 'polite' });
  const list = h('div', { class: 'rl' });
  const more = h('button', { type: 'button', class: 'btn', hidden: true }, 'Muat lebih banyak');
  let skip = 0; let token = 0;
  async function load(reload) {
    const mine = ++token;
    if (reload) { skip = 0; list.replaceChildren(); }
    const { q, risiko } = take();
    try {
      const r = await api(`/api/resep?q=${encodeURIComponent(q)}&risiko=${risiko}&skip=${skip}${allergyParam()}`);
      if (mine !== token) return;
      skip += r.items.length;
      list.append(...r.items.map(card));
      info.textContent = r.total ? `${r.total} resep ditemukan` : 'Tidak ada resep yang cocok.';
      more.hidden = !r.ada_lagi;
      onCount?.(r.hitung);
    } catch (e) { info.replaceChildren(errBox(e)); }
  }
  more.addEventListener('click', () => load(false));
  const clear = (teks) => { token++; list.replaceChildren(); more.hidden = true; info.textContent = teks ?? ''; };
  return { el: h('div', { class: 'rl' }, info, list, more), load, clear };
}

function allergenPanel(onChange) {
  const status = h('div', { class: 't', role: 'status', 'aria-live': 'polite' });
  const boxes = [];
  const writeStatus = (saveOk) => {
    status.textContent = !saveOk
      ? SAVE_FAILED_MSG
      : state.mine.size ? `${state.mine.size} alergen dipilih. Tersimpan di browser ini.` : 'Belum ada alergen dipilih.';
  };
  const label = state.alergen.map((a) => {
    const checkbox = h('input', { type: 'checkbox', checked: state.mine.has(a.kode), onchange: (ev) => {
      if (ev.target.checked) state.mine.add(a.kode); else state.mine.delete(a.kode);
      writeStatus(saveMine());
      onChange();
    } });
    boxes.push(checkbox);
    return h('label', { class: 'ck' }, checkbox, allergenName(a));
  });
  const clearAll = h('button', { class: 'btn hapus-semua', type: 'button', onclick: () => {
    state.mine = new Set();
    boxes.forEach((k) => { k.checked = false; });
    writeStatus(saveMine());
    onChange();
  } }, 'Hapus Semua');
  writeStatus(true);
  return h('aside', { class: 'bx a-side', 'aria-label': 'Alergen saya' },
    h('div', { class: 'b' }, 'Alergen saya'),
    h('div', { class: 't' }, 'Centang alergen yang perlu Anda hindari. Daftar resep langsung diberi warna.'),
    h('div', { class: 'grid' }, label),
    clearAll, status,
    h('div', { class: 't' }, 'Hasil berasal dari basis pengetahuan dan tidak menggantikan label kemasan atau saran dokter.'));
}

function allergenDetailPanel(onChange) {
  const status = h('div', { class: 't detail-alergen-status', role: 'status', 'aria-live': 'polite', hidden: true });
  const options = state.alergen.map((a) => h('label', { class: 'detail-alergen-option' },
    h('input', {
      type: 'checkbox',
      checked: state.mine.has(a.kode),
      'data-kode': a.kode,
      onchange: (ev) => {
        if (ev.target.checked) state.mine.add(a.kode); else state.mine.delete(a.kode);
        onChange(a.kode, saveMine());
      },
    }),
    allergenName(a)));
  return h('div', { class: 'detail-alergen', role: 'group', 'aria-label': 'Pilih alergen untuk penilaian risiko' },
    h('div', { class: 'detail-alergen-title' }, 'Sesuaikan alergen:'),
    h('div', { class: 'detail-alergen-options' }, options),
    status);
}

async function viewList() {
  const input = h('input', { id: 'cr', class: 'inp', type: 'search', autocomplete: 'off',
    placeholder: 'Cari resep, mis. ren untuk rendang', value: state.listQuery });
  const chips = h('div', { class: 'fl', role: 'group', 'aria-label': 'Saring menurut risiko' });
  const hint = h('div', { class: 't' }, state.mine.size
    ? 'Resep diberi warna menurut alergen yang Anda pilih.'
    : 'Belum ada alergen dipilih. Pilih alergen untuk mengaktifkan filter risiko.');
  const legendEl = legend();
  let hitung = null;
  const results = buildList(() => ({ q: input.value.trim(), risiko: state.listRisk }), (counts) => { hitung = counts; gambarChips(); });
  const filters = [['semua', 'Semua'], ['tinggi', 'Mengandung'], ['sedang', 'Mungkin mengandung'], ['nol', 'Tidak mengandung']];
  function gambarChips() {
    const hasAllergen = state.mine.size > 0;
    chips.replaceChildren(...filters.map(([k, n]) => h('button', {
      type: 'button', class: `chip f-${k}${state.listRisk === k ? ' on' : ''}`, 'aria-pressed': String(state.listRisk === k),
      disabled: k !== 'semua' && !hasAllergen,
      onclick: () => { state.listRisk = k; gambarChips(); results.load(true); } },
      hitung && k !== 'semua' ? `${n} (${hitung[k]})` : n)));
  }
  function refresh() {
    const has = state.mine.size > 0;
    if (!has) state.listRisk = 'semua';
    hint.textContent = has
      ? 'Resep diberi warna menurut alergen yang Anda pilih.'
      : 'Belum ada alergen dipilih. Pilih alergen untuk mengaktifkan filter risiko.';
    hitung = null;
    hint.hidden = has;
    gambarChips();
    results.load(true);
  }
  input.addEventListener('input', debounce(() => { state.listQuery = input.value.trim(); results.load(true); }, 300));
  if (!state.mine.size) state.listRisk = 'semua';
  hint.hidden = state.mine.size > 0;
  gambarChips();
  results.load(true);
  return h('div', { class: 'w' },
    h('div', {}, h('h1', {}, 'Daftar Resep'),
      h('div', { class: 't' }, 'Ketik sebagian nama untuk mencari. Warna menunjukkan risiko menurut alergen yang Anda centang.')),
    h('div', { class: 'cols pg' },
      h('div', { class: 'm' },
      h('div', { class: 'fl' }, h('div', { class: 'search-box grow' }, input)),
        hint, chips, legendEl, results.el),
      allergenPanel(refresh)));
}

function chain(t) {
  const el = [];
  t.jalur.forEach((n, i) => {
    el.push(h('span', { class: `nd${i === t.jalur.length - 1 ? ' end' : ''}` }, n));
    const r = t.relasi[i];
    if (r) el.push(h('span', { class: 'ed' },
      h('span', { class: 'ed-label' }, r.tipe === 'ALERGEN' ? `ALERGEN (${t.pasti ? 'pasti' : 'mungkin'})` : r.tipe)));
  });
  return h('div', { class: 'rantai' }, el);
}

function reasonPanel(d) {
  const groups = new Map();
  for (const t of d.temuan) {
    if (!groups.has(t.alergen)) groups.set(t.alergen, { kode: t.alergen, nama: t.nama, item: [] });
    groups.get(t.alergen).item.push(t);
  }
  const sorted = [...groups.values()].sort((a, b) =>
    (state.mine.has(b.kode) - state.mine.has(a.kode)) || a.nama.localeCompare(b.nama, 'id'));
  const detail = sorted.map((g) => {
    const yourAllergy = state.mine.has(g.kode);
    if (!state.openReasons.has(g.kode) && yourAllergy) state.openReasons.set(g.kode, true);
    const open = state.openReasons.has(g.kode) ? state.openReasons.get(g.kode) : yourAllergy;
    return h('details', {
      open,
      'data-kode': g.kode,
      ontoggle: (ev) => state.openReasons.set(g.kode, ev.currentTarget.open),
    },
    h('summary', {}, g.nama, ' ', h('span', { class: `tag${yourAllergy ? ' alergi-anda' : ''}` }, yourAllergy ? 'Alergi Anda' : 'Di luar daftar Anda')),
    g.item.map((t) => {
      const sumber = [...new Set(t.relasi.flatMap((r) => r.sumber))];
      return h('div', { class: 'alasan-langkah' },
        h('div', { class: 't' }, `Teks resep: ${t.teks ?? t.bahan}`),
        t.bisa_dihindari ? h('div', { class: 't' }, 'Baris ini punya pilihan bahan lain yang aman untuk Anda.') : null,
        chain(t),
        h('div', { class: 'rantai-sumber' },
          sumber.map((s) => h('span', { class: 'rantai-sumber-item' }, s))));
    }));
  });
  return h('div', { class: 'bx panel-alasan' },
    h('div', { class: 'b' }, 'Kenapa terdeteksi?'),
    h('div', { class: 't' }, 'Jalur dari bahan resep ke alergen di basis pengetahuan.'),
    detail);
}

function sourcePanel(d) {
  return h('div', { class: 'bx' },
    h('div', { class: 'b' }, 'Sumber yang dipakai'),
    h('div', { class: 'src-grid', tabindex: '0', role: 'region', 'aria-label': 'Daftar sumber, geser ke samping jika panjang' },
      d.sumber.map((s) => {
        const url = safeLink(s.tautan);
        return h('div', { class: 'src' },
          h('b', {}, s.id), h('div', { class: 't' }, s.judul),
          h('span', { class: 'tag' }, sourceType(s.id)),
          url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 't' }, 'Buka tautan') : null);
      })));
}

async function viewDetail(id) {
  const d = await api(`/api/resep/${encodeURIComponent(id)}?${allergyParam().slice(1)}`);
  let changeToken = 0;
  const refreshResult = async (kode, saveOk) => {
    const token = ++changeToken;
    const scrollPos = window.scrollY;
    try {
      app.querySelectorAll('.panel-alasan details[data-kode]').forEach((detail) => {
        state.openReasons.set(detail.getAttribute('data-kode'), detail.open);
      });
      const page = await viewDetail(id);
      if (token !== changeToken) return;
      app.replaceChildren(page);
      window.scrollTo(0, scrollPos);
      if (!saveOk) {
        const status = app.querySelector('.detail-alergen-status');
        if (status) {
          status.hidden = false;
          status.textContent = SAVE_FAILED_MSG;
        }
      }
      const boxes = [...app.querySelectorAll('.detail-alergen-option input')]
        .find((el) => el.getAttribute('data-kode') === kode);
      boxes?.focus({ preventScroll: true });
    } catch (e) {
      if (token === changeToken) app.replaceChildren(h('div', { class: 'w' }, errBox(e)));
    }
  };
  const ingredientAllergens = new Map();
  for (const t of d.temuan) {
    if (!ingredientAllergens.has(t.bahan)) ingredientAllergens.set(t.bahan, new Set());
    ingredientAllergens.get(t.bahan).add(t.nama);
  }
  const allergenFound = new Map(d.temuan.map((t) => [t.alergen, t.nama]));

  let banner;
  if (d.hasil) {
    const [cls, label] = RISK[d.hasil];
    banner = h('div', { class: `banner ${cls}`, role: 'status' },
      h('div', { class: 'lbl' }, 'RISIKO UNTUK ANDA'), h('div', { class: 'st' }, label.toUpperCase()), h('div', {}, NOTES[d.hasil]),
      d.pilihan_aman.length && d.hasil === 'TIDAK MENGANDUNG' ? h('div', {}, NOTE_CHOICE) : null);
  } else banner = h('div', { class: 'banner r-nol', role: 'status' },
    h('div', { class: 'lbl' }, 'RISIKO UNTUK ANDA'),
    h('div', { class: 'st' }, 'BELUM DINILAI'),
    h('div', {}, 'Belum ada alergen dipilih, sehingga risiko belum dapat dinilai.'));

  // Ingredient lines are grouped by recipe text. Same urutan means choices (A / B);
  // different urutan with the same text means a combination (A + B, all used).
  const rows = [];
  for (const b of d.bahan) {
    const last = rows[rows.length - 1];
    if (last && last.teks === b.teks && last.opsional === b.opsional) last.bahan.push(b);
    else rows.push({ teks: b.teks, teks_asli: b.teks_asli, opsional: b.opsional, bahan: [b] });
  }
  for (const r of rows) r.choice = r.bahan.length > 1 && new Set(r.bahan.map((b) => b.urutan)).size === 1;
  const allergenTags = (nama) => [...(ingredientAllergens.get(nama) ?? [])].map((n) => h('span', { class: 'tag' }, n));

  const left = h('div', { class: 'm' }, banner, allergenDetailPanel(refreshResult),
    h('div', { class: 'bx' }, h('div', { class: 'b' }, 'Alergen dalam hidangan'),
      allergenFound.size
        ? h('div', { class: 'fl' }, [...allergenFound].map(([kode, nama]) =>
            h('span', { class: `chip${state.mine.has(kode) ? ' alergi-anda' : ''}` }, state.mine.has(kode) ? `${nama} (alergi Anda)` : nama)))
        : h('div', { class: 't' }, 'Tidak ada alergen terdeteksi pada bahan yang dikenali.')),
    d.pilihan_aman.length
      ? h('div', { class: 'bx' }, h('div', { class: 'b' }, 'Pilihan bahan yang aman untuk Anda'),
          d.pilihan_aman.map((p) => h('div', { class: 'row' },
            h('span', {}, p.teks),
            h('span', { class: 't' }, `Pakai ${p.pakai.join(' atau ')}, hindari ${p.hindari.join(' dan ')}`))))
      : null,
    h('div', { class: 'bx' }, h('div', { class: 'b' }, `Bahan (${rows.length})`),
      rows.map((r) => h('div', { class: 'row', title: r.teks_asli ? `Tulisan di dataset: ${r.teks_asli}` : null },
        h('span', {}, r.teks || r.bahan[0].nama),
        h('span', { class: 'fl' },
          r.bahan.length > 1
            ? r.bahan.map((b) => h('span', { class: 't' }, `${b.nama}: `, ...(allergenTags(b.nama).length ? allergenTags(b.nama) : ['tidak terdeteksi'])))
            : allergenTags(r.bahan[0].nama),
          r.choice ? h('span', { class: 't' }, 'pilih salah satu') : null,
          r.opsional ? h('span', { class: 't' }, 'opsional, diabaikan') : null)))));

  return h('div', { class: 'w' },
    h('div', {},
      h('a', { class: 'back', href: '#/resep', 'aria-label': 'Kembali ke daftar resep', title: 'Kembali', onclick: (ev) => { ev.preventDefault(); history.length > 1 ? history.back() : (location.hash = '#/resep'); } }, '←'),
      h('h1', { class: 'judul-resep' }, d.nama)),
    h('div', { class: 'cols' }, left, d.temuan.length ? h('div', { class: 'a' }, reasonPanel(d)) : null),
    d.sumber.length ? sourcePanel(d) : null);
}

async function route() {
  const [, page, param] = location.hash.split('/');
  app.replaceChildren(h('p', { class: 'w t' }, 'Memuat'));
  try {
    await prepare();
    app.replaceChildren(page === 'lihat' && param ? await viewDetail(decodeURIComponent(param)) : await viewList());
  } catch (e) { app.replaceChildren(h('div', { class: 'w' }, errBox(e))); }
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
