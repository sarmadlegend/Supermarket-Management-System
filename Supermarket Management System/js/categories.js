/**
 * Supermarket Management System - Category Module
 * Handles category CRUD, local category thumbnail photography, product count relations, and filtering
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

  function resolveCategoryImage(src) {
    const valid = src && (src.startsWith('/') || src.startsWith('./') || src.startsWith('../') || src.startsWith('http') || src.startsWith('data:image'));
    const target = valid ? src.trim() : DEFAULT_PRODUCT_IMAGE;
    if (window.SMS && window.SMS.Storage && window.SMS.Storage.resolveAssetUrl) {
      return window.SMS.Storage.resolveAssetUrl(target);
    }
    return target;
  }

  const Categories = {
    initView() {
      this.bindEvents();
      this.renderTable();
    },

    bindEvents() {
      const searchInput = document.getElementById('category-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => {
          this.renderTable(e.target.value);
        };
      }

      const form = document.getElementById('category-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveCategory();
        };
      }
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('category-table-body');
      if (!tbody) return;

      const categories = SMS.Storage.getAll(SMS.Storage.collections.CATEGORIES);
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);

      const filtered = categories.filter(c => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          String(c.name || '').toLowerCase().includes(term) ||
          (c.description && c.description.toLowerCase().includes(term)) ||
          String(c.id || '').toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">No categories found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(cat => {
        const prodCount = products.filter(p => p.category === cat.name).length;
        const thumbSrc = resolveCategoryImage(cat.image);

        return `
          <tr>
            <td><strong>${escapeHtml(cat.id)}</strong></td>
            <td>
              <div style="display: flex; align-items: center; gap: 0.65rem;">
                <img src="${escapeHtml(thumbSrc)}" class="cat-thumb-img" alt="${escapeHtml(cat.name)}" loading="lazy" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />
                <div>
                  <div style="font-weight: 700;">${escapeHtml(cat.icon || '📦')} ${escapeHtml(cat.name)}</div>
                  <small class="text-muted">${escapeHtml(cat.description || '')}</small>
                </div>
              </div>
            </td>
            <td>
              <span class="status-badge ${prodCount > 0 ? 'in-stock' : 'inactive'}">
                ${prodCount} products
              </span>
            </td>
            <td>
              <button type="button" class="btn btn-outline btn-sm btn-cat-view-products" data-cat-name="${escapeHtml(cat.name)}">
                View Products
              </button>
            </td>
            <td>
              <div style="display: flex; gap: 0.4rem;">
                <button type="button" class="btn btn-outline btn-sm" onclick="SMS.Categories.openEditModal('${escapeHtml(cat.id)}')">
                  ✏️ Edit
                </button>
                <button type="button" class="btn btn-danger btn-sm" onclick="SMS.Categories.confirmDelete('${escapeHtml(cat.id)}')">
                  🗑️
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('.btn-cat-view-products').forEach(btn => {
        btn.onclick = () => {
          const catName = btn.getAttribute('data-cat-name') || '';
          this.viewProducts(catName);
        };
      });
    },

    openAddModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('categories:manage', 'add categories')) return;
      const form = document.getElementById('category-form');
      if (form) form.reset();
      document.getElementById('cat-modal-title').textContent = 'Add New Category';
      document.getElementById('cat-id').value = 'CAT-' + String(Math.floor(10 + Math.random() * 90));
      const catImgInput = document.getElementById('cat-image');
      if (catImgInput) catImgInput.value = DEFAULT_PRODUCT_IMAGE;
      SMS.App.openModal('category-modal');
    },

    openEditModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('categories:manage', 'edit categories')) return;
      const cat = SMS.Storage.findById(SMS.Storage.collections.CATEGORIES, id);
      if (!cat) return;

      document.getElementById('cat-modal-title').textContent = 'Edit Category';
      document.getElementById('cat-id').value = cat.id;
      document.getElementById('cat-name').value = cat.name;
      document.getElementById('cat-icon').value = cat.icon || '📦';
      const catImgInput = document.getElementById('cat-image');
      if (catImgInput) catImgInput.value = cat.image || DEFAULT_PRODUCT_IMAGE;
      document.getElementById('cat-desc').value = cat.description || '';

      SMS.App.openModal('category-modal');
    },

    saveCategory() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('categories:manage', 'save category changes')) return;
      const id = document.getElementById('cat-id').value.trim();
      const name = document.getElementById('cat-name').value.trim();
      const icon = document.getElementById('cat-icon').value.trim() || '📦';
      const image = document.getElementById('cat-image')?.value.trim() || DEFAULT_PRODUCT_IMAGE;
      const description = document.getElementById('cat-desc').value.trim();

      if (!name) {
        SMS.App.showToast('Please enter category name', 'error');
        return;
      }

      const existing = SMS.Storage.findById(SMS.Storage.collections.CATEGORIES, id);
      if (existing) {
        SMS.Storage.update(SMS.Storage.collections.CATEGORIES, id, { name, icon, image, description });
        SMS.App.showToast('Category updated successfully', 'success');
      } else {
        SMS.Storage.create(SMS.Storage.collections.CATEGORIES, { id, name, icon, image, description });
        SMS.App.showToast('New category added successfully', 'success');
      }

      SMS.App.closeModal('category-modal');
      this.renderTable();
      if (SMS.Products && SMS.Products.populateCategorySelect) {
        SMS.Products.populateCategorySelect();
        if (SMS.Products.renderCategoryPills) SMS.Products.renderCategoryPills();
      }
      if (SMS.Sales && SMS.Sales.populateCategoryPills) {
        SMS.Sales.populateCategoryPills();
      }
      if (SMS.Dashboard && SMS.Dashboard.update) {
        SMS.Dashboard.update();
      }
    },

    confirmDelete(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('categories:manage', 'delete categories')) return;
      const cat = SMS.Storage.findById(SMS.Storage.collections.CATEGORIES, id);
      if (!cat) return;

      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const linkedProducts = products.filter(p => p.category === cat.name);
      if (linkedProducts.length > 0) {
        if (!confirm(`Warning: ${linkedProducts.length} products belong to '${cat.name}'. Are you sure you want to delete this category?`)) {
          return;
        }
      } else {
        if (!confirm(`Are you sure you want to delete category "${cat.name}"?`)) return;
      }

      SMS.Storage.delete(SMS.Storage.collections.CATEGORIES, id);
      SMS.App.showToast('Category deleted', 'warning');
      this.renderTable();
      if (SMS.Products && SMS.Products.populateCategorySelect) {
        SMS.Products.populateCategorySelect();
        if (SMS.Products.renderCategoryPills) SMS.Products.renderCategoryPills();
      }
      if (SMS.Sales && SMS.Sales.populateCategoryPills) {
        SMS.Sales.populateCategoryPills();
      }
      if (SMS.Dashboard && SMS.Dashboard.update) {
        SMS.Dashboard.update();
      }
    },

    viewProducts(categoryName) {
      SMS.App.navigateTo('products');
      const catFilter = document.getElementById('product-category-filter');
      if (catFilter) {
        catFilter.value = categoryName;
        catFilter.dispatchEvent(new Event('change'));
      }
    }
  };

  window.SMS.Categories = Categories;
})();
