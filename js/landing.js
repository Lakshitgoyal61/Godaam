/*
 * landing.js – Home page (index.html)
 *   1. The demo video section fades in when you scroll to it
 *   2. Signed in? Header and hero buttons point to the app instead
 */

initIcons();

// ---------------------------------------------------------------------------
// 1. Fade sections in when they scroll into view
// ---------------------------------------------------------------------------
const revealItems = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target); // only animate once
      }
    });
  }, { threshold: 0.15 });
  revealItems.forEach((item) => observer.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add('visible'));
}

// ---------------------------------------------------------------------------
// 2. Already signed in? Show links into the app instead
// ---------------------------------------------------------------------------
if (Store.currentUser()) {
  document.getElementById('headerButtons').innerHTML =
    '<a class="btn btn-primary btn-sm" href="dashboard.html">Go to dashboard</a>';
  document.getElementById('heroButtons').innerHTML =
    '<a class="btn btn-primary" href="dashboard.html">Go to dashboard</a>' +
    '<a class="btn btn-secondary" href="new-bill.html">Make a bill</a>';
}

// Footer year
document.querySelectorAll('.current-year').forEach((el) => (el.textContent = new Date().getFullYear()));
