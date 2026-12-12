/**
 * Supermarket Management System - Main App Orchestrator
 * View navigation router, modal manager, toast notification system, barcode scanner listener & hotkeys
 */

window.SMS = window.SMS || {};

(function () {
  let activeViewId = 'dashboard';

  // Hardware barcode scanner buffer
  let barcodeBuffer = '';
  let lastKeyTime = Date.now();

  const App = {
    async init() {
      if (window.SMS.Settings && window.SMS.Settings.initTheme) {
        window.SMS.Settings.initTheme();
      }
      this.bindNavLinks();
      this.bindModalEvents();
      this.bindGlobalHotkeys();
      this.bindBarcodeScanner();
      this.initMobileSidebar();

      if (window.SMS.Storage && window.SMS.Storage.detectAssetBase) {
        await window.SMS.Storage.detectAssetBase();
      }

      if (window.SMS.Auth) {
        await window.SMS.Auth.init((session) => this.onLoginSuccess(session));
      } else {
        const initialView = window.location.hash ? window.location.hash.substring(1) : 'dashboard';
        this.navigateTo(initialView);
      }
    },

    onLoginSuccess(session) {
      if (window.SMS.Auth) {
        window.SMS.Auth.applyUI();
      }
      const hashView = window.location.hash ? window.location.hash.substring(1) : '';
      let targetView = hashView || (SMS.Auth ? SMS.Auth.getFirstAllowedView() : 'dashboard');
      if (SMS.Auth && !SMS.Auth.canView(targetView)) {
        targetView = SMS.Auth.getFirstAllowedView();
      }
      this.navigateTo(targetView);

      setTimeout(() => {
        const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
        const roleLabel = session.type === 'admin' ? 'Administrator' : session.role;
        this.showToast(`Signed in as ${session.fullName} (${roleLabel}) — ${settings.storeName || 'Al-Madina Mart'}`, 'success');
      }, 250);
    },

    bindNavLinks() {
      const navLinks = document.querySelectorAll('[data-view]');
      navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const viewName = link.getAttribute('data-view');
          if (viewName) {
            this.navigateTo(viewName);
          }
        });
      });
    },

    navigateTo(viewId) {
      if (window.SMS.Auth && !window.SMS.Auth.isAuthenticated()) {
        window.SMS.Auth.openAccessGate();
        return;
      }

      if (window.SMS.Auth && !window.SMS.Auth.canView(viewId)) {
        const msg = viewId === 'settings'
          ? 'Mart Information & Settings can only be changed by the Administrator.'
          : `Access denied: Your account role lacks permission for "${viewId}".`;
        this.showToast(msg, 'error');
        const fallback = window.SMS.Auth.getFirstAllowedView();
        if (fallback === viewId) return;
        viewId = fallback;
      }

      const views = document.querySelectorAll('.view-section');
      const targetView = document.getElementById(`view-${viewId}`);

      if (!targetView) {
        console.warn('View not found:', viewId);
        return;
      }

      // Hide all views
      views.forEach(v => v.classList.remove('active'));
      // Show target view
      targetView.classList.add('active');

      // Update sidebar nav active state
      document.querySelectorAll('.nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-view') === viewId);
      });

      activeViewId = viewId;
      window.location.hash = viewId;

      // Update Topbar Title
      const pageTitle = document.getElementById('page-title-text');
      const pageSub = document.getElementById('page-subtitle-text');
      const titles = {
        'dashboard': ['Dashboard', 'Supermarket operational overview and performance analytics'],
        'products': ['Product Catalog', 'Manage grocery, household inventory items and pricing'],
        'categories': ['Category Management', 'Organize product sections and department classifications'],
        'barcode': ['Barcode Management', 'Generate, search, and print product barcode labels'],
        'inventory': ['Inventory & Stock', 'Track stock levels, adjustments, and expiration dates'],
        'purchases': ['Purchases & Restock', 'Create purchase orders and record supplier deliveries'],
        'suppliers': ['Supplier Directory', 'Manage distributor accounts, contacts, and order history'],
        'sales': ['Point of Sale (POS)', 'High-speed checkout, barcode scanning, and instant receipt billing'],
        'customers': ['Customer Management', 'Customer profiles, purchase records, and loyalty tracking'],
        'employees': ['Staff Management', 'Staff logins, password setup, and ACL role-based permissions'],
        'discounts': ['Discounts & Promotions', 'Manage promotional deals, percentage and fixed coupons'],
        'invoices': ['Invoices & Billing', 'View customer transaction history and reprint sales receipts'],
        'reports': ['Reports & Analytics', 'Comprehensive business analytics, profit margins, and CSV export'],
        'settings': ['System Settings (Admin Only)', 'Mart information, tax rate, password administration & backup']
      };

      if (pageTitle && titles[viewId]) {
        pageTitle.textContent = titles[viewId][0];
        if (pageSub) pageSub.textContent = titles[viewId][1];
      }

      // Auto-close mobile sidebar if open
      const sidebar = document.getElementById('sidebar');
      if (sidebar && window.innerWidth < 768) {
        sidebar.classList.remove('open');
      }

      if (window.SMS.Auth) {
        window.SMS.Auth.applyUI();
      }

      // Initialize or refresh view module data
      this.refreshCurrentView(viewId);
    },

    refreshCurrentView(viewId) {
      switch (viewId) {
        case 'dashboard':
          if (SMS.Dashboard) SMS.Dashboard.initView();
          break;
        case 'products':
          if (SMS.Products) SMS.Products.initView();
          break;
        case 'categories':
          if (SMS.Categories) SMS.Categories.initView();
          break;
        case 'barcode':
          if (SMS.Barcode) SMS.Barcode.initView();
          break;
        case 'inventory':
          if (SMS.Inventory) SMS.Inventory.initView();
          break;
        case 'purchases':
          if (SMS.Purchases) SMS.Purchases.initView();
          break;
        case 'suppliers':
          if (SMS.Suppliers) SMS.Suppliers.initView();
          break;
        case 'sales':
          if (SMS.Sales) SMS.Sales.initView();
          break;
        case 'customers':
          if (SMS.Customers) SMS.Customers.initView();
          break;
        case 'employees':
          if (SMS.Employees) SMS.Employees.initView();
          break;
        case 'discounts':
          if (SMS.Discounts) SMS.Discounts.initView();
          break;
        case 'invoices':
          if (SMS.Invoices) SMS.Invoices.initView();
          break;
        case 'reports':
          if (SMS.Reports) SMS.Reports.initView();
          break;
        case 'settings':
          if (SMS.Settings) SMS.Settings.initView();
          break;
      }
      this.updateNavBadges();
    },

    updateNavBadges() {
      const prodBadge = document.getElementById('sidebar-product-count');
      if (prodBadge && window.SMS && SMS.Storage) {
        const pCount = (SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS) || []).length;
        if (pCount > 0) {
          prodBadge.textContent = pCount;
        }
      }
    },

    // Modal Manager
    openModal(modalId) {
      const modal = document.getElementById(modalId);
      if (modal) {
        modal.classList.add('active');
        // Auto-focus first input
        const firstInput = modal.querySelector('input:not([type="hidden"]), select, textarea');
        if (firstInput) setTimeout(() => firstInput.focus(), 80);
      }
    },

    closeModal(modalId) {
      const modal = document.getElementById(modalId);
      if (modal) modal.classList.remove('active');
    },

    bindModalEvents() {
      // Close on clicking backdrop
      document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) {
            overlay.classList.remove('active');
          }
        });
      });

      // Close buttons
      document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => {
          const modalId = btn.getAttribute('data-close-modal');
          if (modalId) {
            this.closeModal(modalId);
          } else {
            const parent = btn.closest('.modal-overlay');
            if (parent) parent.classList.remove('active');
          }
        });
      });
    },

    // Toast Notification System (XSS-safe DOM rendering)
    showToast(message, type = 'info') {
      const container = document.getElementById('toast-container');
      if (!container) return;

      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;

      const iconSpan = document.createElement('span');
      iconSpan.style.fontSize = '1.15rem';
      iconSpan.textContent = type === 'success' ? '✅' : (type === 'error' ? '❌' : (type === 'warning' ? '⚠️' : 'ℹ️'));

      const msgDiv = document.createElement('div');
      msgDiv.style.flex = '1';
      msgDiv.style.fontWeight = '500';
      msgDiv.textContent = String(message ?? '');

      toast.appendChild(iconSpan);
      toast.appendChild(msgDiv);
      container.appendChild(toast);

      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        setTimeout(() => toast.remove(), 250);
      }, 3500);
    },

    // Mobile Sidebar toggle
    initMobileSidebar() {
      const toggleBtn = document.getElementById('btn-toggle-sidebar');
      const sidebar = document.getElementById('sidebar');

      if (toggleBtn && sidebar) {
        toggleBtn.addEventListener('click', () => {
          sidebar.classList.toggle('open');
        });
      }
    },

    // Keyboard Shortcuts (F2 for POS, F4 for Hold, ESC for modal close, etc.)
    bindGlobalHotkeys() {
      window.addEventListener('keydown', (e) => {
        if (window.SMS.Auth && !window.SMS.Auth.isAuthenticated()) return;

        if (e.key === 'Escape') {
          // Close all open modals
          document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
        }

        // F2 for fast POS switch or focus
        if (e.key === 'F2') {
          if (window.SMS.Auth && !window.SMS.Auth.canView('sales')) return;
          e.preventDefault();
          if (activeViewId !== 'sales') {
            this.navigateTo('sales');
          } else {
            const search = document.getElementById('pos-search-input');
            if (search) search.focus();
          }
        }

        // F4: In POS view -> Hold Cart
        if (e.key === 'F4') {
          e.preventDefault();
          if (activeViewId === 'sales' && SMS.Sales && SMS.Sales.holdCurrentCart && (!window.SMS.Auth || window.SMS.Auth.canView('sales'))) {
            SMS.Sales.holdCurrentCart();
          } else {
            const activeSearch = document.querySelector('.view-section.active input[type="search"], .view-section.active input[type="text"]');
            if (activeSearch) activeSearch.focus();
          }
        }

        // F8: In POS view -> Focus Coupon Code
        if (e.key === 'F8') {
          if (activeViewId === 'sales') {
            e.preventDefault();
            const coupon = document.getElementById('pos-coupon-input');
            if (coupon) coupon.focus();
          }
        }

        // F9: In POS view -> Quick exact cash tender or cash received
        if (e.key === 'F9') {
          if (activeViewId === 'sales') {
            e.preventDefault();
            const cashInput = document.getElementById('pos-cash-received');
            if (cashInput) cashInput.focus();
          }
        }
      });
    },

    // Hardware Barcode Scanner Listener
    // Barcode scanners output rapid key events (<40ms apart) terminated by an Enter key
    bindBarcodeScanner() {
      window.addEventListener('keydown', (e) => {
        if (window.SMS.Auth && (!window.SMS.Auth.isAuthenticated() || !window.SMS.Auth.canView('sales'))) {
          barcodeBuffer = '';
          return;
        }

        // If user is focused on a text input or textarea (and not barcode input), let regular typing proceed
        const activeElem = document.activeElement;
        const isInputField = activeElem && (activeElem.tagName === 'INPUT' || activeElem.tagName === 'TEXTAREA') && activeElem.id !== 'pos-barcode-input';

        const now = Date.now();
        const diff = now - lastKeyTime;
        lastKeyTime = now;

        if (e.key === 'Enter') {
          if (barcodeBuffer.length >= 4) {
            const scannedBarcode = barcodeBuffer;
            barcodeBuffer = '';

            // If we are not in POS view, switch to POS or Barcode
            if (activeViewId !== 'sales') {
              this.navigateTo('sales');
            }

            setTimeout(() => {
              if (SMS.Sales && SMS.Sales.handleScanBarcode) {
                SMS.Sales.handleScanBarcode(scannedBarcode);
              }
            }, 50);
          }
          barcodeBuffer = '';
          return;
        }

        if (e.key.length === 1) {
          if (diff < 55) {
            barcodeBuffer += e.key;
          } else {
            // Started new sequence
            if (!isInputField) {
              barcodeBuffer = e.key;
            } else {
              barcodeBuffer = '';
            }
          }
        }
      });
    }
  };

  window.SMS.App = App;

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
})();
