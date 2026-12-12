/**
 * Supermarket Management System - Supplier Module
 * Handles supplier CRUD, search, contact profiles, and linked purchase orders
 */

window.SMS = window.SMS || {};

(function () {
  const Suppliers = {
    initView() {
      this.bindEvents();
      this.renderTable();
    },

    bindEvents() {
      const searchInput = document.getElementById('supplier-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => {
          this.renderTable(e.target.value);
        };
      }

      const form = document.getElementById('supplier-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveSupplier();
        };
      }
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('supplier-table-body');
      if (!tbody) return;

      const suppliers = SMS.Storage.getAll(SMS.Storage.collections.SUPPLIERS);
      const purchases = SMS.Storage.getAll(SMS.Storage.collections.PURCHASES);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = suppliers.filter(s => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          s.name.toLowerCase().includes(term) ||
          s.companyName.toLowerCase().includes(term) ||
          (s.phone && s.phone.toLowerCase().includes(term)) ||
          (s.email && s.email.toLowerCase().includes(term)) ||
          s.id.toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No suppliers found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(s => {
        const supplierPurchases = purchases.filter(p => p.supplierId === s.id);
        const totalPurchased = supplierPurchases.reduce((acc, p) => acc + (Number(p.totalCost) || 0), 0);

        return `
          <tr>
            <td><strong>${s.id}</strong></td>
            <td>
              <div style="font-weight: 600; color: #172554;">${s.name}</div>
              <small class="text-muted">${s.companyName}</small>
            </td>
            <td>
              <div>📞 ${s.phone || 'N/A'}</div>
              <small class="text-muted">✉️ ${s.email || 'N/A'}</small>
            </td>
            <td><small>${s.address || 'N/A'}</small></td>
            <td>
              <div style="font-weight: 700; color: #16a34a;">${currency}${totalPurchased.toFixed(2)}</div>
              <small class="text-muted">${supplierPurchases.length} orders</small>
            </td>
            <td>
              <div style="display: flex; gap: 0.4rem;">
                <button class="btn btn-outline btn-sm" onclick="SMS.Suppliers.openEditModal('${s.id}')">
                  ✏️ Edit
                </button>
                <button class="btn btn-danger btn-sm" onclick="SMS.Suppliers.confirmDelete('${s.id}')">
                  🗑️
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    },

    openAddModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('suppliers:manage', 'add suppliers')) return;
      const form = document.getElementById('supplier-form');
      if (form) form.reset();

      document.getElementById('supplier-modal-title').textContent = 'Add New Supplier';
      document.getElementById('sup-id').value = 'SUP-' + Math.floor(10 + Math.random() * 90);
      document.getElementById('sup-reg-date').value = new Date().toISOString().substring(0, 10);

      SMS.App.openModal('supplier-modal');
    },

    openEditModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('suppliers:manage', 'edit suppliers')) return;
      const s = SMS.Storage.findById(SMS.Storage.collections.SUPPLIERS, id);
      if (!s) return;

      document.getElementById('supplier-modal-title').textContent = 'Edit Supplier';
      document.getElementById('sup-id').value = s.id;
      document.getElementById('sup-name').value = s.name;
      document.getElementById('sup-company').value = s.companyName;
      document.getElementById('sup-phone').value = s.phone || '';
      document.getElementById('sup-email').value = s.email || '';
      document.getElementById('sup-address').value = s.address || '';
      document.getElementById('sup-reg-date').value = s.registrationDate || '';

      SMS.App.openModal('supplier-modal');
    },

    saveSupplier() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('suppliers:manage', 'save supplier details')) return;
      const id = document.getElementById('sup-id').value.trim();
      const name = document.getElementById('sup-name').value.trim();
      const companyName = document.getElementById('sup-company').value.trim();
      const phone = document.getElementById('sup-phone').value.trim();
      const email = document.getElementById('sup-email').value.trim();
      const address = document.getElementById('sup-address').value.trim();
      const registrationDate = document.getElementById('sup-reg-date').value || new Date().toISOString().substring(0, 10);

      if (!name || !companyName) {
        SMS.App.showToast('Please provide Supplier Name and Company Name', 'error');
        return;
      }

      const existing = SMS.Storage.findById(SMS.Storage.collections.SUPPLIERS, id);
      if (existing) {
        SMS.Storage.update(SMS.Storage.collections.SUPPLIERS, id, { name, companyName, phone, email, address, registrationDate });
        SMS.App.showToast('Supplier updated successfully', 'success');
      } else {
        SMS.Storage.create(SMS.Storage.collections.SUPPLIERS, { id, name, companyName, phone, email, address, registrationDate });
        SMS.App.showToast('Supplier added successfully', 'success');
      }

      SMS.App.closeModal('supplier-modal');
      this.renderTable();
      if (SMS.Purchases && SMS.Purchases.populateSupplierSelect) SMS.Purchases.populateSupplierSelect();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    },

    confirmDelete(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('suppliers:manage', 'delete suppliers')) return;
      const s = SMS.Storage.findById(SMS.Storage.collections.SUPPLIERS, id);
      if (!s) return;

      if (!confirm(`Are you sure you want to delete supplier "${s.companyName}"?`)) return;

      SMS.Storage.delete(SMS.Storage.collections.SUPPLIERS, id);
      SMS.App.showToast('Supplier removed', 'warning');
      this.renderTable();
      if (SMS.Purchases && SMS.Purchases.populateSupplierSelect) SMS.Purchases.populateSupplierSelect();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    }
  };

  window.SMS.Suppliers = Suppliers;
})();
