/**
 * Supermarket Management System - Product Module
 * Complete Offline Retail Product Catalog Management:
 * - Table View & E-Commerce Grid View with local WebP photography
 * - Search, Category Thumbnail Pills, Brand Filter, Stock Filter, Sorting
 * - Product Specification Quick-View Modal & POS Quick-Add
 * - Admin Local Photo Upload (/api/products/upload-image), Replace & Restore Default
 */

window.SMS = window.SMS || {};

(function () {
  const DEFAULT_PRODUCT_IMAGE = '/assets/products/default-product.webp';
  let currentProductImage = DEFAULT_PRODUCT_IMAGE;
  let editingDefaultImage = DEFAULT_PRODUCT_IMAGE;
  let editingPreviousImage = DEFAULT_PRODUCT_IMAGE;
  let currentPage = 1;
  let pageSize = 25; // 25, 50, 100, or 99999 for All
  let currentViewMode = 'table'; // 'table' or 'grid'

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isImagePath(src) {
    if (!src || typeof src !== 'string') return false;
    const trimmed = src.trim();
    return (
      trimmed.startsWith('/') ||
      trimmed.startsWith('./') ||
      trimmed.startsWith('../') ||
      trimmed.startsWith('assets/') ||
      trimmed.startsWith('public/') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('data:image/')
    );
  }

  function resolveProductImage(src) {
    const target = isImagePath(src) ? src.trim() : DEFAULT_PRODUCT_IMAGE;
    if (window.SMS && window.SMS.Storage && window.SMS.Storage.resolveAssetUrl) {
      return window.SMS.Storage.resolveAssetUrl(target);
    }
    return target;
  }

  function getAuthHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = window.SMS.Auth && window.SMS.Auth.getAuthToken ? window.SMS.Auth.getAuthToken() : null;
    if (token && token !== 'LOCAL_SESSION') {
      headers['X-Mart-Session'] = token;
    }
    return headers;
  }

  function setUploadStatus(msg, color = '#64748b') {
    const el = document.getElementById('prod-upload-status');
    if (el) {
      el.textContent = msg;
      el.style.color = color;
    }
  }

  async function cleanupUnusedUpload(oldPath, nextPath, excludeProdId) {
    if (!oldPath || oldPath === nextPath) return;
    if (!oldPath.startsWith('/assets/products/uploads/')) return;
    const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
    const stillUsed = products.some(p => p.id !== excludeProdId && p.image === oldPath);
    if (stillUsed) return;

    try {
      await fetch('/api/products/delete-uploaded-image', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ imagePath: oldPath })
      });
    } catch {
      // Ignore cleanup error in offline/local fallback mode
    }
  }

  const Products = {
    escapeHtml,
    resolveProductImage,

    initView() {
      this.populateCategorySelect();
      this.populateBrandFilter();
      this.renderCategoryPills();
      this.bindEvents();
      this.renderProductsView();
    },

    populateCategorySelect() {
      const filterSelect = document.getElementById('product-category-filter');
      const formSelect = document.getElementById('prod-category');
      const categories = SMS.Storage.getAll(SMS.Storage.collections.CATEGORIES);

      if (filterSelect) {
        const currentVal = filterSelect.value;
        filterSelect.innerHTML = '<option value="">All Categories (تمام کیٹیگریز)</option>';
        categories.forEach(c => {
          filterSelect.innerHTML += `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`;
        });
        filterSelect.value = currentVal || '';
      }

      if (formSelect) {
        const currentVal = formSelect.value;
        formSelect.innerHTML = '<option value="">-- Select Category --</option>';
        categories.forEach(c => {
          formSelect.innerHTML += `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`;
        });
        formSelect.value = currentVal || '';
      }
    },

    populateBrandFilter() {
      const brandSelect = document.getElementById('product-brand-filter');
      if (!brandSelect) return;

      const selectedCategory = document.getElementById('product-category-filter')?.value || '';
      const currentBrand = brandSelect.value;
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);

      const brandSet = new Set();
      products.forEach(p => {
        if (selectedCategory && p.category !== selectedCategory) return;
        if (p.brand && String(p.brand).trim()) {
          brandSet.add(String(p.brand).trim());
        }
      });

      const brands = Array.from(brandSet).sort((a, b) => a.localeCompare(b));
      brandSelect.innerHTML = '<option value="">All Brands</option>';
      brands.forEach(b => {
        brandSelect.innerHTML += `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`;
      });

      brandSelect.value = brands.includes(currentBrand) ? currentBrand : '';
    },

    renderCategoryPills() {
      const bar = document.getElementById('product-category-pills-bar');
      if (!bar) return;

      const categories = SMS.Storage.getAll(SMS.Storage.collections.CATEGORIES);
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const selectedCat = document.getElementById('product-category-filter')?.value || '';

      const counts = {};
      products.forEach(p => {
        counts[p.category] = (counts[p.category] || 0) + 1;
      });

      let html = `
        <button type="button" class="prod-cat-chip ${selectedCat === '' ? 'active' : ''}" data-cat="">
          <span>🏪 All Departments (${products.length})</span>
        </button>
      `;

      categories.forEach(c => {
        const cnt = counts[c.name] || 0;
        const isActive = selectedCat === c.name ? 'active' : '';
        const thumbHtml = isImagePath(c.image)
          ? `<img src="${escapeHtml(resolveProductImage(c.image))}" class="prod-cat-thumb" alt="${escapeHtml(c.name)}" loading="lazy" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this,true);}else{this.style.display='none';}" />`
          : `<span>${escapeHtml(c.icon || '📦')}</span>`;

        html += `
          <button type="button" class="prod-cat-chip ${isActive}" data-cat="${escapeHtml(c.name)}">
            ${thumbHtml}
            <span>${escapeHtml(c.name)} (${cnt})</span>
          </button>
        `;
      });

      bar.innerHTML = html;

      bar.querySelectorAll('.prod-cat-chip').forEach(btn => {
        btn.onclick = () => {
          const catName = btn.getAttribute('data-cat') || '';
          const catFilter = document.getElementById('product-category-filter');
          if (catFilter) catFilter.value = catName;
          currentPage = 1;
          this.populateBrandFilter();
          this.renderCategoryPills();
          this.filterProducts();
        };
      });
    },

    bindEvents() {
      const searchInput = document.getElementById('product-search-input');
      const catFilter = document.getElementById('product-category-filter');
      const brandFilter = document.getElementById('product-brand-filter');
      const stockFilter = document.getElementById('product-stock-filter');
      const sortSelect = document.getElementById('product-sort-select');

      if (searchInput) {
        searchInput.oninput = () => {
          currentPage = 1;
          this.filterProducts();
        };
      }

      if (catFilter) {
        catFilter.onchange = () => {
          currentPage = 1;
          this.populateBrandFilter();
          this.renderCategoryPills();
          this.filterProducts();
        };
      }

      if (brandFilter) {
        brandFilter.onchange = () => {
          currentPage = 1;
          this.filterProducts();
        };
      }

      if (stockFilter) {
        stockFilter.onchange = () => {
          currentPage = 1;
          this.filterProducts();
        };
      }

      if (sortSelect) {
        sortSelect.onchange = () => {
          currentPage = 1;
          this.filterProducts();
        };
      }

      const form = document.getElementById('product-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          this.saveProduct();
        };
      }

      // Local or custom image path input
      const imageUrlInput = document.getElementById('prod-image-url');
      if (imageUrlInput) {
        imageUrlInput.oninput = (e) => {
          const val = e.target.value.trim();
          currentProductImage = val ? val : DEFAULT_PRODUCT_IMAGE;
          this.updateImagePreview(currentProductImage);
          setUploadStatus(val ? 'Custom path set' : 'Using default fallback photo');
        };
      }

      // Local photo upload handler -> saves directly to project /assets/products/uploads/
      const imageFileInput = document.getElementById('prod-image-file');
      if (imageFileInput) {
        imageFileInput.onchange = (e) => {
          const file = e.target.files && e.target.files[0];
          if (file) {
            this.handleLocalPhotoUpload(file, imageFileInput);
          }
        };
      }

      const restoreBtn = document.getElementById('btn-prod-restore-photo');
      if (restoreBtn) {
        restoreBtn.onclick = () => {
          currentProductImage = editingDefaultImage || DEFAULT_PRODUCT_IMAGE;
          if (imageUrlInput) imageUrlInput.value = currentProductImage;
          this.updateImagePreview(currentProductImage);
          setUploadStatus('Restored catalog default photo', '#059669');
        };
      }

      const removeBtn = document.getElementById('btn-prod-remove-photo');
      if (removeBtn) {
        removeBtn.onclick = () => {
          currentProductImage = DEFAULT_PRODUCT_IMAGE;
          if (imageUrlInput) imageUrlInput.value = DEFAULT_PRODUCT_IMAGE;
          this.updateImagePreview(DEFAULT_PRODUCT_IMAGE);
          setUploadStatus('Photo reset to fallback placeholder', '#d97706');
        };
      }

      // Generate Auto Product ID & Barcode
      const autoIdBtn = document.getElementById('btn-auto-prod-id');
      if (autoIdBtn) {
        autoIdBtn.onclick = () => {
          const newId = 'PRD-' + Math.floor(1000 + Math.random() * 9000);
          document.getElementById('prod-id').value = newId;
          if (!document.getElementById('prod-barcode').value) {
            document.getElementById('prod-barcode').value = '896400' + Math.floor(100000 + Math.random() * 900000);
          }
        };
      }
    },

    async handleLocalPhotoUpload(file, inputEl) {
      const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
      if (file.type && !allowedTypes.includes(file.type)) {
        SMS.App.showToast('Please select a PNG, JPG, or WebP image file.', 'error');
        if (inputEl) inputEl.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        SMS.App.showToast('Image file must be 5 MB or smaller.', 'error');
        if (inputEl) inputEl.value = '';
        return;
      }

      setUploadStatus('Uploading photo locally...', '#0284c7');

      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve(ev.target.result);
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      }).catch(() => null);

      if (!dataUrl) {
        setUploadStatus('Failed to read image file', '#dc2626');
        SMS.App.showToast('Could not read selected image file.', 'error');
        if (inputEl) inputEl.value = '';
        return;
      }

      const productId = (document.getElementById('prod-id')?.value || 'product').trim();
      const urlInput = document.getElementById('prod-image-url');

      try {
        const res = await fetch('/api/products/upload-image', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ dataUrl, productId })
        });
        const contentType = String(res.headers.get('content-type') || '').toLowerCase();

        if (!contentType.includes('application/json')) {
          // Pure static fallback without Express server
          currentProductImage = dataUrl;
          if (urlInput) urlInput.value = '';
          this.updateImagePreview(currentProductImage);
          setUploadStatus('Saved inline (static mode)', '#059669');
          return;
        }

        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.success || !payload.imagePath) {
          setUploadStatus(payload.message || 'Upload rejected', '#dc2626');
          SMS.App.showToast(payload.message || 'Failed to upload product image.', 'error');
          if (inputEl) inputEl.value = '';
          return;
        }

        currentProductImage = payload.imagePath;
        if (urlInput) urlInput.value = payload.imagePath;
        this.updateImagePreview(currentProductImage);
        setUploadStatus('Saved in local project storage ✓', '#059669');
        SMS.App.showToast('Product photo uploaded & stored locally!', 'success');
      } catch {
        currentProductImage = dataUrl;
        if (urlInput) urlInput.value = '';
        this.updateImagePreview(currentProductImage);
        setUploadStatus('Stored locally (offline mode)', '#059669');
      } finally {
        if (inputEl) inputEl.value = '';
      }
    },

    setViewMode(mode) {
      currentViewMode = mode;
      const btnTable = document.getElementById('btn-prod-view-table');
      const btnGrid = document.getElementById('btn-prod-view-grid');
      const tableWrapper = document.getElementById('product-table-wrapper');
      const gridWrapper = document.getElementById('product-grid-wrapper');

      if (mode === 'grid') {
        if (btnTable) btnTable.classList.remove('active');
        if (btnGrid) btnGrid.classList.add('active');
        if (tableWrapper) tableWrapper.style.display = 'none';
        if (gridWrapper) gridWrapper.style.display = 'grid';
      } else {
        if (btnGrid) btnGrid.classList.remove('active');
        if (btnTable) btnTable.classList.add('active');
        if (gridWrapper) gridWrapper.style.display = 'none';
        if (tableWrapper) tableWrapper.style.display = 'block';
      }

      this.renderProductsView();
    },

    updateImagePreview(imgSrc) {
      const preview = document.getElementById('prod-image-preview');
      if (!preview) return;
      const resolved = resolveProductImage(imgSrc);
      preview.innerHTML = `<img src="${escapeHtml(resolved)}" style="width: 100%; height: 100%; object-fit: contain; border-radius: 6px;" alt="Product" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />`;
    },

    filterProducts() {
      this.renderProductsView();
    },

    renderTable() {
      this.renderProductsView();
    },

    renderProductsView() {
      const searchTerm = (document.getElementById('product-search-input')?.value || '').toLowerCase().trim();
      const categoryFilter = document.getElementById('product-category-filter')?.value || '';
      const brandFilter = document.getElementById('product-brand-filter')?.value || '';
      const stockFilter = document.getElementById('product-stock-filter')?.value || 'all';
      const sortSelect = document.getElementById('product-sort-select')?.value || 'default';

      const tbody = document.getElementById('product-table-body');
      const gridWrapper = document.getElementById('product-grid-wrapper');
      const paginationContainer = document.getElementById('product-pagination-container');

      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const sidebarCount = document.getElementById('sidebar-product-count');
      if (sidebarCount) sidebarCount.textContent = products.length;

      let filtered = products.filter(p => {
        if (categoryFilter && p.category !== categoryFilter) return false;
        if (brandFilter && (p.brand || '') !== brandFilter) return false;

        if (stockFilter === 'in' && p.quantity < 15) return false;
        if (stockFilter === 'low' && (p.quantity <= 0 || p.quantity >= 15)) return false;
        if (stockFilter === 'out' && p.quantity > 0) return false;

        if (!searchTerm) return true;
        return (
          String(p.name || '').toLowerCase().includes(searchTerm) ||
          String(p.barcode || '').toLowerCase().includes(searchTerm) ||
          String(p.brand || '').toLowerCase().includes(searchTerm) ||
          String(p.category || '').toLowerCase().includes(searchTerm) ||
          String(p.subcategory || '').toLowerCase().includes(searchTerm) ||
          String(p.unit || '').toLowerCase().includes(searchTerm) ||
          String(p.id || '').toLowerCase().includes(searchTerm)
        );
      });

      if (sortSelect === 'price-asc') {
        filtered.sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice));
      } else if (sortSelect === 'price-desc') {
        filtered.sort((a, b) => Number(b.sellingPrice) - Number(a.sellingPrice));
      } else if (sortSelect === 'name-asc') {
        filtered.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      } else if (sortSelect === 'stock-desc') {
        filtered.sort((a, b) => Number(b.quantity) - Number(a.quantity));
      } else if (sortSelect === 'stock-asc') {
        filtered.sort((a, b) => Number(a.quantity) - Number(b.quantity));
      }

      if (filtered.length === 0) {
        if (tbody) tbody.innerHTML = '<tr><td colspan="8" class="text-center py-5 text-muted">No products found matching criteria</td></tr>';
        if (gridWrapper) gridWrapper.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 3rem 1rem; color: #64748b;"><div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🔍</div><p style="font-weight: 600;">No products match your filter</p><small>Try adjusting the search keyword, brand, or category filter</small></div>';
        if (paginationContainer) paginationContainer.innerHTML = '';
        return;
      }

      const totalPages = Math.ceil(filtered.length / pageSize);
      if (currentPage > totalPages) currentPage = totalPages;
      if (currentPage < 1) currentPage = 1;

      const startIndex = (currentPage - 1) * pageSize;
      const paginated = filtered.slice(startIndex, startIndex + pageSize);

      const canManageProducts = !window.SMS.Auth || window.SMS.Auth.can('products:manage');
      const canAccessBarcode = !window.SMS.Auth || window.SMS.Auth.can('barcode:access');
      const canAccessPos = !window.SMS.Auth || window.SMS.Auth.can('pos:access');

      // 1. Render Table View
      if (tbody) {
        tbody.innerHTML = paginated.map(p => {
          const isLow = p.quantity <= (p.minStockLevel || 15) && p.quantity > 0;
          const isOut = p.quantity <= 0;
          const statusClass = isOut ? 'out-of-stock' : (isLow ? 'low-stock' : 'in-stock');
          const statusText = isOut ? 'Out of Stock' : (isLow ? `Low (${p.quantity})` : `In Stock (${p.quantity})`);
          const imgUrl = resolveProductImage(p.image);
          const safeId = escapeHtml(p.id);
          const safeName = escapeHtml(p.name);
          const safeBrand = escapeHtml(p.brand || '');
          const safeUnit = escapeHtml(p.unit || '');

          return `
            <tr>
              <td>
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                  <img src="${escapeHtml(imgUrl)}" class="table-prod-img clickable-prod-trigger" loading="lazy" alt="${safeName}" onclick="SMS.Products.openDetailModal('${safeId}')" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />
                  <div>
                    <div class="clickable-prod-trigger" onclick="SMS.Products.openDetailModal('${safeId}')" style="font-weight: 600; color: var(--text-main); line-height: 1.3;">${safeName}</div>
                    <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">
                      SKU: <span class="font-mono">${safeId}</span>
                      ${safeBrand ? ` · Brand: <strong>${safeBrand}</strong>` : ''}
                      ${safeUnit ? ` · ${safeUnit}` : ''}
                    </div>
                  </div>
                </div>
              </td>
              <td><span style="font-weight: 500; font-size: 0.82rem;">${escapeHtml(p.category)}</span></td>
              <td><code class="barcode-badge">${escapeHtml(p.barcode)}</code></td>
              <td class="font-mono text-muted">${escapeHtml(currency)}${Number(p.purchasePrice).toLocaleString()}</td>
              <td class="font-mono" style="font-weight: 700; color: #059669; font-size: 0.95rem;">${escapeHtml(currency)}${Number(p.sellingPrice).toLocaleString()}</td>
              <td>
                <span class="status-badge ${statusClass}">${statusText}</span>
              </td>
              <td>
                <small style="color: ${this.isNearExpiry(p.expiryDate) ? '#dc2626; font-weight: 700;' : '#64748b;'}">
                  ${escapeHtml(p.expiryDate || 'N/A')} ${this.isNearExpiry(p.expiryDate) ? '⚠️' : ''}
                </small>
              </td>
              <td>
                <div style="display: flex; gap: 0.3rem;">
                  <button class="btn btn-outline btn-sm btn-icon" title="View Product Details" onclick="SMS.Products.openDetailModal('${safeId}')">👁️</button>
                  ${canAccessPos && !isOut ? `<button class="btn btn-outline btn-sm btn-icon" title="Add to POS Cart" onclick="SMS.Products.quickAddToCart('${safeId}')">🛒</button>` : ''}
                  ${canAccessBarcode ? `<button class="btn btn-outline btn-sm btn-icon" title="Print Barcode Label" onclick="SMS.Barcode.previewAndSelect('${safeId}'); SMS.App.navigateTo('barcode');">🏷️</button>` : ''}
                  ${canManageProducts ? `<button class="btn btn-outline btn-sm btn-icon" title="Edit Product & Photo" onclick="SMS.Products.openEditModal('${safeId}')">✏️</button>` : ''}
                  ${canManageProducts ? `<button class="btn btn-danger btn-sm btn-icon" title="Delete Product" onclick="SMS.Products.confirmDelete('${safeId}')">🗑️</button>` : ''}
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }

      // 2. Render E-Commerce Card Grid View
      if (gridWrapper) {
        gridWrapper.innerHTML = paginated.map(p => {
          const isLow = p.quantity <= (p.minStockLevel || 15) && p.quantity > 0;
          const isOut = p.quantity <= 0;
          const statusText = isOut ? 'Out of Stock' : (isLow ? `Low Stock (${p.quantity})` : `${p.quantity} units in stock`);
          const statusColor = isOut ? '#dc2626' : (isLow ? '#d97706' : '#059669');
          const imgUrl = resolveProductImage(p.image);
          const safeId = escapeHtml(p.id);
          const safeName = escapeHtml(p.name);
          const safeBrand = escapeHtml(p.brand || '');

          return `
            <div class="ecom-card">
              <div class="ecom-img-box clickable-prod-trigger" onclick="SMS.Products.openDetailModal('${safeId}')">
                ${safeBrand ? `<span class="ecom-brand-tag">${safeBrand}</span>` : ''}
                <img src="${escapeHtml(imgUrl)}" alt="${safeName}" loading="lazy" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />
              </div>
              <div class="ecom-body">
                <div class="ecom-category">${escapeHtml(p.category)}${p.unit ? ` · ${escapeHtml(p.unit)}` : ''}</div>
                <h4 class="ecom-title clickable-prod-trigger" title="${safeName}" onclick="SMS.Products.openDetailModal('${safeId}')">${safeName}</h4>
                <div class="ecom-sku">Barcode: <span class="font-mono">${escapeHtml(p.barcode)}</span></div>
                <div class="ecom-price-row">
                  <div>
                    <span class="ecom-price font-mono">${escapeHtml(currency)}${Number(p.sellingPrice).toLocaleString()}</span>
                    <small class="ecom-cost font-mono">Cost: ${escapeHtml(currency)}${Number(p.purchasePrice).toLocaleString()}</small>
                  </div>
                  <span class="ecom-stock" style="color: ${statusColor}; font-weight: 600;">
                    ${statusText}
                  </span>
                </div>
                <div class="ecom-actions">
                  <button type="button" class="btn btn-outline btn-sm" style="flex: 1;" onclick="SMS.Products.openDetailModal('${safeId}')" title="View Details">👁️ Details</button>
                  ${canAccessPos && !isOut ? `<button type="button" class="btn btn-accent btn-sm" onclick="SMS.Products.quickAddToCart('${safeId}')" title="Add to POS Cart">🛒</button>` : ''}
                  ${canManageProducts ? `<button type="button" class="btn btn-outline btn-sm" onclick="SMS.Products.openEditModal('${safeId}')" title="Edit Product & Photo">✏️</button>` : ''}
                  ${canAccessBarcode ? `<button type="button" class="btn btn-outline btn-sm" onclick="SMS.Barcode.previewAndSelect('${safeId}'); SMS.App.navigateTo('barcode');" title="Print Barcode">🏷️</button>` : ''}
                  ${canManageProducts ? `<button type="button" class="btn btn-danger btn-sm" onclick="SMS.Products.confirmDelete('${safeId}')" title="Delete Product">🗑️</button>` : ''}
                </div>
              </div>
            </div>
          `;
        }).join('');
      }

      // 3. Render Pagination Footer
      if (paginationContainer) {
        const fromNum = startIndex + 1;
        const toNum = Math.min(startIndex + pageSize, filtered.length);
        paginationContainer.innerHTML = `
          <div class="sms-pagination">
            <div>
              Showing <strong>${fromNum}-${toNum}</strong> of <strong>${filtered.length}</strong> products
            </div>
            <div class="sms-page-controls">
              <button type="button" class="sms-page-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="SMS.Products.changePage(1)" title="First Page">«</button>
              <button type="button" class="sms-page-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="SMS.Products.changePage(${currentPage - 1})">‹ Prev</button>
              <span style="font-weight: 600; padding: 0 0.5rem;">Page ${currentPage} of ${totalPages}</span>
              <button type="button" class="sms-page-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="SMS.Products.changePage(${currentPage + 1})">Next ›</button>
              <button type="button" class="sms-page-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="SMS.Products.changePage(${totalPages})" title="Last Page">»</button>
            </div>
            <div class="sms-page-size">
              <label for="prod-page-size-select">Per page:</label>
              <select id="prod-page-size-select" onchange="SMS.Products.changePageSize(this.value)">
                <option value="25" ${pageSize === 25 ? 'selected' : ''}>25</option>
                <option value="50" ${pageSize === 50 ? 'selected' : ''}>50</option>
                <option value="100" ${pageSize === 100 ? 'selected' : ''}>100</option>
                <option value="99999" ${pageSize > 1000 ? 'selected' : ''}>All</option>
              </select>
            </div>
          </div>
        `;
      }
    },

    quickAddToCart(productId) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('pos:access', 'add items to POS cart')) return;
      if (SMS.Sales && SMS.Sales.addToCart) {
        SMS.Sales.addToCart(productId, true);
        const p = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, productId);
        if (p) {
          SMS.App.showToast(`Added "${p.name}" to POS Cart!`, 'success');
        }
      }
    },

    openDetailModal(id) {
      const p = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, id);
      if (!p) return;

      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      const imgUrl = resolveProductImage(p.image);
      const isLow = p.quantity <= (p.minStockLevel || 15) && p.quantity > 0;
      const isOut = p.quantity <= 0;
      const statusText = isOut ? 'Out of Stock' : (isLow ? `Low Stock (${p.quantity} left)` : `In Stock (${p.quantity} ${p.unit || 'units'})`);
      const statusBadge = isOut ? 'out-of-stock' : (isLow ? 'low-stock' : 'in-stock');

      const titleEl = document.getElementById('prod-detail-modal-title');
      if (titleEl) titleEl.textContent = p.name || 'Product Specification';

      const bodyEl = document.getElementById('prod-detail-modal-body');
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div class="prod-detail-grid">
            <div class="prod-detail-photo">
              <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.name)}" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />
            </div>
            <div>
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.35rem;">
                <span class="status-badge ${statusBadge}">${statusText}</span>
                ${p.brand ? `<span class="acl-chip">${escapeHtml(p.brand)}</span>` : ''}
                ${p.subcategory ? `<span class="acl-chip">${escapeHtml(p.subcategory)}</span>` : ''}
              </div>
              <h2 style="font-size: 1.15rem; font-weight: 800; color: var(--text-main); line-height: 1.3; margin-bottom: 0.4rem;">
                ${escapeHtml(p.name)}
              </h2>
              <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 0.5rem;">
                ${escapeHtml(p.description || 'Quality supermarket retail product packaged for everyday household needs.')}
              </p>

              <div class="prod-detail-meta-grid">
                <div class="prod-detail-meta-item">
                  <div class="prod-detail-meta-label">Sample Selling Price</div>
                  <div class="prod-detail-meta-value font-mono" style="color: #059669; font-size: 1.05rem;">${escapeHtml(currency)}${Number(p.sellingPrice).toLocaleString()}</div>
                </div>
                <div class="prod-detail-meta-item">
                  <div class="prod-detail-meta-label">Sample Purchase Cost</div>
                  <div class="prod-detail-meta-value font-mono">${escapeHtml(currency)}${Number(p.purchasePrice).toLocaleString()}</div>
                </div>
                <div class="prod-detail-meta-item">
                  <div class="prod-detail-meta-label">Department / Category</div>
                  <div class="prod-detail-meta-value">${escapeHtml(p.category)}</div>
                </div>
                <div class="prod-detail-meta-item">
                  <div class="prod-detail-meta-label">Unit / Pack Size</div>
                  <div class="prod-detail-meta-value">${escapeHtml(p.unit || 'Standard Unit')}</div>
                </div>
                <div class="prod-detail-meta-item">
                  <div class="prod-detail-meta-label">SKU &amp; Barcode</div>
                  <div class="prod-detail-meta-value font-mono">${escapeHtml(p.id)} · ${escapeHtml(p.barcode)}</div>
                </div>
                <div class="prod-detail-meta-item">
                  <div class="prod-detail-meta-label">Expiry Date</div>
                  <div class="prod-detail-meta-value">${escapeHtml(p.expiryDate || 'N/A')}</div>
                </div>
              </div>
            </div>
          </div>
        `;
      }

      const canManage = !window.SMS.Auth || window.SMS.Auth.can('products:manage');
      const canPos = !window.SMS.Auth || window.SMS.Auth.can('pos:access');

      const editBtn = document.getElementById('btn-detail-edit-product');
      if (editBtn) {
        editBtn.style.display = canManage ? 'inline-flex' : 'none';
        editBtn.onclick = () => {
          SMS.App.closeModal('product-detail-modal');
          this.openEditModal(p.id);
        };
      }

      const addCartBtn = document.getElementById('btn-detail-add-cart');
      if (addCartBtn) {
        addCartBtn.style.display = canPos ? 'inline-flex' : 'none';
        addCartBtn.disabled = isOut;
        addCartBtn.textContent = isOut ? 'Out of Stock' : '🛒 Add to POS Cart';
        addCartBtn.onclick = () => {
          this.quickAddToCart(p.id);
        };
      }

      SMS.App.openModal('product-detail-modal');
    },

    changePage(newPage) {
      currentPage = newPage;
      this.renderProductsView();
      window.scrollTo({ top: 120, behavior: 'smooth' });
    },

    changePageSize(newSize) {
      pageSize = parseInt(newSize, 10) || 25;
      currentPage = 1;
      this.renderProductsView();
    },

    isNearExpiry(dateStr) {
      if (!dateStr) return false;
      const exp = new Date(dateStr);
      const now = new Date();
      const diffDays = (exp - now) / (1000 * 60 * 60 * 24);
      return diffDays <= 30;
    },

    openAddModal() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('products:manage', 'add products')) return;
      const form = document.getElementById('product-form');
      if (form) form.reset();
      this.populateCategorySelect();

      currentProductImage = DEFAULT_PRODUCT_IMAGE;
      editingDefaultImage = DEFAULT_PRODUCT_IMAGE;
      editingPreviousImage = DEFAULT_PRODUCT_IMAGE;

      const urlInput = document.getElementById('prod-image-url');
      if (urlInput) urlInput.value = DEFAULT_PRODUCT_IMAGE;
      const unitInput = document.getElementById('prod-unit');
      if (unitInput) unitInput.value = '1 Pack';

      this.updateImagePreview(currentProductImage);
      setUploadStatus('Upload PNG/JPG/WebP or keep default', '#64748b');

      document.getElementById('prod-modal-title').textContent = 'Add New Supermarket Product';
      document.getElementById('prod-id').value = 'PRD-' + Math.floor(1000 + Math.random() * 9000);
      document.getElementById('prod-barcode').value = '896400' + Math.floor(100000 + Math.random() * 900000);
      document.getElementById('prod-min-stock').value = '15';

      SMS.App.openModal('product-modal');
    },

    openEditModal(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('products:manage', 'edit products')) return;
      const p = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, id);
      if (!p) return;

      this.populateCategorySelect();
      document.getElementById('prod-modal-title').textContent = 'Edit Product & Photo';
      document.getElementById('prod-id').value = p.id;
      document.getElementById('prod-name').value = p.name;
      document.getElementById('prod-barcode').value = p.barcode;
      document.getElementById('prod-category').value = p.category;
      document.getElementById('prod-brand').value = p.brand || '';
      document.getElementById('prod-desc').value = p.description || '';
      document.getElementById('prod-cost-price').value = p.purchasePrice;
      document.getElementById('prod-sell-price').value = p.sellingPrice;
      document.getElementById('prod-quantity').value = p.quantity;
      document.getElementById('prod-min-stock').value = p.minStockLevel || 15;
      document.getElementById('prod-expiry').value = p.expiryDate || '';

      const unitInput = document.getElementById('prod-unit');
      if (unitInput) unitInput.value = p.unit || '';

      editingDefaultImage = resolveProductImage(p.defaultImage || p.image);
      editingPreviousImage = resolveProductImage(p.image);
      currentProductImage = editingPreviousImage;

      const urlInput = document.getElementById('prod-image-url');
      if (urlInput) {
        urlInput.value = isImagePath(p.image) ? p.image : DEFAULT_PRODUCT_IMAGE;
      }

      this.updateImagePreview(currentProductImage);
      setUploadStatus(
        currentProductImage.startsWith('/assets/products/uploads/')
          ? 'Using admin uploaded local photo'
          : 'Using offline catalog photo',
        '#64748b'
      );

      SMS.App.openModal('product-modal');
    },

    async saveProduct() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('products:manage', 'save product changes')) return;
      const id = document.getElementById('prod-id').value.trim();
      const name = document.getElementById('prod-name').value.trim();
      const barcode = document.getElementById('prod-barcode').value.trim();
      const category = document.getElementById('prod-category').value;
      const brand = document.getElementById('prod-brand').value.trim();
      const unit = document.getElementById('prod-unit')?.value.trim() || '1 Unit';
      const description = document.getElementById('prod-desc').value.trim();
      const purchasePrice = parseFloat(document.getElementById('prod-cost-price').value) || 0;
      const sellingPrice = parseFloat(document.getElementById('prod-sell-price').value) || 0;
      const quantity = parseInt(document.getElementById('prod-quantity').value, 10) || 0;
      const minStockLevel = parseInt(document.getElementById('prod-min-stock').value, 10) || 15;
      const expiryDate = document.getElementById('prod-expiry').value;
      const customPath = document.getElementById('prod-image-url')?.value.trim();

      const imageToSave = resolveProductImage(customPath || currentProductImage);

      if (!name || !barcode || !category) {
        SMS.App.showToast('Please fill all required fields: Name, Barcode, Category', 'error');
        return;
      }

      if (sellingPrice < purchasePrice) {
        if (!confirm('Note: Selling price is less than purchase cost price. Proceed anyway?')) {
          return;
        }
      }

      const existing = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, id);
      const productPayload = {
        id,
        name,
        barcode,
        category,
        subcategory: existing?.subcategory || category,
        brand,
        unit,
        description,
        purchasePrice,
        sellingPrice,
        quantity,
        minStockLevel,
        expiryDate,
        image: imageToSave,
        defaultImage: existing?.defaultImage || imageToSave
      };

      if (existing) {
        const delta = quantity - existing.quantity;
        SMS.Storage.update(SMS.Storage.collections.PRODUCTS, id, productPayload);
        if (delta !== 0) {
          SMS.Storage.recordMovement(id, delta > 0 ? 'IN' : 'OUT', Math.abs(delta), 'Product edit stock update', id);
        }
        await cleanupUnusedUpload(editingPreviousImage, imageToSave, id);
        SMS.App.showToast('Product updated successfully', 'success');
      } else {
        SMS.Storage.create(SMS.Storage.collections.PRODUCTS, productPayload);
        SMS.Storage.recordMovement(id, 'IN', quantity, 'Initial stock entry', id);
        SMS.App.showToast('New product created successfully', 'success');
      }

      SMS.App.closeModal('product-modal');
      this.populateBrandFilter();
      this.renderCategoryPills();
      this.renderProductsView();
      if (SMS.Categories && SMS.Categories.renderTable) SMS.Categories.renderTable();
      if (SMS.Barcode && SMS.Barcode.populateProductSelect) SMS.Barcode.populateProductSelect();
      if (SMS.Sales && SMS.Sales.renderProducts) SMS.Sales.renderProducts();
      if (SMS.Inventory && SMS.Inventory.renderTable) SMS.Inventory.renderTable();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    },

    confirmDelete(id) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('products:manage', 'delete products')) return;
      const p = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, id);
      if (!p) return;

      if (!confirm(`Are you sure you want to permanently delete product "${p.name}"?`)) return;

      const oldImg = p.image;
      SMS.Storage.delete(SMS.Storage.collections.PRODUCTS, id);
      cleanupUnusedUpload(oldImg, '', id);
      SMS.App.showToast('Product deleted', 'warning');
      this.populateBrandFilter();
      this.renderCategoryPills();
      this.renderProductsView();
      if (SMS.Categories && SMS.Categories.renderTable) SMS.Categories.renderTable();
      if (SMS.Barcode && SMS.Barcode.populateProductSelect) SMS.Barcode.populateProductSelect();
      if (SMS.Sales && SMS.Sales.renderProducts) SMS.Sales.renderProducts();
      if (SMS.Inventory && SMS.Inventory.renderTable) SMS.Inventory.renderTable();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
    }
  };

  window.SMS.Products = Products;
})();
