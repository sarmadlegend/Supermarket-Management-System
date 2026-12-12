/**
 * Supermarket Management System - Reports & Analytics Module
 * Comprehensive business intelligence: Sales, Purchases, Profit & Margins, Stock, CSV export & print
 */

window.SMS = window.SMS || {};

(function () {
  let currentReportType = 'sales-daily';
  let currentReportData = [];

  const Reports = {
    initView() {
      this.populateCategorySelect();
      this.bindEvents();
      this.generateReport();
    },

    populateCategorySelect() {
      const select = document.getElementById('report-category-filter');
      if (!select) return;
      const categories = SMS.Storage.getAll(SMS.Storage.collections.CATEGORIES);
      select.innerHTML = '<option value="">All Categories</option>';
      categories.forEach(c => {
        select.innerHTML += `<option value="${c.name}">${c.name}</option>`;
      });
    },

    bindEvents() {
      const typeSelect = document.getElementById('report-type-select');
      if (typeSelect) {
        typeSelect.onchange = (e) => {
          currentReportType = e.target.value;
          this.generateReport();
        };
      }

      const generateBtn = document.getElementById('btn-run-report');
      if (generateBtn) {
        generateBtn.onclick = () => this.generateReport();
      }

      const exportBtn = document.getElementById('btn-export-csv');
      if (exportBtn) {
        exportBtn.onclick = () => this.exportCurrentReportToCSV();
      }

      const printBtn = document.getElementById('btn-print-report');
      if (printBtn) {
        printBtn.onclick = () => this.printReport();
      }
    },

    generateReport() {
      const startDate = document.getElementById('report-start-date')?.value || '';
      const endDate = document.getElementById('report-end-date')?.value || '';
      const category = document.getElementById('report-category-filter')?.value || '';
      const type = document.getElementById('report-type-select')?.value || 'sales-daily';

      currentReportType = type;

      const sales = SMS.Storage.getAll(SMS.Storage.collections.SALES);
      const saleItems = SMS.Storage.getAll(SMS.Storage.collections.SALE_ITEMS);
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const purchases = SMS.Storage.getAll(SMS.Storage.collections.PURCHASES);
      const suppliers = SMS.Storage.getAll(SMS.Storage.collections.SUPPLIERS);
      const customers = SMS.Storage.getAll(SMS.Storage.collections.CUSTOMERS);
      const employees = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES);

      const tableContainer = document.getElementById('report-output-container');
      const summaryStats = document.getElementById('report-summary-stats');
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      // Filter sales by date range
      const filteredSales = sales.filter(s => {
        const saleDate = s.date.substring(0, 10);
        if (startDate && saleDate < startDate) return false;
        if (endDate && saleDate > endDate) return false;
        return true;
      });

      let headers = [];
      let rows = [];
      let summaryCardsHtml = '';

      switch (type) {
        case 'sales-daily':
        case 'sales-monthly':
        case 'sales-yearly': {
          const totalRevenue = filteredSales.reduce((acc, s) => acc + (Number(s.grandTotal) || 0), 0);
          const totalItems = filteredSales.reduce((acc, s) => acc + (Number(s.itemsCount) || 0), 0);
          const totalTax = filteredSales.reduce((acc, s) => acc + (Number(s.taxTotal) || 0), 0);

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Total Sales</span><h3>${filteredSales.length}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Gross Revenue</span><h3>${currency}${totalRevenue.toFixed(2)}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Units Sold</span><h3>${totalItems}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Tax Collected</span><h3>${currency}${totalTax.toFixed(2)}</h3></div></div>
          `;

          headers = ['Invoice #', 'Date & Time', 'Customer', 'Cashier', 'Payment', 'Items', 'Subtotal', 'Tax', 'Grand Total'];
          rows = filteredSales.map(s => [
            s.invoiceNumber,
            s.date,
            s.customerName,
            s.cashierName,
            s.paymentMethod,
            s.itemsCount,
            `${currency}${Number(s.subtotal).toFixed(2)}`,
            `${currency}${Number(s.taxTotal).toFixed(2)}`,
            `${currency}${Number(s.grandTotal).toFixed(2)}`
          ]);
          break;
        }

        case 'profit-report': {
          // Calculate Cost vs Revenue per sale item
          let totalSalesRev = 0;
          let totalCost = 0;

          const prodMap = {};
          products.forEach(p => { prodMap[p.id] = p; });

          const saleIds = new Set(filteredSales.map(s => s.id));
          const matchedSaleItems = saleItems.filter(si => saleIds.has(si.saleId));

          matchedSaleItems.forEach(si => {
            const prod = prodMap[si.productId];
            const costPrice = prod ? Number(prod.purchasePrice) : 0;
            const lineRev = Number(si.total);
            const lineCost = costPrice * Number(si.quantity);

            totalSalesRev += lineRev;
            totalCost += lineCost;
          });

          const grossProfit = totalSalesRev - totalCost;
          const profitMargin = totalSalesRev > 0 ? (grossProfit / totalSalesRev) * 100 : 0;

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Total Revenue</span><h3>${currency}${totalSalesRev.toFixed(2)}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Cost of Goods (COGS)</span><h3>${currency}${totalCost.toFixed(2)}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Net Gross Profit</span><h3 style="color: #16a34a;">${currency}${grossProfit.toFixed(2)}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Profit Margin</span><h3>${profitMargin.toFixed(1)}%</h3></div></div>
          `;

          headers = ['Product Name', 'Units Sold', 'Total Revenue', 'Est. Cost', 'Gross Profit', 'Margin %'];
          // Group by product
          const byProd = {};
          matchedSaleItems.forEach(si => {
            if (!byProd[si.productId]) {
              const p = prodMap[si.productId];
              byProd[si.productId] = {
                name: si.productName,
                costPrice: p ? Number(p.purchasePrice) : 0,
                qty: 0,
                revenue: 0
              };
            }
            byProd[si.productId].qty += Number(si.quantity);
            byProd[si.productId].revenue += Number(si.total);
          });

          rows = Object.values(byProd).map(item => {
            const cost = item.qty * item.costPrice;
            const profit = item.revenue - cost;
            const margin = item.revenue > 0 ? (profit / item.revenue) * 100 : 0;
            return [
              item.name,
              item.qty,
              `${currency}${item.revenue.toFixed(2)}`,
              `${currency}${cost.toFixed(2)}`,
              `${currency}${profit.toFixed(2)}`,
              `${margin.toFixed(1)}%`
            ];
          });
          break;
        }

        case 'product-sales': {
          headers = ['Product ID', 'Product Name', 'Category', 'Units Sold', 'Revenue Generated'];
          const counts = {};
          const matchedIds = new Set(filteredSales.map(s => s.id));

          saleItems.filter(si => matchedIds.has(si.saleId)).forEach(si => {
            if (!counts[si.productId]) {
              const prod = products.find(p => p.id === si.productId);
              counts[si.productId] = {
                id: si.productId,
                name: si.productName,
                category: prod ? prod.category : 'General',
                qty: 0,
                revenue: 0
              };
            }
            counts[si.productId].qty += Number(si.quantity);
            counts[si.productId].revenue += Number(si.total);
          });

          let list = Object.values(counts);
          if (category) {
            list = list.filter(item => item.category === category);
          }
          list.sort((a, b) => b.qty - a.qty);

          const totalUnits = list.reduce((sum, i) => sum + i.qty, 0);
          const totalRev = list.reduce((sum, i) => sum + i.revenue, 0);

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Distinct Products Sold</span><h3>${list.length}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Total Volume</span><h3>${totalUnits} units</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Product Sales Total</span><h3>${currency}${totalRev.toFixed(2)}</h3></div></div>
          `;

          rows = list.map(item => [
            item.id,
            item.name,
            item.category,
            item.qty,
            `${currency}${item.revenue.toFixed(2)}`
          ]);
          break;
        }

        case 'inventory-report': {
          headers = ['Product ID', 'Name', 'Category', 'Stock Qty', 'Unit Cost', 'Selling Price', 'Total Asset Value', 'Status'];
          let totalStockQty = 0;
          let totalValuation = 0;

          const filteredProds = products.filter(p => !category || p.category === category);

          rows = filteredProds.map(p => {
            totalStockQty += Number(p.quantity);
            const val = Number(p.quantity) * Number(p.purchasePrice);
            totalValuation += val;

            const isLow = p.quantity <= (p.minStockLevel || 10);
            const isOut = p.quantity <= 0;

            return [
              p.id,
              p.name,
              p.category,
              p.quantity,
              `${currency}${Number(p.purchasePrice).toFixed(2)}`,
              `${currency}${Number(p.sellingPrice).toFixed(2)}`,
              `${currency}${val.toFixed(2)}`,
              isOut ? 'Out of Stock' : (isLow ? 'Low Stock' : 'In Stock')
            ];
          });

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Total Items Cataloged</span><h3>${filteredProds.length}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Units on Hand</span><h3>${totalStockQty}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Total Stock Asset Value</span><h3>${currency}${totalValuation.toFixed(2)}</h3></div></div>
          `;
          break;
        }

        case 'low-stock-report': {
          headers = ['Product ID', 'Name', 'Category', 'Available Stock', 'Min Threshold', 'Deficit'];
          const lowProds = products.filter(p => p.quantity <= (p.minStockLevel || 10));

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Items Under Threshold</span><h3 style="color: #dc2626;">${lowProds.length}</h3></div></div>
          `;

          rows = lowProds.map(p => [
            p.id,
            p.name,
            p.category,
            p.quantity,
            p.minStockLevel || 10,
            Math.max(0, (p.minStockLevel || 10) - p.quantity)
          ]);
          break;
        }

        case 'expiry-report': {
          headers = ['Product ID', 'Name', 'Category', 'Stock Qty', 'Expiry Date', 'Status'];
          const today = new Date();
          const nearProds = products.filter(p => {
            if (!p.expiryDate) return false;
            const exp = new Date(p.expiryDate);
            const days = (exp - today) / (1000 * 3600 * 24);
            return days <= 60; // within 60 days
          });

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Near Expiry or Expired</span><h3 style="color: #dc2626;">${nearProds.length}</h3></div></div>
          `;

          rows = nearProds.map(p => {
            const exp = new Date(p.expiryDate);
            const isExpired = exp < today;
            return [
              p.id,
              p.name,
              p.category,
              p.quantity,
              p.expiryDate,
              isExpired ? 'EXPIRED' : 'Expiring Soon'
            ];
          });
          break;
        }

        case 'purchases-report': {
          headers = ['PO Number', 'Date', 'Supplier', 'Items', 'Total Cost', 'Status'];
          const filteredPurchases = purchases.filter(p => {
            const pDate = p.date.substring(0, 10);
            if (startDate && pDate < startDate) return false;
            if (endDate && pDate > endDate) return false;
            return true;
          });

          const totalSpend = filteredPurchases.reduce((acc, p) => acc + (Number(p.totalCost) || 0), 0);
          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Total POs</span><h3>${filteredPurchases.length}</h3></div></div>
            <div class="stat-card"><div class="stat-info"><span>Total Spend</span><h3>${currency}${totalSpend.toFixed(2)}</h3></div></div>
          `;

          rows = filteredPurchases.map(p => [
            p.invoiceNumber,
            p.date,
            p.supplierName,
            p.notes || 'Restock',
            `${currency}${Number(p.totalCost).toFixed(2)}`,
            p.status
          ]);
          break;
        }

        case 'employee-report': {
          headers = ['Employee Name', 'Role', 'Status', 'Transactions Handled', 'Total Sales Volume'];
          const empSales = {};
          employees.forEach(e => {
            empSales[e.fullName] = { name: e.fullName, role: e.role, status: e.status, count: 0, revenue: 0 };
          });

          filteredSales.forEach(s => {
            if (empSales[s.cashierName]) {
              empSales[s.cashierName].count += 1;
              empSales[s.cashierName].revenue += Number(s.grandTotal);
            }
          });

          summaryCardsHtml = `
            <div class="stat-card"><div class="stat-info"><span>Total Cashiers</span><h3>${employees.length}</h3></div></div>
          `;

          rows = Object.values(empSales).map(e => [
            e.name,
            e.role,
            e.status,
            e.count,
            `${currency}${e.revenue.toFixed(2)}`
          ]);
          break;
        }

        case 'customer-report': {
          headers = ['Customer ID', 'Full Name', 'Phone', 'Orders Count', 'Total Lifetime Spend'];
          rows = customers.map(c => {
            const cSales = sales.filter(s => s.customerId === c.id);
            const total = cSales.reduce((acc, s) => acc + Number(s.grandTotal), c.totalSpent || 0);
            return [
              c.id,
              c.fullName,
              c.phone || 'N/A',
              cSales.length,
              `${currency}${Number(total).toFixed(2)}`
            ];
          });
          break;
        }

        default:
          headers = ['Info'];
          rows = [['Select a report option above.']];
      }

      currentReportData = { headers, rows, type };

      if (summaryStats) {
        summaryStats.innerHTML = summaryCardsHtml;
      }

      if (tableContainer) {
        if (rows.length === 0) {
          tableContainer.innerHTML = '<p class="text-center py-4 text-muted">No data records found for selected report criteria</p>';
          return;
        }

        tableContainer.innerHTML = `
          <table class="data-table">
            <thead>
              <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rows.map(r => `<tr>${r.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        `;
      }
    },

    exportCurrentReportToCSV() {
      if (!currentReportData || !currentReportData.rows || currentReportData.rows.length === 0) {
        SMS.App.showToast('No report data to export', 'error');
        return;
      }

      let csvContent = 'data:text/csv;charset=utf-8,';
      csvContent += currentReportData.headers.join(',') + '\r\n';

      currentReportData.rows.forEach(row => {
        const escaped = row.map(cell => {
          const str = String(cell).replace(/"/g, '""');
          return `"${str}"`;
        });
        csvContent += escaped.join(',') + '\r\n';
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `${currentReportType}_report_${new Date().toISOString().substring(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      SMS.App.showToast('Report CSV exported successfully!', 'success');
    },

    printReport() {
      const container = document.getElementById('report-output-container');
      const summary = document.getElementById('report-summary-stats');
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const printArea = document.getElementById('printable-area');

      if (!container || !printArea) return;

      printArea.innerHTML = `
        <div style="padding: 20px; font-family: Arial, sans-serif;">
          <h2 style="color: #172554; margin: 0 0 5px 0;">${settings.storeName || 'Supermarket'}</h2>
          <h3 style="margin: 0 0 15px 0; text-transform: uppercase;">${currentReportType.replace(/-/g, ' ')} REPORT</h3>
          <p style="font-size: 12px; color: #666; margin-bottom: 20px;">Generated on: ${new Date().toLocaleString()}</p>
          <div style="margin-bottom: 20px;">${summary ? summary.innerHTML : ''}</div>
          <div>${container.innerHTML}</div>
        </div>
      `;
      window.print();
    }
  };

  window.SMS.Reports = Reports;
})();
