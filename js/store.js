/*
 * store.js – the app's "database" (no server needed)
 * -----------------------------------------------------------------------------
 * All data is saved in the browser's localStorage as one JSON object:
 *
 *   {
 *     nextId:   1,          // counter used to give every new record a unique id
 *     users:    [ ... ],    // shops (shop details are printed on invoices)
 *     products: [ ... ],    // each product has a userId -> belongs to one shop
 *     bills:    [ ... ]     // each bill has a userId and its own "items" array
 *   }
 *
 * The logged-in user's id is saved under a separate key (SESSION_KEY).
 *
 * Every page talks to the data ONLY through the functions in the "Store"
 * object at the bottom of this file, e.g. Store.getProducts().
 * Each shop only ever sees its own products and bills (filtered by userId).
 *
 * Sections:
 *   1. Reading / writing localStorage
 *   2. Helpers (rounding, dates, password hashing, validation)
 *   3. Bill calculation
 *   4. Demo seed data (created the first time the app is opened)
 *   5. The Store object (login, products, bills, dashboard, reports)
 */

const STORAGE_KEY = 'godaam_data';
const SESSION_KEY = 'godaam_session';

// ============================================================================
// 1. Reading / writing localStorage
// ============================================================================

// Read the whole database. Creates the demo data the very first time.
function readData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);

  const fresh = createSeedData();
  writeData(fresh);
  return fresh;
}

// Save the whole database back to localStorage.
function writeData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// Give out the next unique id (1, 2, 3 ...).
function nextId(data) {
  data.nextId += 1;
  return data.nextId - 1;
}

// ============================================================================
// 2. Helpers
// ============================================================================

// An error with an optional list of field errors, e.g. { email: 'Invalid email' }.
// Pages show error.message in a toast and error.fields under each input.
class StoreError extends Error {
  constructor(message, fields = {}) {
    super(message);
    this.fields = fields;
  }
}

// Round money to 2 decimal places (avoids values like 10.299999999).
function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// Round quantities to 3 decimal places (e.g. 2.5 metre).
function round3(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;
}

