/**
 * Expense & Budget Visualizer — app.js
 * Vanilla JS · localStorage · Chart.js (CDN)
 *
 * Features:
 *  MVP  — balance, form + validation, transaction list, pie/doughnut chart
 *  F1   — custom categories (add / remove, persisted)
 *  F2   — monthly summary (filter + stats)
 *  F3   — sort by date / amount / category
 *  F4   — spending limit with progress bar + per-item highlight
 *  F5   — dark / light theme toggle
 */

/* ═══════════════════════════════════════════════
   STORAGE KEYS
   ═══════════════════════════════════════════════ */
const KEYS = {
  transactions:   'ebv_transactions_v1',
  customCats:     'ebv_custom_cats_v1',
  spendingLimit:  'ebv_limit_v1',
  theme:          'ebv_theme_v1',
  sort:           'ebv_sort_v1',
  monthFilter:    'ebv_month_v1',
};

/* ═══════════════════════════════════════════════
   BUILT-IN CATEGORY DATA
   ═══════════════════════════════════════════════ */
const BASE_COLORS = {
  Food:      '#f59e0b',
  Transport: '#38bdf8',
  Fun:       '#a78bfa',
  Health:    '#34d399',
  Shopping:  '#f472b6',
  Bills:     '#fb923c',
  Other:     '#94a3b8',
};

const BASE_EMOJI = {
  Food:      '🍔',
  Transport: '🚗',
  Fun:       '🎮',
  Health:    '💊',
  Shopping:  '🛍️',
  Bills:     '💡',
  Other:     '📦',
};

/* Colour palette pool for custom categories */
const COLOR_POOL = [
  '#06b6d4','#10b981','#ec4899','#f97316',
  '#8b5cf6','#14b8a6','#ef4444','#84cc16',
  '#6366f1','#f59e0b','#22d3ee','#a3e635',
];

/* ═══════════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════════ */
let transactions  = load(KEYS.transactions,  []);
let customCats    = load(KEYS.customCats,    []);   // [{name, color, emoji}]
let spendingLimit = load(KEYS.spendingLimit, 0);    // 0 = no limit set
let currentSort   = load(KEYS.sort,         'date');
let currentMonth  = load(KEYS.monthFilter,  'all');
let pieChart      = null;

/* Merged category data (base + custom) */
function getCategoryColors() {
  const map = { ...BASE_COLORS };
  customCats.forEach(c => { map[c.name] = c.color; });
  return map;
}

function getCategoryEmoji() {
  const map = { ...BASE_EMOJI };
  customCats.forEach(c => { map[c.name] = c.emoji; });
  return map;
}

/* ═══════════════════════════════════════════════
   DOM REFS
   ═══════════════════════════════════════════════ */
const form              = document.getElementById('txForm');
const itemNameEl        = document.getElementById('itemName');
const amountEl          = document.getElementById('amount');
const categoryEl        = document.getElementById('category');
const totalAmountEl     = document.getElementById('totalAmount');
const balanceLabelEl    = document.getElementById('balanceLabel');
const txCountEl         = document.getElementById('txCount');
const limitWarningEl    = document.getElementById('limitWarning');
const txListEl          = document.getElementById('txList');
const listEmptyEl       = document.getElementById('listEmpty');
const chartEmptyEl      = document.getElementById('chartEmpty');
const chartContainerEl  = document.getElementById('chartContainer');
const clearAllBtn       = document.getElementById('clearAllBtn');
const nameErrorEl       = document.getElementById('nameError');
const amountErrorEl     = document.getElementById('amountError');
const categoryErrorEl   = document.getElementById('categoryError');
// F1
const toggleCustomCatEl = document.getElementById('toggleCustomCat');
const customCatFormEl   = document.getElementById('customCatForm');
const customCatNameEl   = document.getElementById('customCatName');
const addCustomCatBtn   = document.getElementById('addCustomCatBtn');
const customCatErrorEl  = document.getElementById('customCatError');
const customCatListEl   = document.getElementById('customCatList');
// F2
const monthFilterEl     = document.getElementById('monthFilter');
const summaryStatsEl    = document.getElementById('summaryStats');
// F3
const sortBtns          = document.querySelectorAll('.btn-sort');
// F4
const limitInputEl      = document.getElementById('limitInput');
const setLimitBtn       = document.getElementById('setLimitBtn');
const limitStatusEl     = document.getElementById('limitStatus');
// F5
const themeToggleEl     = document.getElementById('themeToggle');
const themeIconEl       = document.getElementById('themeIcon');

