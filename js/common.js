/*
 * common.js
 * -----------------------------------------------------------------------------
 * Shared helpers loaded on EVERY page (after store.js, before the page's script):
 *   1. Formatting       – ₹ Indian currency, dates, quantities, HTML escaping
 *   2. Stock status     – In Stock / Low / Out of Stock logic + badge
 *   3. Toasts & flash   – small success/error messages (also across page changes)
 *   4. Confirm dialog   – a nicer replacement for window.confirm()
 *   5. Form helpers     – show/clear field errors, button loading state
 *   6. Page setup       – login check, sidebar, mobile menu, logout
 *   7. Chart settings   – shared Chart.js settings for dashboard + sales
 *
 * All reading/saving of data happens in store.js (the Store object).
 */

// 👉 Write your name here. It shows as "Made by ..." in the sidebar and on the login page.
const MADE_BY = '';

// ============================================================================
// 1. Formatting
// ============================================================================

// ₹1,25,000.00 – Indian digit grouping (lakhs / crores)
const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatINR(value) {
  return inrFormatter.format(Number(value) || 0);
}

// Short ₹ for charts: ₹1.2K, ₹3.4L
function formatINRShort(value) {
  const n = Number(value) || 0;
  if (n >= 100000) return '₹' + (n / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
  if (n >= 1000) return '₹' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return '₹' + Math.round(n);
}

// Quantities: whole numbers stay whole, decimals keep up to 3 places (2.5 metre).
function formatQty(value) {
  return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });
}

// store.js saves dates as "YYYY-MM-DD HH:MM:SS" (local time).
function parseDate(text) {
  return new Date(String(text).replace(' ', 'T'));
}

function formatDate(text) {
  return parseDate(text).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(text) {
  return parseDate(text).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

// A Date -> "YYYY-MM-DD" (for <input type="date"> and date filters)
function toISODate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Always escape user text before putting it into innerHTML (prevents XSS).
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Read a value from the page URL, e.g. getQueryParam('id') for ?id=5
function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// ============================================================================
// 2. Stock status
// ============================================================================
function stockStatus(product) {
  if (product.stock <= 0) return { key: 'out', label: 'Out of Stock', badge: 'badge-danger' };
  if (product.stock <= product.low_stock_threshold) return { key: 'low', label: 'Low Stock', badge: 'badge-warning' };
  return { key: 'in', label: 'In Stock', badge: 'badge-success' };
}

function statusBadge(product) {
  const status = stockStatus(product);
  return `<span class="badge ${status.badge}">${status.label}</span>`;
}

// ============================================================================
// 3. Toasts & flash messages
// ============================================================================
function showToast(message, type = 'success') {
  let stack = document.getElementById('toastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : ''}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.textContent = (type === 'error' ? '⚠️ ' : '✅ ') + message;
  stack.appendChild(toast);

  // Fade out after 3.5 seconds, then remove from the page.
  setTimeout(() => {
    toast.classList.add('leaving');
    setTimeout(() => toast.remove(), 250);
  }, 3500);
}

// A "flash" is a toast saved before going to another page and shown there.
function setFlash(message, type = 'success') {
  sessionStorage.setItem('flash', JSON.stringify({ message, type }));
}

function showFlash() {
  const saved = sessionStorage.getItem('flash');
  if (!saved) return;
  sessionStorage.removeItem('flash');
  const { message, type } = JSON.parse(saved);
  showToast(message, type);
}

// ============================================================================
// 4. Confirm dialog – returns a Promise that resolves to true / false
// ============================================================================
function confirmDialog({ title, message, confirmText = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <h3 id="modalTitle">${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="cancel">Cancel</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm">
            ${escapeHtml(confirmText)}
          </button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const close = (result) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(result);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') close(false);
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close(false); // click outside the box
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action) close(action === 'confirm');
    });
    document.addEventListener('keydown', onKey);
    overlay.querySelector('[data-action="cancel"]').focus();
  });
}

// ============================================================================
// 5. Form helpers
// ============================================================================

