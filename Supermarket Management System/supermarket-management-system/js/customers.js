/**
 * Supermarket Management System - Customer Module
 * Handles customer CRM, walk-in defaults, purchase logs, loyalty spending summaries
 */

window.SMS = window.SMS || {};

(function () {
  const Customers = {
    initView() {
      this.bindEvents();
      this.renderTable();
    },

    bindEvents() {
      const searchInput = document.getElementById('customer-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => this.renderTable(e.target.value);
      }

      const form = document.getElementById('customer-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveCustomer();
        };
      }
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('customer-table-body');
      if (!tbody) return;

      const customers = SMS.Storage.getAll(SMS.Storage.collections.CUSTOMERS);
      const sales = SMS.Storage.getAll(SMS.Storage.collections.SALES);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = customers.filter(c => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          c.fullName.toLowerCase().includes(term) ||
          (c.phone && c.phone.toLowerCase().includes(term)) ||
          (c.email && c.email.toLowerCase().includes(term)) ||
          c.id.toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No customers found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(c => {
        // Calculate live total purchases from sales
        const custSales = sales.filter(s => s.customerId === c.id);
        const actualSpent = custSales.reduce((sum, s) => sum + (Number(s.grandTotal) || 0), c.totalSpent || 0);

        const isWalkIn = c.id === 'CUST-000';

        return `
          <tr>
            <td><strong>${c.id}</strong></td>
            <td>
              <div style="font-weight: 600; color: #172554;">${c.fullName} ${isWalkIn ? '<span class="status-badge inactive">Default Walk-in</span>' : ''}</div>
              <small class="text-muted">${c.address || 'No address'}</small>
            </td>
            <td>${c.phone || 'N/A'}</td>
            <td><small>${c.email || 'N/A'}</small></td>
            <td><small class="text-muted">${c.registrationDate || 'N/A'}</small></td>
            <td>
              <div style="font-weight: 700; color: #16a34a;">${currency}${actualSpent.toFixed(2)}</div>
              <small class="text-muted">${custSales.length} orders</small>
            </td>
            <td>
              <div style="display: flex; gap: 0.4rem;">
                <button class="btn btn-outline btn-sm" onclick="SMS.Customers.viewHistory('${c.id}')">
                  🛒 Orders
                </button>
                ${!isWalkIn ? `
                  <button class="btn btn-outline btn-sm" onclick="SMS.Customers.openEditModal('${c.id}')">
                    ✏️ Edit
                  </button>
                  <button class="btn btn-danger btn-sm" onclick="SMS.Customers.confirmDelete('${c.id}')">
                    🗑️
                  </button>
                ` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    },

    openAddModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('customers:manage', 'add customers')) return;
      const form = document.getElementById('customer-form');
      if (form) form.reset();

      document.getElementById('cust-modal-title').textContent = 'Add New Customer';
      document.getElementById('cust-id').value = 'CUST-' + Math.floor(100 + Math.random() * 900);
      document.getElementById('cust-reg-date').value = new Date().toISOString().substring(0, 10);

      SMS.App.openModal('customer-modal');
    },

    openEditModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('customers:manage', 'edit customers')) return;
      const c = SMS.Storage.findById(SMS.Storage.collections.CUSTOMERS, id);
      if (!c || c.id === 'CUST-000') return;

      document.getElementById('cust-modal-title').textContent = 'Edit Customer';
      document.getElementById('cust-id').value = c.id;
      document.getElementById('cust-name').value = c.fullName;
      document.getElementById('cust-phone').value = c.phone || '';
      document.getElementById('cust-email').value = c.email || '';
      document.getElementById('cust-address').value = c.address || '';
      document.getElementById('cust-reg-date').value = c.registrationDate || '';

      SMS.App.openModal('customer-modal');
    },

    saveCustomer() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('customers:manage', 'save customer details')) return;
      const id = document.getElementById('cust-id').value.trim();
      const fullName = document.getElementById('cust-name').value.trim();
      const phone = document.getElementById('cust-phone').value.trim();
      const email = document.getElementById('cust-email').value.trim();
      const address = document.getElementById('cust-address').value.trim();
      const registrationDate = document.getElementById('cust-reg-date').value || new Date().toISOString().substring(0, 10);

      if (!fullName) {
        SMS.App.showToast('Please provide customer full name', 'error');
        return;
      }

      const existing = SMS.Storage.findById(SMS.Storage.collections.CUSTOMERS, id);
      if (existing) {
        SMS.Storage.update(SMS.Storage.collections.CUSTOMERS, id, { fullName, phone, email, address, registrationDate });
        SMS.App.showToast('Customer profile updated', 'success');
      } else {
        SMS.Storage.create(SMS.Storage.collections.CUSTOMERS, {
          id, fullName, phone, email, address, registrationDate, totalSpent: 0
        });
        SMS.App.showToast('New customer registered successfully', 'success');
      }

      SMS.App.closeModal('customer-modal');
      this.renderTable();
      if (SMS.Sales && SMS.Sales.populateCustomerSelect) SMS.Sales.populateCustomerSelect();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    },

    confirmDelete(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('customers:manage', 'delete customers')) return;
      if (id === 'CUST-000') {
        SMS.App.showToast('Default Walk-in customer cannot be deleted', 'error');
        return;
      }
      const c = SMS.Storage.findById(SMS.Storage.collections.CUSTOMERS, id);
      if (!c) return;

      if (!confirm(`Delete customer "${c.fullName}"?`)) return;

      SMS.Storage.delete(SMS.Storage.collections.CUSTOMERS, id);
      SMS.App.showToast('Customer deleted', 'warning');
      this.renderTable();
      if (SMS.Sales && SMS.Sales.populateCustomerSelect) SMS.Sales.populateCustomerSelect();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    },

    viewHistory(customerId) {
      const customer = SMS.Storage.findById(SMS.Storage.collections.CUSTOMERS, customerId);
      if (!customer) return;

      const sales = SMS.Storage.getAll(SMS.Storage.collections.SALES).filter(s => s.customerId === customerId);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const content = `
        <div>
          <h3 style="color: #172554; margin-bottom: 0.25rem;">Purchase History: ${customer.fullName}</h3>
          <p class="text-muted" style="font-size: 0.85rem; margin-bottom: 1rem;">Customer ID: ${customer.id} | Phone: ${customer.phone || 'N/A'}</p>
          ${sales.length === 0 ? '<p class="text-muted py-3">No sales transactions logged for this customer yet.</p>' : `
            <table class="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Payment</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${sales.map(s => `
                  <tr>
                    <td><strong>${s.invoiceNumber}</strong></td>
                    <td><small class="text-muted">${s.date}</small></td>
                    <td><span class="status-badge in-stock">${s.paymentMethod}</span></td>
                    <td>${s.itemsCount}</td>
                    <td style="font-weight: 700; color: #16a34a;">${currency}${Number(s.grandTotal).toFixed(2)}</td>
                    <td>
                      <button class="btn btn-outline btn-sm" onclick="SMS.Invoices.viewInvoiceModal('${s.id}')">View</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      `;

      document.getElementById('generic-details-content').innerHTML = content;
      SMS.App.openModal('generic-details-modal');
    }
  };

  window.SMS.Customers = Customers;
})();