/* ═══════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════ */
function init() {
  applyTheme(load(KEYS.theme, 'dark'), false);
  if (spendingLimit > 0) limitInputEl.value = spendingLimit;

  populateCategorySelect();
  renderCustomCatList();
  populateMonthFilter();

  /* Restore sort button state */
  sortBtns.forEach(b => b.classList.toggle('active', b.dataset.sort === currentSort));

  /* Restore month filter */
  monthFilterEl.value = currentMonth;

  renderAll();

  /* ── Event listeners ── */
  form.addEventListener('submit', handleSubmit);
  clearAllBtn.addEventListener('click', handleClearAll);

  /* F1 */
  toggleCustomCatEl.addEventListener('click', () => {
    const hidden = customCatFormEl.hidden;
    customCatFormEl.hidden = !hidden;
    toggleCustomCatEl.textContent = hidden
      ? '✕ Tutup kategori kustom'
      : '＋ Tambah kategori kustom';
  });
  addCustomCatBtn.addEventListener('click', handleAddCustomCat);
  customCatNameEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomCat(); } });

  /* F2 */
  monthFilterEl.addEventListener('change', () => {
    currentMonth = monthFilterEl.value;
    save(KEYS.monthFilter, currentMonth);
    renderAll();
  });

  /* F3 */
  sortBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      currentSort = btn.dataset.sort;
      save(KEYS.sort, currentSort);
      sortBtns.forEach(b => b.classList.toggle('active', b === btn));
      renderList();
    });
  });

  /* F4 */
  setLimitBtn.addEventListener('click', handleSetLimit);
  limitInputEl.addEventListener('keydown', e => { if (e.key === 'Enter') handleSetLimit(); });

  /* F5 */
  themeToggleEl.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark', true);
  });
}

/* ═══════════════════════════════════════════════
   STORAGE HELPERS
   ═══════════════════════════════════════════════ */
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

/* ═══════════════════════════════════════════════
   FEATURE 5 — THEME
   ═══════════════════════════════════════════════ */
function applyTheme(theme, persist) {
  document.documentElement.setAttribute('data-theme', theme);
  themeIconEl.textContent = theme === 'dark' ? '☀️' : '🌙';
  if (persist) save(KEYS.theme, theme);
  /* Keep chart legend colours in sync */
  if (pieChart) {
    const textColor = theme === 'dark' ? '#9e9bba' : '#5c5a74';
    pieChart.options.plugins.legend.labels.color = textColor;
    pieChart.update();
  }
}

/* ═══════════════════════════════════════════════
   FEATURE 1 — CUSTOM CATEGORIES
   ═══════════════════════════════════════════════ */
function handleAddCustomCat() {
  customCatErrorEl.textContent = '';
  const name = customCatNameEl.value.trim();

  if (!name) {
    customCatErrorEl.textContent = 'Nama kategori tidak boleh kosong.';
    return;
  }

  const allNames = getAllCategoryNames();
  if (allNames.map(n => n.toLowerCase()).includes(name.toLowerCase())) {
    customCatErrorEl.textContent = 'Kategori sudah ada.';
    return;
  }

  if (name.length > 30) {
    customCatErrorEl.textContent = 'Maksimal 30 karakter.';
    return;
  }

  const color = COLOR_POOL[customCats.length % COLOR_POOL.length];
  customCats.push({ name, color, emoji: '🏷️' });
  save(KEYS.customCats, customCats);
  customCatNameEl.value = '';
  populateCategorySelect();
  renderCustomCatList();
}

function handleRemoveCustomCat(name) {
  customCats = customCats.filter(c => c.name !== name);
  save(KEYS.customCats, customCats);
  populateCategorySelect();
  renderCustomCatList();
  renderChart(); // chart may need update if category had spend
}

function renderCustomCatList() {
  customCatListEl.innerHTML = '';
  customCats.forEach(c => {
    const li = document.createElement('li');
    li.className = 'custom-cat-tag';
    li.innerHTML = `
      <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c.color};flex-shrink:0"></span>
      <span>${escapeHtml(c.name)}</span>
      <button class="btn-remove-cat" aria-label="Hapus kategori ${escapeHtml(c.name)}">✕</button>
    `;
    li.querySelector('.btn-remove-cat').addEventListener('click', () => handleRemoveCustomCat(c.name));
    customCatListEl.appendChild(li);
  });
}

function getAllCategoryNames() {
  return [...Object.keys(BASE_COLORS), ...customCats.map(c => c.name)];
}

