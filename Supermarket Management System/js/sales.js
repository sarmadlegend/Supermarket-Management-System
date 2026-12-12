/**
 * Supermarket Management System - Point of Sale (POS) Module
 * Commercial Retail Terminal: Barcode scanning, Web Audio chimes, quick cash tenders,
 * suspended carts (Hold/Recall), categorized pagination, and instant FBR Tier-1 receipt billing.
 */

window.SMS = window.SMS || {};

(function () {
  let cart = []; // [{ product, quantity, unitPrice, total }]
  let appliedDiscount = null; // { code, amount, type }
  let selectedCategory = '';
  let posCurrentPage = 1;
  const posPageSize = 24;
  let audioCtx = null;
  let clockInterval = null;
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

  function isImagePath(src) {
    if (!src || typeof src !== 'string') return false;
    const t = src.trim();
    return (
      t.startsWith('/') ||
      t.startsWith('./') ||
      t.startsWith('../') ||
      t.startsWith('assets/') ||
      t.startsWith('public/') ||
      t.startsWith('http://') ||
      t.startsWith('https://') ||
      t.startsWith('data:image/')
    );
  }

  function resolveProductImage(src) {
    const target = isImagePath(src) ? src.trim() : DEFAULT_PRODUCT_IMAGE;
    if (window.SMS && window.SMS.Storage && window.SMS.Storage.resolveAssetUrl) {
      return window.SMS.Storage.resolveAssetUrl(target);
    }
    return target;
  }

  // Sound Engine (Web Audio API - 100% offline, zero network requests)
  function getAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.08) {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {
      // Audio autoplay policy fallback
    }
  }

  function playScanBeep() {
    // Sharp, crisp 1760Hz POS laser beep (D6 note, 45ms)
    playTone(1760, 0.045, 'sine', 0.12);
  }

  function playSuccessChime() {
    // Ascending dual harmonic chime (Cash drawer opening sound)
    playTone(587.33, 0.09, 'triangle', 0.1); // D5
    setTimeout(() => playTone(880, 0.16, 'sine', 0.12), 80); // A5
  }

  function playErrorTone() {
    // Low double buzz for warning / out of stock
    playTone(220, 0.12, 'sawtooth', 0.09);
    setTimeout(() => playTone(180, 0.14, 'sawtooth', 0.09), 120);
  }

  const Sales = {
    initView() {
      this.initClock();
      this.populateCategoryPills();
      this.populateCustomerSelect();
      this.populateCashierSelect();
      this.bindEvents();
      this.renderProducts();
      this.renderCart();
      this.updateHeldCartsBadge();
    },

    initClock() {
      if (clockInterval) clearInterval(clockInterval);
      const updateClock = () => {
        const clockEl = document.getElementById('pos-live-clock');
        if (clockEl) {
          const now = new Date();
          const timeStr = now.toLocaleTimeString('en-PK', { hour12: true });
          const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
          clockEl.textContent = `${dateStr} • ${timeStr} PKT`;
        }
      };
      updateClock();
      clockInterval = setInterval(updateClock, 1000);
    },

    populateCategoryPills() {
      const container = document.getElementById('pos-category-pills');
      if (!container) return;

      const categories = SMS.Storage.getAll(SMS.Storage.collections.CATEGORIES);
      const allProducts = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);

      // Category count map
      const counts = {};
      allProducts.forEach(p => {
        counts[p.category] = (counts[p.category] || 0) + 1;
      });

      let html = `<button type="button" class="pos-cat-pill ${selectedCategory === '' ? 'active' : ''}" data-cat="">
        All Items (${allProducts.length})
      </button>`;

      categories.forEach(c => {
        const cnt = counts[c.name] || 0;
        const isActive = selectedCategory === c.name ? 'active' : '';
        const thumb = isImagePath(c.image)
          ? `<img src="${escapeHtml(resolveProductImage(c.image))}" class="pos-cat-thumb" alt="${escapeHtml(c.name)}" loading="lazy" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this,true);}else{this.style.display='none';}" />`
          : `<span>${escapeHtml(c.icon || '📦')}</span>`;
        html += `<button type="button" class="pos-cat-pill ${isActive}" data-cat="${escapeHtml(c.name)}">
          ${thumb}
          <span>${escapeHtml(c.name)} (${cnt})</span>
        </button>`;
      });

      container.innerHTML = html;

      container.querySelectorAll('.pos-cat-pill').forEach(btn => {
        btn.onclick = () => {
          const catName = btn.getAttribute('data-cat') || '';
          this.selectCategory(catName, btn);
        };
      });
    },

    selectCategory(catName, btnElement) {
      selectedCategory = catName;
      posCurrentPage = 1;
      if (btnElement) {
        document.querySelectorAll('.pos-cat-pill').forEach(el => el.classList.remove('active'));
        btnElement.classList.add('active');
      } else {
        const first = document.querySelector('.pos-cat-pill');
        if (first) {
          document.querySelectorAll('.pos-cat-pill').forEach(el => el.classList.remove('active'));
          first.classList.add('active');
        }
      }
      this.renderProducts();
    },

    populateCustomerSelect() {
      const select = document.getElementById('pos-customer-select');
      if (!select) return;

      const customers = SMS.Storage.getAll(SMS.Storage.collections.CUSTOMERS);
      select.innerHTML = '';
      customers.forEach(c => {
        const isWalkIn = c.id === 'CUST-000';
        select.innerHTML += `<option value="${c.id}" ${isWalkIn ? 'selected' : ''}>${c.fullName} (${c.phone || 'Walk-in'})</option>`;
      });
    },

    populateCashierSelect() {
      const select = document.getElementById('pos-cashier-select');
      if (!select) return;

      const employees = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES);
      const session = window.SMS.Auth ? window.SMS.Auth.getSession() : null;

      select.innerHTML = '';
      if (session && session.type === 'admin') {
        const adminOpt = document.createElement('option');
        adminOpt.value = session.fullName;
        adminOpt.textContent = `${session.fullName} (Administrator)`;
        select.appendChild(adminOpt);
      }

      employees.forEach(e => {
        const opt = document.createElement('option');
        opt.value = e.fullName;
        opt.textContent = `${e.fullName} (${e.role})`;
        select.appendChild(opt);
      });

      if (select.options.length === 0) {
        select.innerHTML = '<option value="Bilal Mustafa">Bilal Mustafa (Head Cashier)</option>';
      }

      if (session && session.fullName) {
        const match = Array.from(select.options).find(o => o.value === session.fullName);
        if (match) {
          select.value = session.fullName;
        }
        // Staff cannot spoof another cashier name on checkout; Admin can pick any
        select.disabled = session.type !== 'admin';
      } else {
        select.disabled = false;
      }
    },

    bindEvents() {
      // Live search input
      const searchInput = document.getElementById('pos-search-input');
      if (searchInput) {
        searchInput.oninput = () => {
          posCurrentPage = 1;
          this.renderProducts();
        };
        searchInput.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.handleDirectBarcodeOrQuickAdd(searchInput.value.trim());
          }
        };
      }

      // Barcode Scanner input
      const barcodeInput = document.getElementById('pos-barcode-input');
      if (barcodeInput) {
        barcodeInput.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const barcode = barcodeInput.value.trim();
            if (barcode) {
              this.handleScanBarcode(barcode);
              barcodeInput.value = '';
            }
          }
        };
      }

      // Apply coupon button
      const applyCouponBtn = document.getElementById('btn-apply-coupon');
      if (applyCouponBtn) {
        applyCouponBtn.onclick = () => this.applyCouponCode();
      }

      // Clear cart
      const clearCartBtn = document.getElementById('btn-clear-cart');
      if (clearCartBtn) {
        clearCartBtn.onclick = () => this.clearCart();
      }

      // Payment method change
      const paymentMethod = document.getElementById('pos-payment-method');
      if (paymentMethod) {
        paymentMethod.onchange = (e) => {
          const cashGroup = document.getElementById('pos-cash-input-group');
          const quickTender = document.getElementById('pos-quick-tender-panel');
          const isCash = e.target.value === 'Cash';
          if (cashGroup) cashGroup.style.display = isCash ? 'block' : 'none';
          if (quickTender) quickTender.style.display = isCash ? 'block' : 'none';
          this.calculateChange();
        };
      }

      // Cash received change -> calculate change returned
      const cashReceivedInput = document.getElementById('pos-cash-received');
      if (cashReceivedInput) {
        cashReceivedInput.oninput = () => this.calculateChange();
      }

      // Complete checkout button
      const checkoutBtn = document.getElementById('btn-complete-sale');
      if (checkoutBtn) {
        checkoutBtn.onclick = () => this.completeSale();
      }
    },

    handleScanBarcode(barcode) {
      const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, barcode);
      if (product) {
        playScanBeep();
        this.addToCart(product.id, false);
        SMS.App.showToast(`Scanned: ${product.name} (Rs. ${product.sellingPrice})`, 'success');
      } else {
        playErrorTone();
        SMS.App.showToast(`No product found with barcode: ${barcode}`, 'error');
      }
    },

    handleDirectBarcodeOrQuickAdd(query) {
      if (!query) return;
      const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, query);
      if (product) {
        playScanBeep();
        this.addToCart(product.id, false);
        const searchInput = document.getElementById('pos-search-input');
        if (searchInput) searchInput.value = '';
        this.renderProducts();
        SMS.App.showToast(`Added: ${product.name}`, 'success');
      }
    },

    renderProducts() {
      const container = document.getElementById('pos-products-container');
      const paginationContainer = document.getElementById('pos-pagination-container');
      if (!container) return;

      const searchTerm = (document.getElementById('pos-search-input')?.value || '').toLowerCase().trim();
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = products.filter(p => {
        if (selectedCategory && p.category !== selectedCategory) return false;
        if (!searchTerm) return true;
        return (
          p.name.toLowerCase().includes(searchTerm) ||
          p.barcode.toLowerCase().includes(searchTerm) ||
          (p.brand && p.brand.toLowerCase().includes(searchTerm)) ||
          p.id.toLowerCase().includes(searchTerm)
        );
      });

      if (filtered.length === 0) {
        container.innerHTML = `
          <div style="grid-column: 1/-1; text-align: center; padding: 3rem 1rem; color: #64748b;">
            <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🔍</div>
            <p style="font-weight: 600; font-size: 0.95rem;">No products found</p>
            <small>Try searching another keyword or clear the category filter</small>
          </div>
        `;
        if (paginationContainer) paginationContainer.innerHTML = '';
        return;
      }

      // Pagination math
      const totalPages = Math.ceil(filtered.length / posPageSize);
      if (posCurrentPage > totalPages) posCurrentPage = totalPages;
      if (posCurrentPage < 1) posCurrentPage = 1;

      const startIndex = (posCurrentPage - 1) * posPageSize;
      const paginated = filtered.slice(startIndex, startIndex + posPageSize);

      container.innerHTML = paginated.map(p => {
        const isOut = p.quantity <= 0;
        const isLow = p.quantity <= (p.minStockLevel || 15);
        const imgUrl = resolveProductImage(p.image);
        const safeId = escapeHtml(p.id);
        const safeName = escapeHtml(p.name);
        const brandDisplay = p.brand ? `<span class="pos-brand-badge">${escapeHtml(p.brand)}</span>` : '';

        return `
          <div class="pos-product-card" data-prod-id="${safeId}" data-prod-out="${isOut ? '1' : '0'}" style="${isOut ? 'opacity: 0.55; cursor: not-allowed;' : ''}">
            <div class="pos-card-img-wrap">
              ${brandDisplay}
              <img src="${escapeHtml(imgUrl)}" alt="${safeName}" loading="lazy" onerror="if(window.SMS&&SMS.Storage){SMS.Storage.handleImageFallback(this);}else{this.onerror=null;this.src='${DEFAULT_PRODUCT_IMAGE}';}" />
            </div>
            <div class="pos-card-title" title="${safeName}">${safeName}</div>
            <div class="pos-card-meta">
              <div class="pos-card-price">${escapeHtml(currency)}${Number(p.sellingPrice).toLocaleString()}</div>
              <div class="pos-card-stock" style="color: ${isOut ? '#dc2626; font-weight: 700;' : (isLow ? '#d97706; font-weight: 600;' : '#64748b;')}">
                ${isOut ? 'OUT' : `${p.quantity} left`}
              </div>
            </div>
          </div>
        `;
      }).join('');

      container.querySelectorAll('.pos-product-card').forEach(card => {
        card.onclick = () => {
          const prodId = card.getAttribute('data-prod-id');
          const isOut = card.getAttribute('data-prod-out') === '1';
          if (isOut) {
            const titleEl = card.querySelector('.pos-card-title');
            this.onOutOfStockClick(titleEl ? titleEl.textContent : 'Item');
          } else if (prodId) {
            this.addToCart(prodId);
          }
        };
      });

      // Render POS Pagination Controls
      if (paginationContainer) {
        if (totalPages <= 1) {
          paginationContainer.innerHTML = `
            <div style="font-size: 0.76rem; color: #64748b; padding: 0.4rem 0;">
              Showing all ${filtered.length} products
            </div>
          `;
        } else {
          const fromNum = startIndex + 1;
          const toNum = Math.min(startIndex + posPageSize, filtered.length);
          paginationContainer.innerHTML = `
            <div class="sms-pagination" style="padding: 0.4rem 0; background: transparent; border-top: 1px solid #e2e8f0; margin-top: 0.5rem;">
              <span style="font-size: 0.78rem; color: #64748b;">
                Showing <strong>${fromNum}-${toNum}</strong> of <strong>${filtered.length}</strong> items
              </span>
              <div class="sms-page-controls">
                <button type="button" class="sms-page-btn" ${posCurrentPage === 1 ? 'disabled' : ''} onclick="SMS.Sales.changePage(${posCurrentPage - 1})">
                  ‹ Prev
                </button>
                <span style="font-size: 0.78rem; font-weight: 600; padding: 0 0.4rem;">
                  Page ${posCurrentPage} / ${totalPages}
                </span>
                <button type="button" class="sms-page-btn" ${posCurrentPage === totalPages ? 'disabled' : ''} onclick="SMS.Sales.changePage(${posCurrentPage + 1})">
                  Next ›
                </button>
              </div>
            </div>
          `;
        }
      }
    },

    changePage(newPage) {
      posCurrentPage = newPage;
      this.renderProducts();
      const container = document.getElementById('pos-products-container');
      if (container) container.scrollTop = 0;
    },

    onOutOfStockClick(name) {
      playErrorTone();
      SMS.App.showToast(`"${name}" is currently out of stock!`, 'error');
    },

    addToCart(productId, playSound = true) {
      const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, productId);
      if (!product) return;

      if (product.quantity <= 0) {
        playErrorTone();
        SMS.App.showToast(`Cannot add ${product.name}: Out of stock!`, 'error');
        return;
      }

      const existing = cart.find(item => item.product.id === productId);
      const currentInCart = existing ? existing.quantity : 0;

      if (currentInCart + 1 > product.quantity) {
        playErrorTone();
        SMS.App.showToast(`Only ${product.quantity} units available for ${product.name}`, 'warning');
        return;
      }

      if (playSound) {
        playScanBeep();
      }

      if (existing) {
        existing.quantity += 1;
        existing.total = existing.quantity * existing.unitPrice;
      } else {
        cart.push({
          product,
          quantity: 1,
          unitPrice: Number(product.sellingPrice),
          total: Number(product.sellingPrice)
        });
      }

      this.renderCart();
    },

    updateCartQuantity(productId, delta) {
      const item = cart.find(i => i.product.id === productId);
      if (!item) return;

      const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, productId);
      const newQty = item.quantity + delta;

      if (newQty <= 0) {
        this.removeFromCart(productId);
        return;
      }

      if (product && newQty > product.quantity) {
        playErrorTone();
        SMS.App.showToast(`Only ${product.quantity} items available in stock`, 'warning');
        return;
      }

      playTone(1200, 0.03, 'sine', 0.05);
      item.quantity = newQty;
      item.total = item.quantity * item.unitPrice;
      this.renderCart();
    },

    removeFromCart(productId) {
      playTone(400, 0.05, 'sine', 0.06);
      cart = cart.filter(i => i.product.id !== productId);
      this.renderCart();
    },

    clearCart() {
      if (cart.length === 0) return;
      if (confirm('Clear current customer register cart?')) {
        cart = [];
        appliedDiscount = null;
        const couponInput = document.getElementById('pos-coupon-input');
        if (couponInput) couponInput.value = '';
        const cashInput = document.getElementById('pos-cash-received');
        if (cashInput) cashInput.value = '';
        this.renderCart();
      }
    },

    // Quick Cash Tender Handlers
    setQuickTender(value) {
      const cashInput = document.getElementById('pos-cash-received');
      if (!cashInput) return;
      const totals = this.calculateTotals();

      if (value === 'exact') {
        cashInput.value = Math.ceil(totals.grandTotal);
      } else if (value === '+100') {
        const cur = parseFloat(cashInput.value) || 0;
        cashInput.value = cur + 100;
      } else if (value === '+500') {
        const cur = parseFloat(cashInput.value) || 0;
        cashInput.value = cur + 500;
      } else {
        cashInput.value = value;
      }

      playTone(900, 0.04, 'sine', 0.06);
      this.calculateChange();
    },

    // Hold / Recall (Suspend Ticket) System
    holdCurrentCart() {
      if (cart.length === 0) {
        SMS.App.showToast('No active cart items to hold', 'warning');
        return;
      }

      const heldList = this.getHeldCarts();
      const customerSelect = document.getElementById('pos-customer-select');
      const customerName = customerSelect ? customerSelect.options[customerSelect.selectedIndex]?.text : 'Walk-in Customer';
      const totals = this.calculateTotals();

      const ticket = {
        id: 'HOLD-' + Date.now(),
        time: new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' }),
        customerName,
        customerId: customerSelect ? customerSelect.value : 'CUST-000',
        cart: [...cart],
        appliedDiscount,
        grandTotal: totals.grandTotal,
        itemCount: cart.reduce((sum, i) => sum + i.quantity, 0)
      };

      heldList.push(ticket);
      localStorage.setItem('SMS_HELD_CARTS', JSON.stringify(heldList));

      // Reset current cart
      cart = [];
      appliedDiscount = null;
      const cashInput = document.getElementById('pos-cash-received');
      if (cashInput) cashInput.value = '';
      this.renderCart();
      this.updateHeldCartsBadge();

      playTone(600, 0.08, 'sine', 0.08);
      SMS.App.showToast(`Cart held for ${customerName}! (${ticket.itemCount} items suspended)`, 'info');
    },

    getHeldCarts() {
      try {
        const data = localStorage.getItem('SMS_HELD_CARTS');
        return data ? JSON.parse(data) : [];
      } catch (e) {
        return [];
      }
    },

    updateHeldCartsBadge() {
      const badge = document.getElementById('pos-held-count-badge');
      const heldList = this.getHeldCarts();
      if (badge) {
        badge.textContent = heldList.length;
        badge.style.display = heldList.length > 0 ? 'inline-flex' : 'none';
      }
    },

    openHeldCartsModal() {
      const heldList = this.getHeldCarts();
      const container = document.getElementById('held-carts-list-container');
      if (!container) return;

      if (heldList.length === 0) {
        container.innerHTML = `
          <div style="text-align: center; padding: 2.5rem; color: #64748b;">
            <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">⏸️</div>
            <p style="font-weight: 600;">No Held / Suspended Carts</p>
            <small>When a customer steps away, click "Hold (F4)" to suspend their cart and serve the next person.</small>
          </div>
        `;
      } else {
        container.innerHTML = `
          <table class="data-table">
            <thead>
              <tr>
                <th>Ticket ID</th>
                <th>Time</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${heldList.map((h, idx) => `
                <tr>
                  <td><code>${h.id}</code></td>
                  <td>${h.time}</td>
                  <td><strong>${h.customerName}</strong></td>
                  <td>${h.itemCount} items</td>
                  <td style="font-weight: 700; color: #16a34a;">Rs. ${Number(h.grandTotal).toLocaleString()}</td>
                  <td>
                    <div style="display: flex; gap: 0.35rem;">
                      <button type="button" class="btn btn-primary btn-sm" onclick="SMS.Sales.resumeHeldCart(${idx})">
                        Resume
                      </button>
                      <button type="button" class="btn btn-danger btn-sm" onclick="SMS.Sales.deleteHeldCart(${idx})">
                        ×
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
      }

      SMS.App.openModal('held-carts-modal');
    },

    resumeHeldCart(index) {
      const heldList = this.getHeldCarts();
      const ticket = heldList[index];
      if (!ticket) return;

      if (cart.length > 0) {
        if (!confirm('Active cart contains items. Overwrite with resumed cart?')) {
          return;
        }
      }

      cart = ticket.cart || [];
      appliedDiscount = ticket.appliedDiscount || null;

      const customerSelect = document.getElementById('pos-customer-select');
      if (customerSelect && ticket.customerId) {
        customerSelect.value = ticket.customerId;
      }

      // Remove from held
      heldList.splice(index, 1);
      localStorage.setItem('SMS_HELD_CARTS', JSON.stringify(heldList));
      this.updateHeldCartsBadge();

      SMS.App.closeModal('held-carts-modal');
      this.renderCart();
      playSuccessChime();
      SMS.App.showToast(`Resumed cart with ${ticket.itemCount} items!`, 'success');
    },

    deleteHeldCart(index) {
      const heldList = this.getHeldCarts();
      heldList.splice(index, 1);
      localStorage.setItem('SMS_HELD_CARTS', JSON.stringify(heldList));
      this.updateHeldCartsBadge();
      this.openHeldCartsModal();
      SMS.App.showToast('Held cart cleared', 'info');
    },

    applyCouponCode() {
      const input = document.getElementById('pos-coupon-input');
      const code = input ? input.value.trim().toUpperCase() : '';

      if (!code) {
        SMS.App.showToast('Please enter a coupon promo code', 'error');
        return;
      }

      const discounts = SMS.Storage.getAll(SMS.Storage.collections.DISCOUNTS);
      const discount = discounts.find(d => d.code === code && d.isActive);

      if (!discount) {
        playErrorTone();
        SMS.App.showToast('Invalid or expired coupon code', 'error');
        return;
      }

      // Check date validity
      const today = new Date().toISOString().substring(0, 10);
      if (discount.startDate && today < discount.startDate) {
        playErrorTone();
        SMS.App.showToast(`Coupon not yet active (Starts ${discount.startDate})`, 'error');
        return;
      }
      if (discount.endDate && today > discount.endDate) {
        playErrorTone();
        SMS.App.showToast(`Coupon expired on ${discount.endDate}`, 'error');
        return;
      }

      appliedDiscount = discount;
      playTone(1050, 0.08, 'sine', 0.1);
      SMS.App.showToast(`Coupon '${discount.code}' applied!`, 'success');
      this.renderCart();
    },

    removeCoupon() {
      appliedDiscount = null;
      const input = document.getElementById('pos-coupon-input');
      if (input) input.value = '';
      this.renderCart();
    },

    calculateTotals() {
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const taxRate = Number(settings.taxPercentage || 0) / 100;

      const subtotal = cart.reduce((sum, item) => sum + item.total, 0);

      let discountAmount = 0;
      if (appliedDiscount) {
        if (appliedDiscount.type === 'percentage') {
          if (appliedDiscount.targetType === 'all') {
            discountAmount = subtotal * (appliedDiscount.value / 100);
          } else if (appliedDiscount.targetType === 'category') {
            const catSubtotal = cart
              .filter(i => i.product.category === appliedDiscount.targetValue)
              .reduce((sum, i) => sum + i.total, 0);
            discountAmount = catSubtotal * (appliedDiscount.value / 100);
          }
        } else {
          // fixed
          discountAmount = Math.min(appliedDiscount.value, subtotal);
        }
      }

      const afterDiscount = Math.max(0, subtotal - discountAmount);
      const tax = afterDiscount * taxRate;
      const grandTotal = afterDiscount + tax;

      return {
        subtotal,
        discountAmount,
        tax,
        grandTotal,
        taxRatePercentage: settings.taxPercentage || 0
      };
    },

    renderCart() {
      const container = document.getElementById('pos-cart-list');
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      const countBadge = document.getElementById('pos-cart-badge');

      if (!container) return;

      const totalItems = cart.reduce((sum, i) => sum + i.quantity, 0);
      if (countBadge) countBadge.textContent = totalItems;

      if (cart.length === 0) {
        container.innerHTML = `
          <div style="text-align: center; padding: 3rem 1rem; color: #94a3b8;">
            <div style="font-size: 3rem; margin-bottom: 0.5rem;">🛒</div>
            <p style="font-weight: 600; color: #64748b;">Ready for Checkout</p>
            <small>Scan barcodes or tap products to build customer cart</small>
          </div>
        `;
      } else {
        container.innerHTML = cart.map(item => `
          <div class="cart-item-row">
            <div style="flex: 1; min-width: 0; padding-right: 0.5rem;">
              <div class="cart-item-title">${escapeHtml(item.product.name)}</div>
              <div class="cart-item-sub">${escapeHtml(currency)}${item.unitPrice.toLocaleString()} / unit</div>
            </div>
            <div class="cart-qty-ctrl">
              <button type="button" class="cart-qty-btn" onclick="SMS.Sales.updateCartQuantity('${escapeHtml(item.product.id)}', -1)">-</button>
              <span style="font-weight: 700; min-width: 22px; text-align: center;">${item.quantity}</span>
              <button type="button" class="cart-qty-btn" onclick="SMS.Sales.updateCartQuantity('${escapeHtml(item.product.id)}', 1)">+</button>
            </div>
            <div style="font-weight: 700; color: #16a34a; min-width: 70px; text-align: right; margin-left: 0.5rem;">
              ${escapeHtml(currency)}${item.total.toLocaleString()}
            </div>
            <button type="button" style="background: none; border: none; color: #dc2626; margin-left: 0.5rem; cursor: pointer; font-size: 1.1rem; padding: 2px 4px;" title="Remove" onclick="SMS.Sales.removeFromCart('${escapeHtml(item.product.id)}')">
              ×
            </button>
          </div>
        `).join('');
      }

      const totals = this.calculateTotals();
      document.getElementById('pos-calc-subtotal').textContent = currency + totals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

      const discountRow = document.getElementById('pos-calc-discount-row');
      if (totals.discountAmount > 0) {
        discountRow.style.display = 'flex';
        document.getElementById('pos-calc-discount').textContent = `-${currency}${totals.discountAmount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} (${appliedDiscount.code})`;
      } else {
        discountRow.style.display = 'none';
      }

      document.getElementById('pos-calc-tax-label').textContent = `FBR Sales Tax (${totals.taxRatePercentage}%):`;
      document.getElementById('pos-calc-tax').textContent = currency + totals.tax.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
      document.getElementById('pos-calc-grand-total').textContent = currency + totals.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

      this.calculateChange();
    },

    calculateChange() {
      const totals = this.calculateTotals();
      const method = document.getElementById('pos-payment-method')?.value || 'Cash';
      const cashInput = document.getElementById('pos-cash-received');
      const changeDisplay = document.getElementById('pos-change-display');

      if (method !== 'Cash') {
        if (changeDisplay) changeDisplay.textContent = 'Rs. 0.00';
        return;
      }

      const received = parseFloat(cashInput?.value) || 0;
      const change = Math.max(0, received - totals.grandTotal);

      if (changeDisplay) {
        const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
        const currency = settings.currency || 'Rs. ';
        changeDisplay.textContent = currency + change.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
      }
    },

    completeSale() {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('pos:access', 'process POS sales')) {
        return;
      }
      if (cart.length === 0) {
        playErrorTone();
        SMS.App.showToast('Shopping cart is empty. Add items first.', 'error');
        return;
      }

      const customerId = document.getElementById('pos-customer-select').value;
      const cashierName = document.getElementById('pos-cashier-select').value;
      const paymentMethod = document.getElementById('pos-payment-method').value;
      const cashReceivedInput = document.getElementById('pos-cash-received');
      const totals = this.calculateTotals();

      let amountReceived = totals.grandTotal;
      let changeReturned = 0;

      if (paymentMethod === 'Cash') {
        const cashVal = parseFloat(cashReceivedInput.value);
        if (isNaN(cashVal) || cashVal < totals.grandTotal) {
          playErrorTone();
          SMS.App.showToast(`Insufficient cash received: Needs at least Rs. ${totals.grandTotal.toLocaleString()}`, 'error');
          return;
        }
        amountReceived = cashVal;
        changeReturned = amountReceived - totals.grandTotal;
      }

      // Check stock availability one more time to avoid negative inventory
      for (const item of cart) {
        const p = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, item.product.id);
        if (!p || p.quantity < item.quantity) {
          playErrorTone();
          SMS.App.showToast(`Cannot complete sale: Insufficient stock for ${item.product.name} (Available: ${p ? p.quantity : 0})`, 'error');
          return;
        }
      }

      const customer = SMS.Storage.findById(SMS.Storage.collections.CUSTOMERS, customerId) || {
        id: 'CUST-000',
        fullName: 'Walk-in Customer (عام گاہک)'
      };

      const saleId = 'SALE-' + Date.now();
      const invoiceNumber = 'INV-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000);
      const dateStr = new Date().toISOString().replace('T', ' ').substring(0, 19);

      // 1. Create Sale Record
      const saleRecord = {
        id: saleId,
        invoiceNumber,
        date: dateStr,
        cashierName,
        customerId: customer.id,
        customerName: customer.fullName,
        itemsCount: cart.reduce((sum, i) => sum + i.quantity, 0),
        subtotal: totals.subtotal,
        discountTotal: totals.discountAmount,
        taxTotal: totals.tax,
        grandTotal: totals.grandTotal,
        paymentMethod,
        amountReceived,
        changeReturned
      };

      SMS.Storage.create(SMS.Storage.collections.SALES, saleRecord);

      // 2. Save Sale Items and deduct product stock
      const allSaleItems = SMS.Storage.getAll(SMS.Storage.collections.SALE_ITEMS);
      const invoiceItems = [];

      cart.forEach(item => {
        const sItem = {
          saleId,
          productId: item.product.id,
          productName: item.product.name,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          total: item.total
        };
        allSaleItems.push(sItem);
        invoiceItems.push(sItem);

        // Deduct stock from inventory
        SMS.Storage.adjustStock(
          item.product.id,
          -item.quantity,
          `POS Sale ${invoiceNumber} to ${customer.fullName}`,
          saleId
        );
      });
      SMS.Storage.set(SMS.Storage.collections.SALE_ITEMS, allSaleItems);

      // 3. Save Invoice
      const invoiceRecord = {
        ...saleRecord,
        customerAddress: customer.address || '',
        customerPhone: customer.phone || '',
        items: invoiceItems
      };
      SMS.Storage.create(SMS.Storage.collections.INVOICES, invoiceRecord);

      // 4. Update Customer Total Spent
      if (customer.id !== 'CUST-000') {
        const newSpent = (Number(customer.totalSpent) || 0) + totals.grandTotal;
        SMS.Storage.update(SMS.Storage.collections.CUSTOMERS, customer.id, { totalSpent: newSpent });
      }

      // Play joyful cash drawer chime!
      playSuccessChime();
      SMS.App.showToast(`Transaction complete! FBR Invoice ${invoiceNumber} issued.`, 'success');

      // Clear cart
      cart = [];
      appliedDiscount = null;
      if (cashReceivedInput) cashReceivedInput.value = '';
      const couponInput = document.getElementById('pos-coupon-input');
      if (couponInput) couponInput.value = '';
      this.renderCart();
      this.renderProducts();

      // Show receipt modal
      if (SMS.Invoices && SMS.Invoices.showPrintReceiptModal) {
        SMS.Invoices.showPrintReceiptModal(invoiceRecord);
      }

      // Refresh other modules
      if (SMS.Inventory && SMS.Inventory.renderTable) SMS.Inventory.renderTable();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
      if (SMS.Invoices && SMS.Invoices.renderTable) SMS.Invoices.renderTable();
    }
  };

  window.SMS.Sales = Sales;
})();
