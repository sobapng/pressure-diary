'use strict';

// ============================================================
// CONFIG
// ============================================================
const API           = '/api';
const TARGET_SYSTOLIC  = 130;
const TARGET_DIASTOLIC = 80;
const PAGE_SIZE     = 20;

// ============================================================
// STATE
// ============================================================
let allReadings = [];
let currentPage = 1;
let trendChart  = null;

// ============================================================
// DATE UTILITIES
// ============================================================
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(isoStr) {
  return new Date(isoStr).toLocaleDateString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  });
}

function formatTime(isoStr) {
  return new Date(isoStr).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function shiftDate(isoDate, days) {
  const d = new Date(isoDate + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ============================================================
// API HELPERS
// ============================================================
async function apiFetch(path, options = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `HTTP ${res.status}`), { status: res.status });
  return body;
}

// ============================================================
// AUTH
// ============================================================
function showApp(username) {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  document.getElementById('header-username').textContent = username;
}

function showAuthScreen() {
  document.getElementById('app').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
}

// Tab switching
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('auth-tab--active'));
    tab.classList.add('auth-tab--active');

    document.getElementById('login-form').classList.add('hidden');
    document.getElementById('register-form').classList.add('hidden');
    document.getElementById(tab.dataset.tab + '-form').classList.remove('hidden');

    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('register-error').classList.add('hidden');
  });
});

// Login
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');

  try {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: document.getElementById('login-username').value.trim(),
        password: document.getElementById('login-password').value
      })
    });
    showApp(data.username);
    await initAppData();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
});

// Register
document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('register-error');
  errEl.classList.add('hidden');

  const password  = document.getElementById('reg-password').value;
  const password2 = document.getElementById('reg-password2').value;
  if (password !== password2) {
    errEl.textContent = 'Пароли не совпадают';
    errEl.classList.remove('hidden');
    return;
  }

  try {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: document.getElementById('reg-username').value.trim(),
        password
      })
    });
    showApp(data.username);
    await initAppData();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
});

// Logout
document.getElementById('logout-btn').addEventListener('click', async () => {
  await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
  allReadings = [];
  if (trendChart) { trendChart.destroy(); trendChart = null; }
  showAuthScreen();
});

// ============================================================
// READINGS — FETCH & RENDER
// ============================================================
async function loadReadings() {
  try {
    allReadings = await apiFetch('/readings') || [];
    currentPage = 1;
    renderTable();
    renderPagination();
  } catch (e) {
    document.getElementById('readings-body').innerHTML =
      `<tr><td colspan="8" class="empty-msg">Ошибка: ${e.message}</td></tr>`;
  }
}

function renderTable() {
  const tbody = document.getElementById('readings-body');
  if (allReadings.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-msg">Нет записей.</td></tr>';
    return;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const page  = allReadings.slice(start, start + PAGE_SIZE);

  tbody.innerHTML = page.map(r => `
    <tr class="row-${r.colorCode}">
      <td>${formatDate(r.recordedAt)}</td>
      <td>${formatTime(r.recordedAt)}</td>
      <td><span class="badge badge-${r.timeOfDay}"></span></td>
      <td><strong>${r.systolic}</strong></td>
      <td><strong>${r.diastolic}</strong></td>
      <td>${r.pulse ?? '—'}</td>
      <td>${escHtml(r.notes ?? '')}</td>
      <td>
        <button class="btn-delete" data-id="${r.id}" title="Удалить">&#x1F5D1;</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteReading(+btn.dataset.id));
  });
}

// ============================================================
// PAGINATION
// ============================================================
function renderPagination() {
  const el = document.getElementById('pagination');
  const totalPages = Math.ceil(allReadings.length / PAGE_SIZE);

  if (totalPages <= 1) { el.innerHTML = ''; return; }

  const prevBtn = `<button class="page-btn" id="pg-prev" ${currentPage === 1 ? 'disabled' : ''}>&#8249;</button>`;
  const nextBtn = `<button class="page-btn" id="pg-next" ${currentPage === totalPages ? 'disabled' : ''}>&#8250;</button>`;

  const delta = 2;
  const pages = [];
  for (let i = Math.max(1, currentPage - delta); i <= Math.min(totalPages, currentPage + delta); i++) {
    pages.push(`<button class="page-btn ${i === currentPage ? 'page-btn--active' : ''}" data-page="${i}">${i}</button>`);
  }

  const info = `<span class="page-info">Страница ${currentPage} из ${totalPages} · ${allReadings.length} записей</span>`;
  el.innerHTML = `${prevBtn}${pages.join('')}${nextBtn}${info}`;

  el.querySelector('#pg-prev').addEventListener('click', () => goToPage(currentPage - 1));
  el.querySelector('#pg-next').addEventListener('click', () => goToPage(currentPage + 1));
  el.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => goToPage(+btn.dataset.page));
  });
}

