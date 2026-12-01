/*
 * register.js – Register page
 *   - Checks every field and shows the error under that field
 *   - "Confirm password" must match "Password"
 *   - Store.register() checks again, saves the shop and logs it in
 */

const registerForm = document.getElementById('registerForm');
const registerBtn = document.getElementById('registerBtn');
const registerError = document.getElementById('registerError');

// Page setup: icons and the year in the left panel
initIcons();
document.querySelectorAll('.current-year').forEach((el) => (el.textContent = new Date().getFullYear()));

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(registerForm);
  registerError.classList.add('hidden');

  const formData = {
    shop_name: registerForm.shop_name.value,
    owner_name: registerForm.owner_name.value,
    email: registerForm.email.value,
    phone: registerForm.phone.value,
    address: registerForm.address.value,
    gstin: registerForm.gstin.value,
    password: registerForm.password.value,
  };

  // Only the page knows about "confirm password", so we check it here.
  if (registerForm.confirm_password.value !== formData.password) {
    showFieldErrors(registerForm, { confirm_password: 'Passwords do not match.' });
    return;
  }

  setButtonLoading(registerBtn, true, 'Creating account…');
  try {
    // Store.register validates all other fields (see store.js) and throws
    // an error with .fields if something is wrong.
    await Store.register(formData);
    setFlash('Welcome to Godaam! Start by adding your products.');
    window.location.href = 'dashboard.html';
  } catch (err) {
    if (Object.keys(err.fields || {}).length) {
      showFieldErrors(registerForm, err.fields);
    } else {
      registerError.textContent = err.message;
      registerError.classList.remove('hidden');
    }
    setButtonLoading(registerBtn, false);
  }
});

// Clear a field's error while the user corrects it.
registerForm.addEventListener('input', (event) => {
  event.target.classList.remove('invalid');
  const errorEl = registerForm.querySelector(`[data-error-for="${event.target.name}"]`);
  if (errorEl) errorEl.textContent = '';
});

// Phone: digits only. GSTIN: always uppercase.
registerForm.phone.addEventListener('input', () => {
  registerForm.phone.value = registerForm.phone.value.replace(/\D/g, '');
});
registerForm.gstin.addEventListener('input', () => {
  registerForm.gstin.value = registerForm.gstin.value.toUpperCase();
});
