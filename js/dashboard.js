/*
 * dashboard.js – Dashboard page
 *   1. Shows the shop name as the page heading
 *   2. Gets all numbers from Store.getDashboardSummary() (see store.js)
 *   3. Fills the 4 numbers at the top and the low-stock banner
 *   4. Draws the 7-day sales line chart and the top-5 products bar chart
 *      (no hover pop-ups – the values are written on the chart instead)
 *   5. Shows the 5 most recent bills (click -> invoice)
 */

function renderStats(data) {
  document.getElementById('statSales').textContent = formatINR(data.todaySales);
  document.getElementById('statBills').textContent = data.todayBills;
  document.getElementById('statProducts').textContent = data.totalProducts;
  document.getElementById('statLow').textContent = data.lowStockCount;

  // Yellow banner at the top if some products are running low
  if (data.lowStockCount > 0) {
    const items = data.lowStockCount === 1 ? '1 product is' : `${data.lowStockCount} products are`;
    const out = data.outOfStockCount ? ` (${data.outOfStockCount} out of stock)` : '';
    document.getElementById('lowStockText').textContent = `${items} running low${out}. Restock soon!`;
    document.getElementById('lowStockBanner').classList.remove('hidden');
  }
}

// Line chart: total sales for each of the last 7 days
function renderSalesChart(days) {
  const weekTotal = days.reduce((sum, d) => sum + d.total, 0);
  document.getElementById('weekTotal').textContent = `${formatINR(weekTotal)} in total`;

  new Chart(document.getElementById('salesChart'), {
    type: 'line',
    data: {
      labels: days.map((d) => parseDate(d.date + ' 00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })),
      datasets: [{
        data: days.map((d) => d.total),
        borderColor: CHART_COLOR,
        borderWidth: 3,
        pointRadius: 5,
        pointBackgroundColor: CHART_COLOR,
      }],
    },
    options: {
      layout: { padding: { top: 24, left: 24, right: 24 } }, // room for the value labels
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, ticks: { callback: (value) => formatINRShort(value), maxTicksLimit: 6 } },
      },
    },
  });
}

// Horizontal bar chart: top 5 products by sales value
function renderTopChart(products) {
  if (products.length === 0) {
    document.getElementById('topChartBox').innerHTML = '<div class="chart-empty">No sales yet. Make your first bill!</div>';
    return;
  }

  new Chart(document.getElementById('topChart'), {
    type: 'bar',
    data: {
      // Long names are cut short so they fit next to the bars
      labels: products.map((p) => (p.name.length > 20 ? p.name.slice(0, 19) + '…' : p.name)),
      datasets: [{
        data: products.map((p) => p.total),
        backgroundColor: CHART_COLOR,
        borderRadius: 4,
        maxBarThickness: 24,
      }],
    },
    options: {
      indexAxis: 'y', // bars go left to right
      layout: { padding: { right: 56 } }, // room for the value labels
      scales: {
        x: { beginAtZero: true, ticks: { callback: (value) => formatINRShort(value), maxTicksLimit: 4 } },
        y: { grid: { display: false } },
      },
    },
  });
}

// Table of the 5 latest bills
function renderRecentBills(bills) {
  const container = document.getElementById('recentBills');

  if (bills.length === 0) {
    container.innerHTML = emptyStateHtml({
      emoji: '🧾',
      title: 'No bills yet',
      message: 'Your latest bills will show here once you start billing.',
      actionHref: 'new-bill.html',
      actionText: 'Create first bill',
    });
    return;
  }

  let rows = '';
  bills.forEach((bill) => {
    rows += `
      <tr class="clickable" data-id="${bill.id}">
        <td><a class="invoice-link" href="invoice.html?id=${bill.id}">${escapeHtml(bill.invoice_no)}</a></td>
        <td>${escapeHtml(bill.customer_name || 'Walk-in customer')}</td>
        <td>${bill.items.length}</td>
        <td>${escapeHtml(bill.payment_method)}</td>
        <td class="text-right num"><b>${formatINR(bill.grand_total)}</b></td>
      </tr>`;
  });

  container.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Invoice</th><th>Customer</th><th>Items</th><th>Payment</th><th class="text-right">Amount</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;

  // Clicking anywhere on a row opens the invoice
  container.querySelectorAll('tr.clickable').forEach((row) => {
    row.addEventListener('click', () => (window.location.href = `invoice.html?id=${row.dataset.id}`));
  });
}

// ---- Start ----
const user = initPage();
if (user) {
  // Heading = the signed-in person's shop name
  document.getElementById('shopTitle').textContent = user.shop_name;

  const summary = Store.getDashboardSummary();
  renderStats(summary);
  renderRecentBills(summary.recentBills);

  // Charts need Chart.js from the internet (CDN). Without internet, say so.
  if (window.Chart) {
    setupCharts();
    renderSalesChart(summary.last7Days);
    renderTopChart(summary.topProducts);
  } else {
    document.querySelectorAll('.chart-box').forEach((box) => {
      box.innerHTML = '<div class="chart-empty">Charts need an internet connection to load.</div>';
    });
  }
}
