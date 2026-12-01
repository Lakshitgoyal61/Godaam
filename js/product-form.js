/*
 * product-form.js – Add / Edit Product page
 *   - Add mode:  product-form.html
 *   - Edit mode: product-form.html?id=5  (fills the form with that product)
 *   - On save, Store.addProduct() / Store.updateProduct() check every field
 *     (see validateProduct in store.js) and we show any errors under the fields
 *   - Live "pricing preview" card shows GST, final price and margin
 */

const productForm = document.getElementById('productForm');
const productId = getQueryParam('id'); // null in add mode
const isEditMode = Boolean(productId);

// Read the form into an object.
function getProductData() {
  return {
    name: productForm.elements.name.value,
    sku: productForm.sku.value,
    category: productForm.category.value,
    cost_price: productForm.cost_price.value,
    selling_price: productForm.selling_price.value,
    stock: productForm.stock.value,
    unit: productForm.unit.value,
    low_stock_threshold: productForm.low_stock_threshold.value,
    gst_rate: productForm.querySelector('input[name="gst_rate"]:checked').value,
  };
}

// Update the pricing preview card on every change.
function updatePreview() {
  const data = getProductData();
  const selling = Number(data.selling_price) || 0;
  const cost = Number(data.cost_price) || 0;
  const gstRate = Number(data.gst_rate);
  const gst = (selling * gstRate) / 100;
  const margin = selling - cost;
  const marginPercent = selling > 0 ? (margin / selling) * 100 : 0;

  document.getElementById('pvSelling').textContent = formatINR(selling);
  document.getElementById('pvGstLabel').textContent = `GST (${gstRate}%)`;
  document.getElementById('pvGst').textContent = formatINR(gst);
  document.getElementById('pvTotal').textContent = formatINR(selling + gst);
  document.getElementById('pvMargin').textContent = `${formatINR(margin)} (${marginPercent.toFixed(1)}%)`;
  document.getElementById('pvStockValue').textContent = formatINR(cost * (Number(data.stock) || 0));
}

// metre -> decimals allowed (2.5 m), pcs / set / pair -> whole numbers only
function updateStockStep() {
  productForm.stock.step = productForm.unit.value === 'metre' ? '0.5' : '1';
}

// Put an existing product's values into the form (edit mode).
function fillForm(product) {
  productForm.elements.name.value = product.name;
  productForm.sku.value = product.sku;
  productForm.category.value = product.category;
  productForm.cost_price.value = product.cost_price;
  productForm.selling_price.value = product.selling_price;
  productForm.stock.value = product.stock;
  productForm.unit.value = product.unit;
  productForm.low_stock_threshold.value = product.low_stock_threshold;
  const gstRadio = productForm.querySelector(`input[name="gst_rate"][value="${product.gst_rate}"]`);
  if (gstRadio) gstRadio.checked = true;
}

productForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearFieldErrors(productForm);
  const data = getProductData();

  try {
    if (isEditMode) {
      const product = Store.updateProduct(productId, data);
      setFlash(`${product.name} updated.`);
    } else {
      const product = Store.addProduct(data);
      setFlash(`${product.name} added to inventory.`);
    }
    window.location.href = 'products.html';
  } catch (err) {
    showFieldErrors(productForm, err.fields || {});
    showToast(err.message, 'error');
  }
});

// Clear a field's error while typing, and refresh the preview.
productForm.addEventListener('input', (event) => {
  event.target.classList.remove('invalid');
  const errorEl = productForm.querySelector(`[data-error-for="${event.target.name}"]`);
  if (errorEl) errorEl.textContent = '';
  updatePreview();
});
productForm.addEventListener('change', updatePreview);
productForm.unit.addEventListener('change', updateStockStep);

// SKU: uppercase, spaces become dashes
productForm.sku.addEventListener('input', () => {
  productForm.sku.value = productForm.sku.value.toUpperCase().replace(/\s/g, '-');
});

// ---- Start ----
function loadForm() {
  // Suggest the shop's existing categories in the category box
  const categories = [...new Set(Store.getProducts().map((p) => p.category))].sort();
  document.getElementById('categoryList').innerHTML = categories
    .map((c) => `<option value="${escapeHtml(c)}"></option>`)
    .join('');

  if (isEditMode) {
    let product;
    try {
      product = Store.getProduct(productId);
    } catch (err) {
      setFlash(err.message, 'error'); // e.g. product was deleted
      window.location.href = 'products.html';
      return;
    }
    fillForm(product);
    document.getElementById('formTitle').textContent = 'Edit product';
    document.getElementById('formSubtitle').textContent = `Update details for ${product.name}.`;
    document.getElementById('saveBtnText').textContent = 'Save changes';
    document.title = 'Edit product - Godaam';
  }

  updateStockStep();
  updatePreview();
  productForm.elements.name.focus();
}

if (initPage()) loadForm();