function populateCategorySelect() {
  /* Keep the placeholder option, remove the rest, then re-add */
  const placeholder = categoryEl.options[0];
  categoryEl.innerHTML = '';
  categoryEl.appendChild(placeholder);

  const emojiMap = getCategoryEmoji();

  /* Base categories */
  Object.keys(BASE_COLORS).forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = `${emojiMap[name] ?? '📦'} ${name}`;
    categoryEl.appendChild(opt);
  });

  /* Custom categories with a visual divider */
  if (customCats.length > 0) {
    const divider = document.createElement('option');
    divider.disabled = true;
    divider.textContent = '── Kustom ──';
    categoryEl.appendChild(divider);

    customCats.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = `${c.emoji} ${c.name}`;
      categoryEl.appendChild(opt);
    });
  }
}

/* ═══════════════════════════════════════════════
   FEATURE 2 — MONTHLY FILTER
   ═══════════════════════════════════════════════ */
function getMonthKey(tx) {
  /* Use the ISO timestamp for reliable sorting; fall back to stored date string */
  if (tx.ts) {
    const d = new Date(tx.ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  /* Legacy: parse from formatted date string */
  return tx.date ?? 'unknown';
}

function populateMonthFilter() {
  /* Collect unique months across ALL transactions */
  const months = [...new Set(transactions.map(getMonthKey))]
    .filter(m => m !== 'unknown')
    .sort()
    .reverse();

  /* Clear everything except the "Semua Bulan" placeholder */
  while (monthFilterEl.options.length > 1) monthFilterEl.remove(1);

  months.forEach(key => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = formatMonthKey(key);
    monthFilterEl.appendChild(opt);
  });

  /* Validate stored selection still exists */
  const valid = [...monthFilterEl.options].some(o => o.value === currentMonth);
  if (!valid) currentMonth = 'all';
  monthFilterEl.value = currentMonth;
}

function formatMonthKey(key) {
  if (key === 'all' || !key.includes('-')) return key;
  const [y, m] = key.split('-');
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

function getFilteredTransactions() {
  if (currentMonth === 'all') return transactions;
  return transactions.filter(tx => getMonthKey(tx) === currentMonth);
}

function renderSummary() {
  const filtered = getFilteredTransactions();
  summaryStatsEl.innerHTML = '';

  const total  = filtered.reduce((s, t) => s + t.amount, 0);
  const count  = filtered.length;
  const avg    = count ? total / count : 0;
  const maxTx  = count ? filtered.reduce((a, b) => (a.amount > b.amount ? a : b)) : null;

  /* Category breakdown */
  const catTotals = {};
  filtered.forEach(t => { catTotals[t.category] = (catTotals[t.category] ?? 0) + t.amount; });
  const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];

  const rows = [
    { label: '📅 Periode',       value: currentMonth === 'all' ? 'Semua waktu' : formatMonthKey(currentMonth), highlight: false },
    { label: '📊 Jumlah transaksi', value: `${count} transaksi`, highlight: false },
    { label: '💰 Total pengeluaran', value: formatRupiah(total), highlight: total > 0 && spendingLimit > 0 && total > spendingLimit },
    { label: '📈 Rata-rata / transaksi', value: count ? formatRupiah(avg) : '—', highlight: false },
    { label: '🔝 Pengeluaran terbesar', value: maxTx ? `${escapeHtml(maxTx.name)} (${formatRupiah(maxTx.amount)})` : '—', highlight: false },
    { label: '🏆 Kategori terbanyak', value: topCat ? `${topCat[0]} (${formatRupiah(topCat[1])})` : '—', highlight: false },
  ];

  rows.forEach(r => {
    const div = document.createElement('div');
    div.className = 'summary-row';
    div.innerHTML = `
      <span class="summary-row-label">${r.label}</span>
      <span class="summary-row-value${r.highlight ? ' highlight' : ''}">${r.value}</span>
    `;
    summaryStatsEl.appendChild(div);
  });
}

/* ═══════════════════════════════════════════════
   FEATURE 3 — SORTING
   ═══════════════════════════════════════════════ */
function getSortedTransactions(list) {
  const copy = [...list];
  switch (currentSort) {
    case 'amount-desc': return copy.sort((a, b) => b.amount - a.amount);
    case 'amount-asc':  return copy.sort((a, b) => a.amount - b.amount);
    case 'category':    return copy.sort((a, b) => a.category.localeCompare(b.category, 'id'));
    default:            return copy.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)); // date desc
  }
}

/* ═══════════════════════════════════════════════
   FEATURE 4 — SPENDING LIMIT
   ═══════════════════════════════════════════════ */
