/*
 * sales.js – Sales History & Reports page
 *   - "Today" / "All time" buttons control the summary cards,
 *     both charts AND the bills table
 *   - Search + payment filter only narrow down the bills table
 *   - Export CSV downloads the bills currently shown in the table
 *   - Clicking a bill opens its invoice
 */

const searchInput = document.getElementById('searchInput');
const paymentFilter = document.getElementById('paymentFilter');
const billsTable = document.getElementById('billsTable');
const billsFooter = document.getElementById('billsFooter');

let paymentChart = null;  // Chart.js objects are kept so we can destroy them
let categoryChart = null; // before drawing new ones
let shownBills = [];      // bills currently in the table (used for CSV export)
let range = 'all';        // 'today' or 'all'

// ---------------------------------------------------------------------------
// Today / All time
// ---------------------------------------------------------------------------

// The dates to filter by: today only, or no dates at all (= every bill)
function getDates() {
  const today = toISODate(new Date());
  return range === 'today' ? { from: today, to: today } : { from: '', to: '' };
}

function setRange(newRange) {
  range = newRange;
  document.querySelectorAll('[data-range]').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.range === range);
  });
  renderReport();
  renderBills();
}

// ---------------------------------------------------------------------------
// Summary cards + charts
// ---------------------------------------------------------------------------
function renderReport() {
  const { from, to } = getDates();
  const report = Store.getReport(from, to);

  document.getElementById('statRevenue').textContent = formatINR(report.summary.revenue);
  document.getElementById('statBills').textContent = report.summary.bills;
  document.getElementById('statAverage').textContent = formatINR(report.summary.average);
  document.getElementById('statProfit').textContent = formatINR(report.summary.profit);

  renderPaymentChart(report.byPayment, report.summary.revenue);
  renderCategoryChart(report.byCategory);
}

function renderPaymentChart(byPayment, revenue) {
  // HTML legend: name, number of bills, amount and percentage
  document.getElementById('paymentLegend').innerHTML = byPayment.map((row) => {
    const percent = revenue ? Math.round((row.total / revenue) * 100) : 0;
    return `
      <li>
        <span class="legend-name"><span class="legend-swatch swatch-${row.method.toLowerCase()}"></span>${row.method}</span>
        <strong>${formatINR(row.total)}</strong>
        <small>${row.bills} ${row.bills === 1 ? 'bill' : 'bills'} · ${percent}%</small>
      </li>`;
  }).join('');

  if (!window.Chart) return;
  if (paymentChart) paymentChart.destroy();

  const box = document.getElementById('paymentChartBox');
  if (revenue === 0) {
    box.innerHTML = '<div class="chart-empty">No sales yet.</div>';
    paymentChart = null;
    return;
  }
  if (!box.querySelector('canvas')) {
    box.innerHTML = '<canvas id="paymentChart" role="img" aria-label="Pie chart of sales by payment method"></canvas>';
  }

  paymentChart = new Chart(document.getElementById('paymentChart'), {
    type: 'doughnut',
    data: {
      labels: byPayment.map((row) => row.method),
      datasets: [{
        data: byPayment.map((row) => row.total),
        backgroundColor: byPayment.map((row) => PAYMENT_COLORS[row.method]),
        borderColor: '#fff',
        borderWidth: 2, // white gap between slices
      }],
    },
    options: { cutout: '55%' }, // the list next to the chart shows the values
  });
}

