/**
 * Supermarket Management System - Inventory Module
 * Tracks stock levels, inventory asset valuation in PKR, low-stock / expiry alerts,
 * pagination for 500+ items, manual stock adjustments, and inventory movement logs.
 */

window.SMS = window.SMS || {};

(function () {
  let invCurrentPage = 1;
  let invPageSize = 50;

  const Inventory = {
    initView() {
      this.bindEvents();
      this.renderValuationCards();
      this.renderTable();
      this.renderMovements();
    },

    bindEvents() {
      const searchInput = document.getElementById('inventory-search-input');
      const filterSelect = document.getElementById('inventory-status-filter');

      if (searchInput) {
        searchInput.oninput = () => {
          invCurrentPage = 1;
          this.filterInventory();
        };
      }

      if (filterSelect) {
        filterSelect.onchange = () => {
          invCurrentPage = 1;
          this.filterInventory();
        };
      }

      const adjustForm = document.getElementById('stock-adjust-form');
      if (adjustForm) {
        adjustForm.onsubmit = (e) => {
          e.preventDefault();
          this.saveStockAdjustment();
        };
      }
    },

    renderValuationCards() {
      const container = document.getElementById('inv-valuation-cards');
      if (!container) return;

      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      let totalCostVal = 0;
      let totalRetailVal = 0;
      let lowStockCount = 0;
      let nearExpCount = 0;

      products.forEach(p => {
        const qty = Number(p.quantity) || 0;
        const cost = Number(p.purchasePrice) || 0;
        const sell = Number(p.sellingPrice) || 0;

        totalCostVal += qty * cost;
        totalRetailVal += qty * sell;

        if (qty <= (p.minStockLevel || 15)) {
          lowStockCount++;
        }
        if (SMS.Products && SMS.Products.isNearExpiry && SMS.Products.isNearExpiry(p.expiryDate)) {
          nearExpCount++;
        }
      });

      const projectedMargin = totalRetailVal > 0 ? (((totalRetailVal - totalCostVal) / totalRetailVal) * 100).toFixed(1) : '0';

      container.innerHTML = `
        <div class="inv-summary-strip">
          <div class="inv-kpi-card cost">
            <div class="inv-kpi-title">Inventory Asset Cost</div>
            <div class="inv-kpi-val">${currency}${Math.round(totalCostVal).toLocaleString()}</div>
            <div class="inv-kpi-sub">Total procurement purchase capital</div>
          </div>
          <div class="inv-kpi-card retail">
            <div class="inv-kpi-title">Total Shelf Retail Value</div>
            <div class="inv-kpi-val">${currency}${Math.round(totalRetailVal).toLocaleString()}</div>
            <div class="inv-kpi-sub">Estimated retail selling realization</div>
          </div>
          <div class="inv-kpi-card margin">
            <div class="inv-kpi-title">Gross Margin Potential</div>
            <div class="inv-kpi-val">${projectedMargin}%</div>
            <div class="inv-kpi-sub">${currency}${Math.round(totalRetailVal - totalCostVal).toLocaleString()} projected gross profit</div>
          </div>
          <div class="inv-kpi-card alerts">
            <div class="inv-kpi-title">Attention Needed</div>
            <div class="inv-kpi-val" style="color: #dc2626;">${lowStockCount} <span style="font-size: 0.9rem; font-weight: normal; color: #64748b;">Low / ${nearExpCount} Exp</span></div>
            <div class="inv-kpi-sub">Items requiring restock or inspection</div>
          </div>
        </div>
      `;
    },

    filterInventory() {
      const term = (document.getElementById('inventory-search-input')?.value || '').toLowerCase();
      const status = document.getElementById('inventory-status-filter')?.value || 'all';
      this.renderTable(term, status);
    },

    renderTable(searchTerm = '', statusFilter = 'all') {
      const tbody = document.getElementById('inventory-table-body');
      const paginationContainer = document.getElementById('inventory-pagination-container');
      if (!tbody) return;

      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = products.filter(p => {
        const isLow = p.quantity <= (p.minStockLevel || 10) && p.quantity > 0;
        const isOut = p.quantity <= 0;
        const isNearExp = SMS.Products && SMS.Products.isNearExpiry ? SMS.Products.isNearExpiry(p.expiryDate) : false;

        if (statusFilter === 'low' && !isLow) return false;
        if (statusFilter === 'out' && !isOut) return false;
        if (statusFilter === 'near-expiry' && !isNearExp) return false;
        if (statusFilter === 'in-stock' && (isLow || isOut)) return false;

        if (!searchTerm) return true;
        return (
          p.name.toLowerCase().includes(searchTerm) ||
          p.barcode.toLowerCase().includes(searchTerm) ||
          p.category.toLowerCase().includes(searchTerm) ||
          (p.brand && p.brand.toLowerCase().includes(searchTerm)) ||
          p.id.toLowerCase().includes(searchTerm)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No inventory records matching filter</td></tr>';
        if (paginationContainer) paginationContainer.innerHTML = '';
        return;
      }

      // Pagination math
      const totalPages = Math.ceil(filtered.length / invPageSize);
      if (invCurrentPage > totalPages) invCurrentPage = totalPages;
      if (invCurrentPage < 1) invCurrentPage = 1;

      const startIndex = (invCurrentPage - 1) * invPageSize;
      const paginated = filtered.slice(startIndex, startIndex + invPageSize);

      const canAdjustStock = !window.SMS.Auth || window.SMS.Auth.can('inventory:adjust');
      tbody.innerHTML = paginated.map(p => {
        const isLow = p.quantity <= (p.minStockLevel || 10) && p.quantity > 0;
        const isOut = p.quantity <= 0;
        const isNearExp = SMS.Products && SMS.Products.isNearExpiry ? SMS.Products.isNearExpiry(p.expiryDate) : false;

        let badgeHtml = '<span class="status-badge in-stock">Optimal</span>';
        if (isOut) badgeHtml = '<span class="status-badge out-of-stock">Out of Stock</span>';
        else if (isLow) badgeHtml = `<span class="status-badge low-stock">Low Stock (Min: ${p.minStockLevel})</span>`;

        const totalStockValue = (Number(p.quantity) * Number(p.purchasePrice));

        return `
          <tr>
            <td><strong>${p.id}</strong></td>
            <td>
              <div style="font-weight: 600; color: #172554;">${p.name}</div>
              <small class="text-muted">${p.category} | Brand: <strong>${p.brand || 'N/A'}</strong> | Barcode: ${p.barcode}</small>
            </td>
            <td>
              <span style="font-size: 1rem; font-weight: 700; color: ${isOut ? '#dc2626' : (isLow ? '#d97706' : '#0f172a')}">
                ${p.quantity} units
              </span>
            </td>
            <td>${p.minStockLevel || 10} units</td>
            <td style="font-weight: 600; color: #1e293b;">${currency}${totalStockValue.toLocaleString()}</td>
            <td>
              <div style="display: flex; flex-direction: column; gap: 0.2rem;">
                ${badgeHtml}
                ${isNearExp ? '<span class="status-badge low-stock" style="font-size: 0.65rem;">Near Expiry: ' + p.expiryDate + ' ⚠️</span>' : ''}
              </div>
            </td>
            <td>
              ${canAdjustStock ? `<button class="btn btn-primary btn-sm" onclick="SMS.Inventory.openAdjustModal('${p.id}')">Adjust Stock</button>` : '<span class="text-muted" style="font-size: 0.78rem;">View Only</span>'}
            </td>
          </tr>
        `;
      }).join('');

      // Render Pagination Footer
      if (paginationContainer) {
        const fromNum = startIndex + 1;
        const toNum = Math.min(startIndex + invPageSize, filtered.length);
        paginationContainer.innerHTML = `
          <div class="sms-pagination">
            <div>
              Showing <strong>${fromNum}-${toNum}</strong> of <strong>${filtered.length}</strong> inventory records
            </div>
            <div class="sms-page-controls">
              <button type="button" class="sms-page-btn" ${invCurrentPage === 1 ? 'disabled' : ''} onclick="SMS.Inventory.changePage(1)" title="First Page">«</button>
              <button type="button" class="sms-page-btn" ${invCurrentPage === 1 ? 'disabled' : ''} onclick="SMS.Inventory.changePage(${invCurrentPage - 1})">‹ Prev</button>
              <span style="font-weight: 600; padding: 0 0.5rem;">Page ${invCurrentPage} of ${totalPages}</span>
              <button type="button" class="sms-page-btn" ${invCurrentPage === totalPages ? 'disabled' : ''} onclick="SMS.Inventory.changePage(${invCurrentPage + 1})">Next ›</button>
              <button type="button" class="sms-page-btn" ${invCurrentPage === totalPages ? 'disabled' : ''} onclick="SMS.Inventory.changePage(${totalPages})" title="Last Page">»</button>
            </div>
            <div class="sms-page-size">
              <label for="inv-page-size-select">Per page:</label>
              <select id="inv-page-size-select" onchange="SMS.Inventory.changePageSize(this.value)">
                <option value="50" ${invPageSize === 50 ? 'selected' : ''}>50</option>
                <option value="100" ${invPageSize === 100 ? 'selected' : ''}>100</option>
                <option value="99999" ${invPageSize > 1000 ? 'selected' : ''}>All</option>
              </select>
            </div>
          </div>
        `;
      }
    },

    changePage(newPage) {
      invCurrentPage = newPage;
      this.filterInventory();
      window.scrollTo({ top: 120, behavior: 'smooth' });
    },

    changePageSize(newSize) {
      invPageSize = parseInt(newSize, 10) || 50;
      invCurrentPage = 1;
      this.filterInventory();
    },

    renderMovements() {
      const tbody = document.getElementById('movements-table-body');
      if (!tbody) return;

      const movements = SMS.Storage.getAll(SMS.Storage.collections.MOVEMENTS);
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);

      if (movements.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No stock movement history recorded</td></tr>';
        return;
      }

      tbody.innerHTML = movements.slice(0, 50).map(m => {
        const prod = products.find(p => p.id === m.productId);
        const prodName = prod ? prod.name : m.productId;
        const isPositive = m.type === 'IN';

        return `
          <tr>
            <td><small class="text-muted">${m.date || 'N/A'}</small></td>
            <td><strong>${m.id}</strong></td>
            <td>${prodName}</td>
            <td>
              <span class="status-badge ${isPositive ? 'in-stock' : 'out-of-stock'}">
                ${isPositive ? '+' : '-'}${m.quantity} units (${m.type})
              </span>
            </td>
            <td>${m.reason || 'Manual Adjustment'}</td>
            <td><small class="text-muted">${m.refId || 'N/A'}</small></td>
          </tr>
        `;
      }).join('');
    },

    openAdjustModal(productId) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('inventory:adjust', 'adjust inventory stock')) return;
      const p = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, productId);
      if (!p) return;

      document.getElementById('adjust-prod-id').value = p.id;
      document.getElementById('adjust-prod-name').value = p.name;
      document.getElementById('adjust-current-stock').value = p.quantity;
      document.getElementById('adjust-qty').value = '1';
      document.getElementById('adjust-reason').value = 'Physical stock count reconciliation';

      SMS.App.openModal('stock-adjust-modal');
    },

    saveStockAdjustment() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('inventory:adjust', 'adjust inventory stock')) return;
      const prodId = document.getElementById('adjust-prod-id').value;
      const adjustType = document.getElementById('adjust-type').value; // 'add' or 'subtract'
      const qty = parseInt(document.getElementById('adjust-qty').value, 10);
      const reason = document.getElementById('adjust-reason').value.trim() || 'Manual stock adjustment';

      if (!qty || qty <= 0) {
        SMS.App.showToast('Please enter a valid quantity greater than zero', 'error');
        return;
      }

      const delta = adjustType === 'add' ? qty : -qty;
      const res = SMS.Storage.adjustStock(prodId, delta, reason, 'ADJ-' + Date.now());

      if (!res.success) {
        SMS.App.showToast(res.message, 'error');
        return;
      }

      SMS.App.showToast(`Stock updated! New level: ${res.newQuantity} units`, 'success');
      SMS.App.closeModal('stock-adjust-modal');
      this.renderValuationCards();
      this.renderTable();
      this.renderMovements();
      if (SMS.Products && SMS.Products.renderTable) SMS.Products.renderTable();
      if (SMS.Sales && SMS.Sales.renderProducts) SMS.Sales.renderProducts();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    }
  };

  window.SMS.Inventory = Inventory;
})();
