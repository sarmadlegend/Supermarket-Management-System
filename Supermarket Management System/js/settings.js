/**
 * Supermarket Management System - Settings Module
 * Store profile, currency & tax settings, NTN/STRN FBR credentials, JSON backup export & restore, demo data reset
 */

window.SMS = window.SMS || {};

(function () {
  const Settings = {
    initView() {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('access Mart Settings')) {
        SMS.App.navigateTo(window.SMS.Auth.getFirstAllowedView());
        return;
      }
      this.loadSettings();
      this.bindEvents();
      if (window.SMS.Auth && window.SMS.Auth.populateAdminSecurityForm) {
        window.SMS.Auth.populateAdminSecurityForm();
      }
    },

    initTheme() {
      const saved = this.getTheme();
      this.applyTheme(saved, false);
    },

    getTheme() {
      try {
        const local = localStorage.getItem('SMS_THEME');
        if (local === 'dark' || local === 'light') return local;
        const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
        return settings.theme === 'dark' ? 'dark' : 'light';
      } catch (e) {
        return 'light';
      }
    },

    setTheme(themeName, showToast = true) {
      const theme = themeName === 'dark' ? 'dark' : 'light';
      try {
        localStorage.setItem('SMS_THEME', theme);
        const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
        settings.theme = theme;
        SMS.Storage.set(SMS.Storage.collections.SETTINGS, settings);
      } catch (e) {}

      this.applyTheme(theme, showToast);
    },

    toggleTheme() {
      const current = this.getTheme();
      const nextTheme = current === 'dark' ? 'light' : 'dark';
      this.setTheme(nextTheme, true);
    },

    applyTheme(theme, showToast = false) {
      const isDark = (theme === 'dark');
      if (isDark) {
        document.body.classList.add('dark-mode');
        document.documentElement.classList.add('dark-mode');
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.body.classList.remove('dark-mode');
        document.documentElement.classList.remove('dark-mode');
        document.documentElement.setAttribute('data-theme', 'light');
      }

      // Update Settings View Segmented Controls
      const btnLight = document.getElementById('btn-theme-light');
      const btnDark = document.getElementById('btn-theme-dark');
      if (btnLight) btnLight.classList.toggle('active', !isDark);
      if (btnDark) btnDark.classList.toggle('active', isDark);

      // Update Settings View Toggle Switch
      const toggleSwitch = document.getElementById('setting-dark-mode-toggle');
      if (toggleSwitch) toggleSwitch.checked = isDark;

      // Update Topbar Theme Toggle Button & Icons
      const sunIcon = document.getElementById('topbar-theme-icon-sun');
      const moonIcon = document.getElementById('topbar-theme-icon-moon');
      const topbarBtn = document.getElementById('btn-topbar-theme-toggle');
      if (sunIcon) sunIcon.style.display = isDark ? 'block' : 'none';
      if (moonIcon) moonIcon.style.display = isDark ? 'none' : 'block';
      if (topbarBtn) {
        topbarBtn.setAttribute('title', isDark ? 'Switch to Light Mode' : 'Switch to Charcoal Dark Mode');
      }

      if (showToast && SMS.App && SMS.App.showToast) {
        const msg = isDark
          ? 'Charcoal & Slate Dark Mode enabled (پریمیم ڈارک موڈ)'
          : 'Light Mode enabled (لائٹ موڈ)';
        SMS.App.showToast(msg, 'info');
      }
    },

    loadSettings() {
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};

      this.setValue('setting-store-name', settings.storeName || 'Al-Madina Supermarket & Cash & Carry');
      this.setValue('setting-store-logo', settings.storeLogo || '🛒');
      this.setValue('setting-store-address', settings.storeAddress || 'Main Boulevard, Gulberg III, Lahore, Pakistan');
      this.setValue('setting-store-phone', settings.phone || '+92 (42) 3587-0099');
      this.setValue('setting-store-email', settings.email || 'info@almadinasupermarket.com.pk');
      this.setValue('setting-currency', settings.currency || 'Rs. ');
      this.setValue('setting-tax', settings.taxPercentage ?? 10);
      this.setValue('setting-low-stock-threshold', settings.lowStockThreshold || 15);
      this.setValue('setting-ntn', settings.ntnNumber || '4210982-5');
      this.setValue('setting-strn', settings.strnNumber || '32-77-8761-234-56');
      this.setValue('setting-pos-reg', settings.posRegNumber || 'FBR-POS-0941');
      this.setValue('setting-receipt-footer', settings.receiptFooter || 'شکریہ! تشریف لانے کا شکریہ (Thank you for shopping with us!)');

      // Update theme UI controls
      this.applyTheme(this.getTheme(), false);

      // Also update topbar title
      const topTitle = document.getElementById('topbar-store-name');
      if (topTitle) topTitle.textContent = settings.storeName || 'Al-Madina Supermarket';
    },

    setValue(elemId, value) {
      const el = document.getElementById(elemId);
      if (el) el.value = value;
    },

    bindEvents() {
      const form = document.getElementById('settings-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveSettings();
        };
      }

      // JSON Backup Download
      const backupBtn = document.getElementById('btn-export-backup');
      if (backupBtn) {
        backupBtn.onclick = () => this.exportBackup();
      }

      // JSON Restore Upload
      const restoreInput = document.getElementById('backup-file-input');
      if (restoreInput) {
        restoreInput.onchange = (e) => this.handleRestoreFile(e);
      }

      // Reset to Default Demo Data
      const resetBtn = document.getElementById('btn-reset-demo-data');
      if (resetBtn) {
        resetBtn.onclick = () => this.resetDemoData();
      }
    },

    saveSettings() {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('modify Mart Information')) return;

      const newSettings = {
        storeName: document.getElementById('setting-store-name')?.value.trim() || 'Al-Madina Supermarket',
        storeLogo: document.getElementById('setting-store-logo')?.value.trim() || '🛒',
        storeAddress: document.getElementById('setting-store-address')?.value.trim() || '',
        phone: document.getElementById('setting-store-phone')?.value.trim() || '',
        email: document.getElementById('setting-store-email')?.value.trim() || '',
        currency: document.getElementById('setting-currency')?.value.trim() || 'Rs. ',
        taxPercentage: parseFloat(document.getElementById('setting-tax')?.value) || 0,
        lowStockThreshold: parseInt(document.getElementById('setting-low-stock-threshold')?.value, 10) || 15,
        ntnNumber: document.getElementById('setting-ntn')?.value.trim() || '4210982-5',
        strnNumber: document.getElementById('setting-strn')?.value.trim() || '32-77-8761-234-56',
        posRegNumber: document.getElementById('setting-pos-reg')?.value.trim() || 'FBR-POS-0941',
        receiptFooter: document.getElementById('setting-receipt-footer')?.value.trim() || '',
        theme: this.getTheme()
      };

      SMS.Storage.set(SMS.Storage.collections.SETTINGS, newSettings);
      SMS.App.showToast('Mart information & settings updated successfully!', 'success');

      // Refresh topbar and other components
      const topTitle = document.getElementById('topbar-store-name');
      if (topTitle) topTitle.textContent = newSettings.storeName;

      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
      if (SMS.Sales && SMS.Sales.renderCart) SMS.Sales.renderCart();
    },

    exportBackup() {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('export system backup')) return;

      const jsonStr = SMS.Storage.exportData();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pak_supermarket_backup_${new Date().toISOString().substring(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      SMS.App.showToast('Full system backup JSON file downloaded!', 'success');
    },

    handleRestoreFile(e) {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('restore system backup')) {
        if (e && e.target) e.target.value = '';
        return;
      }

      const file = e.target.files[0];
      if (!file) return;

      if (!confirm('Warning: Restoring backup data will replace your current supermarket records. Continue?')) {
        e.target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = async (event) => {
        const content = event.target.result;
        const res = await SMS.Storage.importData(content);
        if (res.success) {
          await SMS.Storage.flushPendingSync();
          SMS.App.showToast('Data restored successfully! Reloading views...', 'success');
          setTimeout(() => {
            window.location.reload();
          }, 800);
        } else {
          SMS.App.showToast('Failed to parse backup JSON file: ' + res.message, 'error');
        }
      };
      reader.readAsText(file);
    },

    async resetDemoData() {
      if (window.SMS.Auth && !window.SMS.Auth.requireAdmin('reset system data')) return;

      if (!confirm('Are you sure you want to reset all supermarket products, transactions, and settings to the initial Pakistani supermarket dataset?')) {
        return;
      }

      await SMS.Storage.resetToDefault();
      await SMS.Storage.flushPendingSync();
      SMS.App.showToast('Reset to authentic Pakistani supermarket dataset completed!', 'success');
      setTimeout(() => {
        window.location.reload();
      }, 600);
    }
  };

  window.SMS.Settings = Settings;
})();