function renderCategoryChart(byCategory) {
  if (!window.Chart) return;
  if (categoryChart) categoryChart.destroy();

  const box = document.getElementById('categoryChartBox');
  if (byCategory.length === 0) {
    box.innerHTML = '<div class="chart-empty">No sales yet.</div>';
    categoryChart = null;
    return;
  }
  if (!box.querySelector('canvas')) {
    box.innerHTML = '<canvas id="categoryChart" role="img" aria-label="Bar chart of sales by product category"></canvas>';
  }

  categoryChart = new Chart(document.getElementById('categoryChart'), {
    type: 'bar',
    data: {
      labels: byCategory.map((row) => row.category),
      datasets: [{
        data: byCategory.map((row) => row.total),
        backgroundColor: CHART_COLOR,
        borderRadius: 4,
        maxBarThickness: 26,
      }],
    },
    options: {
      indexAxis: 'y', // bars go left to right
      layout: { padding: { right: 56 } }, // room for the value labels
      scales: {
        x: { beginAtZero: true, ticks: { callback: (value) => formatINRShort(value), maxTicksLimit: 5 } },
        y: { grid: { display: false } },
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Bills table
// ---------------------------------------------------------------------------
function renderBills() {
  shownBills = Store.getBills({
    ...getDates(),
    search: searchInput.value,
    payment: paymentFilter.value,
  });
  document.getElementById('exportBtn').disabled = shownBills.length === 0;

  if (shownBills.length === 0) {
    billsFooter.textContent = '';
    const filtering = searchInput.value || paymentFilter.value;
    billsTable.innerHTML = emptyStateHtml({
      emoji: filtering ? '🔍' : '🧾',
      title: filtering ? 'No matching bills' : (range === 'today' ? 'No bills today' : 'No bills yet'),
      message: filtering ? 'Try a different search or payment method.' : 'Bills you make will show up here.',
      actionHref: filtering ? '' : 'new-bill.html',
      actionText: 'New bill',
    });
    return;
  }

  const rows = shownBills.map((bill) => `
    <tr class="clickable" data-id="${bill.id}">
      <td><a class="invoice-link" href="invoice.html?id=${bill.id}">${escapeHtml(bill.invoice_no)}</a></td>
      <td>
        <div>${formatDate(bill.created_at)}</div>
        <div class="cell-sub">${formatTime(bill.created_at)}</div>
      </td>
      <td>
        <div>${escapeHtml(bill.customer_name || 'Walk-in customer')}</div>
        <div class="cell-sub">${escapeHtml(bill.customer_phone || '')}</div>
      </td>
      <td>${bill.items.length}</td>
      <td><span class="badge badge-neutral">${escapeHtml(bill.payment_method)}</span></td>
      <td class="text-right num">${bill.discount_amount ? formatINR(bill.discount_amount) : '—'}</td>
      <td class="text-right num"><strong>${formatINR(bill.grand_total)}</strong></td>
    </tr>`).join('');

  billsTable.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Invoice</th><th>Date</th><th>Customer</th><th>Items</th><th>Payment</th>
            <th class="text-right">Discount</th><th class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;

  const total = shownBills.reduce((sum, bill) => sum + bill.grand_total, 0);
  billsFooter.innerHTML = `<span>${shownBills.length} ${shownBills.length === 1 ? 'bill' : 'bills'}</span><strong>${formatINR(total)}</strong>`;
}

// Click anywhere on a row -> open the invoice
billsTable.addEventListener('click', (event) => {
  const row = event.target.closest('tr.clickable');
  if (row) window.location.href = `invoice.html?id=${row.dataset.id}`;
});

// ---------------------------------------------------------------------------
// Export CSV – downloads the bills shown in the table
// ---------------------------------------------------------------------------
document.getElementById('exportBtn').addEventListener('click', () => {
  const rows = [['Invoice No', 'Date', 'Time', 'Customer', 'Phone', 'Payment', 'Items',
    'Subtotal', 'GST', 'Discount', 'Grand Total']];
  shownBills.forEach((bill) => {
    rows.push([
      bill.invoice_no,
      bill.created_at.slice(0, 10),
      bill.created_at.slice(11, 16),
      bill.customer_name || 'Walk-in customer',
      bill.customer_phone,
      bill.payment_method,
      bill.items.length,
      bill.subtotal.toFixed(2),
      bill.gst_total.toFixed(2),
      bill.discount_amount.toFixed(2),
      bill.grand_total.toFixed(2),
    ]);
  });
  downloadCSV(`godaam-sales-${range === 'today' ? toISODate(new Date()) : 'all-time'}.csv`, rows);
  showToast(`Exported ${shownBills.length} bills to CSV.`);
});

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------
searchInput.addEventListener('input', renderBills);
paymentFilter.addEventListener('change', renderBills);
document.querySelectorAll('[data-range]').forEach((chip) => {
  chip.addEventListener('click', () => setRange(chip.dataset.range));
});

// ---- Start ----
if (initPage()) {
  setupCharts();
  if (!window.Chart) {
    document.querySelectorAll('.chart-box').forEach((box) => {
      box.innerHTML = '<div class="chart-empty">Charts need an internet connection to load.</div>';
    });
  }

  // Coming from the Customers page (sales.html?search=98765...) -> search for that customer
  const customerSearch = getQueryParam('search');
  if (customerSearch) searchInput.value = customerSearch;
  setRange('all');
}
