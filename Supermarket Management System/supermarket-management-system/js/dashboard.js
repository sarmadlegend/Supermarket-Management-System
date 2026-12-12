/**
 * Supermarket Management System - Dashboard Module
 * Executive KPI cards, monthly revenue SVG charts, top-selling items, recent transactions, urgent alerts & Store Departments
 */

window.SMS = window.SMS || {};

(function () {
  const DEFAULT_PRODUCT_IMAGE = '/assets/products/default-product.webp';

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const Dashboard = {
    initView() {
      this.update();
    },

    update() {
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const categories = SMS.Storage.getAll(SMS.Storage.collections.CATEGORIES);
      const suppliers = SMS.Storage.getAll(SMS.Storage.collections.SUPPLIERS);
      const customers = SMS.Storage.getAll(SMS.Storage.collections.CUSTOMERS);
      const employees = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES);
      const sales = SMS.Storage.getAll(SMS.Storage.collections.SALES);
      const saleItems = SMS.Storage.getAll(SMS.Storage.collections.SALE_ITEMS);
      const purchases = SMS.Storage.getAll(SMS.Storage.collections.PURCHASES);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      // 1. Calculate KPI totals
      const totalProducts = products.length;
      const totalCategories = categories.length;
      const totalStockUnits = products.reduce((acc, p) => acc + (Number(p.quantity) || 0), 0);
      const totalCustomers = customers.length;
      const totalEmployees = employees.length;
      const totalSuppliers = suppliers.length;

      // Today's Sales (today YYYY-MM-DD)
      const todayDate = new Date().toISOString().substring(0, 10);
      const todaySalesList = sales.filter(s => String(s.date || '').substring(0, 10) === todayDate);
      const todaySalesAmount = todaySalesList.reduce((acc, s) => acc + (Number(s.grandTotal) || 0), 0);

      // Monthly Revenue (current month YYYY-MM)
      const currentMonth = new Date().toISOString().substring(0, 7);
      const monthlySalesList = sales.filter(s => String(s.date || '').substring(0, 7) === currentMonth);
      const monthlyRevenue = monthlySalesList.reduce((acc, s) => acc + (Number(s.grandTotal) || 0), 0);

      // Total Purchases
      const totalPurchasesCost = purchases.reduce((acc, p) => acc + (Number(p.totalCost) || 0), 0);

      // Low Stock Items count
      const lowStockProducts = products.filter(p => p.quantity <= (p.minStockLevel || 15));

      // Update Top KPIs
      this.setText('dash-total-products', totalProducts);
      this.setText('dash-total-categories', totalCategories);
      this.setText('dash-total-stock', totalStockUnits.toLocaleString());
      this.setText('dash-total-customers', totalCustomers);
      this.setText('dash-total-employees', totalEmployees);
      this.setText('dash-total-suppliers', totalSuppliers);
      this.setText('dash-today-sales', `${currency}${todaySalesAmount.toFixed(2)}`);
      this.setText('dash-monthly-revenue', `${currency}${monthlyRevenue.toFixed(2)}`);
      this.setText('dash-total-purchases', `${currency}${totalPurchasesCost.toFixed(2)}`);
      this.setText('dash-low-stock-count', lowStockProducts.length);

      const sidebarCount = document.getElementById('sidebar-product-count');
      if (sidebarCount) sidebarCount.textContent = totalProducts;

      // Update sidebar low stock badge
      const lowStockBadge = document.getElementById('sidebar-low-stock-badge');
      if (lowStockBadge) {
        lowStockBadge.textContent = lowStockProducts.length;
        lowStockBadge.style.display = lowStockProducts.length > 0 ? 'inline-block' : 'none';
      }

      // 2. Render Sales Analytics Bar Chart
      this.renderSalesChart(sales, currency);

      // 3. Render Best Selling Products
      this.renderBestSellers(saleItems, products, currency);

      // 4. Render Recent Transactions
      this.renderRecentTransactions(sales, currency);

      // 5. Render Low Stock Alerts Panel
      this.renderLowStockAlerts(lowStockProducts);

      // 6. Render Store Departments Grid
      this.renderDepartments(categories, products);
    },

    setText(elemId, text) {
      const el = document.getElementById(elemId);
      if (el) el.textContent = text;
    },

    renderSalesChart(sales, currency) {
      const container = document.getElementById('dash-sales-chart-container');
      if (!container) return;

      const days = [];
      const dailyTotals = [];

      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dayStr = d.toISOString().substring(0, 10);
        const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });
        days.push(dayLabel);

        const daySum = sales
          .filter(s => String(s.date || '').substring(0, 10) === dayStr)
          .reduce((sum, s) => sum + (Number(s.grandTotal) || 0), 0);
        dailyTotals.push(daySum);
      }

      const maxVal = Math.max(...dailyTotals, 50);
      const chartHeight = 220;
      const chartWidth = 560;
      const barWidth = 44;
      const spacing = (chartWidth - (barWidth * days.length)) / (days.length + 1);

      let barsSvg = '';
      for (let i = 0; i < days.length; i++) {
        const val = dailyTotals[i];
        const barHeight = Math.max(8, (val / maxVal) * (chartHeight - 60));
        const x = spacing + i * (barWidth + spacing);
        const y = chartHeight - 35 - barHeight;

        barsSvg += `
          <g class="chart-bar-group">
            <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="4" fill="#16a34a" opacity="0.88">
              <title>${escapeHtml(days[i])}: ${escapeHtml(currency)}${val.toFixed(2)}</title>
            </rect>
            <text x="${x + barWidth / 2}" y="${y - 6}" font-size="11" font-weight="600" text-anchor="middle" fill="#0f172a">
              ${val > 0 ? escapeHtml(currency) + Math.round(val) : escapeHtml(currency) + '0'}
            </text>
            <text x="${x + barWidth / 2}" y="${chartHeight - 12}" font-size="11" text-anchor="middle" fill="#64748b">
              ${escapeHtml(days[i])}
            </text>
          </g>
        `;
      }

      container.innerHTML = `
        <div style="width: 100%; overflow-x: auto;">
          <svg viewBox="0 0 ${chartWidth} ${chartHeight}" width="100%" height="220" style="display: block;">
            <line x1="20" y1="20" x2="${chartWidth - 20}" y2="20" stroke="#f1f5f9" stroke-dasharray="4" />
            <line x1="20" y1="${chartHeight / 2}" x2="${chartWidth - 20}" y2="${chartHeight / 2}" stroke="#f1f5f9" stroke-dasharray="4" />
            <line x1="20" y1="${chartHeight - 35}" x2="${chartWidth - 20}" y2="${chartHeight - 35}" stroke="#e2e8f0" stroke-width="1.5" />
            ${barsSvg}
          </svg>
        </div>
      `;
    },

    renderBestSellers(saleItems, products, currency) {
      const container = document.getElementById('dash-best-sellers-list');
      if (!container) return;

      const counts = {};
      saleItems.forEach(si => {
        if (!counts[si.productId]) {
          counts[si.productId] = { id: si.productId, name: si.productName, qty: 0, revenue: 0 };
        }
        counts[si.productId].qty += Number(si.quantity);
        counts[si.productId].revenue += Number(si.total);
      });

      const topProducts = Object.values(counts)
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 5);

      if (topProducts.length === 0) {
        container.innerHTML = '<p class="text-muted text-center py-3">No sales recorded yet</p>';
        return;
      }

      container.innerHTML = topProducts.map((p, idx) => `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.65rem 0; border-bottom: 1px solid var(--border-color);">
          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <span style="width: 24px; height: 24px; background: ${idx === 0 ? '#fef3c7' : '#f1f5f9'}; color: ${idx === 0 ? '#b45309' : '#64748b'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; font-weight: bold;">
              ${idx + 1}
            </span>
            <div>
              <div style="font-weight: 600; font-size: 0.85rem; color: var(--text-main);">${escapeHtml(p.name)}</div>
              <small class="text-muted">${p.qty} units sold</small>
            </div>
          </div>
          <div style="font-weight: 700; color: #16a34a; font-size: 0.88rem;">
            ${escapeHtml(currency)}${p.revenue.toFixed(2)}
          </div>
        </div>
      `).join('');
    },

    renderRecentTransactions(sales, currency) {
      const tbody = document.getElementById('dash-recent-sales-tbody');
      if (!tbody) return;

      const recents = sales.slice(0, 6);

      if (recents.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-3 text-muted">No recent transactions</td></tr>';
        return;
      }

      const canViewInvoices = !window.SMS.Auth || window.SMS.Auth.can('invoices:view');
      tbody.innerHTML = recents.map(s => `
        <tr>
          <td><strong>${escapeHtml(s.invoiceNumber)}</strong></td>
          <td>${escapeHtml(s.customerName)}</td>
          <td><span class="status-badge in-stock">${escapeHtml(s.paymentMethod)}</span></td>
          <td style="font-weight: 700; color: #16a34a;">${escapeHtml(currency)}${Number(s.grandTotal).toFixed(2)}</td>
          <td>
            ${canViewInvoices ? `<button class="btn btn-outline btn-sm" onclick="SMS.Invoices.viewInvoiceModal('${escapeHtml(s.id)}')">View</button>` : '<span class="text-muted" style="font-size: 0.78rem;">Restricted</span>'}
          </td>
        </tr>
      `).join('');
    },

    renderLowStockAlerts(lowStockProducts) {
      const container = document.getElementById('dash-low-stock-list');
      if (!container) return;

      if (lowStockProducts.length === 0) {
        container.innerHTML = `
          <div style="text-align: center; padding: 1.5rem; color: #16a34a;">
            <div style="font-size: 2rem;">✅</div>
            <p style="font-weight: 600; margin-top: 0.25rem;">All stock levels are optimal</p>
          </div>
        `;
        return;
      }

      const canAdjustStock = !window.SMS.Auth || window.SMS.Auth.can('inventory:adjust');

      container.innerHTML = lowStockProducts.slice(0, 5).map(p => {
        const isOut = p.quantity <= 0;
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.6rem 0; border-bottom: 1px solid var(--border-color);">
            <div>
              <div style="font-weight: 600; font-size: 0.85rem; color: var(--text-main);">${escapeHtml(p.name)}</div>
              <small class="text-muted">Min Threshold: ${p.minStockLevel || 15} | Category: ${escapeHtml(p.category)}</small>
            </div>
            <div style="text-align: right;">
              <span class="status-badge ${isOut ? 'out-of-stock' : 'low-stock'}">
                ${isOut ? '0 (Out)' : `${p.quantity} Left`}
              </span>
              ${canAdjustStock ? `
                <div style="margin-top: 0.25rem;">
                  <button class="btn btn-accent btn-sm" style="font-size: 0.72rem; padding: 2px 8px;" onclick="SMS.Inventory.openAdjustModal('${escapeHtml(p.id)}')">
                    Restock
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');
    },

    renderDepartments(categories, products) {
      const container = document.getElementById('dash-departments-grid');
      if (!container) return;

      const counts = {};
      products.forEach(p => {
        counts[p.category] = (counts[p.category] || 0) + 1;
      });

      container.innerHTML = categories.map(cat => {
        const cnt = counts[cat.name] || 0;
        const rawCover = cat.image && (cat.image.startsWith('/') || cat.image.startsWith('./') || cat.image.startsWith('../') || cat.image.startsWith('http') || cat.image.startsWith('data:image'))
          ? cat.image
          : DEFAULT_PRODUCT_IMAGE;
        const cover = (window.SMS && window.SMS.Storage && window.SMS.Storage.resolveAssetUrl)
          ? window.SMS.Storage.resolveAssetUrl(rawCover)
          : rawCover;

        return `
          <button type="button" class="dash-dept-card" data-dept-name="${escapeHtml(cat.name)}">
            <img src="${escapeHtml(cover)}" class="dash-dept-cover" alt="${escapeHtml(cat.name)}" loading="lazy" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />
            <div class="dash-dept-info">
              <div class="dash-dept-name">${escapeHtml(cat.icon || '📦')} ${escapeHtml(cat.name)}</div>
              <div class="dash-dept-meta">${cnt} offline products</div>
            </div>
          </button>
        `;
      }).join('');

      container.querySelectorAll('.dash-dept-card').forEach(btn => {
        btn.onclick = () => {
          const deptName = btn.getAttribute('data-dept-name') || '';
          if (SMS.Categories && SMS.Categories.viewProducts) {
            SMS.Categories.viewProducts(deptName);
          }
        };
      });
    }
  };

  window.SMS.Dashboard = Dashboard;
})();
