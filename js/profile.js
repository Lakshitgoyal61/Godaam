/*
 * profile.js – Shop Profile page
 *   - Shows the shop details and saves changes with Store.updateShop()
 *     (the invoice header uses these details)
 *   - Change password with Store.changePassword()
 */

const shopForm = document.getElementById('shopForm');
const passwordForm = document.getElementById('passwordForm');

// Put the saved shop details into the form
function fillShopForm(user) {
  shopForm.shop_name.value = user.shop_name;
  shopForm.owner_name.value = user.owner_name;
  document.getElementById('email').value = user.email;
  shopForm.phone.value = user.phone;
  shopForm.address.value = user.address;
  shopForm.gstin.value = user.gstin || '';
}

// Save shop details
shopForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearFieldErrors(shopForm);
  try {
    const user = Store.updateShop({
      shop_name: shopForm.shop_name.value,
      owner_name: shopForm.owner_name.value,
      phone: shopForm.phone.value,
      address: shopForm.address.value,
      gstin: shopForm.gstin.value,
    });
    renderSidebar(user);    // show the new shop name in the sidebar straight away
    showToast('Shop details saved.');
  } catch (err) {
    showFieldErrors(shopForm, err.fields || {});
    showToast(err.message, 'error');
  }
});

// Change password
passwordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(passwordForm);

  const current = passwordForm.current_password.value;
  const next = passwordForm.new_password.value;
  if (passwordForm.confirm_password.value !== next) {
    showFieldErrors(passwordForm, { confirm_password: 'Passwords do not match.' });
    return;
  }

  const button = document.getElementById('passwordBtn');
  setButtonLoading(button, true, 'Updating…');
  try {
    await Store.changePassword(current, next); // async because passwords are hashed
    passwordForm.reset();
    showToast('Password changed.');
  } catch (err) {
    showFieldErrors(passwordForm, err.fields || {});
    showToast(err.message, 'error');
  }
  setButtonLoading(button, false);
});

// Clear a field's error while typing; phone = digits only, GSTIN = uppercase
[shopForm, passwordForm].forEach((form) => {
  form.addEventListener('input', (event) => {
    event.target.classList.remove('invalid');
    const errorEl = form.querySelector(`[data-error-for="${event.target.name}"]`);
    if (errorEl) errorEl.textContent = '';
  });
});
shopForm.phone.addEventListener('input', () => (shopForm.phone.value = shopForm.phone.value.replace(/\D/g, '')));
shopForm.gstin.addEventListener('input', () => (shopForm.gstin.value = shopForm.gstin.value.toUpperCase()));

// ---- Start ----
const user = initPage();
if (user) fillShopForm(user);
