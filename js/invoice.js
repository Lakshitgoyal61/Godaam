/*
 * invoice.js – Invoice page (invoice.html?id=5)
 *   - Loads the bill + shop details with Store.getBill(id)
 *   - Fills in the invoice, including the amount in words (Indian system)
 *   - Back and New Bill buttons under the invoice
 */

const billId = getQueryParam('id');

// ---------------------------------------------------------------------------
// Amount in words, Indian numbering: 1,25,000 -> "One Lakh Twenty Five Thousand"
// ---------------------------------------------------------------------------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

// Words for a number below 100
function twoDigitWords(n) {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
}

// Words for any whole number using crore / lakh / thousand / hundred
function numberToWords(n) {
  if (n === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore) parts.push(`${numberToWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitWords(rest));
  return parts.join(' ');
}

function amountInWords(amount) {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  let words = `Rupees ${numberToWords(rupees)}`;
  if (paise) words += ` and ${twoDigitWords(paise)} Paise`;
  return words + ' Only';
}

// ---------------------------------------------------------------------------
// Fill in the invoice
// ---------------------------------------------------------------------------
function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function renderInvoice(bill, shop) {
  document.title = `${bill.invoice_no} - Godaam`;
  setText('pageTitle', `Invoice ${bill.invoice_no}`);
  setText('pageSubtitle', `${formatINR(bill.grand_total)} · ${bill.items.length} ${bill.items.length === 1 ? 'item' : 'items'}`);

  // Shop details (from the Register page)
  setText('shopName', shop.shop_name);
  setText('shopAddress', shop.address);
  setText('shopPhone', `Phone: ${shop.phone}`);
  setText('shopGstin', shop.gstin ? `GSTIN: ${shop.gstin}` : '');

  setText('invoiceNo', bill.invoice_no);
  setText('invoiceDate', formatDate(bill.created_at));
  setText('invoiceTime', formatTime(bill.created_at));

  setText('customerName', bill.customer_name || 'Walk-in customer');
  setText('customerPhone', bill.customer_phone ? `+91 ${bill.customer_phone}` : '');
  setText('paymentMethod', bill.payment_method);

  // Items table
  document.getElementById('invoiceItems').innerHTML = bill.items.map((item, index) => `
    <tr>
      <td class="col-no">${index + 1}</td>
      <td>
        <div>${escapeHtml(item.product_name)}</div>
        <div class="inv-item-sub">${escapeHtml(item.sku)}</div>
      </td>
      <td class="text-right">${formatQty(item.quantity)} ${escapeHtml(item.unit)}</td>
      <td class="text-right">${formatINR(item.rate)}</td>
      <td class="text-right">
        <div>${formatINR(item.gst_amount)}</div>
        <div class="inv-item-sub">${item.gst_rate}%</div>
      </td>
      <td class="text-right">${formatINR(item.amount)}</td>
    </tr>`).join('');

  // Totals
  setText('subtotal', formatINR(bill.subtotal));
  setText('gstTotal', formatINR(bill.gst_total));
  setText('discountLabel', bill.discount_type === 'percent' && bill.discount_value
    ? `Discount (${bill.discount_value}%)`
    : 'Discount');
  setText('discountAmount', `− ${formatINR(bill.discount_amount)}`);
  setText('grandTotal', formatINR(bill.grand_total));
  setText('amountWords', amountInWords(bill.grand_total));
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
// Back: previous page if there is one, otherwise Sales History
document.getElementById('backBtn').addEventListener('click', () => {
  if (document.referrer && window.history.length > 1) window.history.back();
  else window.location.href = 'sales.html';
});

// ---- Start ----
if (initPage()) {
  try {
    const { bill, shop } = Store.getBill(billId);
    renderInvoice(bill, shop);
  } catch (err) {
    setFlash(err.message, 'error'); // e.g. wrong id in the URL
    window.location.href = 'sales.html';
  }
}