function handleSetLimit() {
  const val = parseFloat(limitInputEl.value);
  if (isNaN(val) || val < 0) {
    limitStatusEl.textContent = 'Masukkan angka valid (≥ 0).';
    limitStatusEl.className   = 'limit-status over';
    return;
  }
  spendingLimit = val;
  save(KEYS.spendingLimit, spendingLimit);
  renderBalance();
  renderList();
  renderSummary();
}

function renderLimitStatus(total) {
  /* Remove existing progress bar if any */
  const existingBar = document.querySelector('.limit-bar-wrap');
  if (existingBar) existingBar.remove();

  if (spendingLimit <= 0) {
    limitStatusEl.textContent = 'Belum ada limit yang ditetapkan.';
    limitStatusEl.className   = 'limit-status none';
    limitWarningEl.hidden     = true;
    return;
  }

  const pct  = Math.min((total / spendingLimit) * 100, 100);
  const over = total > spendingLimit;

  /* Status text */
  limitStatusEl.className = `limit-status ${over ? 'over' : 'ok'}`;
  limitStatusEl.textContent = over
    ? `⚠️ Melewati limit ${formatRupiah(spendingLimit)} sebesar ${formatRupiah(total - spendingLimit)}`
    : `✅ ${formatRupiah(total)} dari ${formatRupiah(spendingLimit)} (${pct.toFixed(0)}%)`;

  /* Progress bar */
  const barWrap = document.createElement('div');
  barWrap.className = 'limit-bar-wrap';
  const barFill = document.createElement('div');
  barFill.className = `limit-bar-fill${over ? ' over' : ''}`;
  barFill.style.width = `${pct}%`;
  barWrap.appendChild(barFill);
  limitStatusEl.after(barWrap);

  /* Balance card warning */
  limitWarningEl.hidden = !over;
}

/* ═══════════════════════════════════════════════
   FORM SUBMIT
   ═══════════════════════════════════════════════ */
function handleSubmit(e) {
  e.preventDefault();
  if (!validateForm()) return;

  const now = new Date();
  const tx = {
    id:       Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name:     itemNameEl.value.trim(),
    amount:   parseFloat(amountEl.value),
    category: categoryEl.value,
    date:     now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }),
    ts:       now.getTime(),
  };

  transactions.unshift(tx);
  save(KEYS.transactions, transactions);
  populateMonthFilter();
  renderAll();

  form.reset();
  clearErrors();
  itemNameEl.focus();
}

/* ═══════════════════════════════════════════════
   VALIDATION
   ═══════════════════════════════════════════════ */
function validateForm() {
  clearErrors();
  let valid = true;

  if (!itemNameEl.value.trim()) {
    nameErrorEl.textContent = 'Nama item tidak boleh kosong.';
    valid = false;
  }

  const amt = parseFloat(amountEl.value);
  if (!amountEl.value || isNaN(amt) || amt <= 0) {
    amountErrorEl.textContent = 'Masukkan nominal yang valid (> 0).';
    valid = false;
  }

  if (!categoryEl.value) {
    categoryErrorEl.textContent = 'Pilih salah satu kategori.';
    valid = false;
  }

  return valid;
}

function clearErrors() {
  nameErrorEl.textContent     = '';
  amountErrorEl.textContent   = '';
  categoryErrorEl.textContent = '';
}

/* ═══════════════════════════════════════════════
   DELETE
   ═══════════════════════════════════════════════ */
function handleDelete(id) {
  transactions = transactions.filter(tx => tx.id !== id);
  save(KEYS.transactions, transactions);
  populateMonthFilter();
  renderAll();
}

function handleClearAll() {
  if (transactions.length === 0) return;
  if (!confirm('Hapus semua transaksi? Tindakan ini tidak bisa dibatalkan.')) return;
  transactions = [];
  save(KEYS.transactions, transactions);
  populateMonthFilter();
  renderAll();
}

/* ═══════════════════════════════════════════════
   RENDER ORCHESTRATOR
   ═══════════════════════════════════════════════ */
function renderAll() {
  renderBalance();
  renderList();
  renderChart();
  renderSummary();
}

/* ═══════════════════════════════════════════════
   RENDER: BALANCE
   ═══════════════════════════════════════════════ */
function renderBalance() {
  const filtered = getFilteredTransactions();
  const total    = filtered.reduce((s, t) => s + t.amount, 0);

  totalAmountEl.textContent = formatRupiah(total);

  const count = filtered.length;
  txCountEl.textContent = count === 0
    ? 'Belum ada transaksi'
    : `${count} transaksi`;

  balanceLabelEl.textContent = currentMonth === 'all'
    ? 'Total Pengeluaran'
    : `Pengeluaran ${formatMonthKey(currentMonth)}`;

  renderLimitStatus(total);
}

