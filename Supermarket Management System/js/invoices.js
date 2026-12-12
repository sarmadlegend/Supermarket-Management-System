/**
 * Supermarket Management System - Invoice & Billing Module
 * Generates FBR-Compliant Tier-1 POS cash receipts and A4 commercial tax invoices
 */

window.SMS = window.SMS || {};

(function () {
  const Invoices = {
    initView() {
      this.bindEvents();
      this.renderTable();
    },

    bindEvents() {
      const searchInput = document.getElementById('invoice-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => this.renderTable(e.target.value);
      }
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('invoice-table-body');
      if (!tbody) return;

      const invoices = SMS.Storage.getAll(SMS.Storage.collections.INVOICES);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = invoices.filter(inv => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          inv.invoiceNumber.toLowerCase().includes(term) ||
          inv.customerName.toLowerCase().includes(term) ||
          inv.cashierName.toLowerCase().includes(term) ||
          inv.paymentMethod.toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No invoices found</td></tr>';
        return;
      }

      const canDeleteInvoices = !window.SMS.Auth || window.SMS.Auth.can('invoices:delete');

      tbody.innerHTML = filtered.map(inv => `
        <tr>
          <td><strong>${inv.invoiceNumber}</strong></td>
          <td><small class="text-muted">${inv.date}</small></td>
          <td>
            <div style="font-weight: 600; color: #172554;">${inv.customerName}</div>
          </td>
          <td>${inv.cashierName || 'Cashier'}</td>
          <td><span class="status-badge in-stock">${inv.paymentMethod}</span></td>
          <td style="font-weight: 700; color: #16a34a;">${currency}${Number(inv.grandTotal).toFixed(2)}</td>
          <td>
            <div style="display: flex; gap: 0.4rem;">
              <button class="btn btn-outline btn-sm" onclick="SMS.Invoices.viewInvoiceModal('${inv.id}')" title="View Details">
                👁️ View
              </button>
              <button class="btn btn-accent btn-sm" onclick="SMS.Invoices.printThermalReceipt('${inv.id}')" title="Print POS Thermal Receipt">
                🧾 Receipt
              </button>
              ${canDeleteInvoices ? `
                <button class="btn btn-danger btn-sm" onclick="SMS.Invoices.deleteInvoice('${inv.id}')" title="Delete & Void Invoice (Restores Stock)">
                  🗑️ Delete
                </button>
              ` : ''}
            </div>
          </td>
        </tr>
      `).join('');
    },

    viewInvoiceModal(invoiceId) {
      const invoice = SMS.Storage.findById(SMS.Storage.collections.INVOICES, invoiceId);
      if (!invoice) return;

      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      const items = invoice.items || [];

      const html = `
        <div style="padding: 1.25rem; background: white; font-family: inherit;">
          <!-- Invoice Header -->
          <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #172554; padding-bottom: 1rem; margin-bottom: 1.25rem;">
            <div>
              <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                <span style="font-size: 1.8rem;">${settings.storeLogo || '🛒'}</span>
                <div>
                  <h2 style="color: #172554; font-size: 1.35rem; margin: 0; line-height: 1.2;">${settings.storeName || 'Al-Madina Supermarket'}</h2>
                  <span style="font-size: 0.75rem; color: #16a34a; font-weight: 700; letter-spacing: 0.05em;">FBR INTEGRATED TIER-1 RETAILER</span>
                </div>
              </div>
              <p style="font-size: 0.82rem; color: #64748b; margin: 0;">${settings.storeAddress || ''}</p>
              <p style="font-size: 0.82rem; color: #64748b; margin: 0;">UAN / Tel: ${settings.phone || ''} | Email: ${settings.email || ''}</p>
              <div style="display: flex; gap: 1rem; margin-top: 0.35rem; font-size: 0.78rem; color: #0f172a; font-weight: 600;">
                <span>NTN: ${settings.ntnNumber || '4210982-5'}</span>
                <span>STRN: ${settings.strnNumber || '32-77-8761-234-56'}</span>
                <span>POS ID: ${settings.posRegNumber || 'POS-0941'}</span>
              </div>
            </div>
            <div style="text-align: right;">
              <span class="status-badge" style="background: #172554; color: white; font-size: 0.82rem; padding: 4px 10px;">SALES TAX INVOICE</span>
              <h3 style="font-size: 1.15rem; color: #172554; margin: 0.5rem 0 0.25rem;">${invoice.invoiceNumber}</h3>
              <p style="font-size: 0.8rem; color: #64748b; margin: 0;">Date: ${invoice.date}</p>
            </div>
          </div>

          <!-- Billed To & Cashier Info -->
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem; font-size: 0.88rem;">
            <div style="background: #f8fafc; padding: 0.75rem 1rem; border-radius: 6px; border: 1px solid #e2e8f0;">
              <strong style="color: #64748b; font-size: 0.72rem; text-transform: uppercase;">Customer Details:</strong>
              <div style="font-weight: 700; color: #172554; margin-top: 0.25rem;">${invoice.customerName}</div>
              <div style="color: #64748b;">${invoice.customerPhone ? 'Phone: ' + invoice.customerPhone : 'Walk-in'}</div>
              <div style="color: #64748b;">${invoice.customerAddress || ''}</div>
            </div>
            <div style="background: #f8fafc; padding: 0.75rem 1rem; border-radius: 6px; border: 1px solid #e2e8f0;">
              <strong style="color: #64748b; font-size: 0.72rem; text-transform: uppercase;">Payment & Counter:</strong>
              <div style="font-weight: 600; margin-top: 0.25rem;">Method: <span class="status-badge in-stock">${invoice.paymentMethod}</span></div>
              <div style="color: #64748b;">Cashier on Shift: <strong>${invoice.cashierName}</strong></div>
            </div>
          </div>

          <!-- Items Table -->
          <table class="data-table" style="margin-bottom: 1.25rem;">
            <thead>
              <tr>
                <th>#</th>
                <th>Item Description (تفصیل)</th>
                <th style="text-align: right;">Rate (${currency.trim()})</th>
                <th style="text-align: center;">Qty (تعداد)</th>
                <th style="text-align: right;">Total (${currency.trim()})</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((it, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${it.productName}</strong></td>
                  <td style="text-align: right;">${currency}${Number(it.unitPrice).toFixed(2)}</td>
                  <td style="text-align: center;">${it.quantity}</td>
                  <td style="text-align: right; font-weight: 600;">${currency}${Number(it.total).toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <!-- Financial Breakdown -->
          <div style="display: flex; justify-content: flex-end; margin-bottom: 1.25rem;">
            <div style="width: 320px; font-size: 0.9rem;">
              <div style="display: flex; justify-content: space-between; padding: 4px 0; color: #64748b;">
                <span>Subtotal (میزان):</span>
                <span>${currency}${Number(invoice.subtotal).toFixed(2)}</span>
              </div>
              ${invoice.discountTotal > 0 ? `
                <div style="display: flex; justify-content: space-between; padding: 4px 0; color: #dc2626;">
                  <span>Discount / Bachat (رعایت):</span>
                  <span>-${currency}${Number(invoice.discountTotal).toFixed(2)}</span>
                </div>
              ` : ''}
              <div style="display: flex; justify-content: space-between; padding: 4px 0; color: #64748b;">
                <span>General Sales Tax (GST):</span>
                <span>${currency}${Number(invoice.taxTotal).toFixed(2)}</span>
              </div>
              <div style="display: flex; justify-content: space-between; padding: 8px 0; border-top: 2px solid #e2e8f0; font-size: 1.2rem; font-weight: 700; color: #172554;">
                <span>Total Payable (کل رقم):</span>
                <span>${currency}${Number(invoice.grandTotal).toFixed(2)}</span>
              </div>
              ${invoice.paymentMethod === 'Cash' ? `
                <div style="display: flex; justify-content: space-between; padding: 4px 0; font-size: 0.85rem; color: #64748b;">
                  <span>Cash Received (وصول):</span>
                  <span>${currency}${Number(invoice.amountReceived).toFixed(2)}</span>
                </div>
                <div style="display: flex; justify-content: space-between; padding: 4px 0; font-size: 0.85rem; color: #16a34a; font-weight: 600;">
                  <span>Change Returned (بقایا):</span>
                  <span>${currency}${Number(invoice.changeReturned).toFixed(2)}</span>
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Footer Note -->
          <div style="text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 0.75rem; font-size: 0.8rem; color: #64748b;">
            <p style="font-weight: 600; color: #0f172a; margin-bottom: 2px;">شکریہ! تشریف لانے کا شکریہ</p>
            <p>${settings.receiptFooter || 'Thank you for shopping with us!'}</p>
          </div>
        </div>
      `;

      document.getElementById('invoice-view-content').innerHTML = html;
      document.getElementById('btn-print-current-invoice').onclick = () => {
        SMS.Invoices.printA4Invoice(invoiceId);
      };

      const delBtn = document.getElementById('btn-delete-current-invoice');
      if (delBtn) {
        const canDeleteInvoices = !window.SMS.Auth || window.SMS.Auth.can('invoices:delete');
        delBtn.style.display = canDeleteInvoices ? '' : 'none';
        delBtn.onclick = () => {
          this.deleteInvoice(invoiceId);
        };
      }

      SMS.App.openModal('invoice-view-modal');
    },

    deleteInvoice(invoiceId) {
      if (window.SMS.Auth && !window.SMS.Auth.requirePermission('invoices:delete', 'void or delete invoices')) return;
      const invoice = SMS.Storage.findById(SMS.Storage.collections.INVOICES, invoiceId);
      if (!invoice) {
        SMS.App.showToast('Invoice not found', 'error');
        return;
      }

      const confirmed = window.confirm(
        `Are you sure you want to delete / void Invoice "${invoice.invoiceNumber}"?\n\n` +
        `• Customer: ${invoice.customerName}\n` +
        `• Total: Rs. ${Number(invoice.grandTotal).toLocaleString()}\n` +
        `• Action: All billed items will be automatically returned back to inventory stock.`
      );

      if (!confirmed) return;

      // 1. Restore product inventory stock
      if (invoice.items && Array.isArray(invoice.items)) {
        invoice.items.forEach(item => {
          const qty = Number(item.quantity) || 0;
          if (qty > 0 && item.productId) {
            SMS.Storage.adjustStock(
              item.productId,
              qty,
              `Voided / Deleted Invoice ${invoice.invoiceNumber}`,
              invoice.id
            );
          }
        });
      }

      // 2. Adjust customer totalSpent if registered customer
      if (invoice.customerId && invoice.customerId !== 'CUST-000') {
        const cust = SMS.Storage.findById(SMS.Storage.collections.CUSTOMERS, invoice.customerId);
        if (cust) {
          const curSpent = Number(cust.totalSpent) || 0;
          const invoiceTotal = Number(invoice.grandTotal) || 0;
          SMS.Storage.update(SMS.Storage.collections.CUSTOMERS, cust.id, {
            totalSpent: Math.max(0, curSpent - invoiceTotal)
          });
        }
      }

      // 3. Remove Invoice Record
      SMS.Storage.delete(SMS.Storage.collections.INVOICES, invoiceId);

      // 4. Remove Sale Record & associated Sale Items
      SMS.Storage.delete(SMS.Storage.collections.SALES, invoiceId);
      const allSaleItems = SMS.Storage.getAll(SMS.Storage.collections.SALE_ITEMS) || [];
      const remainingSaleItems = allSaleItems.filter(item => item.saleId !== invoiceId);
      SMS.Storage.set(SMS.Storage.collections.SALE_ITEMS, remainingSaleItems);

      // 5. Close invoice modal if open
      SMS.App.closeModal('invoice-view-modal');

      // 6. Refresh active views and stats
      this.renderTable();
      if (SMS.Dashboard && SMS.Dashboard.update) SMS.Dashboard.update();
      if (SMS.Inventory && SMS.Inventory.renderTable) SMS.Inventory.renderTable();
      if (SMS.Products && SMS.Products.renderProductsView) SMS.Products.renderProductsView();
      if (SMS.Sales && SMS.Sales.renderProducts) SMS.Sales.renderProducts();

      SMS.App.showToast(`Invoice ${invoice.invoiceNumber} deleted and stock restored successfully!`, 'success');
    },

    showPrintReceiptModal(invoice) {
      this.viewInvoiceModal(invoice.id);
    },

    printThermalReceipt(invoiceId) {
      const invoice = SMS.Storage.findById(SMS.Storage.collections.INVOICES, invoiceId);
      if (!invoice) return;

      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      const items = invoice.items || [];

      const printContainer = document.getElementById('printable-area');
      if (!printContainer) return;

      printContainer.innerHTML = `
        <div class="thermal-receipt">
          <div class="receipt-center">
            <h2 style="font-size: 15px; margin: 0; font-weight: 900;">${settings.storeName || 'AL-MADINA SUPERMARKET'}</h2>
            <p style="font-size: 9px; margin: 1px 0;">${settings.storeAddress || 'Gulberg III, Lahore'}</p>
            <p style="font-size: 9px; margin: 1px 0;">UAN: ${settings.phone || '042-111-222-333'}</p>
            <p style="font-size: 9px; font-weight: bold; margin: 2px 0;">NTN: ${settings.ntnNumber || '4210982-5'} | STRN: ${settings.strnNumber || '3277876123456'}</p>
            <div class="receipt-divider"></div>
            <p style="font-size: 11px; font-weight: bold; margin: 2px 0;">INVOICE: ${invoice.invoiceNumber}</p>
            <p style="font-size: 9px; margin: 1px 0;">${invoice.date}</p>
            <p style="font-size: 9px; margin: 1px 0;">Cashier: ${invoice.cashierName} | Cust: ${invoice.customerName}</p>
          </div>
          <div class="receipt-divider"></div>
          <table>
            <thead>
              <tr style="border-bottom: 1px solid #000;">
                <th style="text-align: left;">Item</th>
                <th style="text-align: center;">Qty</th>
                <th style="text-align: right;">Rate</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(it => `
                <tr>
                  <td style="text-align: left; max-width: 130px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${it.productName}</td>
                  <td style="text-align: center;">${it.quantity}</td>
                  <td style="text-align: right;">${Number(it.unitPrice).toFixed(0)}</td>
                  <td style="text-align: right;">${Number(it.total).toFixed(0)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="receipt-divider"></div>
          <table>
            <tr><td>Subtotal:</td><td style="text-align: right;">${currency}${Number(invoice.subtotal).toFixed(2)}</td></tr>
            ${invoice.discountTotal > 0 ? `<tr><td>Discount / Bachat:</td><td style="text-align: right;">-${currency}${Number(invoice.discountTotal).toFixed(2)}</td></tr>` : ''}
            <tr><td>GST (${settings.taxPercentage ?? 10}%):</td><td style="text-align: right;">${currency}${Number(invoice.taxTotal).toFixed(2)}</td></tr>
            <tr style="font-weight: bold; font-size: 13px;">
              <td>TOTAL PAYABLE:</td>
              <td style="text-align: right;">${currency}${Number(invoice.grandTotal).toFixed(2)}</td>
            </tr>
            <tr><td>Payment Mode:</td><td style="text-align: right;">${invoice.paymentMethod}</td></tr>
            ${invoice.paymentMethod === 'Cash' ? `
              <tr><td>Cash Tendered:</td><td style="text-align: right;">${currency}${Number(invoice.amountReceived).toFixed(2)}</td></tr>
              <tr><td>Change Returned:</td><td style="text-align: right;">${currency}${Number(invoice.changeReturned).toFixed(2)}</td></tr>
            ` : ''}
          </table>
          <div class="receipt-divider"></div>
          <div class="receipt-center">
            <p style="font-size: 10px; font-weight: bold; margin-top: 4px;">شکریہ! دوبارہ تشریف لائیں</p>
            <p style="font-size: 8px; margin: 2px 0;">Goods once sold can be exchanged within 7 days with original receipt.</p>
          </div>
        </div>
      `;
      window.print();
    },

    printA4Invoice(invoiceId) {
      const invoice = SMS.Storage.findById(SMS.Storage.collections.INVOICES, invoiceId);
      if (!invoice) return;

      const printContainer = document.getElementById('printable-area');
      if (!printContainer) return;

      const modalContent = document.getElementById('invoice-view-content').innerHTML;
      printContainer.innerHTML = modalContent;
      window.print();
    }
  };

  window.SMS.Invoices = Invoices;
})();
