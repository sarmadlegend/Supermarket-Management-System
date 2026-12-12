# Supermarket Management System (Commercial POS & ERP)

A complete, modern, commercial-grade Supermarket Management and Point of Sale (POS) application built using **HTML5, CSS3, Vanilla JavaScript, and LocalStorage**.

No backend, Node.js, PHP, or external server is required. The system runs directly in any modern web browser by opening `index.html`.

---

## 🌟 Key Features & Functional Modules

1. **Executive Dashboard**:
   - Live KPI cards: Total Products, Categories, Stock Units, Today's Sales, Monthly Revenue, Purchases, Customers, Low Stock Alerts.
   - SVG 7-Day Revenue Trend Bar Chart with hover tooltips.
   - Low-stock urgency warning center and Best-Selling Products leaderboard.
   - Real-time KPI auto-recalculation upon any sale, stock adjustment, or purchase order.

2. **Point of Sale (POS) Terminal**:
   - Interactive grocery & household product grid with department category pills.
   - Real-time product search by name, SKU, or barcode.
   - Hardware barcode scanner listener buffer (auto-detects handheld scanner inputs).
   - Quantity increment/decrement, line-item removal, and stock limit safeguards.
   - Promotion coupon codes with instant percentage (`%`) or fixed (`$`) discounts.
   - Live sales tax calculation and grand total.
   - Payment method support: Cash (with automatic change returned calculator), Card, Bank Transfer, Other.
   - Thermal 80mm cash receipt generator with instant browser print integration.

3. **Product Catalog Management**:
   - Full CRUD operations (Add, Edit, Delete, Search, and Category filter).
   - Fields: SKU, Product Name, Barcode (Code 128 / EAN compatible), Category, Brand, Cost Price, Selling Price, Available Quantity, Minimum Threshold, Expiry Date, Product Image upload/preview.
   - Pre-loaded with essential supermarket staples: Basmati Rice, Sugar, Flour, Fresh Milk, Cooking Oil, Eggs, Tea, Detergent, Cola, Soap, Apples, etc.

4. **Category Management**:
   - Dynamic classification: Fruits & Vegetables, Dairy Products, Meat & Seafood, Beverages, Bakery, Snacks, Grocery & Staples, Personal Care, Cleaning Supplies, Household Products.
   - Product count association, edit and delete with dependency safeguards.

5. **Barcode Management**:
   - Pure JavaScript SVG Barcode Engine (Code 128 high-precision vectors).
   - Product barcode label generator displaying Store Name, Product Name, Price, and Barcode.
   - One-click thermal barcode label printing.
   - Hardware scanner input interception.

6. **Inventory & Stock Reconciliation**:
   - Real-time stock tracking with color-coded badges (Optimal, Low Stock, Out of Stock).
   - Expiration date tracking with near-expiry alerts (within 30 days).
   - Manual stock adjustment tool with audit reason logging (e.g., physical count recount, spoilage, shrinkage).
   - Complete inventory movement audit trail (`IN`, `OUT`, `ADJUST`).

7. **Procurement & Purchase Orders (PO)**:
   - Restock workflow: Select supplier → Select products → Enter unit costs & quantities → Confirm delivery.
   - Automatic stock level increase upon confirming a purchase order.
   - Purchase order invoice generation and history archive.

8. **Supplier Management**:
   - Distributor CRM with contact details, company name, phone, email, and address.
   - Total purchase spend calculations per supplier.

9. **Customer Relationship Management (CRM)**:
   - Walk-in customer default account (no registration required for quick sales).
   - Registered customer profiles with purchase history and lifetime spend calculations.

10. **Employee & Cashier Directory**:
    - Roles: Administrator, Manager, Cashier, Inventory Manager, Salesperson.
    - Shift cashier selection in POS register and status toggling (Active/Inactive).

11. **Discounts & Promotions Engine**:
    - Percentage (`%`) and fixed (`$`) discounts.
    - Order-wide, Category-specific, and Product-specific rules.
    - Start date and end date validity verification.

12. **Invoices & Billing History**:
    - Historical sales log with detailed items breakdown.
    - Dual print modes: Thermal 80mm POS receipt and formal commercial A4 Tax Invoice.

13. **Reports & Business Intelligence**:
    - Daily/Monthly/Yearly Sales Reports.
    - Gross Profit & Margins Report (Revenue vs COGS).
    - Product Sales Volume Report.
    - Inventory Asset Valuation Report.
    - Low-stock and Expiry Reports.
    - Supplier Purchases and Employee Performance Reports.
    - Export any report to CSV file and print-friendly reports.

14. **System Settings & Data Portability**:
    - Store Profile (Store name, logo, address, phone, email).
    - Currency symbol, default sales tax rate, and low-stock threshold.
    - One-click JSON database backup download.
    - Restore system state from any JSON backup file.
    - Factory demo reset button.

---

## 📁 Project Structure

```
supermarket-management-system/
├── index.html          # Main application semantic layout and modals
├── css/
│   └── style.css       # Complete commercial design system & print styles
├── js/
│   ├── app.js          # App router, modal system, toast alerts & hotkeys
│   ├── storage.js      # LocalStorage layer, schema seed & atomic transactions
│   ├── dashboard.js    # Executive KPIs, sales chart & alert feeds
│   ├── products.js     # Product CRUD, image handler & pricing
│   ├── categories.js   # Category management & relations
│   ├── barcode.js      # Pure JS SVG Barcode generator & label printer
│   ├── inventory.js    # Stock tracking, adjustments & movement audits
│   ├── purchases.js    # Purchase order builder & stock intake
│   ├── suppliers.js    # Supplier CRM & order tracking
│   ├── sales.js        # POS billing terminal, cart & checkout logic
│   ├── customers.js    # Customer profiles & purchase history
│   ├── employees.js    # Staff directory & cashier management
│   ├── discounts.js    # Promo coupon engine & rules
│   ├── invoices.js     # Receipt generation & A4 invoice printing
│   ├── reports.js      # Reports, CSV export & profit calculations
│   └── settings.js     # Store settings, JSON backup export & restore
└── assets/
    └── images/         # Asset placeholder directory
```

---

## 🚀 How to Run in VS Code (Persistent Across Restarts)

### Option 1: Full Persistent Database Server (Recommended in VS Code)
1. Open the **root project folder** in VS Code (the folder containing `package.json` and `server.ts`).
2. Open the VS Code Terminal (`Ctrl + ~`) and install dependencies once:
   ```bash
   npm install
   ```
3. Start the server (or press `F5` in VS Code):
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` in your browser.
5. **Restart Persistence:** Your Administrator account, 3 Security Questions, Staff usernames/passwords, ACL permissions, and all store records are saved permanently inside `./data/almadina-mart.db` (or `./data/almadina-mart.json` on older Node versions). Even after closing VS Code or restarting your laptop, running `npm run dev` and opening `http://localhost:3000` immediately keeps all saved accounts and passwords intact.

### Option 2: VS Code Live Server / Direct HTML Launch
1. If you open `index.html` using VS Code **Live Server** (e.g., `http://127.0.0.1:5500`), the app automatically uses persistent browser `localStorage` so your Administrator and Staff passwords also remain saved across VS Code and laptop restarts (as long as you reopen it on the same Live Server URL/browser without clearing site data).

---

## ⌨️ Keyboard Shortcuts
- **F2**: Jump directly to the POS Billing Register from any view.
- **F4**: Focus the search bar in the current active view.
- **Enter (in POS barcode input)**: Instantly add scanned barcode product to cart.
- **Esc**: Close any open modal dialog.
