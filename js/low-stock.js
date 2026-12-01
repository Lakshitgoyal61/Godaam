/*
 * low-stock.js – Low Stock Alerts page
 *   - Store.getLowStockProducts() gives the list, most urgent first
 *   - Each row has a quick Restock box -> Store.restockProduct()
 *   - After restocking, the row updates (or disappears if stock is now fine)
 */

let lowProducts = [];
const tableContainer = document.getElementById('lowStockTable');

function renderLowStock() {
  const outCount = lowProducts.filter((p) => p.stock <= 0).length;
  document.getElementById('outCount').textContent = outCount;
  document.getElementById('lowCount').textContent = lowProducts.length - outCount;
  document.getElementById('lowSummary').classList.toggle('hidden', lowProducts.length === 0);

  if (lowProducts.length === 0) {
    tableContainer.innerHTML = emptyStateHtml({
      emoji: '✅',
      title: 'All stocked up',
      message: 'No product is at or below its low-stock level right now.',
      actionHref: 'products.html',
      actionText: 'View all products',
    });
    return;
  }

  const rows = lowProducts.map((p) => {
    const isOut = p.stock <= 0;
    // How full the bar is: stock compared to the threshold (max 100%)
    const percent = p.low_stock_threshold > 0 ? Math.min(100, (p.stock / p.low_stock_threshold) * 100) : 0;
    const step = p.unit === 'metre' ? 'any' : '1'; // only metre can have decimals

    return `
      <tr class="${isOut ? 'row-out' : ''}" data-id="${p.id}">
        <td>
          <div class="cell-title">${escapeHtml(p.name)}</div>
          <div class="cell-sub"><span class="sku">${escapeHtml(p.sku)}</span> · ${escapeHtml(p.category)}</div>
        </td>
        <td class="level">
          <div class="level-text">
            <strong>${formatQty(p.stock)} ${escapeHtml(p.unit)}</strong>
            <span class="muted">alert at ${formatQty(p.low_stock_threshold)}</span>
          </div>
          <div class="level-bar"><span data-percent="${percent}"></span></div>
        </td>
        <td>${statusBadge(p)}</td>
        <td>
          <form class="restock" data-restock="${p.id}" novalidate>
            <input class="input" type="number" name="quantity" min="0" step="${step}" placeholder="Qty"
                   aria-label="Quantity to add for ${escapeHtml(p.name)}" required>
            <button type="submit" class="btn btn-primary btn-sm">➕ Restock</button>
          </form>
        </td>
      </tr>`;
  }).join('');

  tableContainer.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Product</th><th>Stock level</th><th>Status</th><th class="text-right">Quick restock</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;

  // Set each stock bar's width from its data-percent value
  tableContainer.querySelectorAll('[data-percent]').forEach((bar) => {
    bar.style.width = bar.dataset.percent + '%';
  });
}

// One submit listener for every restock form (event delegation).
tableContainer.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target.closest('[data-restock]');
  if (!form) return;

  const id = Number(form.dataset.restock);
  const quantity = Number(form.quantity.value);

  if (!(quantity > 0)) {
    form.quantity.classList.add('invalid');
    form.quantity.focus();
    showToast('Enter a quantity greater than 0.', 'error');
    return;
  }

  try {
    const updated = Store.restockProduct(id, quantity);

    if (updated.stock > updated.low_stock_threshold) {
      // Stock is healthy again -> remove from the list
      lowProducts = lowProducts.filter((p) => p.id !== id);
      showToast(`${updated.name} restocked to ${formatQty(updated.stock)} ${updated.unit}. Back in stock!`);
    } else {
      lowProducts = lowProducts.map((p) => (p.id === id ? updated : p));
      showToast(`Added ${formatQty(quantity)} ${updated.unit} to ${updated.name}. Still below alert level.`);
    }
    renderLowStock();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

tableContainer.addEventListener('input', (event) => event.target.classList.remove('invalid'));

// ---- Start ----
if (initPage()) {
  lowProducts = Store.getLowStockProducts();
  renderLowStock();
}
