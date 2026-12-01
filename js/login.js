/*
 * login.js – Login page
 *   - If someone is already logged in, go straight to the dashboard
 *   - Check the form, call Store.login(), show an error if it fails
 *   - Show / hide password button
 *   - "Use demo" button fills in the demo account
 *   - login.html?demo=1 (from the home page "Try the demo") logs in to the demo straight away
 */

const loginForm = document.getElementById('loginForm');
const loginBtn = document.getElementById('loginBtn');
const loginError = document.getElementById('loginError');

// Already logged in? Skip the login page.
if (Store.currentUser()) {
  window.location.replace('dashboard.html');
}

// Page setup: icons, show/hide password buttons and the year in the left panel
initIcons();
setupPasswordToggles();
document.querySelectorAll('.current-year').forEach((el) => (el.textContent = new Date().getFullYear()));

// Show or hide the red error box above the form.
function showLoginError(message) {
  loginError.textContent = message;
  loginError.classList.toggle('hidden', !message);
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault(); // stop the browser from reloading the page
  showLoginError('');

  const email = loginForm.email.value.trim();
  const password = loginForm.password.value;

  // Both fields are required
  loginForm.email.classList.toggle('invalid', !email);
  loginForm.password.classList.toggle('invalid', !password);
  if (!email || !password) {
    showLoginError('Please enter your email and password.');
    return;
  }

  setButtonLoading(loginBtn, true, 'Signing in…');
  try {
    await Store.login(email, password); // async because the password is hashed
    window.location.href = 'dashboard.html';
  } catch (err) {
    showLoginError(err.message);
    loginForm.password.value = '';
    loginForm.password.focus();
    setButtonLoading(loginBtn, false);
  }
});

// Remove the red border as soon as the user types again.
loginForm.addEventListener('input', (event) => event.target.classList.remove('invalid'));

// Fill in the demo account and log in.
function loginAsDemo() {
  loginForm.email.value = 'demo@godaam.com';
  loginForm.password.value = 'demo123';
  loginForm.requestSubmit();
}
document.getElementById('demoBtn').addEventListener('click', loginAsDemo);

// Came from "Try the demo" on the home page? Log in to the demo shop now.
if (getQueryParam('demo') && !Store.currentUser()) loginAsDemo();