function goToPage(page) {
  const totalPages = Math.ceil(allReadings.length / PAGE_SIZE);
  if (page < 1 || page > totalPages) return;
  currentPage = page;
  renderTable();
  renderPagination();
  document.getElementById('readings-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ============================================================
// DELETE
// ============================================================
async function deleteReading(id) {
  if (!confirm('Удалить это измерение?')) return;
  try {
    await apiFetch(`/readings/${id}`, { method: 'DELETE' });
    await Promise.all([loadReadings(), loadTrendChart(), loadStats()]);
  } catch (e) {
    alert('Ошибка удаления: ' + e.message);
  }
}

// ============================================================
// FORM — ADD READING
// ============================================================
document.getElementById('reading-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('form-message');
  msg.textContent = '';
  msg.className = '';

  const systolic      = +document.getElementById('systolic').value;
  const diastolic     = +document.getElementById('diastolic').value;
  const pulseVal      = document.getElementById('pulse').value;
  const recordedAtVal = document.getElementById('recordedAt').value;
  const timeOfDay     = document.getElementById('timeOfDay').value;
  const notes         = document.getElementById('notes').value.trim();

  const body = {
    systolic, diastolic, timeOfDay,
    ...(pulseVal      ? { pulse: +pulseVal }                  : {}),
    ...(recordedAtVal ? { recordedAt: recordedAtVal + ':00' }  : {}),
    ...(notes         ? { notes }                             : {})
  };

  try {
    await apiFetch('/readings', { method: 'POST', body: JSON.stringify(body) });
    document.getElementById('reading-form').reset();
    msg.textContent = 'Сохранено!';
    msg.className = 'success';
    setTimeout(() => { msg.textContent = ''; msg.className = ''; }, 3000);
    await Promise.all([loadReadings(), loadTrendChart(), loadStats()]);
  } catch (e) {
    msg.textContent = 'Ошибка: ' + e.message;
    msg.className = 'error';
  }
});

// ============================================================
// EXPORT TO EXCEL
// ============================================================
document.getElementById('export-btn').addEventListener('click', () => {
  if (allReadings.length === 0) { alert('Нет данных для экспорта.'); return; }

  const timeOfDayLabel = { morning: 'Утро', evening: 'Вечер', other: 'Другое' };
  const colorLabel     = { green: 'Норма', yellow: 'Повышенное', red: 'Высокое' };

  const rows = allReadings.map(r => ({
    'Дата':           formatDate(r.recordedAt),
    'Время':          formatTime(r.recordedAt),
    'Период':         timeOfDayLabel[r.timeOfDay] ?? r.timeOfDay,
    'Систолическое':  r.systolic,
    'Диастолическое': r.diastolic,
    'Пульс':          r.pulse ?? '',
    'Оценка':         colorLabel[r.colorCode] ?? r.colorCode,
    'Заметки':        r.notes ?? ''
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 14 },
    { wch: 15 }, { wch: 8 }, { wch: 12 }, { wch: 30 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Дневник давления');
  XLSX.writeFile(wb, `давление_${new Date().toISOString().slice(0, 10)}.xlsx`);
});

// ============================================================
// TREND CHART
// ============================================================
const thresholdPlugin = {
  id: 'thresholdLines',
  afterDraw(chart) {
    const { ctx: c, chartArea, scales } = chart;
    if (!chartArea) return;
    function drawLine(value, color, label) {
      const yPx = scales.y.getPixelForValue(value);
      c.save();
      c.strokeStyle = color; c.lineWidth = 1.5; c.setLineDash([6, 3]);
      c.beginPath(); c.moveTo(chartArea.left, yPx); c.lineTo(chartArea.right, yPx); c.stroke();
      c.fillStyle = color; c.font = '10px sans-serif';
      c.fillText(label, chartArea.right - 80, yPx - 4);
      c.restore();
    }
    drawLine(TARGET_SYSTOLIC,  'rgba(231,76,60,.6)',  `Цель сист. ${TARGET_SYSTOLIC}`);
    drawLine(TARGET_DIASTOLIC, 'rgba(52,152,219,.6)', `Цель диаст. ${TARGET_DIASTOLIC}`);
  }
};

async function loadTrendChart() {
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(shiftDate(todayStr(), -i));

  const sysData = [], diaData = [];
  days.forEach(day => {
    const dr = allReadings.filter(r => r.recordedAt.slice(0, 10) === day);
    sysData.push(dr.length ? avg(dr.map(r => r.systolic))  : null);
    diaData.push(dr.length ? avg(dr.map(r => r.diastolic)) : null);
  });

  const labels = days.map(d => { const [,m,dd] = d.split('-'); return `${+m}/${+dd}`; });

  if (trendChart) {
    trendChart.data.labels = labels;
    trendChart.data.datasets[0].data = sysData;
    trendChart.data.datasets[1].data = diaData;
    trendChart.update();
    return;
  }

  const ctx = document.getElementById('trend-chart').getContext('2d');
  trendChart = new Chart(ctx, {
    type: 'line',
    plugins: [thresholdPlugin],
    data: {
      labels,
      datasets: [
        {
          label: 'Систол. (ср.)', data: sysData,
          borderColor: '#e74c3c', backgroundColor: 'rgba(231,76,60,.1)',
          tension: 0.35, spanGaps: true, pointRadius: 4, pointHoverRadius: 6
        },
        {
          label: 'Диастол. (ср.)', data: diaData,
          borderColor: '#3498db', backgroundColor: 'rgba(52,152,219,.1)',
          tension: 0.35, spanGaps: true, pointRadius: 4, pointHoverRadius: 6
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top' },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y != null ? ctx.parsed.y.toFixed(1) : 'нет данных'}` } }
      },
      scales: {
        y: { min: 50, suggestedMax: 180, title: { display: true, text: 'мм рт. ст.' }, grid: { color: 'rgba(0,0,0,.06)' } },
        x: { grid: { display: false } }
      }
    }
  });
}

// ============================================================
// STATISTICS
// ============================================================
async function loadStats() {
  try {
    const stats = await apiFetch('/stats');
    renderStatBlock('stats-7',  stats.last7Days,  'За 7 дней');
    renderStatBlock('stats-30', stats.last30Days, 'За 30 дней');
  } catch (e) {
    ['stats-7', 'stats-30'].forEach(id => {
      document.getElementById(id).innerHTML =
        `<h3>${id === 'stats-7' ? 'За 7 дней' : 'За 30 дней'}</h3><p>Ошибка</p>`;
    });
  }
}

function renderStatBlock(elementId, w, title) {
  const el = document.getElementById(elementId);
  if (w.readingCount === 0) {
    el.innerHTML = `<h3>${title}</h3><div class="stat-row"><span class="label">Нет данных</span></div>`;
    return;
  }
  const sysColor = w.avgSystolic  > 150 ? 'var(--red)' : w.avgSystolic  > 130 ? 'var(--yellow)' : 'var(--green)';
  const diaColor = w.avgDiastolic > 100 ? 'var(--red)' : w.avgDiastolic > 80  ? 'var(--yellow)' : 'var(--green)';
  el.innerHTML = `
    <h3>${title}</h3>
    <div class="stat-row"><span class="label">Измерений</span><span class="value">${w.readingCount}</span></div>
    <div class="stat-row"><span class="label">Ср. систол.</span><span class="value" style="color:${sysColor}">${w.avgSystolic.toFixed(1)}</span></div>
    <div class="stat-row"><span class="label">Ср. диастол.</span><span class="value" style="color:${diaColor}">${w.avgDiastolic.toFixed(1)}</span></div>
    <div class="stat-row"><span class="label">Систол. мин/макс</span><span class="value">${w.minSystolic} / ${w.maxSystolic}</span></div>
    <div class="stat-row"><span class="label">Диастол. мин/макс</span><span class="value">${w.minDiastolic} / ${w.maxDiastolic}</span></div>
  `;
}

// ============================================================
// UTILITIES
// ============================================================
function avg(arr) { return arr.reduce((a, b) => a + b, 0) / arr.length; }

function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ============================================================
// INIT
// ============================================================
async function initAppData() {
  await loadReadings();
  await Promise.all([loadTrendChart(), loadStats()]);
}

(async function init() {
  try {
    const me = await apiFetch('/auth/me');
    showApp(me.username);
    await initAppData();
  } catch (e) {
    showAuthScreen();
  }
})();
