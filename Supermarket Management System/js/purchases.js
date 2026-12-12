/**
 * Supermarket Management System - Purchase Management Module
 * Manages PO creation, supplier restock lines, auto inventory increments & purchase invoices
 */

window.SMS = window.SMS || {};

(function () {
  let purchaseOrderItems = []; // [{ productId, productName, purchasePrice, quantity, total }]

  const Purchases = {
    initView() {
      this.populateSupplierSelect();
      this.populateProductSelect();
      this.bindEvents();
      this.renderTable();
    },

    populateSupplierSelect() {
      const select = document.getElementById('po-supplier-select');
      if (!select) return;
      const suppliers = SMS.Storage.getAll(SMS.Storage.collections.SUPPLIERS);
      select.innerHTML = '<option value="">-- Choose Supplier --</option>';
      suppliers.forEach(s => {
        select.innerHTML += `<option value="${s.id}">${s.companyName} (${s.name})</option>`;
      });
    },

    populateProductSelect() {
      const select = document.getElementById('po-product-select');
      if (!select) return;
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      select.innerHTML = '<option value="">-- Choose Product to Order --</option>';
      products.forEach(p => {
        select.innerHTML += `<option value="${p.id}" data-cost="${p.purchasePrice}">${p.name} (Cost: ${currency}${p.purchasePrice})</option>`;
      });
    },

    bindEvents() {
      const productSelect = document.getElementById('po-product-select');
      if (productSelect) {
        productSelect.onchange = (e) => {
          const opt = e.target.selectedOptions[0];
          const cost = opt ? opt.getAttribute('data-cost') : '0';
          const costInput = document.getElementById('po-item-cost');
          if (costInput) costInput.value = cost || '0';
        };
      }

      const addItemBtn = document.getElementById('btn-add-po-item');
      if (addItemBtn) {
        addItemBtn.onclick = () => this.addItemToPO();
      }

      const searchInput = document.getElementById('purchase-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => this.renderTable(e.target.value);
      }
    },

    openCreateModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('purchases:manage', 'create purchase orders')) return;
      purchaseOrderItems = [];
      this.populateSupplierSelect();
      this.populateProductSelect();
      document.getElementById('po-number').value = 'PO-' + new Date().getFullYear() + '-' + Math.floor(100 + Math.random() * 900);
      document.getElementById('po-notes').value = '';
      this.renderPOLines();
      SMS.App.openModal('purchase-order-modal');
    },

    addItemToPO() {
      const prodSelect = document.getElementById('po-product-select');
      const prodId = prodSelect.value;
      const cost = parseFloat(document.getElementById('po-item-cost').value) || 0;
      const qty = parseInt(document.getElementById('po-item-qty').value, 10) || 0;

      if (!prodId) {
        SMS.App.showToast('Please select a product to restock', 'error');
        return;
      }
      if (qty <= 0) {
        SMS.App.showToast('Please enter a valid quantity greater than 0', 'error');
        return;
      }

      const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, prodId);
      if (!product) return;

      const existingIndex = purchaseOrderItems.findIndex(i => i.productId === prodId);
      if (existingIndex !== -1) {
        purchaseOrderItems[existingIndex].quantity += qty;
        purchaseOrderItems[existingIndex].purchasePrice = cost;
        purchaseOrderItems[existingIndex].total = purchaseOrderItems[existingIndex].quantity * cost;
      } else {
        purchaseOrderItems.push({
          productId: prodId,
          productName: product.name,
          purchasePrice: cost,
          quantity: qty,
          total: qty * cost
        });
      }

      // Reset item inputs
      prodSelect.value = '';
      document.getElementById('po-item-cost').value = '0';
      document.getElementById('po-item-qty').value = '10';

      this.renderPOLines();
      SMS.App.showToast(`Added ${product.name} (${qty} units) to order`, 'success');
    },

    removePOLine(index) {
      purchaseOrderItems.splice(index, 1);
      this.renderPOLines();
    },

    renderPOLines() {
      const tbody = document.getElementById('po-items-table-body');
      const totalSpan = document.getElementById('po-grand-total');
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      if (!tbody) return;

      let grandTotal = 0;
      if (purchaseOrderItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-3 text-muted">No items added to this purchase order yet</td></tr>';
      } else {
        tbody.innerHTML = purchaseOrderItems.map((item, idx) => {
          grandTotal += item.total;
          return `
            <tr>
              <td><strong>${item.productName}</strong></td>
              <td>${currency}${item.purchasePrice.toFixed(2)}</td>
              <td>${item.quantity} units</td>
              <td style="font-weight: 700; color: #16a34a;">${currency}${item.total.toFixed(2)}</td>
              <td>
                <button type="button" class="btn btn-danger btn-sm" onclick="SMS.Purchases.removePOLine(${idx})">✖</button>
              </td>
            </tr>
          `;
        }).join('');
      }

      if (totalSpan) totalSpan.textContent = currency + grandTotal.toFixed(2);
    },

    confirmSavePurchase() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('purchases:manage', 'receive purchase orders')) return;
      const supplierId = document.getElementById('po-supplier-select').value;
      const poNumber = document.getElementById('po-number').value.trim();
      const notes = document.getElementById('po-notes').value.trim();

      if (!supplierId) {
        SMS.App.showToast('Please select a supplier', 'error');
        return;
      }
      if (purchaseOrderItems.length === 0) {
        SMS.App.showToast('Please add at least one product line to order', 'error');
        return;
      }

      const supplier = SMS.Storage.findById(SMS.Storage.collections.SUPPLIERS, supplierId);
      const totalCost = purchaseOrderItems.reduce((acc, item) => acc + item.total, 0);
      const purchaseId = 'PUR-' + Date.now();
      const dateStr = new Date().toISOString().replace('T', ' ').substring(0, 19);

      // 1. Save Purchase
      const purchaseRecord = {
        id: purchaseId,
        invoiceNumber: poNumber,
        supplierId,
        supplierName: supplier ? supplier.companyName : 'Supplier',
        date: dateStr,
        totalCost,
        status: 'Received',
        notes
      };
      SMS.Storage.create(SMS.Storage.collections.PURCHASES, purchaseRecord);

      // 2. Save Purchase Items & 3. Automatically Increase Product Inventory
      const allPurchaseItems = SMS.Storage.getAll(SMS.Storage.collections.PURCHASE_ITEMS);
      purchaseOrderItems.forEach(item => {
        allPurchaseItems.push({
          purchaseId,
          productId: item.productId,
          productName: item.productName,
          purchasePrice: item.purchasePrice,
          quantity: item.quantity,
          total: item.total
        });

        // Automatically increase product stock
        SMS.Storage.adjustStock(
          item.productId,
          item.quantity,
          `Purchase Order ${poNumber} from ${supplier ? supplier.companyName : ''}`,
          purchaseId
        );

        // Optionally update purchasePrice on product if changed
        const currentProd = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, item.productId);
        if (currentProd && currentProd.purchasePrice !== item.purchasePrice) {
          SMS.Storage.update(SMS.Storage.collections.PRODUCTS, item.productId, { purchasePrice: item.purchasePrice });
        }
      });
      SMS.Storage.set(SMS.Storage.collections.PURCHASE_ITEMS, allPurchaseItems);

      SMS.App.showToast(`Purchase order ${poNumber} received! Stock automatically updated.`, 'success');
      SMS.App.closeModal('purchase-order-modal');

      // Refresh relevant views
      this.renderTable();
      if (SMS.Inventory && SMS.Inventory.renderTable) {
        SMS.Inventory.renderTable();
        SMS.Inventory.renderMovements();
      }
      if (SMS.Products && SMS.Products.renderTable) SMS.Products.renderTable();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('purchase-table-body');
      if (!tbody) return;

      const purchases = SMS.Storage.getAll(SMS.Storage.collections.PURCHASES);
      const purchaseItems = SMS.Storage.getAll(SMS.Storage.collections.PURCHASE_ITEMS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = purchases.filter(p => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          p.invoiceNumber.toLowerCase().includes(term) ||
          p.supplierName.toLowerCase().includes(term) ||
          p.id.toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No purchase records found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(p => {
        const items = purchaseItems.filter(item => item.purchaseId === p.id);
        const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

        return `
          <tr>
            <td><strong>${p.invoiceNumber}</strong></td>
            <td><small class="text-muted">${p.date}</small></td>
            <td>
              <div style="font-weight: 600;">${p.supplierName}</div>
            </td>
            <td>${itemCount} units (${items.length} line items)</td>
            <td style="font-weight: 700; color: #16a34a;">${currency}${Number(p.totalCost).toFixed(2)}</td>
            <td>
              <span class="status-badge in-stock">Received</span>
            </td>
            <td>
              <button class="btn btn-outline btn-sm" onclick="SMS.Purchases.viewPurchaseDetails('${p.id}')">
                📄 Details
              </button>
            </td>
          </tr>
        `;
      }).join('');
    },

    viewPurchaseDetails(purchaseId) {
      const purchase = SMS.Storage.findById(SMS.Storage.collections.PURCHASES, purchaseId);
      if (!purchase) return;

      const items = SMS.Storage.getAll(SMS.Storage.collections.PURCHASE_ITEMS).filter(i => i.purchaseId === purchaseId);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const content = `
        <div style="font-family: inherit;">
          <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 0.75rem; margin-bottom: 1rem;">
            <div>
              <h3 style="color: #172554;">Purchase Order: ${purchase.invoiceNumber}</h3>
              <p class="text-muted" style="font-size: 0.85rem;">Supplier: <strong>${purchase.supplierName}</strong></p>
            </div>
            <div style="text-align: right;">
              <span class="status-badge in-stock">Status: ${purchase.status}</span>
              <p class="text-muted" style="font-size: 0.8rem; margin-top: 0.25rem;">${purchase.date}</p>
            </div>
          </div>
          <table class="data-table" style="margin-bottom: 1rem;">
            <thead>
              <tr>
                <th>Product</th>
                <th>Unit Cost</th>
                <th>Quantity</th>
                <th>Line Total</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(it => `
                <tr>
                  <td><strong>${it.productName}</strong></td>
                  <td>${currency}${Number(it.purchasePrice).toFixed(2)}</td>
                  <td>${it.quantity}</td>
                  <td>${currency}${Number(it.total).toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr>
                <th colspan="3" style="text-align: right; font-size: 0.95rem;">Total Cost:</th>
                <th style="font-size: 1.1rem; color: #16a34a;">${currency}${Number(purchase.totalCost).toFixed(2)}</th>
              </tr>
            </tfoot>
          </table>
          ${purchase.notes ? `<p class="text-muted" style="font-size: 0.85rem;">Notes: ${purchase.notes}</p>` : ''}
        </div>
      `;

      document.getElementById('generic-details-content').innerHTML = content;
      SMS.App.openModal('generic-details-modal');
    }
  };

  window.SMS.Purchases = Purchases;
})();