// Show errors under each field: <small class="field-error" data-error-for="email">
function showFieldErrors(form, fields) {
  Object.entries(fields).forEach(([name, message]) => {
    const input = form.elements[name];
    const errorEl = form.querySelector(`[data-error-for="${name}"]`);
    if (input) input.classList.add('invalid');
    if (errorEl) errorEl.textContent = message;
  });
  // Move focus to the first field with an error.
  const first = form.querySelector('.invalid');
  if (first) first.focus();
}

function clearFieldErrors(form) {
  form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
  form.querySelectorAll('.field-error').forEach((el) => (el.textContent = ''));
}

// Disable a button and show a spinner while something is working (e.g. login).
function setButtonLoading(button, loading, loadingText = 'Saving…') {
  if (loading) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span>${escapeHtml(loadingText)}`;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) button.innerHTML = button.dataset.originalHtml;
  }
}

// Draw Lucide icons: every <i data-lucide="name"></i> becomes an SVG icon.
// (Used on the home, login and register pages. Lucide is loaded from a CDN.)
function initIcons() {
  if (window.lucide) lucide.createIcons();
}

// Show / hide password buttons: <button data-toggle-password="password">
// switches the input with that id between type="password" and type="text".
function setupPasswordToggles() {
  document.querySelectorAll('[data-toggle-password]').forEach((button) => {
    const input = document.getElementById(button.dataset.togglePassword);

    const update = () => {
      const visible = input.type === 'text';
      button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
      if (window.lucide) {
        button.querySelector('.icon-show').classList.toggle('hidden', visible);
        button.querySelector('.icon-hide').classList.toggle('hidden', !visible);
      } else {
        button.textContent = visible ? 'Hide' : 'Show'; // no internet = no icons, use words
      }
    };

    button.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      update();
      input.focus();
    });
    update();
  });
}

// Download a table as a .csv file (opens in Excel / Google Sheets).
// rows = [['Name', 'Price'], ['Sofa', 24999], ...]  (first row = headings)
function downloadCSV(filename, rows) {
  // Wrap a cell in quotes if it has a comma, quote or new line
  const cell = (value) => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map((row) => row.map(cell).join(',')).join('\n');

  // "﻿" helps Excel read special characters correctly
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

// Reusable empty-state block ("No products yet" etc.)
function emptyStateHtml({ emoji = '📦', title, message, actionHref, actionText }) {
  return `
    <div class="empty-state">
      <div class="empty-icon">${emoji}</div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      ${actionHref ? `<a class="btn btn-primary" href="${actionHref}">${escapeHtml(actionText)}</a>` : ''}
    </div>`;
}

// ============================================================================
// 6. Page setup (for logged-in pages)
// ============================================================================

// Sidebar links. "pages" lists which data-page values highlight that link.
const NAV_ITEMS = [
  { href: 'dashboard.html', label: 'Dashboard', emoji: '🏠', pages: ['dashboard'] },
  { href: 'new-bill.html', label: 'New Bill', emoji: '🧾', pages: ['new-bill'] },
  { href: 'sales.html', label: 'Sales & Reports', emoji: '📊', pages: ['sales', 'invoice'] },
  { href: 'customers.html', label: 'Customers', emoji: '👥', pages: ['customers'] },
  { href: 'products.html', label: 'Products', emoji: '🛋️', pages: ['products'] },
  { href: 'product-form.html', label: 'Add Product', emoji: '➕', pages: ['product-form'] },
  { href: 'low-stock.html', label: 'Low Stock', emoji: '⚠️', pages: ['low-stock'] },
  { href: 'profile.html', label: 'Shop Profile', emoji: '🏪', pages: ['profile'] },
];

function renderSidebar(user) {
  const currentPage = document.body.dataset.page;

  let links = '';
  NAV_ITEMS.forEach((item) => {
    const active = item.pages.includes(currentPage) ? 'active' : '';
    links += `<a class="nav-link ${active}" href="${item.href}">${item.emoji} ${item.label}</a>`;
  });

  // Today's quick numbers shown in the sidebar
  const today = toISODate(new Date());
  const todayBills = Store.getBills({ from: today, to: today });
  const todaySales = todayBills.reduce((sum, bill) => sum + bill.grand_total, 0);

  document.getElementById('sidebar').innerHTML = `
    <a class="brand" href="dashboard.html">📦 Godaam</a>

    <div class="today-box">
      <div><span>Today's sales</span><b>${formatINR(todaySales)}</b></div>
      <div><span>Bills today</span><b>${todayBills.length}</b></div>
    </div>

    <nav class="nav">${links}</nav>

    <div class="sidebar-footer">
      <div class="made-by" data-made-by></div>
      <div class="user-email">${escapeHtml(user.email)}</div>
      <button type="button" class="logout-btn" id="addShopBtn">🏬 Add another shop</button>
      <button type="button" class="logout-btn" id="logoutBtn">🚪 Log out</button>
    </div>`;

  document.getElementById('logoutBtn').addEventListener('click', logout);
  // Add another shop = log out of this one and open Create account
  document.getElementById('addShopBtn').addEventListener('click', () => {
    Store.logout();
    window.location.href = 'register.html';
  });
  showMadeBy();
}

// Fill every element marked data-made-by with "Made by <your name>"
function showMadeBy() {
  document.querySelectorAll('[data-made-by]').forEach((el) => {
    el.textContent = MADE_BY ? `Made by ${MADE_BY}` : '';
  });
}

// Mobile: the ☰ button opens the sidebar, clicking the dark backdrop closes it.
function setupMobileMenu() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const menuBtn = document.getElementById('menuBtn');
  if (!menuBtn) return;

  const toggle = (open) => {
    sidebar.classList.toggle('open', open);
    backdrop.classList.toggle('show', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  };
  menuBtn.addEventListener('click', () => toggle(!sidebar.classList.contains('open')));
  backdrop.addEventListener('click', () => toggle(false));
}

function logout() {
  Store.logout();
  window.location.href = 'login.html';
}

/*
 * initPage() – call this first on every logged-in page.
 * Checks who is logged in (sends you to login.html if nobody), draws the
 * sidebar, enables the mobile menu and shows any flash message.
 * Returns the user, or null when redirecting to login.
 */
function initPage() {
  const user = Store.currentUser();
  if (!user) {
    window.location.replace('login.html');
    return null;
  }
  renderSidebar(user);
  setupMobileMenu();
  showFlash();
  return user;
}

// ============================================================================
// 7. Chart settings (used by dashboard.js and sales.js)
// ============================================================================
const CHART_COLOR = '#b4532a'; // rust
// Pie chart colours for payment methods (checked to be easy to tell apart)
const PAYMENT_COLORS = { Cash: '#b4532a', UPI: '#0f8f80', Card: '#5b5fa8' };

// Draws the value (e.g. ₹24K) on every point / bar, because the charts
// have no hover pop-ups. (The pie chart has its own list with values.)
const valueLabels = {
  id: 'valueLabels',
  afterDatasetsDraw(chart) {
    if (chart.config.type === 'doughnut') return;
    const ctx = chart.ctx;
    const values = chart.data.datasets[0].data;
    const sideways = chart.options.indexAxis === 'y'; // horizontal bar chart

    ctx.save();
    ctx.font = "600 12px 'Inter', sans-serif";
    ctx.fillStyle = '#222222';
    chart.getDatasetMeta(0).data.forEach((point, i) => {
      const text = formatINRShort(values[i]);
      if (sideways) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, point.x + 6, point.y);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(text, point.x, point.y - 8);
      }
    });
    ctx.restore();
  },
};

function setupCharts() {
  if (!window.Chart) return;
  Chart.register(valueLabels);
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.color = '#6b6b6b';
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.events = [];                       // no hover effects at all
  Chart.defaults.plugins.tooltip.enabled = false;   // no pop-ups on hover
  Chart.defaults.plugins.legend.display = false;    // only one data series per chart
  Chart.defaults.animation = false;
}

// The login and register pages have no sidebar, so fill their credit line here too.
showMadeBy();
