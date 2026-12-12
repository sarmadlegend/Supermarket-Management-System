/**
 * Supermarket Management System - Discount Module
 * Manages promotional campaigns, % / fixed rules, product/category targets, date validity
 */

window.SMS = window.SMS || {};

(function () {
  const Discounts = {
    initView() {
      this.bindEvents();
      this.renderTable();
    },

    bindEvents() {
      const searchInput = document.getElementById('discount-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => this.renderTable(e.target.value);
      }

      const form = document.getElementById('discount-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveDiscount();
        };
      }

      const targetTypeSelect = document.getElementById('dsc-target-type');
      if (targetTypeSelect) {
        targetTypeSelect.onchange = (e) => {
          const val = e.target.value;
          const targetValGroup = document.getElementById('dsc-target-val-group');
          const targetValLabel = document.getElementById('dsc-target-val-label');
          const targetValInput = document.getElementById('dsc-target-val');

          if (val === 'all') {
            targetValGroup.style.display = 'none';
          } else {
            targetValGroup.style.display = 'block';
            targetValLabel.textContent = val === 'category' ? 'Category Name' : 'Product Barcode or ID';
          }
        };
      }
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('discount-table-body');
      if (!tbody) return;

      const discounts = SMS.Storage.getAll(SMS.Storage.collections.DISCOUNTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = discounts.filter(d => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          d.code.toLowerCase().includes(term) ||
          d.name.toLowerCase().includes(term) ||
          d.targetType.toLowerCase().includes(term) ||
          (d.targetValue && d.targetValue.toLowerCase().includes(term))
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No discount coupons found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(d => {
        const valText = d.type === 'percentage' ? `${d.value}% OFF` : `${currency}${Number(d.value).toFixed(2)} OFF`;
        const scopeText = d.targetType === 'all' ? 'All Items' : `${d.targetType.toUpperCase()}: ${d.targetValue}`;

        return `
          <tr>
            <td>
              <code style="font-weight: 700; background: #e0f2fe; color: #0369a1; padding: 3px 8px; border-radius: 4px; font-size: 0.9rem;">
                ${d.code}
              </code>
            </td>
            <td><strong>${d.name}</strong></td>
            <td><span style="font-weight: 700; color: #16a34a;">${valText}</span></td>
            <td><small class="text-muted">${scopeText}</small></td>
            <td><small>${d.startDate || 'Any'} to ${d.endDate || 'Any'}</small></td>
            <td>
              <span class="status-badge ${d.isActive ? 'in-stock' : 'inactive'}">
                ${d.isActive ? 'Active' : 'Disabled'}
              </span>
            </td>
            <td>
              <div style="display: flex; gap: 0.4rem;">
                <button class="btn btn-outline btn-sm" onclick="SMS.Discounts.toggleActive('${d.id}')">
                  ${d.isActive ? 'Disable' : 'Enable'}
                </button>
                <button class="btn btn-outline btn-sm" onclick="SMS.Discounts.openEditModal('${d.id}')">
                  ✏️
                </button>
                <button class="btn btn-danger btn-sm" onclick="SMS.Discounts.confirmDelete('${d.id}')">
                  🗑️
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    },

    toggleActive(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('discounts:manage', 'toggle discount status')) return;
      const d = SMS.Storage.findById(SMS.Storage.collections.DISCOUNTS, id);
      if (!d) return;

      SMS.Storage.update(SMS.Storage.collections.DISCOUNTS, id, { isActive: !d.isActive });
      SMS.App.showToast(`Coupon ${d.code} ${!d.isActive ? 'activated' : 'disabled'}`, 'info');
      this.renderTable();
    },

    openAddModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('discounts:manage', 'create discounts')) return;
      const form = document.getElementById('discount-form');
      if (form) form.reset();

      document.getElementById('dsc-modal-title').textContent = 'Create New Discount';
      document.getElementById('dsc-id').value = 'DSC-' + Math.floor(10 + Math.random() * 90);
      document.getElementById('dsc-code').value = 'PROMO' + Math.floor(10 + Math.random() * 90);
      document.getElementById('dsc-start-date').value = new Date().toISOString().substring(0, 10);
      document.getElementById('dsc-end-date').value = new Date(Date.now() + 30 * 86400000).toISOString().substring(0, 10);
      document.getElementById('dsc-target-val-group').style.display = 'none';

      SMS.App.openModal('discount-modal');
    },

    openEditModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('discounts:manage', 'edit discounts')) return;
      const d = SMS.Storage.findById(SMS.Storage.collections.DISCOUNTS, id);
      if (!d) return;

      document.getElementById('dsc-modal-title').textContent = 'Edit Discount';
      document.getElementById('dsc-id').value = d.id;
      document.getElementById('dsc-code').value = d.code;
      document.getElementById('dsc-name').value = d.name;
      document.getElementById('dsc-type').value = d.type;
      document.getElementById('dsc-val').value = d.value;
      document.getElementById('dsc-target-type').value = d.targetType;
      document.getElementById('dsc-target-val').value = d.targetValue || '';
      document.getElementById('dsc-start-date').value = d.startDate || '';
      document.getElementById('dsc-end-date').value = d.endDate || '';
      document.getElementById('dsc-active').checked = !!d.isActive;

      const targetGroup = document.getElementById('dsc-target-val-group');
      if (d.targetType === 'all') {
        targetGroup.style.display = 'none';
      } else {
        targetGroup.style.display = 'block';
        document.getElementById('dsc-target-val-label').textContent = d.targetType === 'category' ? 'Category Name' : 'Product Barcode or ID';
      }

      SMS.App.openModal('discount-modal');
    },

    saveDiscount() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('discounts:manage', 'save discounts')) return;
      const id = document.getElementById('dsc-id').value.trim();
      const code = document.getElementById('dsc-code').value.trim().toUpperCase();
      const name = document.getElementById('dsc-name').value.trim();
      const type = document.getElementById('dsc-type').value;
      const value = parseFloat(document.getElementById('dsc-val').value) || 0;
      const targetType = document.getElementById('dsc-target-type').value;
      const targetValue = document.getElementById('dsc-target-val').value.trim();
      const startDate = document.getElementById('dsc-start-date').value;
      const endDate = document.getElementById('dsc-end-date').value;
      const isActive = document.getElementById('dsc-active').checked;

      if (!code || !name || value <= 0) {
        SMS.App.showToast('Please enter coupon code, campaign name and positive discount value', 'error');
        return;
      }

      const existing = SMS.Storage.findById(SMS.Storage.collections.DISCOUNTS, id);
      const payload = {
        id, code, name, type, value, targetType, targetValue, startDate, endDate, isActive
      };

      if (existing) {
        SMS.Storage.update(SMS.Storage.collections.DISCOUNTS, id, payload);
        SMS.App.showToast('Discount updated', 'success');
      } else {
        SMS.Storage.create(SMS.Storage.collections.DISCOUNTS, payload);
        SMS.App.showToast('New discount promo created', 'success');
      }

      SMS.App.closeModal('discount-modal');
      this.renderTable();
    },

    confirmDelete(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('discounts:manage', 'delete discounts')) return;
      const d = SMS.Storage.findById(SMS.Storage.collections.DISCOUNTS, id);
      if (!d) return;

      if (!confirm(`Delete discount promo "${d.code}"?`)) return;

      SMS.Storage.delete(SMS.Storage.collections.DISCOUNTS, id);
      SMS.App.showToast('Discount deleted', 'warning');
      this.renderTable();
    }
  };

  window.SMS.Discounts = Discounts;
})();