/* ═══════════════════════════════════════════════
   RENDER: TRANSACTION LIST
   ═══════════════════════════════════════════════ */
function renderList() {
  const filtered = getFilteredTransactions();
  const sorted   = getSortedTransactions(filtered);
  const isEmpty  = sorted.length === 0;

  listEmptyEl.style.display  = isEmpty ? 'block' : 'none';
  clearAllBtn.style.display  = transactions.length === 0 ? 'none' : 'block';
  txListEl.innerHTML         = '';

  const emojiMap = getCategoryEmoji();
  const colorMap = getCategoryColors();

  sorted.forEach(tx => {
    const isOver = spendingLimit > 0 && tx.amount > spendingLimit;
    const dotColor = colorMap[tx.category] ?? '#94a3b8';

    const li = document.createElement('li');
    li.className = `tx-item${isOver ? ' over-limit' : ''}`;
    li.dataset.id = tx.id;

    li.innerHTML = `
      <span class="tx-dot" style="background:${dotColor}"></span>
      <div class="tx-info">
        <div class="tx-name">${escapeHtml(tx.name)}</div>
        <div class="tx-meta">${emojiMap[tx.category] ?? '📦'} ${escapeHtml(tx.category)} · ${tx.date}</div>
      </div>
      ${isOver ? '<span class="over-badge">OVER LIMIT</span>' : ''}
      <span class="tx-amount">${formatRupiah(tx.amount)}</span>
      <button class="btn-delete" aria-label="Hapus ${escapeHtml(tx.name)}">✕</button>
    `;

    li.querySelector('.btn-delete').addEventListener('click', () => handleDelete(tx.id));
    txListEl.appendChild(li);
  });
}

/* ═══════════════════════════════════════════════
   RENDER: CHART
   ═══════════════════════════════════════════════ */
function renderChart() {
  const ctx      = document.getElementById('pieChart').getContext('2d');
  const filtered = getFilteredTransactions();
  const isEmpty  = filtered.length === 0;
  const colorMap = getCategoryColors();

  chartEmptyEl.style.display      = isEmpty ? 'block' : 'none';
  chartContainerEl.style.display  = isEmpty ? 'none' : 'block';

  /* Aggregate per category */
  const totals = {};
  filtered.forEach(tx => {
    totals[tx.category] = (totals[tx.category] ?? 0) + tx.amount;
  });

  const labels = Object.keys(totals);
  const data   = labels.map(k => totals[k]);
  const colors = labels.map(k => colorMap[k] ?? '#94a3b8');

  const isDark   = document.documentElement.getAttribute('data-theme') !== 'light';
  const textColor = isDark ? '#9e9bba' : '#5c5a74';

  if (pieChart) {
    pieChart.data.labels                        = labels;
    pieChart.data.datasets[0].data              = data;
    pieChart.data.datasets[0].backgroundColor   = colors;
    pieChart.data.datasets[0].borderColor       = colors.map(c => c + 'aa');
    pieChart.options.plugins.legend.labels.color = textColor;
    pieChart.update();
  } else {
    pieChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderColor:     colors.map(c => c + 'aa'),
          borderWidth:     2,
          hoverOffset:     8,
        }],
      },
      options: {
        responsive: true,
        cutout: '58%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color:         textColor,
              font:          { size: 12, family: "'Segoe UI', system-ui, sans-serif" },
              padding:       14,
              boxWidth:      12,
              boxHeight:     12,
              usePointStyle: true,
              pointStyle:    'circle',
            },
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const val   = ctx.parsed;
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct   = ((val / total) * 100).toFixed(1);
                return `  ${formatRupiah(val)}  (${pct}%)`;
              },
            },
            backgroundColor: isDark ? 'rgba(22,21,42,0.95)' : 'rgba(255,255,255,0.97)',
            titleColor:      isDark ? '#e8e6f0' : '#1a1830',
            bodyColor:       isDark ? '#9e9bba' : '#5c5a74',
            borderColor:     isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
            borderWidth:     1,
            padding:         12,
            cornerRadius:    10,
          },
        },
        animation: { animateRotate: true, duration: 400 },
      },
    });
  }
}

/* ═══════════════════════════════════════════════
   UTILITIES
   ═══════════════════════════════════════════════ */
function formatRupiah(amount) {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ═══════════════════════════════════════════════
   BOOT
   ═══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', init);
