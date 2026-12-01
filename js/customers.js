/*
 * customers.js – Customers page
 *   - Store.getCustomers() builds the list from the bills
 *     (only bills where a customer name was entered)
 *   - Search by name or phone
 *   - "View bills" opens the Sales page already searched for that customer
 */

let allCustomers = [];
const searchInput = document.getElementById('searchInput');
const tableContainer = document.getElementById('customersTable');

function renderCustomers() {
  if (allCustomers.length === 0) {
    tableContainer.innerHTML = emptyStateHtml({
      emoji: '👥',
      title: 'No customers yet',
      message: 'Enter a customer name while making a bill and they will show up here.',
      actionHref: 'new-bill.html',
      actionText: 'Make a bill',
    });
    return;
  }

  const search = searchInput.value.trim().toLowerCase();
  const customers = allCustomers.filter((c) =>
    c.name.toLowerCase().includes(search) || c.phone.includes(search)
  );

  if (customers.length === 0) {
    tableContainer.innerHTML = emptyStateHtml({
      emoji: '🔍',
      title: 'No matching customers',
      message: 'Try a different name or phone number.',
    });
    return;
  }

  let rows = '';
  customers.forEach((c, index) => {
    // Search the Sales page by phone if we have it, otherwise by name
    const searchFor = encodeURIComponent(c.phone || c.name);
    rows += `
      <tr>
        <td>${index === 0 && !search ? '⭐ ' : ''}<b>${escapeHtml(c.name)}</b></td>
        <td>${c.phone ? escapeHtml(c.phone) : '<span class="muted">—</span>'}</td>
        <td>${c.bills}</td>
        <td class="text-right num"><b>${formatINR(c.total)}</b></td>
        <td class="muted">${formatDate(c.last_visit)}</td>
        <td class="text-right"><a class="btn btn-secondary btn-sm" href="sales.html?search=${searchFor}">View bills</a></td>
      </tr>`;
  });

  tableContainer.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Customer</th><th>Phone</th><th>Bills</th><th class="text-right">Total spent</th><th>Last visit</th><th></th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

searchInput.addEventListener('input', renderCustomers);

// ---- Start ----
if (initPage()) {
  allCustomers = Store.getCustomers();
  document.getElementById('customersSubtitle').textContent =
    `${allCustomers.length} customers · ⭐ = your top customer`;
  renderCustomers();
}
