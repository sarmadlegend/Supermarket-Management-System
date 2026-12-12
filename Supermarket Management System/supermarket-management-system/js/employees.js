/**
 * Supermarket Management System - Staff & ACL Management Module
 * Manages Staff profiles, separate Staff usernames & passwords (set by Administrator),
 * and Role-Based Access Control (ACL) permissions.
 */

window.SMS = window.SMS || {};

(function () {
  function esc(str) {
    return window.SMS.Auth ? window.SMS.Auth.escapeHtml(str) : String(str || '');
  }

  function makeSlugUsername(name) {
    const clean = String(name || 'staff')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    return (clean || 'staff') + Math.floor(10 + Math.random() * 89);
  }

  const Employees = {
    initView() {
      this.bindEvents();
      this.renderAdminCard();
      this.populateQuickStaffSelect();
      this.renderTable();
    },

    bindEvents() {
      const searchInput = document.getElementById('employee-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => this.renderTable(e.target.value);
      }

      const form = document.getElementById('employee-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveEmployee();
        };
      }

      const aclForm = document.getElementById('staff-acl-form');
      if (aclForm) {
        aclForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.saveAclCredentials();
        };
      }

      const quickPwdForm = document.getElementById('quick-staff-pwd-form');
      if (quickPwdForm) {
        quickPwdForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleQuickStaffPasswordAssign();
        };
      }

      const quickSelect = document.getElementById('quick-staff-emp-select');
      if (quickSelect) {
        quickSelect.onchange = () => this.syncQuickStaffFields();
      }
    },

    populateQuickStaffSelect() {
      const select = document.getElementById('quick-staff-emp-select');
      if (!select) return;

      const employees = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES) || [];
      const currentVal = select.value;

      select.innerHTML = '';
      if (employees.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '-- No Staff Found --';
        select.appendChild(opt);
        return;
      }

      employees.forEach(emp => {
        const hasLogin = !!emp.hasLogin;
        const opt = document.createElement('option');
        opt.value = emp.id;
        opt.textContent = `${emp.fullName} (@${emp.username || 'unset'}) — ${hasLogin ? 'Password Set' : 'Password Not Set'}`;
        select.appendChild(opt);
      });

      if (currentVal && employees.some(e => e.id === currentVal)) {
        select.value = currentVal;
      }
      this.syncQuickStaffFields();
    },

    syncQuickStaffFields() {
      const select = document.getElementById('quick-staff-emp-select');
      const userInput = document.getElementById('quick-staff-username');
      const roleSelect = document.getElementById('quick-staff-role');
      if (!select) return;

      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, select.value);
      if (!emp) return;
      if (userInput) userInput.value = emp.username || makeSlugUsername(emp.fullName);
      if (roleSelect && window.SMS.Auth && window.SMS.Auth.ROLE_PRESETS[emp.role]) {
        roleSelect.value = emp.role;
      }
    },

    async handleQuickStaffPasswordAssign() {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('assign staff passwords')) return;

      const employeeId = document.getElementById('quick-staff-emp-select')?.value || '';
      const username = (document.getElementById('quick-staff-username')?.value || '').trim();
      const role = document.getElementById('quick-staff-role')?.value || 'Cashier';
      const newPassword = document.getElementById('quick-staff-password')?.value || '';

      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, employeeId);
      if (!emp) {
        SMS.App.showToast('Please select a staff member.', 'error');
        return;
      }
      if (!newPassword || newPassword.length < 4) {
        SMS.App.showToast('Please enter a password (minimum 4 characters) for this staff member.', 'error');
        return;
      }

      const activeAcl = Array.isArray(emp.acl) && emp.acl.length > 0 && emp.role === role
        ? emp.acl
        : ((window.SMS.Auth && window.SMS.Auth.ROLE_PRESETS[role]) || emp.acl || ['pos:access', 'products:view']);

      const res = await window.SMS.Auth.setStaffCredentials({
        employeeId: emp.id,
        username,
        newPassword,
        role,
        acl: activeAcl
      });

      if (!res.success) {
        SMS.App.showToast(res.message || 'Could not assign staff password.', 'error');
        return;
      }

      const pwdInput = document.getElementById('quick-staff-password');
      if (pwdInput) pwdInput.value = '';

      this.populateQuickStaffSelect();
      this.renderTable();
      if (SMS.Sales && SMS.Sales.populateCashierSelect) SMS.Sales.populateCashierSelect();
      SMS.App.showToast(`Separate password assigned for ${emp.fullName} (@${username})!`, 'success');
    },

    renderAdminCard() {
      const card = document.getElementById('admin-account-summary-card');
      if (!card || !window.SMS.Auth) return;

      const admin = window.SMS.Auth.getAdminSummary ? window.SMS.Auth.getAdminSummary() : { fullName: 'Sarmad Ali', username: 'admin', configured: false };
      const isAdmin = window.SMS.Auth.isAdmin();

      card.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem;">
          <div style="display: flex; align-items: center; gap: 0.85rem;">
            <div style="width: 44px; height: 44px; border-radius: 10px; background: linear-gradient(135deg, #10b981, #059669); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1rem;">
              ${esc((admin.fullName || 'SA').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join(''))}
            </div>
            <div>
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <strong style="font-size: 1rem;">${esc(admin.fullName)}</strong>
                <span class="status-badge in-stock" style="font-size: 0.72rem;">Administrator</span>
              </div>
              <div style="font-size: 0.82rem; color: var(--text-muted); margin-top: 2px;">
                Username: <code class="font-mono">@${esc(admin.username)}</code> · Full System Access (Mart Info, Passwords &amp; ACL Control)
              </div>
            </div>
          </div>
          ${isAdmin ? `
            <button type="button" class="btn btn-outline btn-sm" onclick="SMS.Auth.openAdminPasswordModal()">
              🔑 Edit Admin Profile &amp; Password
            </button>
          ` : `
            <span class="text-muted" style="font-size: 0.78rem;">Administrator-Protected Account</span>
          `}
        </div>
      `;
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('employee-table-body');
      if (!tbody) return;
      this.renderAdminCard();

      const employees = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES);
      const isAdmin = window.SMS.Auth && window.SMS.Auth.isAdmin();

      const filtered = employees.filter(emp => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          (emp.fullName && emp.fullName.toLowerCase().includes(term)) ||
          (emp.role && emp.role.toLowerCase().includes(term)) ||
          (emp.username && emp.username.toLowerCase().includes(term)) ||
          (emp.phone && emp.phone.toLowerCase().includes(term)) ||
          (emp.email && emp.email.toLowerCase().includes(term)) ||
          emp.id.toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No staff members found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(emp => {
        const isActive = emp.status === 'Active';
        const hasLogin = !!emp.hasLogin;
        const aclList = Array.isArray(emp.acl) && emp.acl.length > 0
          ? emp.acl
          : ((window.SMS.Auth && window.SMS.Auth.ROLE_PRESETS[emp.role]) || []);

        const permLookup = {};
        if (window.SMS.Auth && window.SMS.Auth.PERMISSIONS) {
          window.SMS.Auth.PERMISSIONS.forEach(p => { permLookup[p.key] = p.label; });
        }
        const previewChips = aclList.slice(0, 3).map(k => `<span class="acl-chip">${esc(permLookup[k] || k)}</span>`).join('');
        const extraCount = aclList.length > 3 ? `<span class="acl-chip">+${aclList.length - 3} more</span>` : '';

        return `
          <tr>
            <td><strong>${esc(emp.id)}</strong></td>
            <td>
              <div style="font-weight: 600;">${esc(emp.fullName)}</div>
              <small class="text-muted">${esc(emp.phone || 'N/A')} · ${esc(emp.email || 'N/A')}</small>
            </td>
            <td>
              <div class="font-mono" style="font-size: 0.82rem; font-weight: 600;">@${esc(emp.username || 'unset')}</div>
              <span class="status-badge ${hasLogin ? 'in-stock' : 'low-stock'}" style="font-size: 0.68rem; margin-top: 2px;">
                ${hasLogin ? 'Login Ready' : 'Password Not Set'}
              </span>
            </td>
            <td>
              <span class="status-badge" style="background: #e0e7ff; color: #3730a3; font-weight: 600;">
                ${esc(emp.role)}
              </span>
            </td>
            <td>
              <div style="max-width: 240px;">
                ${previewChips}${extraCount || '<small class="text-muted">No ACL assigned</small>'}
              </div>
            </td>
            <td>
              <span class="status-badge ${isActive ? 'in-stock' : 'inactive'}">
                ${esc(emp.status || 'Active')}
              </span>
            </td>
            <td>
              <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
                ${isAdmin ? `
                  <button class="btn btn-primary btn-sm" onclick="SMS.Employees.openAclModal('${esc(emp.id)}')" title="Set Username, Separate Password & ACL">
                    🔑 Set Password &amp; ACL
                  </button>
                ` : ''}
                <button class="btn btn-outline btn-sm" onclick="SMS.Employees.openEditModal('${esc(emp.id)}')">
                  ✏️ Edit
                </button>
                <button class="btn btn-danger btn-sm" onclick="SMS.Employees.confirmDelete('${esc(emp.id)}')">
                  🗑️
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    },

    openAddModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('employees:manage', 'add staff members')) return;

      const form = document.getElementById('employee-form');
      if (form) form.reset();

      document.getElementById('emp-modal-title').textContent = 'Add New Staff Member';
      document.getElementById('emp-id').value = 'EMP-' + Math.floor(10 + Math.random() * 90);
      document.getElementById('emp-join-date').value = new Date().toISOString().substring(0, 10);
      document.getElementById('emp-status').value = 'Active';

      SMS.App.openModal('employee-modal');
    },

    openEditModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('employees:manage', 'edit staff members')) return;

      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, id);
      if (!emp) return;

      document.getElementById('emp-modal-title').textContent = 'Edit Staff Member';
      document.getElementById('emp-id').value = emp.id;
      document.getElementById('emp-name').value = emp.fullName;
      document.getElementById('emp-role').value = emp.role;
      document.getElementById('emp-phone').value = emp.phone || '';
      document.getElementById('emp-email').value = emp.email || '';
      document.getElementById('emp-status').value = emp.status || 'Active';
      document.getElementById('emp-join-date').value = emp.joinDate || '';

      SMS.App.openModal('employee-modal');
    },

    saveEmployee() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('employees:manage', 'save staff profiles')) return;

      const id = document.getElementById('emp-id').value.trim();
      const fullName = document.getElementById('emp-name').value.trim();
      const role = document.getElementById('emp-role').value;
      const phone = document.getElementById('emp-phone').value.trim();
      const email = document.getElementById('emp-email').value.trim();
      const status = document.getElementById('emp-status').value;
      const joinDate = document.getElementById('emp-join-date').value || new Date().toISOString().substring(0, 10);

      if (!fullName) {
        SMS.App.showToast('Please provide staff full name', 'error');
        return;
      }

      const existing = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, id);
      if (existing) {
        SMS.Storage.update(SMS.Storage.collections.EMPLOYEES, id, { fullName, role, phone, email, status, joinDate });
        SMS.App.showToast('Staff profile updated successfully', 'success');
      } else {
        const presetAcl = (window.SMS.Auth && window.SMS.Auth.ROLE_PRESETS[role]) || ['pos:access', 'products:view'];
        SMS.Storage.create(SMS.Storage.collections.EMPLOYEES, {
          id,
          fullName,
          role,
          username: makeSlugUsername(fullName),
          hasLogin: false,
          acl: [...presetAcl],
          phone,
          email,
          status,
          joinDate
        });
        SMS.App.showToast('Staff member added! Administrator can now set Login & ACL.', 'success');
      }

      SMS.App.closeModal('employee-modal');
      this.renderTable();
      if (SMS.Sales && SMS.Sales.populateCashierSelect) SMS.Sales.populateCashierSelect();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    },

    openAclModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('configure staff passwords & ACL')) return;

      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, id);
      if (!emp) return;

      const form = document.getElementById('staff-acl-form');
      if (form) form.reset();

      document.getElementById('acl-emp-id').value = emp.id;
      document.getElementById('acl-emp-name').textContent = `${emp.fullName} (${emp.id})`;
      document.getElementById('acl-emp-email').textContent = emp.email || emp.phone || 'Staff Account';
      document.getElementById('acl-username').value = emp.username || makeSlugUsername(emp.fullName);

      const roleSelect = document.getElementById('acl-role-select');
      if (roleSelect) {
        roleSelect.value = SMS.Auth.ROLE_PRESETS[emp.role] ? emp.role : 'Cashier';
      }

      const hint = document.getElementById('acl-password-hint');
      if (hint) {
        hint.textContent = emp.hasLogin
          ? 'Leave password fields blank to keep existing password, or enter a new password to reset it.'
          : 'This staff account needs a password before they can sign into Staff Access.';
      }

      const activeAcl = Array.isArray(emp.acl) && emp.acl.length > 0
        ? emp.acl
        : (SMS.Auth.ROLE_PRESETS[emp.role] || SMS.Auth.ROLE_PRESETS['Cashier']);

      this.renderAclCheckboxes(activeAcl);
      SMS.App.openModal('staff-acl-modal');
    },

    renderAclCheckboxes(selectedPerms = []) {
      const grid = document.getElementById('acl-permissions-grid');
      if (!grid || !window.SMS.Auth) return;

      const selectedSet = new Set(selectedPerms);
      grid.innerHTML = window.SMS.Auth.PERMISSIONS.map(perm => `
        <label class="acl-perm-card">
          <input type="checkbox" class="acl-perm-checkbox" value="${esc(perm.key)}" ${selectedSet.has(perm.key) ? 'checked' : ''} />
          <div>
            <div class="acl-perm-title">${esc(perm.label)}</div>
            <div class="acl-perm-desc">${esc(perm.desc)}</div>
          </div>
        </label>
      `).join('');
    },

    applyAclPreset(roleName) {
      if (!window.SMS.Auth) return;
      const preset = window.SMS.Auth.ROLE_PRESETS[roleName] || window.SMS.Auth.ROLE_PRESETS['Cashier'];
      this.renderAclCheckboxes(preset);
    },

    async saveAclCredentials() {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('save staff passwords & ACL')) return;

      const employeeId = document.getElementById('acl-emp-id')?.value || '';
      const username = document.getElementById('acl-username')?.value.trim() || '';
      const role = document.getElementById('acl-role-select')?.value || 'Cashier';
      const newPassword = document.getElementById('acl-new-password')?.value || '';
      const confirmPassword = document.getElementById('acl-confirm-password')?.value || '';

      if (newPassword || confirmPassword) {
        if (newPassword !== confirmPassword) {
          SMS.App.showToast('Staff password and confirmation do not match.', 'error');
          return;
        }
      }

      const checked = Array.from(document.querySelectorAll('#acl-permissions-grid .acl-perm-checkbox:checked'))
        .map(cb => cb.value);

      const res = await window.SMS.Auth.setStaffCredentials({
        employeeId,
        username,
        newPassword,
        role,
        acl: checked
      });

      if (!res.success) {
        SMS.App.showToast(res.message || 'Failed to update staff credentials.', 'error');
        return;
      }

      SMS.App.closeModal('staff-acl-modal');
      this.renderTable();
      if (SMS.Sales && SMS.Sales.populateCashierSelect) SMS.Sales.populateCashierSelect();
      SMS.App.showToast('Staff username, password & ACL permissions updated!', 'success');
    },

    confirmDelete(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('employees:manage', 'delete staff members')) return;

      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, id);
      if (!emp) return;

      if (!confirm(`Are you sure you want to delete staff member "${emp.fullName}"?`)) return;

      SMS.Storage.delete(SMS.Storage.collections.EMPLOYEES, id);
      SMS.App.showToast('Staff member deleted', 'warning');
      this.renderTable();
      if (SMS.Sales && SMS.Sales.populateCashierSelect) SMS.Sales.populateCashierSelect();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    }
  };

  window.SMS.Employees = Employees;
})();
