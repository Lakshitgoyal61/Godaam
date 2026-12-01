# 📦 Godaam – Inventory & Billing System for Small Shops

Godaam ("warehouse" in Hindi) is a web app for small retail shops. It manages products and stock, makes bills quickly, creates GST invoices and shows sales reports. The demo shop is a furniture store, **GFH Furniture**.

## 🌐 Live website: https://lakshitgoyal61.github.io/Godaam/

Open the link and click **Try demo** (or sign in with `demo@godaam.com` / `demo123`).

It is built with **only HTML, CSS and JavaScript**. There's no server, no Node.js and no installation, and all data is saved in the browser with `localStorage`.

---

## How to run

1. Double-click **`Open Godaam.bat`**. The **home page** opens in your browser.
   (Or open `html/index.html` in Chrome, Edge or Firefox.)
2. Click **Try demo** (it signs you straight in), or go to **Sign in** and use:

| Email | Password |
|---|---|
| `demo@godaam.com` | `demo123` |

You can also create your own shop on the **Register** page.

> An internet connection is needed only for the font (Inter), the icons on the home / sign-in pages (Lucide), and the charts (Chart.js). Everything else works offline. Offline, **Print → "Save as PDF"** still gives you a PDF.

---

## Pages and features

| # | Page | What it does |
|---|---|---|
| 0 | **Home page** | Centered headline with Create account / Try demo, and a **demo video** (a real screen recording of the app: dashboard, products, making a bill, invoice, restock, reports). When signed in, buttons switch to "Go to dashboard" |
| 1 | **Sign in** | Email + password with show/hide button, clear error messages, small "Try demo account" row |
| 2 | **Create account** | Business details (name, owner, phone, GSTIN, address) + login details (email, password, confirm). Works for any kind of shop |
| 3 | **Dashboard** | Today's sales, bills today, total products, low-stock count. Sales line chart for the week, top-5 products bar chart, latest 5 bills, low-stock banner |
| 4 | **Products** | Inventory value report (stock value at cost and selling price, possible profit). Search, filter by category and status, edit, delete with confirmation, Export CSV |
| 5 | **Add / Edit Product** | Same page for both (`?id=` = edit). Unique SKU, GST 0/5/12/18 %, units pcs/set/pair/metre, live price and margin preview |
| 6 | **Low Stock** | Items at or below their alert level, most urgent first, out-of-stock in red, quick restock on each row |
| 7 | **New Bill** | Every product is listed with a ➕ button (shows stock left and how many are in the cart). Search filters the list; Enter adds the first match. You can't sell more than the stock. Live subtotal, GST, discount (₹ or %) and grand total. Cash / UPI / Card. Stock goes down automatically |
| 8 | **Invoice** | Shop header, INV-0001 number, customer, items with GST, totals, amount in words. Back and New Bill buttons under it |
| 9 | **Sales & Reports** | **Today** / **All time** buttons, search, payment filter. Revenue, bills, average bill and profit. Payment pie chart, category bar chart, Export CSV |
| 10 | **Customers** | Customer list built from bills: number of bills, total spent and last visit. "View bills" opens their sales |
| 11 | **Shop Profile** | Edit shop details (they print on invoices) and change your password |

**Across all pages:** the dashboard heading shows your shop name; the sidebar shows today's sales, **Add another shop** (logs out and opens Create account) and Log out. There are toast messages, empty states and confirm dialogs. Money uses the Indian format (₹1,25,000.00), and it works on phones (the sidebar becomes a ☰ menu). The charts have no hover pop-ups; values are written on the chart instead.

**Demo data** is created the first time you open the app: 20 furniture products in 5 categories (Living Room, Bedroom, Dining, Office, Decor), a few of them low or out of stock, and 25 bills over the last 7 days.

---

## Folder structure

