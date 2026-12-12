/**
 * Supermarket Management System - LocalStorage & Data Layer
 * 520+ Authentic Pakistani Supermarket Products (50+ Items Per Category)
 * High-definition Packaging Photography, Local Brands, Barcodes & PKR Pricing
 */

window.SMS = window.SMS || {};

(function () {
  const PREFIX = 'SMS_';
  // Bump version key to load offline real photographic 565-item catalog
  const DATA_VERSION_KEY = 'SMS_PAK_565_OFFLINE_REAL_PHOTOS_V12';

  const DEFAULT_PRODUCT_IMAGE = '/assets/products/default-product.webp';
  const ASSET_BASE_CANDIDATES = ['/assets/', './public/assets/', '../public/assets/'];

  let assetBase = (() => {
    try {
      const p = String((window.location && window.location.pathname) || '');
      if (p.includes('/supermarket-management-system/')) {
        return '../public/assets/';
      }
      if (window.location && window.location.protocol === 'file:') {
        return './public/assets/';
      }
    } catch {
      // ignore
    }
    return '/assets/';
  })();

  let assetBaseDetectionPromise = null;

  function isExternalOrDataUrl(src) {
    if (!src || typeof src !== 'string') return false;
    const trimmed = src.trim();
    return (
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('data:image/') ||
      trimmed.startsWith('blob:')
    );
  }

  function extractAssetSubpath(src) {
    if (!src || typeof src !== 'string') return null;
    const trimmed = src.trim();
    if (isExternalOrDataUrl(trimmed)) return null;
    const match = trimmed.match(/^(?:\.\.\/|\.\/|\/)?(?:public\/)?assets\/(.+)$/i);
    if (match && match[1]) {
      return match[1].replace(/^\/+/, '');
    }
    return null;
  }

  function resolveAssetUrl(src) {
    const defaultUrl = assetBase + 'products/default-product.webp';
    if (!src || typeof src !== 'string') return defaultUrl;
    const trimmed = src.trim();
    if (!trimmed) return defaultUrl;
    if (isExternalOrDataUrl(trimmed)) return trimmed;
    const subpath = extractAssetSubpath(trimmed);
    if (subpath) {
      return assetBase + subpath;
    }
    if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
      return trimmed;
    }
    return defaultUrl;
  }

  async function probeAssetCandidate(baseUrl) {
    const testUrl = baseUrl + 'products/default-product.webp';
    try {
      const res = await fetch(testUrl, { method: 'HEAD', cache: 'no-store' });
      if (res.ok) {
        const ct = String(res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('text/html')) return true;
      }
      if (res.status === 405) {
        const getRes = await fetch(testUrl, { method: 'GET', cache: 'no-store' });
        if (getRes.ok) {
          const ct = String(getRes.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('text/html')) return true;
        }
      }
    } catch {
      // ignore probe errors
    }
    return false;
  }

  const COLLECTIONS = {
    PRODUCTS: 'products',
    CATEGORIES: 'categories',
    SUPPLIERS: 'suppliers',
    PURCHASES: 'purchases',
    PURCHASE_ITEMS: 'purchaseItems',
    CUSTOMERS: 'customers',
    EMPLOYEES: 'employees',
    SALES: 'sales',
    SALE_ITEMS: 'saleItems',
    INVOICES: 'invoices',
    DISCOUNTS: 'discounts',
    MOVEMENTS: 'inventoryMovements',
    SETTINGS: 'settings',
    AUTH_ADMIN: 'authAdmin'
  };

  // 10 Core Supermarket Departments with Real Local Photographic Thumbnails
  const DEFAULT_CATEGORIES = [
    { id: 'CAT-01', name: 'Grocery & Staples', description: 'Atta, Basmati Rice, Daal, Sugar, Salt, Cooking Oil, Ghee, Pasta & Masalas', icon: '🌾', image: '/assets/categories/grocery.webp' },
    { id: 'CAT-02', name: 'Beverages & Drinks', description: 'Soft Drinks, Mineral Water, Fruit Juices, Energy Drinks, Tea & Iced Tea', icon: '🥤', image: '/assets/categories/beverages.webp' },
    { id: 'CAT-03', name: 'Snacks, Chips & Biscuits', description: 'Potato Chips, Kurkure, Pringles, Oreo, Tea Biscuits, Wafers, Nimko & Popcorn', icon: '🍪', image: '/assets/categories/snacks.webp' },
    { id: 'CAT-04', name: 'Dairy & Bakery', description: 'UHT Milk, Yogurt, Butter, Cheese, Cream, Bread, Burger Buns, Rusks & Cakes', icon: '🥛', image: '/assets/categories/dairy.webp' },
    { id: 'CAT-05', name: 'Personal Care & Beauty', description: 'Beauty & Antiseptic Soaps, Shampoos, Face Wash, Toothpaste, Lotions & Deodorants', icon: '🧴', image: '/assets/categories/personal-care.webp' },
    { id: 'CAT-06', name: 'Household Cleaning & Supplies', description: 'Detergents, Dishwash, Toilet & Floor Cleaners, Tissue Paper, Sponges & Trash Bags', icon: '🧼', image: '/assets/categories/household.webp' },
    { id: 'CAT-07', name: 'Frozen & Ready-to-Cook Foods', description: 'Chicken Nuggets, Fries, Parathas, Kebabs, Frozen Pizza, Vegetables & Ice Cream', icon: '❄️', image: '/assets/categories/frozen-food.webp' },
    { id: 'CAT-08', name: 'Confectionery & Chocolates', description: 'Dairy Milk, KitKat, Snickers, Galaxy, Toblerone, Kinder, Candy, Gum & Toffees', icon: '🍫', image: '/assets/categories/chocolates.webp' },
    { id: 'CAT-09', name: 'Baby Care & Kids Products', description: 'Pampers, Huggies, Baby Wipes, Lotions, Shampoos, Baby Food & Feeding Bottles', icon: '🍼', image: '/assets/categories/baby-care.webp' },
    { id: 'CAT-10', name: 'Kitchen, Home & Daily Essentials', description: 'Disposable Cups & Plates, Foil, Cling Film, Batteries, LED Bulbs & Stationery', icon: '🏠', image: '/assets/categories/kitchen-home.webp' }
  ];

  // Authentic Pakistani Suppliers
  const DEFAULT_SUPPLIERS = [
    { id: 'SUP-01', name: 'Engro Foods Pakistan', companyName: 'Engro Corp FMCG Distribution', phone: '+92 (21) 3529-6000', email: 'orders@engrofoods.com.pk', address: 'The Harbour Front, Clifton, Karachi', registrationDate: '2025-01-10' },
    { id: 'SUP-02', name: 'Dalda Foods (Pvt) Ltd', companyName: 'Dalda Oil & Banaspati Division', phone: '+92 (21) 3257-8910', email: 'sales@dalda.com.pk', address: 'F-23, SITE Industrial Area, Karachi', registrationDate: '2025-01-20' },
    { id: 'SUP-03', name: 'Shan Foods (Pvt) Ltd', companyName: 'Shan Recipe Mixes & Spices Ltd', phone: '+92 (21) 111-742-611', email: 'distributors@shanfoods.com', address: '29, Sector 23, Korangi Industrial Area, Karachi', registrationDate: '2025-02-05' },
    { id: 'SUP-04', name: 'National Foods Limited', companyName: 'National Foods Sales Network', phone: '+92 (42) 3588-4321', email: 'supply@nfoods.com', address: '12-Km Ferozepur Road, Lahore', registrationDate: '2025-02-18' },
    { id: 'SUP-05', name: 'Tapal Tea (Pvt) Ltd', companyName: 'Tapal Tea Distribution Network', phone: '+92 (21) 3506-3851', email: 'logistics@tapaltea.com', address: 'Plot 40, Sector 19, Korangi, Karachi', registrationDate: '2025-03-01' },
    { id: 'SUP-06', name: 'Unilever Pakistan Limited', companyName: 'Unilever Home & Personal Care', phone: '+92 (21) 3568-1001', email: 'orderdesk@unilever.pk', address: 'Avari Plaza, Fatima Jinnah Road, Karachi', registrationDate: '2025-03-15' },
    { id: 'SUP-07', name: 'Dawn Bread Industries', companyName: 'Golden Harvest Bakery (Pvt) Ltd', phone: '+92 (42) 111-111-999', email: 'sales@dawnbread.com', address: '32-Km Multan Road, Lahore', registrationDate: '2025-04-01' }
  ];

  // Pakistani Registered Customers
  const DEFAULT_CUSTOMERS = [
    { id: 'CUST-000', fullName: 'Walk-in Customer (عام گاہک)', phone: '0300-0000000', email: 'walkin@store.local', address: 'Counter Cash Sale', registrationDate: '2025-01-01', totalSpent: 0 },
    { id: 'CUST-101', fullName: 'Muhammad Ali', phone: '+92 300 8472910', email: 'm.ali@gmail.com', address: 'House 45, Street 8, Gulberg III, Lahore', registrationDate: '2025-02-14', totalSpent: 18450.00 },
    { id: 'CUST-102', fullName: 'Fatima Zahra', phone: '+92 321 4455667', email: 'fatima.zahra@hotmail.com', address: 'Bungalow 12-B, Khayaban-e-Shamsheer, DHA Phase 5, Karachi', registrationDate: '2025-03-02', totalSpent: 34200.00 },
    { id: 'CUST-103', fullName: 'Usman Tariq', phone: '+92 333 5511223', email: 'usman.tariq@yahoo.com', address: 'Apartment 4, Sector F-10/2, Islamabad', registrationDate: '2025-04-18', totalSpent: 12600.00 },
    { id: 'CUST-104', fullName: 'Ayesha Khan', phone: '+92 312 9988776', email: 'ayesha.k@outlook.com', address: 'House 78, Commercial Area, Saddar, Rawalpindi', registrationDate: '2025-05-22', totalSpent: 26800.00 },
    { id: 'CUST-105', fullName: 'Bilal Ahmed', phone: '+92 345 7766554', email: 'bilal.ahmed@gmail.com', address: 'Al-Mustafa Colony, Bosan Road, Multan', registrationDate: '2025-06-11', totalSpent: 15400.00 }
  ];

  // Pakistani Supermarket Staff (Separate from Administrator Account Sarmad Ali; ACL-governed)
  const DEFAULT_EMPLOYEES = [
    {
      id: 'EMP-01',
      fullName: 'Bilal Mustafa',
      role: 'Head Cashier',
      username: 'bilal.mustafa',
      hasLogin: false,
      passwordSalt: '',
      passwordHash: '',
      acl: ['dashboard:view', 'pos:access', 'products:view', 'barcode:access', 'customers:manage', 'discounts:manage', 'invoices:view'],
      phone: '+92 301 2345671',
      email: 'bilal@almadinamart.pk',
      status: 'Active',
      joinDate: '2024-06-01'
    },
    {
      id: 'EMP-02',
      fullName: 'M Usman',
      role: 'Store Manager',
      username: 'm.usman',
      hasLogin: false,
      passwordSalt: '',
      passwordHash: '',
      acl: ['dashboard:view', 'pos:access', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage', 'customers:manage', 'discounts:manage', 'invoices:view', 'invoices:delete', 'reports:view'],
      phone: '+92 302 3456782',
      email: 'usman@almadinamart.pk',
      status: 'Active',
      joinDate: '2024-07-15'
    },
    {
      id: 'EMP-03',
      fullName: 'Sohail Faiz',
      role: 'Cashier',
      username: 'sohail.faiz',
      hasLogin: false,
      passwordSalt: '',
      passwordHash: '',
      acl: ['pos:access', 'products:view', 'customers:manage', 'invoices:view'],
      phone: '+92 303 4567893',
      email: 'sohail@almadinamart.pk',
      status: 'Active',
      joinDate: '2025-01-10'
    },
    {
      id: 'EMP-04',
      fullName: 'Shahzaib',
      role: 'Inventory Manager',
      username: 'shahzaib',
      hasLogin: false,
      passwordSalt: '',
      passwordHash: '',
      acl: ['dashboard:view', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage'],
      phone: '+92 304 5678904',
      email: 'shahzaib@almadinamart.pk',
      status: 'Active',
      joinDate: '2024-11-20'
    }
  ];

  // Pakistani Promos
  const DEFAULT_DISCOUNTS = [
    { id: 'DSC-01', code: 'JUMMAH10', name: 'Juma Bachat Bazaar (جمعہ بچت بازار)', type: 'percentage', value: 10, targetType: 'category', targetValue: 'Grocery & Staples', startDate: '2026-10-01', endDate: '2026-12-31', isActive: true },
    { id: 'DSC-02', code: 'RAMZAN20', name: 'Ramadan Kareem Mega Deal', type: 'percentage', value: 20, targetType: 'category', targetValue: 'Beverages & Drinks', startDate: '2026-10-15', endDate: '2026-12-31', isActive: true },
    { id: 'DSC-03', code: 'AZADI150', name: 'Azadi Fixed Discount (Rs. 150 Off)', type: 'fixed', value: 150.00, targetType: 'all', targetValue: '', startDate: '2026-10-01', endDate: '2026-12-31', isActive: true }
  ];

  // Store Configuration
  const DEFAULT_SETTINGS = {
    storeName: 'Al-Madina Supermarket & Cash & Carry',
    storeLogo: '🛒',
    storeAddress: 'Main Boulevard, Gulberg III, Near Hussain Chowk, Lahore, Pakistan',
    phone: '+92 (42) 3587-0099 / UAN: 042-111-222-333',
    email: 'info@almadinasupermarket.com.pk',
    currency: 'Rs. ',
    taxPercentage: 10.0,
    lowStockThreshold: 15,
    ntnNumber: '4210982-5',
    strnNumber: '32-77-8761-234-56',
    posRegNumber: 'FBR-POS-0941',
    receiptFooter: 'شکریہ! تشریف لانے کا شکریہ (Thank you for shopping with us! Goods can be exchanged within 7 days with original receipt.)'
  };

  /**
   * Loads 565 authentic offline Pakistani supermarket products with local WebP photography
   * sourced from window.SMS_PAKISTANI_500_PRODUCTS.
   */
  function build500PakistaniProducts() {
    const rawCatalog = (window.SMS_PAKISTANI_500_PRODUCTS && window.SMS_PAKISTANI_500_PRODUCTS.length > 0)
      ? window.SMS_PAKISTANI_500_PRODUCTS
      : [];

    return rawCatalog.map((item, idx) => {
      const counter = 1001 + idx;
      const id = item.id || `PRD-${counter}`;
      const img = item.image || DEFAULT_PRODUCT_IMAGE;
      const qty = Number(item.quantity ?? 40);
      const minStock = Number(item.minStockLevel ?? 15);
      return {
        id,
        name: String(item.name || ''),
        brand: String(item.brand || ''),
        category: String(item.category || 'Grocery & Staples'),
        subcategory: String(item.subcategory || ''),
        description: String(item.description || ''),
        purchasePrice: Number(item.purchasePrice) || 0,
        sellingPrice: Number(item.sellingPrice) || 0,
        quantity: qty,
        unit: String(item.unit || 'Unit'),
        barcode: String(item.barcode || `896400${String(counter).padStart(6, '0')}`),
        image: img,
        defaultImage: item.defaultImage || img,
        minStockLevel: minStock,
        expiryDate: item.expiryDate || '2028-06-30',
        availabilityStatus: item.availabilityStatus || (qty <= 0 ? 'Out of Stock' : qty <= minStock ? 'Low Stock' : 'In Stock')
      };
    });
  }

  function migrateCatalogIfLegacy(existingProducts, existingCategories) {
    const freshCatalog = build500PakistaniProducts();
    const freshById = new Map(freshCatalog.map(p => [p.id, p]));

    let productsChanged = false;
    let nextProducts = Array.isArray(existingProducts) ? existingProducts : null;

    if (!nextProducts || nextProducts.length === 0) {
      nextProducts = freshCatalog;
      productsChanged = true;
    } else {
      const hasLegacyOrMissing =
        nextProducts.length < freshCatalog.length ||
        nextProducts.some(p =>
          !p.image ||
          String(p.image).includes('unsplash.com') ||
          !p.defaultImage ||
          !p.unit
        );

      if (hasLegacyOrMissing) {
        const merged = [];
        const seenIds = new Set();

        // Preserve any custom/user-modified products first, upgrading stock SKUs seamlessly
        nextProducts.forEach(oldP => {
          if (!oldP || !oldP.id) return;
          seenIds.add(oldP.id);
          const fresh = freshById.get(oldP.id);
          const hasCustomUpload = typeof oldP.image === 'string' && (
            oldP.image.startsWith('/assets/products/uploads/') ||
            oldP.image.startsWith('data:image/')
          );

          if (fresh) {
            merged.push({
              ...fresh,
              quantity: typeof oldP.quantity === 'number' ? oldP.quantity : fresh.quantity,
              purchasePrice: typeof oldP.purchasePrice === 'number' ? oldP.purchasePrice : fresh.purchasePrice,
              sellingPrice: typeof oldP.sellingPrice === 'number' ? oldP.sellingPrice : fresh.sellingPrice,
              image: hasCustomUpload ? oldP.image : fresh.image,
              defaultImage: fresh.defaultImage
            });
          } else {
            merged.push({
              ...oldP,
              image: (!oldP.image || String(oldP.image).includes('unsplash.com')) ? DEFAULT_PRODUCT_IMAGE : oldP.image,
              defaultImage: oldP.defaultImage && !String(oldP.defaultImage).includes('unsplash.com') ? oldP.defaultImage : DEFAULT_PRODUCT_IMAGE,
              unit: oldP.unit || 'Unit'
            });
          }
        });

        // Add any newly introduced catalog SKUs
        freshCatalog.forEach(fresh => {
          if (!seenIds.has(fresh.id)) {
            merged.push(fresh);
          }
        });

        nextProducts = merged;
        productsChanged = true;
      }
    }

    let categoriesChanged = false;
    let nextCategories = Array.isArray(existingCategories) ? existingCategories : null;
    const defaultCatById = new Map(DEFAULT_CATEGORIES.map(c => [c.id, c]));
    const needsCatUpgrade =
      !nextCategories ||
      nextCategories.length === 0 ||
      nextCategories.some(c => !c.image) ||
      nextCategories.some(c => c.id === 'CAT-02' && c.name === 'Dairy & Chilled');

    if (needsCatUpgrade) {
      if (!nextCategories || nextCategories.length === 0 || nextCategories.some(c => c.id === 'CAT-02' && c.name === 'Dairy & Chilled')) {
        nextCategories = DEFAULT_CATEGORIES.map(c => ({ ...c }));
      } else {
        nextCategories = nextCategories.map(c => {
          const def = defaultCatById.get(c.id);
          return {
            ...c,
            image: c.image || (def ? def.image : '/assets/categories/grocery.webp')
          };
        });
      }
      categoriesChanged = true;
    }

    return { nextProducts, productsChanged, nextCategories, categoriesChanged };
  }

  // Initial Sample Sales & POs
  const DEFAULT_SALES = [
    {
      id: 'SALE-1001',
      invoiceNumber: 'INV-2026-8901',
      date: '2026-10-28 14:22:10',
      cashierName: 'Bilal Mustafa',
      customerId: 'CUST-101',
      customerName: 'Muhammad Ali',
      itemsCount: 3,
      subtotal: 5120.00,
      discountTotal: 0,
      taxTotal: 512.00,
      grandTotal: 5632.00,
      paymentMethod: 'Cash',
      amountReceived: 6000.00,
      changeReturned: 368.00
    },
    {
      id: 'SALE-1002',
      invoiceNumber: 'INV-2026-8902',
      date: '2026-10-29 18:45:30',
      cashierName: 'Sohail Faiz',
      customerId: 'CUST-102',
      customerName: 'Fatima Zahra',
      itemsCount: 4,
      subtotal: 3950.00,
      discountTotal: 150.00,
      taxTotal: 380.00,
      grandTotal: 4180.00,
      paymentMethod: 'JazzCash',
      amountReceived: 4180.00,
      changeReturned: 0.00
    }
  ];

  const DEFAULT_SALE_ITEMS = [
    { saleId: 'SALE-1001', productId: 'PRD-1001', productName: 'Guard Supreme Extra Long Basmati Rice 5kg', unitPrice: 2550.00, quantity: 1, total: 2550.00 },
    { saleId: 'SALE-1001', productId: 'PRD-1004', productName: 'Dalda Fortified Cooking Oil 5L Tin', unitPrice: 2850.00, quantity: 1, total: 2850.00 },
    { saleId: 'SALE-1001', productId: 'PRD-1011', productName: 'Bake Parlor Super Fine Maida 1kg', unitPrice: 175.00, quantity: 1, total: 175.00 },
    { saleId: 'SALE-1002', productId: 'PRD-1174', productName: "Olper's Full Cream Fresh Milk 1 Litre", unitPrice: 330.00, quantity: 6, total: 1980.00 },
    { saleId: 'SALE-1002', productId: 'PRD-1052', productName: 'Shan Bombay Biryani Recipe Masala 50g', unitPrice: 140.00, quantity: 4, total: 560.00 },
    { saleId: 'SALE-1002', productId: 'PRD-1115', productName: 'Tapal Danedar Black Tea Family 900g', unitPrice: 1790.00, quantity: 1, total: 1790.00 }
  ];

  const DEFAULT_PURCHASES = [
    {
      id: 'PUR-101',
      poNumber: 'PO-ENG-2026-081',
      supplierId: 'SUP-01',
      supplierName: 'Engro Foods Pakistan',
      date: '2026-10-20 10:00:00',
      totalCost: 142500.00,
      status: 'Received',
      notes: 'Weekly fresh dairy restock'
    },
    {
      id: 'PUR-102',
      poNumber: 'PO-DAL-2026-092',
      supplierId: 'SUP-02',
      supplierName: 'Dalda Foods (Pvt) Ltd',
      date: '2026-10-25 08:30:00',
      totalCost: 248000.00,
      status: 'Received',
      notes: 'Edible cooking oil shipment'
    }
  ];

  const DEFAULT_PURCHASE_ITEMS = [
    { purchaseId: 'PUR-101', productId: 'PRD-1174', productName: "Olper's Full Cream Fresh Milk 1 Litre", purchasePrice: 285.00, quantity: 500, total: 142500.00 },
    { purchaseId: 'PUR-102', productId: 'PRD-1004', productName: 'Dalda Fortified Cooking Oil 5L Tin', purchasePrice: 2480.00, quantity: 100, total: 248000.00 }
  ];

  const DEFAULT_MOVEMENTS = [
    { id: 'MOV-1', productId: 'PRD-1174', type: 'IN', quantity: 500, reason: 'Purchase PO-ENG-2026-081 from Engro Foods', refId: 'PUR-101', date: '2026-10-20 10:05:00' },
    { id: 'MOV-2', productId: 'PRD-1004', type: 'IN', quantity: 100, reason: 'Purchase PO-DAL-2026-092 from Dalda Foods', refId: 'PUR-102', date: '2026-10-25 08:35:00' },
    { id: 'MOV-3', productId: 'PRD-1001', type: 'OUT', quantity: 1, reason: 'POS Sale INV-2026-8901', refId: 'SALE-1001', date: '2026-10-28 14:22:10' }
  ];

  // Storage helper with in-memory caching + remote write-through synchronization
  let authToken = null;
  let suppressRemoteSync = false;
  const pendingWrites = new Set();

  async function getRemoteHeaders(includeJson = false) {
    const headers = {};
    if (includeJson) {
      headers['Content-Type'] = 'application/json';
    }
    if (authToken) {
      headers['X-Mart-Session'] = authToken;
    }
    return headers;
  }

  function isServerSessionToken(token) {
    return Boolean(token && token !== 'LOCAL_SESSION');
  }

  function queueRemoteCollectionSync(key, val) {
    if (suppressRemoteSync || !isServerSessionToken(authToken) || key === COLLECTIONS.AUTH_ADMIN) return;
    const reqPromise = (async () => {
      try {
        const headers = await getRemoteHeaders(true);
        const res = await fetch(`/api/db/collection/${encodeURIComponent(key)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ data: val })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          console.warn('Sync notice for', key, errData.message || res.status);
        }
      } catch (err) {
        console.warn('Sync error for', key, err);
      } finally {
        pendingWrites.delete(reqPromise);
      }
    })();

    pendingWrites.add(reqPromise);
  }

  function migrateShahzaibInList(employeesList) {
    if (!Array.isArray(employeesList)) return employeesList;
    let changed = false;
    const next = employeesList.map(emp => {
      if (emp && emp.id === 'EMP-04' && String(emp.fullName || '').trim().toLowerCase() === 'm rizwan') {
        changed = true;
        return {
          ...emp,
          fullName: 'Shahzaib',
          username: String(emp.username || '').toLowerCase() === 'm.rizwan' ? 'shahzaib' : emp.username,
          email: String(emp.email || '').toLowerCase() === 'rizwan@almadinamart.pk' ? 'shahzaib@almadinamart.pk' : emp.email
        };
      }
      return emp;
    });
    return { next, changed };
  }

  const Storage = {
    collections: COLLECTIONS,
    defaultProductImage: DEFAULT_PRODUCT_IMAGE,
    _cache: {},

    getAssetBase() {
      return assetBase;
    },

    getDefaultProductImage() {
      return resolveAssetUrl(DEFAULT_PRODUCT_IMAGE);
    },

    resolveAssetUrl,

    detectAssetBase() {
      if (assetBaseDetectionPromise) return assetBaseDetectionPromise;
      assetBaseDetectionPromise = (async () => {
        try {
          if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
            const p = String(window.location.pathname || '');
            assetBase = p.includes('/supermarket-management-system/') ? '../public/assets/' : './public/assets/';
            Storage.defaultProductImage = assetBase + 'products/default-product.webp';
            return assetBase;
          }

          const p = String((window.location && window.location.pathname) || '');
          const ordered = p.includes('/supermarket-management-system/')
            ? ['../public/assets/', './public/assets/', '/assets/']
            : ['/assets/', './public/assets/', '../public/assets/'];

          for (const candidate of ordered) {
            const ok = await probeAssetCandidate(candidate);
            if (ok) {
              assetBase = candidate;
              Storage.defaultProductImage = assetBase + 'products/default-product.webp';
              return assetBase;
            }
          }
        } catch {
          // fallback to initial guess
        }
        return assetBase;
      })();
      return assetBaseDetectionPromise;
    },

    handleImageFallback(imgEl, hideOnFailure = false) {
      if (!imgEl) return;
      const currentSrc = imgEl.getAttribute('src') || '';
      const origSubpath = imgEl.dataset.assetSubpath || extractAssetSubpath(currentSrc);

      if (origSubpath) {
        imgEl.dataset.assetSubpath = origSubpath;
        const triedStr = imgEl.dataset.triedBases || '';
        const tried = triedStr ? triedStr.split('|') : [];

        for (const cand of ASSET_BASE_CANDIDATES) {
          if (currentSrc.startsWith(cand) && !tried.includes(cand)) {
            tried.push(cand);
          }
        }

        const nextBase = ASSET_BASE_CANDIDATES.find(cand => !tried.includes(cand));
        if (nextBase) {
          tried.push(nextBase);
          imgEl.dataset.triedBases = tried.join('|');
          imgEl.src = nextBase + origSubpath;
          return;
        }
      }

      imgEl.onerror = null;
      if (hideOnFailure) {
        imgEl.style.display = 'none';
      } else {
        imgEl.src = resolveAssetUrl(DEFAULT_PRODUCT_IMAGE);
      }
    },

    setAuthToken(token) {
      authToken = token || null;
    },

    async flushPendingSync() {
      if (pendingWrites.size === 0) return;
      await Promise.allSettled(Array.from(pendingWrites));
    },

    init(forceReset = false) {
      suppressRemoteSync = true;
      try {
        if (forceReset) {
          const existingAdmin = localStorage.getItem(PREFIX + COLLECTIONS.AUTH_ADMIN);
          Object.values(COLLECTIONS).forEach(col => localStorage.removeItem(PREFIX + col));
          if (existingAdmin) {
            localStorage.setItem(PREFIX + COLLECTIONS.AUTH_ADMIN, existingAdmin);
          }
          this._cache = {};
        }

        localStorage.setItem(DATA_VERSION_KEY, 'true');

        const mig = migrateCatalogIfLegacy(
          this.get(COLLECTIONS.PRODUCTS),
          this.get(COLLECTIONS.CATEGORIES)
        );
        if (mig.categoriesChanged || !this.get(COLLECTIONS.CATEGORIES)) {
          this.set(COLLECTIONS.CATEGORIES, mig.nextCategories);
        }
        if (mig.productsChanged || !this.get(COLLECTIONS.PRODUCTS)) {
          this.set(COLLECTIONS.PRODUCTS, mig.nextProducts);
        }

        if (!this.get(COLLECTIONS.SUPPLIERS)) this.set(COLLECTIONS.SUPPLIERS, DEFAULT_SUPPLIERS);
        if (!this.get(COLLECTIONS.CUSTOMERS)) this.set(COLLECTIONS.CUSTOMERS, DEFAULT_CUSTOMERS);

        const existingEmps = this.get(COLLECTIONS.EMPLOYEES);
        if (!existingEmps) {
          this.set(COLLECTIONS.EMPLOYEES, DEFAULT_EMPLOYEES);
        } else {
          const { next, changed } = migrateShahzaibInList(existingEmps);
          if (changed) this.set(COLLECTIONS.EMPLOYEES, next);
        }

        if (!this.get(COLLECTIONS.DISCOUNTS)) this.set(COLLECTIONS.DISCOUNTS, DEFAULT_DISCOUNTS);
        if (!this.get(COLLECTIONS.SETTINGS)) this.set(COLLECTIONS.SETTINGS, DEFAULT_SETTINGS);
        if (!this.get(COLLECTIONS.SALES)) this.set(COLLECTIONS.SALES, DEFAULT_SALES);
        if (!this.get(COLLECTIONS.SALE_ITEMS)) this.set(COLLECTIONS.SALE_ITEMS, DEFAULT_SALE_ITEMS);
        if (!this.get(COLLECTIONS.PURCHASES)) this.set(COLLECTIONS.PURCHASES, DEFAULT_PURCHASES);
        if (!this.get(COLLECTIONS.PURCHASE_ITEMS)) this.set(COLLECTIONS.PURCHASE_ITEMS, DEFAULT_PURCHASE_ITEMS);
        if (!this.get(COLLECTIONS.MOVEMENTS)) this.set(COLLECTIONS.MOVEMENTS, DEFAULT_MOVEMENTS);
        if (!this.get(COLLECTIONS.INVOICES)) {
          const invoices = DEFAULT_SALES.map(s => ({
            ...s,
            items: DEFAULT_SALE_ITEMS.filter(item => item.saleId === s.id)
          }));
          this.set(COLLECTIONS.INVOICES, invoices);
        }
      } finally {
        suppressRemoteSync = false;
      }
    },

    async hydrateFromServer(token, session) {
      authToken = token || authToken;
      if (!isServerSessionToken(authToken)) return null;

      try {
        const headers = await getRemoteHeaders(false);
        const res = await fetch('/api/db/bootstrap', { headers });
        if (!res.ok) return null;
        const payload = await res.json();
        if (!payload || !payload.success || !payload.collections) return null;

        const serverCols = payload.collections;
        const defaultsMap = {
          [COLLECTIONS.CATEGORIES]: DEFAULT_CATEGORIES,
          [COLLECTIONS.SUPPLIERS]: DEFAULT_SUPPLIERS,
          [COLLECTIONS.PRODUCTS]: build500PakistaniProducts(),
          [COLLECTIONS.CUSTOMERS]: DEFAULT_CUSTOMERS,
          [COLLECTIONS.DISCOUNTS]: DEFAULT_DISCOUNTS,
          [COLLECTIONS.SETTINGS]: DEFAULT_SETTINGS,
          [COLLECTIONS.SALES]: DEFAULT_SALES,
          [COLLECTIONS.SALE_ITEMS]: DEFAULT_SALE_ITEMS,
          [COLLECTIONS.PURCHASES]: DEFAULT_PURCHASES,
          [COLLECTIONS.PURCHASE_ITEMS]: DEFAULT_PURCHASE_ITEMS,
          [COLLECTIONS.MOVEMENTS]: DEFAULT_MOVEMENTS,
          [COLLECTIONS.INVOICES]: DEFAULT_SALES.map(s => ({
            ...s,
            items: DEFAULT_SALE_ITEMS.filter(item => item.saleId === s.id)
          }))
        };

        const missingOnServer = [];

        suppressRemoteSync = true;
        try {
          localStorage.removeItem(PREFIX + COLLECTIONS.AUTH_ADMIN);
          delete this._cache[COLLECTIONS.AUTH_ADMIN];

          if (Array.isArray(serverCols.employees)) {
            this.set(COLLECTIONS.EMPLOYEES, serverCols.employees);
          }

          Object.keys(defaultsMap).forEach(colName => {
            if (serverCols[colName] !== undefined && serverCols[colName] !== null) {
              this.set(colName, serverCols[colName]);
            } else {
              this.set(colName, defaultsMap[colName]);
              missingOnServer.push(colName);
            }
          });

          // Upgrade any legacy Unsplash/stale product or category records persisted on server
          const serverMig = migrateCatalogIfLegacy(
            this.get(COLLECTIONS.PRODUCTS),
            this.get(COLLECTIONS.CATEGORIES)
          );
          if (serverMig.productsChanged) {
            this.set(COLLECTIONS.PRODUCTS, serverMig.nextProducts);
            if (!missingOnServer.includes(COLLECTIONS.PRODUCTS)) {
              missingOnServer.push(COLLECTIONS.PRODUCTS);
            }
          }
          if (serverMig.categoriesChanged) {
            this.set(COLLECTIONS.CATEGORIES, serverMig.nextCategories);
            if (!missingOnServer.includes(COLLECTIONS.CATEGORIES)) {
              missingOnServer.push(COLLECTIONS.CATEGORIES);
            }
          }
        } finally {
          suppressRemoteSync = false;
        }

        if (missingOnServer.length > 0 && session && (session.type === 'admin' || (Array.isArray(session.acl) && session.acl.includes('products:manage')))) {
          for (const col of missingOnServer) {
            const postHeaders = await getRemoteHeaders(true);
            await fetch(`/api/db/collection/${encodeURIComponent(col)}`, {
              method: 'PUT',
              headers: postHeaders,
              body: JSON.stringify({ data: this.get(col) })
            }).catch(() => {});
          }
        }

        return payload;
      } catch (e) {
        console.warn('Data hydration failed:', e);
        return null;
      }
    },

    exportData() {
      const snapshot = {
        exportedAt: new Date().toISOString(),
        version: DATA_VERSION_KEY,
        collections: {}
      };
      Object.values(COLLECTIONS).forEach(col => {
        if (col === COLLECTIONS.AUTH_ADMIN) return;
        snapshot.collections[col] = this.get(col);
      });
      return JSON.stringify(snapshot, null, 2);
    },

    async importData(jsonStr) {
      try {
        const parsed = JSON.parse(jsonStr);
        const source = parsed && parsed.collections && typeof parsed.collections === 'object' ? parsed.collections : parsed;
        if (!source || typeof source !== 'object') {
          return { success: false, message: 'Invalid backup format.' };
        }
        const allowed = new Set(Object.values(COLLECTIONS).filter(c => c !== COLLECTIONS.AUTH_ADMIN));
        const toSync = {};
        let importedCount = 0;

        suppressRemoteSync = true;
        try {
          Object.keys(source).forEach(key => {
            if (allowed.has(key) && source[key] !== undefined && source[key] !== null) {
              let val = source[key];
              if (key === COLLECTIONS.EMPLOYEES) {
                val = migrateShahzaibInList(val).next;
              }
              this.set(key, val);
              toSync[key] = val;
              importedCount++;
            }
          });
        } finally {
          suppressRemoteSync = false;
        }

        if (importedCount === 0) {
          return { success: false, message: 'No recognizable collections found in backup file.' };
        }

        if (isServerSessionToken(authToken)) {
          const headers = await getRemoteHeaders(true);
          if (toSync[COLLECTIONS.EMPLOYEES]) {
            await fetch('/api/db/collection/employees', {
              method: 'PUT',
              headers,
              body: JSON.stringify({ data: toSync[COLLECTIONS.EMPLOYEES] })
            });
          }
          await fetch('/api/db/import', {
            method: 'POST',
            headers,
            body: JSON.stringify({ collections: toSync })
          });
        }

        return { success: true, importedCount };
      } catch (e) {
        return { success: false, message: e.message || 'Malformed JSON file.' };
      }
    },

    async resetToDefault() {
      if (isServerSessionToken(authToken)) {
        const headers = await getRemoteHeaders(false);
        await fetch('/api/db/reset', {
          method: 'POST',
          headers
        }).catch(() => {});
      }
      const preservedEmps = this.get(COLLECTIONS.EMPLOYEES);
      this.init(true);
      if (Array.isArray(preservedEmps) && preservedEmps.length > 0) {
        suppressRemoteSync = true;
        this.set(COLLECTIONS.EMPLOYEES, preservedEmps);
        suppressRemoteSync = false;
      }
      if (isServerSessionToken(authToken)) {
        const defaultsPayload = {};
        Object.values(COLLECTIONS).forEach(col => {
          if (col !== COLLECTIONS.AUTH_ADMIN && col !== COLLECTIONS.EMPLOYEES) {
            defaultsPayload[col] = this.get(col);
          }
        });
        const postHeaders = await getRemoteHeaders(true);
        await fetch('/api/db/import', {
          method: 'POST',
          headers: postHeaders,
          body: JSON.stringify({ collections: defaultsPayload })
        }).catch(() => {});
      }
      return true;
    },

    get(key) {
      if (this._cache[key]) return this._cache[key];
      try {
        const item = localStorage.getItem(PREFIX + key);
        if (item) {
          const parsed = JSON.parse(item);
          this._cache[key] = parsed;
          return parsed;
        }
        return null;
      } catch (e) {
        console.error('Storage get error for', key, e);
        return null;
      }
    },

    set(key, val) {
      try {
        this._cache[key] = val;
        if (key !== COLLECTIONS.AUTH_ADMIN) {
          localStorage.setItem(PREFIX + key, JSON.stringify(val));
        }
        queueRemoteCollectionSync(key, val);
        return true;
      } catch (e) {
        console.error('Storage set error for', key, e);
        return false;
      }
    },

    setSilent(key, val) {
      try {
        this._cache[key] = val;
        if (key !== COLLECTIONS.AUTH_ADMIN) {
          localStorage.setItem(PREFIX + key, JSON.stringify(val));
        }
        return true;
      } catch (e) {
        console.error('Storage setSilent error for', key, e);
        return false;
      }
    },

    remove(key) {
      try {
        delete this._cache[key];
        localStorage.removeItem(PREFIX + key);
        return true;
      } catch (e) {
        console.error('Storage remove error for', key, e);
        return false;
      }
    },

    getAll(collectionName) {
      const data = this.get(collectionName);
      return Array.isArray(data) ? data : [];
    },

    findById(collectionName, id) {
      const list = this.getAll(collectionName);
      return list.find(item => item.id === id || item.barcode === id) || null;
    },

    create(collectionName, item) {
      const list = this.getAll(collectionName);
      list.push(item);
      this.set(collectionName, list);
      return item;
    },

    update(collectionName, id, updates) {
      const list = this.getAll(collectionName);
      const index = list.findIndex(item => item.id === id);
      if (index !== -1) {
        list[index] = { ...list[index], ...updates };
        this.set(collectionName, list);
        return list[index];
      }
      return null;
    },

    delete(collectionName, id) {
      const list = this.getAll(collectionName);
      const filtered = list.filter(item => item.id !== id);
      this.set(collectionName, filtered);
      return true;
    },

    adjustStock(productId, delta, reason = 'Adjustment', refId = '') {
      const products = this.getAll(COLLECTIONS.PRODUCTS);
      const product = products.find(p => p.id === productId);
      if (!product) return { success: false, message: 'Product not found' };

      const oldQty = product.quantity;
      const newQty = oldQty + delta;
      if (newQty < 0) {
        return { success: false, message: 'Cannot reduce stock below zero' };
      }

      product.quantity = newQty;
      this.set(COLLECTIONS.PRODUCTS, products);

      // Record movement
      this.recordMovement(productId, delta >= 0 ? 'IN' : 'OUT', Math.abs(delta), reason, refId);

      return { success: true, newQuantity: newQty };
    },

    recordMovement(productId, type, quantity, reason, refId) {
      const movements = this.getAll(COLLECTIONS.MOVEMENTS);
      const now = new Date();
      const dateStr = now.toISOString().replace('T', ' ').substring(0, 19);

      const movement = {
        id: 'MOV-' + Date.now() + '-' + Math.floor(Math.random() * 100),
        productId,
        type, // 'IN' or 'OUT'
        quantity,
        reason,
        refId,
        date: dateStr
      };

      movements.unshift(movement);
      if (movements.length > 500) movements.pop();
      this.set(COLLECTIONS.MOVEMENTS, movements);
    }
  };

  // Initialize Storage immediately and start asset base detection
  Storage.init();
  Storage.detectAssetBase();

  window.SMS.Storage = Storage;
})();
