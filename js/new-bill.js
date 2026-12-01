/*
 * new-bill.js – New Bill (POS) screen
 *   1. Product list: every product is listed with a + button to add it.
 *      The search box filters the list; Enter adds the first match.
 *   2. Cart: + / − buttons, type a quantity, remove an item
 *      – you can never add more than the stock available
 *   3. Live totals: subtotal, GST, discount (₹ or %), grand total
 *      – uses calculateBill() from store.js, the same maths used to save the bill
 *   4. "Generate bill" -> Store.createBill() saves it, reduces stock,
 *      then we open the invoice page
 */

let products = []; // all products of this shop
let cart = [];     // [{ product, quantity }]

const searchInput = document.getElementById('productSearch');
const productListEl = document.getElementById('productList');
const cartEl = document.getElementById('cartItems');
const discountInput = document.getElementById('discountValue');
const generateBtn = document.getElementById('generateBtn');
const clearCartBtn = document.getElementById('clearCartBtn');

// metre (fabric) can be sold in halves; pcs / set / pair only in whole numbers
function isDecimalUnit(unit) {
  return unit === 'metre';
}

function qtyStep(unit) {
  return isDecimalUnit(unit) ? 0.5 : 1;
}

// How much of a product is already in the cart
function quantityInCart(productId) {
  const line = cart.find((item) => item.product.id === productId);
  return line ? line.quantity : 0;
}

// ============================================================================
// 1. Product list (with search)
// ============================================================================

// Products that match the search box (all products when it is empty)
function filteredProducts() {
  const term = searchInput.value.trim().toLowerCase();
  return products.filter((p) => !term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term));
}

function renderProductList() {
  const list = filteredProducts();

  if (list.length === 0) {
    productListEl.innerHTML = `<p class="product-empty">No product matches "${escapeHtml(searchInput.value)}".</p>`;
    return;
  }

  let rows = '';
  list.forEach((p) => {
    const inCart = quantityInCart(p.id);
    const left = roundQty(p.stock - inCart);
    const canAdd = left > 0;
    let stockText = `${formatQty(p.stock)} ${escapeHtml(p.unit)} in stock`;
    if (p.stock <= 0) stockText = 'Out of stock';
    else if (inCart > 0) stockText = `${formatQty(inCart)} in cart · ${formatQty(left)} left`;

    rows += `
      <div class="product-row ${canAdd ? '' : 'disabled'}" data-id="${p.id}" data-sku="${escapeHtml(p.sku)}">
        <div class="product-info">
          <div class="product-name">${escapeHtml(p.name)}</div>
          <div class="product-meta ${inCart > 0 ? 'in-cart' : ''}">${escapeHtml(p.sku)} · ${stockText}</div>
        </div>
        <span class="product-price">${formatINR(p.selling_price)}</span>
        <button type="button" class="icon-btn add-btn" data-add="${p.id}" ${canAdd ? '' : 'disabled'}
                aria-label="Add ${escapeHtml(p.name)}">➕</button>
      </div>`;
  });
  productListEl.innerHTML = rows;
}

// Click + (or anywhere on the row) to add one to the cart
productListEl.addEventListener('click', (event) => {
  const row = event.target.closest('.product-row');
  if (!row || row.classList.contains('disabled')) return;
  addToCart(products.find((p) => p.id === Number(row.dataset.id)));
});

searchInput.addEventListener('input', renderProductList);

// Enter in the search box adds the first product that can be added
searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    const first = filteredProducts().find((p) => p.stock - quantityInCart(p.id) > 0);
    if (first && addToCart(first)) {
      searchInput.value = '';
      renderProductList();
    }
  } else if (event.key === 'Escape') {
    searchInput.value = '';
    renderProductList();
  }
});

// Press "/" anywhere to jump to the search box
document.addEventListener('keydown', (event) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
  if (event.key === '/' && !typing) {
    event.preventDefault();
    searchInput.focus();
  }
});

// ============================================================================
// 2. Cart
// ============================================================================

// Add a product to the cart. The first time it adds 1 (or whatever is left);
// after that each click adds one step (1 pc / 0.5 metre). Returns true if added.
function addToCart(product) {
  const inCart = quantityInCart(product.id);
  const available = product.stock - inCart;

  if (product.stock <= 0) {
    showToast(`${product.name} is out of stock.`, 'error');
    return false;
  }
  if (available <= 0) {
    showToast(`All ${formatQty(product.stock)} ${product.unit} of ${product.name} are already in the cart.`, 'error');
    return false;
  }

  const line = cart.find((item) => item.product.id === product.id);
  if (line) {
    line.quantity = roundQty(line.quantity + Math.min(qtyStep(product.unit), available));
  } else {
    cart.push({ product, quantity: Math.min(1, available) });
  }
  renderCart();
  return true;
}

function roundQty(value) {
  return Math.round(value * 1000) / 1000;
}

// Set a new quantity, keeping it between 0 and the stock available.
function setQuantity(productId, newQuantity) {
  const line = cart.find((item) => item.product.id === productId);
  const { product } = line;
  let quantity = roundQty(Number(newQuantity));

  if (!isDecimalUnit(product.unit)) quantity = Math.round(quantity); // whole numbers only

  if (!(quantity > 0)) {
    removeFromCart(productId);
    return;
  }
  if (quantity > product.stock) {
    quantity = product.stock;
    showToast(`Only ${formatQty(product.stock)} ${product.unit} of ${product.name} in stock.`, 'error');
  }
  line.quantity = quantity;
  renderCart();
}

function removeFromCart(productId) {
  cart = cart.filter((item) => item.product.id !== productId);
  renderCart();
}