```
godaam/
├── index.html             sends visitors to html/index.html (used by GitHub Pages)
├── Open Godaam.bat        double-click to open the app
├── README.md
├── assets/
│   ├── godaam-demo.mp4        demo video shown on the home page
│   └── godaam-demo-poster.jpg first frame shown before the video plays
├── html/                  one HTML file per page (no inline CSS or JS)
│   ├── index.html         home page (opens first)
│   ├── login.html  register.html  dashboard.html
│   ├── products.html  product-form.html  low-stock.html
│   ├── new-bill.html  invoice.html  sales.html
│   └── customers.html  profile.html
├── css/
│   ├── common.css         colours, sidebar, buttons, tables, forms, toasts (shared)
│   ├── landing.css        home page
│   ├── auth.css           login + register
│   ├── dashboard.css  products.css  billing.css
│   ├── invoice.css        invoice + print rules
│   └── sales.css  profile.css
└── js/
    ├── store.js           the "database" (localStorage), demo data, login, billing
    ├── common.js          shared helpers: sidebar, toasts, ₹ format, charts, CSV
    └── one file per page: landing.js, login.js, register.js, dashboard.js, products.js,
        product-form.js, low-stock.js, new-bill.js, invoice.js, sales.js,
        customers.js, profile.js
```

Every page loads `store.js` → `common.js` → its own script.

---

## How the data works (`js/store.js`)

Everything is saved in `localStorage` under the key `godaam_data`, as one object:

```js
{
  nextId: 48,
  users:    [ { id, shop_name, owner_name, email, phone, address, gstin, salt, passwordHash } ],
  products: [ { id, userId, name, sku, category, cost_price, selling_price, stock, unit,
                low_stock_threshold, gst_rate } ],
  bills:    [ { id, userId, invoice_no, customer_name, customer_phone, payment_method,
                items: [...], subtotal, gst_total, discount_amount, grand_total, created_at } ]
}
```

- **Each shop sees only its own data.** Every product and bill has a `userId`.
- **Passwords are hashed** with SHA-256 and a random salt, using the browser's `crypto.subtle`. They are never saved as plain text.
- **Bills keep a copy of each item**, so old invoices don't change if a product is edited or deleted.
- **Billing is all-or-nothing.** Stock is checked for every item first. Only then is it reduced and the bill saved.

### Store functions

| Function | What it does |
|---|---|
| `Store.register(form)` / `Store.login(email, password)` / `Store.logout()` | Accounts |
| `Store.currentUser()` | Who is logged in (`null` → go to login) |
| `Store.updateShop(form)` / `Store.changePassword(old, new)` | Shop Profile page |
| `Store.getProducts()` / `getProduct(id)` / `addProduct(form)` / `updateProduct(id, form)` / `deleteProduct(id)` | Products |
| `Store.restockProduct(id, qty)` / `Store.getLowStockProducts()` | Low stock |
| `Store.createBill(cart)` | Checks stock, reduces stock, saves the bill with the next INV number |
| `Store.getBills({ from, to, search, payment })` / `Store.getBill(id)` | Sales history and invoice |
| `Store.getCustomers()` | Customer list from bills |
| `Store.getDashboardSummary()` / `Store.getReport(from, to)` | Dashboard and reports |

### Bill maths

```
amount      = selling price × quantity      (per item, before tax)
GST         = amount × GST% ÷ 100           (added on top)
discount    = flat ₹  OR  % of (subtotal + GST)
grand total = subtotal + GST − discount
profit      = Σ (selling − cost) × quantity − discounts
```

---

## Notes

- **Reset the demo:** press F12 → Application → Local Storage → delete `godaam_data`, then reload.
- Data is saved per browser, so a different browser starts with fresh demo data.

**Tech:** HTML5, CSS3 (variables, Grid, Flexbox, media queries), vanilla JavaScript (ES6+), localStorage, Web Crypto API, Chart.js and Lucide icons (from CDN).

**Colours:** rust `#973817` (main buttons), dark slate `#2B2A35` (sidebar and selected items), warm off-white `#FDFBF6` background, beige `#EFEBE3` toggles, text `#262220` / `#74695E` – all set in the `:root` block of `css/common.css`.
