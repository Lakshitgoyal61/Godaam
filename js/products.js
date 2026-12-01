/*
 * products.js – Products list page
 *   - Loads all products once with Store.getProducts()
 *   - Search / category / status filters run instantly in the browser
 *   - Edit goes to product-form.html?id=..., Delete asks for confirmation
 *   - Inventory value report at the top + Export CSV of all products
 */

let allProducts = []; // full list of this shop's products

const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const statusFilter = document.getElementById('statusFilter');
const tableContainer = document.getElementById('productsTable');
const footer = document.getElementById('productsFooter');

// Fill the category dropdown with the categories that exist in the data.
function fillCategoryOptions() {
  const selected = categoryFilter.value;
  const categories = [...new Set(allProducts.map((p) => p.category))].sort();
  categoryFilter.innerHTML =
    '<option value="">All categories</option>' +
    categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  if (categories.includes(selected)) categoryFilter.value = selected;
}

// Apply the 3 filters to the full list.
function getFilteredProducts() {
  const search = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const status = statusFilter.value;

  return allProducts.filter((p) => {
    const matchesSearch = !search || p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search);
    const matchesCategory = !category || p.category === category;
    const matchesStatus = !status || stockStatus(p).key === status;
    return matchesSearch && matchesCategory && matchesStatus;
  });
}

function renderTable() {
  // No products at all -> friendly empty state
  if (allProducts.length === 0) {
    footer.classList.add('hidden');
    tableContainer.innerHTML = emptyStateHtml({
      emoji: '📦',
      title: 'No products yet',
      message: 'Add the items you sell – with price, stock and GST – to start billing.',
      actionHref: 'product-form.html',
      actionText: 'Add your first product',
    });
    return;
  }

  const products = getFilteredProducts();

  // Products exist, but the filters hide all of them
  if (products.length === 0) {
    footer.classList.add('hidden');
    tableContainer.innerHTML = emptyStateHtml({
      emoji: '🔍',
      title: 'No matching products',
      message: 'Try a different search word or clear the filters.',
    });
    return;
  }

  const rows = products.map((p) => `
    <tr>
      <td>
        <div class="cell-title">${escapeHtml(p.name)}</div>
        <div class="cell-sub">GST ${p.gst_rate}%</div>
      </td>
      <td><span class="sku">${escapeHtml(p.sku)}</span></td>
      <td>${escapeHtml(p.category)}</td>
      <td class="text-right num">
        <div>${formatINR(p.selling_price)}</div>
        <div class="cell-sub">Cost ${formatINR(p.cost_price)}</div>
      </td>
      <td class="text-right stock-qty"><strong>${formatQty(p.stock)}</strong></td>
      <td>${escapeHtml(p.unit)}</td>
      <td>${statusBadge(p)}</td>
      <td>
        <div class="row-actions">
          <a class="icon-btn" href="product-form.html?id=${p.id}" title="Edit" aria-label="Edit ${escapeHtml(p.name)}">✏️</a>
          <button type="button" class="icon-btn danger" data-delete="${p.id}" title="Delete" aria-label="Delete ${escapeHtml(p.name)}">🗑️</button>
        </div>
      </td>
    </tr>`).join('');

  tableContainer.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Product</th><th>SKU</th><th>Category</th><th class="text-right">Price</th>
            <th class="text-right">Stock</th><th>Unit</th><th>Status</th><th class="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;

  footer.textContent = `Showing ${products.length} of ${allProducts.length} products`;
  footer.classList.remove('hidden');
}

// One click listener for all Delete buttons (event delegation).
tableContainer.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-delete]');
  if (!button) return;

  const product = allProducts.find((p) => p.id === Number(button.dataset.delete));
  const confirmed = await confirmDialog({
    title: 'Delete product?',
    message: `"${product.name}" will be removed from your inventory. Past bills will still show it.`,
    confirmText: 'Delete',
    danger: true,
  });
  if (!confirmed) return;

  try {
    Store.deleteProduct(product.id);
    allProducts = allProducts.filter((p) => p.id !== product.id);
    fillCategoryOptions();
    renderTable();
    updateSummary();
    showToast(`${product.name} deleted.`);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Inventory value report: how much the stock in the shop is worth
function updateSummary() {
  let costValue = 0;
  let sellValue = 0;
  let units = 0;
  allProducts.forEach((p) => {
    costValue += p.cost_price * p.stock;
    sellValue += p.selling_price * p.stock;
    units += p.stock;
  });

  const low = allProducts.filter((p) => stockStatus(p).key !== 'in').length;
  document.getElementById('productsSubtitle').textContent =
    `${allProducts.length} products · ${low} need restocking`;
  document.getElementById('statCount').textContent = allProducts.length;
  document.getElementById('statUnits').textContent = `${formatQty(units)} items in stock`;
  document.getElementById('statCostValue').textContent = formatINR(costValue);
  document.getElementById('statSellValue').textContent = formatINR(sellValue);
  document.getElementById('statProfit').textContent = formatINR(sellValue - costValue);
}

// Export CSV – downloads the products shown in the table (filters apply)
document.getElementById('exportBtn').addEventListener('click', () => {
  const products = getFilteredProducts();
  if (products.length === 0) {
    showToast('No products to export.', 'error');
    return;
  }
  const rows = [['Name', 'SKU', 'Category', 'Cost Price', 'Selling Price', 'GST %', 'Stock', 'Unit', 'Alert Level', 'Status']];
  products.forEach((p) => {
    rows.push([p.name, p.sku, p.category, p.cost_price, p.selling_price, p.gst_rate,
      p.stock, p.unit, p.low_stock_threshold, stockStatus(p).label]);
  });
  downloadCSV(`godaam-products-${toISODate(new Date())}.csv`, rows);
  showToast(`Exported ${products.length} products to CSV.`);
});

// Re-draw the table whenever a filter changes.
searchInput.addEventListener('input', renderTable);
categoryFilter.addEventListener('change', renderTable);
statusFilter.addEventListener('change', renderTable);

// ---- Start ----
if (initPage()) {
  allProducts = Store.getProducts();
  fillCategoryOptions();
  updateSummary();
  renderTable();
}