function renderCart() {
  clearCartBtn.disabled = cart.length === 0;
  renderProductList(); // update "in cart" / "left" numbers and + buttons

  if (cart.length === 0) {
    cartEl.innerHTML = emptyStateHtml({
      emoji: '🛒',
      title: 'Cart is empty',
      message: 'Click ➕ next to a product to add it to the bill.',
    });
    updateTotals();
    return;
  }

  const rows = cart.map(({ product, quantity }) => {
    const amount = product.selling_price * quantity;
    const maxed = quantity >= product.stock;
    const step = qtyStep(product.unit);
    return `
      <tr>
        <td>
          <div class="cell-title">${escapeHtml(product.name)}</div>
          <div class="cell-sub">${formatINR(product.selling_price)} / ${escapeHtml(product.unit)} · GST ${product.gst_rate}%</div>
        </td>
        <td>
          <div class="qty-control">
            <button type="button" class="icon-btn" data-action="dec" data-id="${product.id}" aria-label="Decrease quantity">➖</button>
            <input class="input" type="number" value="${quantity}" min="0" step="${step}" data-qty="${product.id}"
                   aria-label="Quantity of ${escapeHtml(product.name)}">
            <button type="button" class="icon-btn" data-action="inc" data-id="${product.id}" aria-label="Increase quantity" ${maxed ? 'disabled' : ''}>➕</button>
          </div>
          <div class="stock-left ${maxed ? 'maxed' : ''}">
            ${maxed ? 'Max stock reached' : `${formatQty(roundQty(product.stock - quantity))} ${escapeHtml(product.unit)} left`}
          </div>
        </td>
        <td class="text-right num"><strong>${formatINR(amount)}</strong></td>
        <td class="text-right">
          <button type="button" class="icon-btn danger" data-action="remove" data-id="${product.id}" aria-label="Remove ${escapeHtml(product.name)}">❌</button>
        </td>
      </tr>`;
  }).join('');

  cartEl.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Item</th><th>Quantity</th><th class="text-right">Amount</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  updateTotals();
}

// + / − / remove buttons (one listener for the whole cart)
cartEl.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = Number(button.dataset.id);
  const line = cart.find((item) => item.product.id === id);

  if (button.dataset.action === 'inc') addToCart(line.product);
  if (button.dataset.action === 'dec') setQuantity(id, line.quantity - qtyStep(line.product.unit));
  if (button.dataset.action === 'remove') removeFromCart(id);
});

// Typing a quantity directly (applied when you leave the box or press Enter)
cartEl.addEventListener('change', (event) => {
  if (event.target.dataset.qty) setQuantity(Number(event.target.dataset.qty), event.target.value);
});

clearCartBtn.addEventListener('click', async () => {
  const confirmed = await confirmDialog({
    title: 'Clear the cart?',
    message: 'All items will be removed from this bill.',
    confirmText: 'Clear cart',
    danger: true,
  });
  if (confirmed) {
    cart = [];
    renderCart();
  }
});

// ============================================================================
// 3. Live totals
// ============================================================================
function getDiscountType() {
  return document.querySelector('input[name="discountType"]:checked').value;
}

function updateTotals() {
  const discountType = getDiscountType();
  const discountValue = Number(discountInput.value) || 0;

  // A % discount can't be above 100, and no discount can be negative
  const discountInvalid = discountValue < 0 || (discountType === 'percent' && discountValue > 100);
  discountInput.classList.toggle('invalid', discountInvalid);

  const lines = cart.map(({ product, quantity }) => ({
    rate: product.selling_price,
    quantity,
    gst_rate: product.gst_rate,
  }));
  const totals = calculateBill(lines, discountType, discountInvalid ? 0 : discountValue); // from store.js

  document.getElementById('subtotal').textContent = formatINR(totals.subtotal);
  document.getElementById('gstTotal').textContent = formatINR(totals.gstTotal);
  document.getElementById('discountAmount').textContent = `− ${formatINR(totals.discountAmount)}`;
  document.getElementById('grandTotal').textContent = formatINR(totals.grandTotal);

  generateBtn.disabled = cart.length === 0 || discountInvalid;
}

discountInput.addEventListener('input', updateTotals);
document.querySelectorAll('input[name="discountType"]').forEach((radio) => radio.addEventListener('change', updateTotals));

// Customer phone: digits only
const customerPhone = document.getElementById('customerPhone');
customerPhone.addEventListener('input', () => {
  customerPhone.value = customerPhone.value.replace(/\D/g, '');
  customerPhone.classList.remove('invalid');
});

// ============================================================================
// 4. Generate bill
// ============================================================================
generateBtn.addEventListener('click', () => {
  const phone = customerPhone.value.trim();
  if (phone && !/^[6-9]\d{9}$/.test(phone)) {
    customerPhone.classList.add('invalid');
    customerPhone.focus();
    showToast('Customer mobile number must be 10 digits.', 'error');
    return;
  }

  try {
    const bill = Store.createBill({
      items: cart.map(({ product, quantity }) => ({ product_id: product.id, quantity })),
      customer_name: document.getElementById('customerName').value,
      customer_phone: phone,
      payment_method: document.querySelector('input[name="payment"]:checked').value,
      discount_type: getDiscountType(),
      discount_value: discountInput.value,
    });
    setFlash(`Bill ${bill.invoice_no} saved. Stock updated.`);
    window.location.href = `invoice.html?id=${bill.id}`;
  } catch (err) {
    showToast(err.message, 'error');
    // Stock may have changed (e.g. in another tab) – reload products into the cart
    products = Store.getProducts();
    cart = cart
      .map((line) => ({ ...line, product: products.find((p) => p.id === line.product.id) }))
      .filter((line) => line.product);
    renderCart();
  }
});

// ---- Start ----
if (initPage()) {
  products = Store.getProducts();
  renderCart();
  searchInput.focus();
}