// A Date -> "YYYY-MM-DD HH:MM:SS" in local time. Text in this format sorts correctly.
function toDateTimeText(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

// Passwords are never saved as plain text. We save SHA-256(salt + ':' + password).
// crypto.subtle is built into every modern browser.
async function hashPassword(password, salt) {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hashBuffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A random salt, different for every user.
function randomSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/; // Indian 10-digit mobile number
const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const SKU_REGEX = /^[A-Z0-9_-]{2,30}$/;
const UNITS = ['pcs', 'set', 'pair', 'metre'];
const DECIMAL_UNITS = ['metre']; // can be sold in fractions, e.g. 2.5 metre of curtain fabric
const GST_RATES = [0, 5, 12, 18];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Card'];

// pcs / set / pair must be whole numbers; metre can have decimals.
function isValidQuantityForUnit(quantity, unit) {
  return DECIMAL_UNITS.includes(unit) || Number.isInteger(quantity);
}

// Turn a form value into a number. Empty values become NaN so they fail checks.
function toNumber(value) {
  return value === '' || value === null || value === undefined ? NaN : Number(value);
}

// Throw a StoreError if there are any field errors.
function throwIfErrors(fields) {
  const messages = Object.values(fields);
  if (messages.length) throw new StoreError(messages[0], fields);
}

// Check the product form and return clean values (throws if invalid).
function validateProduct(form) {
  const product = {
    name: String(form.name || '').trim(),
    sku: String(form.sku || '').trim().toUpperCase(),
    category: String(form.category || '').trim(),
    cost_price: toNumber(form.cost_price),
    selling_price: toNumber(form.selling_price),
    stock: toNumber(form.stock),
    unit: form.unit,
    low_stock_threshold: toNumber(form.low_stock_threshold),
    gst_rate: toNumber(form.gst_rate),
  };

  const fields = {};
  if (product.name.length < 2) fields.name = 'Product name must be at least 2 characters.';
  if (!SKU_REGEX.test(product.sku)) fields.sku = 'SKU must be 2–30 letters, numbers, - or _.';
  if (product.category.length < 2) fields.category = 'Please enter a category.';
  if (!(product.cost_price >= 0)) fields.cost_price = 'Cost price must be 0 or more.';
  if (!(product.selling_price > 0)) fields.selling_price = 'Selling price must be more than 0.';
  else if (product.selling_price < product.cost_price) fields.selling_price = 'Selling price cannot be less than cost price.';
  if (!UNITS.includes(product.unit)) fields.unit = 'Please choose a valid unit.';
  if (!(product.stock >= 0)) fields.stock = 'Stock must be 0 or more.';
  else if (!isValidQuantityForUnit(product.stock, product.unit)) fields.stock = `Stock in ${product.unit} must be a whole number.`;
  if (!(product.low_stock_threshold >= 0)) fields.low_stock_threshold = 'Threshold must be 0 or more.';
  if (!GST_RATES.includes(product.gst_rate)) fields.gst_rate = 'GST must be 0, 5, 12 or 18%.';
  throwIfErrors(fields);

  product.cost_price = round2(product.cost_price);
  product.selling_price = round2(product.selling_price);
  return product;
}

// Check the shop details form (used by Register and Shop Profile).
// Returns clean values or throws a StoreError with the field errors.
function validateShop(form) {
  const shop = {
    shop_name: String(form.shop_name || '').trim(),
    owner_name: String(form.owner_name || '').trim(),
    phone: String(form.phone || '').trim(),
    address: String(form.address || '').trim(),
    gstin: String(form.gstin || '').trim().toUpperCase(),
  };
  const fields = {};
  if (shop.shop_name.length < 2) fields.shop_name = 'Shop name must be at least 2 characters.';
  if (shop.owner_name.length < 2) fields.owner_name = 'Owner name must be at least 2 characters.';
  if (!PHONE_REGEX.test(shop.phone)) fields.phone = 'Enter a valid 10-digit mobile number.';
  if (shop.address.length < 5) fields.address = 'Please enter the full shop address.';
  if (shop.gstin && !GSTIN_REGEX.test(shop.gstin)) fields.gstin = 'GSTIN must be 15 characters, e.g. 03ABCDE1234F1Z5.';
  return { shop, fields };
}

// The user object without the password fields (safe to show on pages).
function publicUser(user) {
  const { passwordHash, salt, ...rest } = user;
  return rest;
}

// ============================================================================
// 3. Bill calculation (used by the seed data, the bill screen and Store.createBill)
// ============================================================================
/*
 * lines: [{ rate, quantity, gst_rate, ... }]
 *   amount     = rate x quantity                (price before tax)
 *   gst        = amount x gst_rate / 100        (GST is added on top)
 *   discount   = flat ₹ amount, or % of (subtotal + GST)
 *   grandTotal = subtotal + GST - discount
 */
function calculateBill(lines, discountType, discountValue) {
  let subtotal = 0;
  let gstTotal = 0;

  const items = lines.map((line) => {
    const amount = round2(line.rate * line.quantity);
    const gstAmount = round2((amount * line.gst_rate) / 100);
    subtotal += amount;
    gstTotal += gstAmount;
    return { ...line, amount, gst_amount: gstAmount };
  });

  subtotal = round2(subtotal);
  gstTotal = round2(gstTotal);
  const gross = round2(subtotal + gstTotal);

  let discountAmount = discountType === 'percent' ? round2((gross * discountValue) / 100) : round2(discountValue || 0);
  discountAmount = Math.min(Math.max(discountAmount, 0), gross); // never below 0 or above the total

  return { items, subtotal, gstTotal, discountAmount, grandTotal: round2(gross - discountAmount) };
}

// ============================================================================
// 4. Demo seed data
// ============================================================================

// Small predictable random generator, so the demo data looks the same every time.
function createRandom(seed) {
  return function random() {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function createSeedData() {
  const data = { nextId: 1, users: [], products: [], bills: [] };
  const now = new Date();
  const random = createRandom(42);
  const pick = (list) => list[Math.floor(random() * list.length)];

  // --- Demo shop (password "demo123", already hashed with its salt) ---------
  const userId = nextId(data);
  data.users.push({
    id: userId,
    shop_name: 'GFH Furniture',
    owner_name: 'Gurpreet Singh',
    email: 'demo@godaam.com',
    phone: '9876543210',
    address: 'Plot 21, Furniture Market, Leela Bhawan, Patiala, Punjab 147001',
    gstin: '03ABCDE1234F1Z5',
    salt: 'a1b2c3d4e5f60718',
    passwordHash: 'a6123710a66fe49baec2b0ddf5fc783e97d48e46dcb81fd859139a9e1350cc3e',
    created_at: toDateTimeText(now),
  });

  // --- 20 furniture products in 5 categories --------------------------------
  // [name, sku, category, cost, selling, stock, unit, alert level, GST %]
  // A few are at/below their alert level so the Low Stock page has data.
  const productList = [
    ['3-Seater Fabric Sofa', 'LR-SOFA-3S', 'Living Room', 18500, 24999, 6, 'pcs', 2, 18],
    ['L-Shaped Sectional Sofa', 'LR-SOFA-LS', 'Living Room', 32000, 42999, 3, 'pcs', 2, 18],
    ['Sheesham Wood Coffee Table', 'LR-CTBL-SH', 'Living Room', 6200, 8499, 9, 'pcs', 3, 18],
    ['TV Unit with Storage', 'LR-TVU-01', 'Living Room', 7800, 10999, 1, 'pcs', 2, 18],
    ['King Size Bed with Storage', 'BR-BED-KG', 'Bedroom', 28000, 37999, 4, 'pcs', 2, 18],
    ['Queen Size Bed (Engineered Wood)', 'BR-BED-QN', 'Bedroom', 14500, 19999, 7, 'pcs', 2, 18],
    ['Orthopedic Mattress 6x6 ft', 'BR-MAT-66', 'Bedroom', 9800, 13499, 0, 'pcs', 3, 18],
    ['3-Door Wardrobe', 'BR-WRD-3D', 'Bedroom', 16500, 22499, 5, 'pcs', 2, 18],
    ['Bedside Table', 'BR-BST-PR', 'Bedroom', 3800, 5299, 8, 'pair', 3, 18],
    ['6-Seater Dining Set', 'DN-SET-6S', 'Dining', 26000, 34999, 3, 'set', 2, 18],
    ['4-Seater Dining Set', 'DN-SET-4S', 'Dining', 15500, 20999, 5, 'set', 2, 18],
    ['Cushioned Dining Chair', 'DN-CHR-CU', 'Dining', 2100, 2999, 3, 'pcs', 8, 18],
    ['Ergonomic Office Chair', 'OF-CHR-ERG', 'Office', 5200, 7499, 14, 'pcs', 5, 18],
    ['Study Table with Drawer', 'OF-TBL-ST', 'Office', 4300, 5999, 10, 'pcs', 4, 18],
    ['5-Shelf Bookcase', 'OF-BKC-5S', 'Office', 3900, 5499, 2, 'pcs', 3, 18],
    ['Blackout Curtain Fabric', 'DC-CUR-BO', 'Decor', 280, 399, 120, 'metre', 30, 12],
    ['Round Wall Mirror 24 in', 'DC-MIR-24', 'Decor', 1500, 2199, 11, 'pcs', 4, 18],
    ['Wooden Floor Lamp', 'DC-LMP-FL', 'Decor', 2200, 3199, 7, 'pcs', 3, 18],
    ['Hand-tufted Area Rug 5x8 ft', 'DC-RUG-58', 'Decor', 4600, 6499, 6, 'pcs', 2, 12],
    ['Cushion Covers (Set of 5)', 'DC-CSH-S5', 'Decor', 450, 699, 40, 'set', 10, 12],
  ];

  productList.forEach(([name, sku, category, cost, selling, stock, unit, threshold, gst]) => {
    data.products.push({
      id: nextId(data), userId, name, sku, category, cost_price: cost, selling_price: selling,
      stock, unit, low_stock_threshold: threshold, gst_rate: gst, created_at: toDateTimeText(now),
    });
  });

  // --- 25 sample bills over the last 7 days ---------------------------------
  // These are "past" sales, so they do NOT reduce the stock set above.
  const customers = [
    ['Priya Verma', '9812345670'], ['Amit Kumar', '9988776655'], ['Sunita Devi', ''],
    ['Harpreet Singh', '9876501234'], ['Neha Gupta', '9123456780'], ['', ''], ['', ''], ['', ''],
  ];
  const payments = ['Cash', 'Cash', 'Cash', 'UPI', 'UPI', 'UPI', 'Card'];
  const billsPerDay = [3, 4, 3, 4, 3, 4, 4]; // index 0 = 6 days ago ... index 6 = today

  const sampleBills = [];
  billsPerDay.forEach((count, index) => {
    const daysAgo = 6 - index;
    for (let i = 0; i < count; i++) {
      let when;
      if (daysAgo === 0) {
        // Today: spread over the hours before "now" (at most 6 hours back)
        const minutesToday = now.getHours() * 60 + now.getMinutes();
        when = new Date(now.getTime() - Math.floor(random() * Math.min(minutesToday, 360)) * 60000);
      } else {
        when = new Date(now);
        when.setDate(now.getDate() - daysAgo);
        when.setHours(9 + Math.floor(random() * 12), Math.floor(random() * 60), Math.floor(random() * 60));
      }

      // 1 to 3 different products in each bill
      const itemCount = 1 + Math.floor(random() * 3);
      const chosen = new Map();
      while (chosen.size < itemCount) {
        const p = pick(data.products);
        const quantity = DECIMAL_UNITS.includes(p.unit) ? pick([4, 6.5, 8, 12]) : 1 + Math.floor(random() * 2);
        chosen.set(p.id, {
          product_id: p.id, product_name: p.name, sku: p.sku, category: p.category, unit: p.unit,
          quantity, rate: p.selling_price, cost_price: p.cost_price, gst_rate: p.gst_rate,
        });
      }

      const discount = random() < 0.3 ? pick([['percent', 5], ['percent', 10], ['amount', 500], ['amount', 1000]]) : ['amount', 0];
      sampleBills.push({ when, lines: [...chosen.values()], customer: pick(customers), payment: pick(payments), discount });
    }
  });

  // Oldest first, so invoice numbers go up with the date.
  sampleBills.sort((a, b) => a.when - b.when);
  sampleBills.forEach((sample, index) => {
    const totals = calculateBill(sample.lines, sample.discount[0], sample.discount[1]);
    data.bills.push({
      id: nextId(data),
      userId,
      bill_number: index + 1,
      invoice_no: 'INV-' + String(index + 1).padStart(4, '0'),
      customer_name: sample.customer[0],
      customer_phone: sample.customer[1],
      payment_method: sample.payment,
      items: totals.items,
      subtotal: totals.subtotal,
      gst_total: totals.gstTotal,
      discount_type: sample.discount[0],
      discount_value: sample.discount[1],
      discount_amount: totals.discountAmount,
      grand_total: totals.grandTotal,
      created_at: toDateTimeText(sample.when),
    });
  });

  return data;
}

// ============================================================================
// 5. The Store object – the only thing pages use
// ============================================================================

// Returns the logged-in user's id, or throws if nobody is logged in.
function requireUserId() {
  const userId = Number(localStorage.getItem(SESSION_KEY));
  if (!userId) throw new StoreError('Please log in to continue.');
  return userId;
}

// Only this shop's bills, optionally between two dates ("YYYY-MM-DD").
function billsInRange(data, userId, from, to) {
  return data.bills.filter((b) => {
    const day = b.created_at.slice(0, 10);
    return b.userId === userId && (!from || day >= from) && (!to || day <= to);
  });
}

const Store = {
  // ---------------------------------------------------------------- Auth ----

  // Create a new shop account and log it in.
  async register(form) {
    const { shop, fields } = validateShop(form);
    const user = { ...shop, email: String(form.email || '').trim().toLowerCase() };
    const password = String(form.password || '');
    if (!EMAIL_REGEX.test(user.email)) fields.email = 'Please enter a valid email address.';
    if (password.length < 6) fields.password = 'Password must be at least 6 characters.';
    throwIfErrors(fields);

    const data = readData();
    if (data.users.some((u) => u.email === user.email)) {
      throw new StoreError('An account with this email already exists.', { email: 'Email already registered.' });
    }

    user.id = nextId(data);
    user.salt = randomSalt();
    user.passwordHash = await hashPassword(password, user.salt);
    user.created_at = toDateTimeText(new Date());
    data.users.push(user);
    writeData(data);

    localStorage.setItem(SESSION_KEY, user.id); // log in straight away
    return publicUser(user);
  },

  // Check email + password. Saves the session on success.
  async login(email, password) {
    const data = readData();
    const user = data.users.find((u) => u.email === String(email).trim().toLowerCase());
    if (!user || (await hashPassword(password, user.salt)) !== user.passwordHash) {
      throw new StoreError('Incorrect email or password.');
    }
    localStorage.setItem(SESSION_KEY, user.id);
    return publicUser(user);
  },

  logout() {
    localStorage.removeItem(SESSION_KEY);
  },

  // Shop Profile page: change shop details (they are printed on invoices).
  updateShop(form) {
    const userId = requireUserId();
    const { shop, fields } = validateShop(form);
    throwIfErrors(fields);
    const data = readData();
    const user = data.users.find((u) => u.id === userId);
    Object.assign(user, shop);
    writeData(data);
    return publicUser(user);
  },

  // Shop Profile page: change password (the current one must be correct).
  async changePassword(currentPassword, newPassword) {
    const userId = requireUserId();
    const data = readData();
    const user = data.users.find((u) => u.id === userId);
    if ((await hashPassword(currentPassword, user.salt)) !== user.passwordHash) {
      throw new StoreError('Current password is wrong.', { current_password: 'Current password is wrong.' });
    }
    if (String(newPassword).length < 6) {
      throw new StoreError('New password must be at least 6 characters.', { new_password: 'At least 6 characters.' });
    }
    user.salt = randomSalt();
    user.passwordHash = await hashPassword(newPassword, user.salt);
    writeData(data);
  },

  // The logged-in user, or null if nobody is logged in.
  currentUser() {
    const userId = Number(localStorage.getItem(SESSION_KEY));
    const user = readData().users.find((u) => u.id === userId);
    return user ? publicUser(user) : null;
  },

  // ------------------------------------------------------------ Products ----

  // All products of this shop, sorted A–Z.
  getProducts() {
    const userId = requireUserId();
    return readData()
      .products.filter((p) => p.userId === userId)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  getProduct(id) {
    const userId = requireUserId();
    const product = readData().products.find((p) => p.id === Number(id) && p.userId === userId);
    if (!product) throw new StoreError('Product not found.');
    return product;
  },

  addProduct(form) {
    const userId = requireUserId();
    const product = validateProduct(form);
    const data = readData();

    if (data.products.some((p) => p.userId === userId && p.sku === product.sku)) {
      throw new StoreError('This SKU is already used by another product.', { sku: 'SKU already exists.' });
    }

    Object.assign(product, { id: nextId(data), userId, created_at: toDateTimeText(new Date()) });
    data.products.push(product);
    writeData(data);
    return product;
  },

  updateProduct(id, form) {
    const userId = requireUserId();
    const changes = validateProduct(form);
    const data = readData();
    const product = data.products.find((p) => p.id === Number(id) && p.userId === userId);
    if (!product) throw new StoreError('Product not found.');

    if (data.products.some((p) => p.userId === userId && p.sku === changes.sku && p.id !== product.id)) {
      throw new StoreError('This SKU is already used by another product.', { sku: 'SKU already exists.' });
    }

    Object.assign(product, changes);
    writeData(data);
    return product;
  },

  // Old bills keep their own copy of the item, so they are not affected.
  deleteProduct(id) {
    const userId = requireUserId();
    const data = readData();
    const before = data.products.length;
    data.products = data.products.filter((p) => !(p.id === Number(id) && p.userId === userId));
    if (data.products.length === before) throw new StoreError('Product not found.');
    writeData(data);
  },

  // Add quantity to a product's stock.
  restockProduct(id, quantity) {
    const userId = requireUserId();
    const data = readData();
    const product = data.products.find((p) => p.id === Number(id) && p.userId === userId);
    if (!product) throw new StoreError('Product not found.');

    quantity = toNumber(quantity);
    if (!(quantity > 0)) throw new StoreError('Restock quantity must be more than 0.');
    if (!isValidQuantityForUnit(quantity, product.unit)) {
      throw new StoreError(`Quantity in ${product.unit} must be a whole number.`);
    }

    product.stock = round3(product.stock + quantity);
    writeData(data);
    return product;
  },

  // Products with stock <= alert level. Out of stock first, then the lowest
  // stock compared to its alert level.
  getLowStockProducts() {
    const urgency = (p) => (p.stock <= 0 ? -1 : p.stock / (p.low_stock_threshold || 1));
    return this.getProducts()
      .filter((p) => p.stock <= p.low_stock_threshold)
      .sort((a, b) => urgency(a) - urgency(b));
  },

  // --------------------------------------------------------------- Bills ----

  /*
   * Save a bill and reduce stock.
   *   cart: { items: [{ product_id, quantity }], customer_name, customer_phone,
   *           payment_method, discount_type, discount_value }
   * Everything is checked FIRST. Only if all items have enough stock do we
   * change anything, then save once – so a bill is never half-saved.
   */
  createBill(cart) {
    const userId = requireUserId();
    const data = readData();

    if (!Array.isArray(cart.items) || cart.items.length === 0) {
      throw new StoreError('Add at least one product to the bill.');
    }
    if (!PAYMENT_METHODS.includes(cart.payment_method)) {
      throw new StoreError('Choose a payment method: Cash, UPI or Card.');
    }
    const customerName = String(cart.customer_name || '').trim();
    const customerPhone = String(cart.customer_phone || '').trim();
    if (customerPhone && !PHONE_REGEX.test(customerPhone)) {
      throw new StoreError('Customer phone must be a valid 10-digit mobile number.');
    }
    const discountType = cart.discount_type === 'percent' ? 'percent' : 'amount';
    const discountValue = cart.discount_value === '' || cart.discount_value == null ? 0 : toNumber(cart.discount_value);
    if (!(discountValue >= 0)) throw new StoreError('Discount cannot be negative.');
    if (discountType === 'percent' && discountValue > 100) throw new StoreError('Discount cannot be more than 100%.');

    // Step 1: check every item (product exists + enough stock). Prices come
    // from the saved product, not from the page.
    const lines = cart.items.map((item) => {
      const product = data.products.find((p) => p.id === Number(item.product_id) && p.userId === userId);
      const quantity = round3(toNumber(item.quantity));
      if (!product) throw new StoreError('One of the products no longer exists. Please refresh.');
      if (!(quantity > 0)) throw new StoreError(`Enter a quantity for ${product.name}.`);
      if (!isValidQuantityForUnit(quantity, product.unit)) {
        throw new StoreError(`Quantity of ${product.name} must be a whole number.`);
      }
      if (quantity > product.stock) {
        throw new StoreError(`Not enough stock for ${product.name}. Only ${product.stock} ${product.unit} left.`);
      }
      return {
        product_id: product.id, product_name: product.name, sku: product.sku, category: product.category,
        unit: product.unit, quantity, rate: product.selling_price, cost_price: product.cost_price,
        gst_rate: product.gst_rate,
      };
    });

    // Step 2: all good -> reduce stock
    lines.forEach((line) => {
      const product = data.products.find((p) => p.id === line.product_id);
      product.stock = round3(product.stock - line.quantity);
    });

    // Step 3: create the bill with the next invoice number for this shop
    const totals = calculateBill(lines, discountType, discountValue);
    const billNumber = Math.max(0, ...data.bills.filter((b) => b.userId === userId).map((b) => b.bill_number)) + 1;
    const bill = {
      id: nextId(data),
      userId,
      bill_number: billNumber,
      invoice_no: 'INV-' + String(billNumber).padStart(4, '0'),
      customer_name: customerName,
      customer_phone: customerPhone,
      payment_method: cart.payment_method,
      items: totals.items,
      subtotal: totals.subtotal,
      gst_total: totals.gstTotal,
      discount_type: discountType,
      discount_value: discountValue,
      discount_amount: totals.discountAmount,
      grand_total: totals.grandTotal,
      created_at: toDateTimeText(new Date()),
    };
    data.bills.push(bill);

    writeData(data); // Step 4: save stock + bill together in one write
    return bill;
  },

  // Bill history, newest first. filters: { from, to, search, payment }
  getBills(filters = {}) {
    const userId = requireUserId();
    const search = String(filters.search || '').trim().toLowerCase();

    return billsInRange(readData(), userId, filters.from, filters.to)
      .filter((b) => !filters.payment || b.payment_method === filters.payment)
      .filter((b) =>
        !search ||
        b.invoice_no.toLowerCase().includes(search) ||
        b.customer_name.toLowerCase().includes(search) ||
        b.customer_phone.includes(search)
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
  },

  // One bill plus the shop's details (for the invoice header).
  getBill(id) {
    const userId = requireUserId();
    const data = readData();
    const bill = data.bills.find((b) => b.id === Number(id) && b.userId === userId);
    if (!bill) throw new StoreError('Bill not found.');
    const shop = data.users.find((u) => u.id === userId);
    return { bill, shop: publicUser(shop) };
  },

  // Customers list, made from the bills (bills without a name are skipped).
  // Same phone number (or same name if no phone) = same customer.
  getCustomers() {
    const customers = {};
    this.getBills().forEach((bill) => {
      if (!bill.customer_name) return;
      const key = bill.customer_phone || bill.customer_name.toLowerCase();
      if (!customers[key]) {
        customers[key] = { name: bill.customer_name, phone: bill.customer_phone, bills: 0, total: 0, last_visit: bill.created_at };
      }
      customers[key].bills += 1;
      customers[key].total = round2(customers[key].total + bill.grand_total);
      // getBills() is newest first, so the first bill we see is the last visit
    });
    return Object.values(customers).sort((a, b) => b.total - a.total);
  },

  // ----------------------------------------------------- Dashboard data ----
  getDashboardSummary() {
    const userId = requireUserId();
    const data = readData();
    const products = data.products.filter((p) => p.userId === userId);
    const bills = data.bills.filter((b) => b.userId === userId);
    const today = toDateTimeText(new Date()).slice(0, 10);

    const todayBills = bills.filter((b) => b.created_at.startsWith(today));

    // Sales for each of the last 7 days (days with no sales show 0)
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const day = toDateTimeText(d).slice(0, 10);
      const total = bills.filter((b) => b.created_at.startsWith(day)).reduce((sum, b) => sum + b.grand_total, 0);
      last7Days.push({ date: day, total: round2(total) });
    }

    // Top 5 products by sales value (amount + GST), all time
    const byProduct = {};
    bills.forEach((b) =>
      b.items.forEach((item) => {
        if (!byProduct[item.sku]) {
          byProduct[item.sku] = { name: item.product_name, unit: item.unit, total: 0, quantity: 0 };
        }
        byProduct[item.sku].total += item.amount + item.gst_amount;
        byProduct[item.sku].quantity += item.quantity;
      })
    );
    const topProducts = Object.values(byProduct)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
      .map((p) => ({ ...p, total: round2(p.total), quantity: round3(p.quantity) }));

    return {
      todaySales: round2(todayBills.reduce((sum, b) => sum + b.grand_total, 0)),
      todayBills: todayBills.length,
      totalProducts: products.length,
      lowStockCount: products.filter((p) => p.stock <= p.low_stock_threshold).length,
      outOfStockCount: products.filter((p) => p.stock <= 0).length,
      last7Days,
      topProducts,
      recentBills: [...bills].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id).slice(0, 5),
    };
  },

  // ------------------------------------------------------- Sales report ----
  // Summary + chart data between two dates ("YYYY-MM-DD", both optional).
  getReport(from, to) {
    const userId = requireUserId();
    const bills = billsInRange(readData(), userId, from, to);

    const revenue = bills.reduce((sum, b) => sum + b.grand_total, 0);
    const discounts = bills.reduce((sum, b) => sum + b.discount_amount, 0);

    // Profit = (selling price - cost price) x quantity, minus discounts given
    let margin = 0;
    const byCategory = {};
    bills.forEach((b) =>
      b.items.forEach((item) => {
        margin += (item.rate - item.cost_price) * item.quantity;
        byCategory[item.category] = (byCategory[item.category] || 0) + item.amount + item.gst_amount;
      })
    );

    return {
      summary: {
        revenue: round2(revenue),
        bills: bills.length,
        average: bills.length ? round2(revenue / bills.length) : 0,
        profit: round2(margin - discounts),
      },
      // Always all 3 methods in the same order, so chart colours never change
      byPayment: PAYMENT_METHODS.map((method) => {
        const matching = bills.filter((b) => b.payment_method === method);
        return { method, bills: matching.length, total: round2(matching.reduce((sum, b) => sum + b.grand_total, 0)) };
      }),
      byCategory: Object.entries(byCategory)
        .map(([category, total]) => ({ category, total: round2(total) }))
        .sort((a, b) => b.total - a.total),
    };
  },
};
