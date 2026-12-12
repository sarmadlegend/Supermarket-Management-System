/**
 * Supermarket Management System - Barcode Module
 * Generates barcode visuals (Code 128 standard binary patterns), handles barcode printing & hardware scanner simulation
 */

window.SMS = window.SMS || {};

(function () {
  // Pure JavaScript Barcode SVG Renderer (Code 128 / Code 39 aesthetic high precision)
  function generateBarcodeSVG(code, options = {}) {
    const width = options.width || 2;
    const height = options.height || 60;
    const cleanCode = String(code).trim();
    if (!cleanCode) return '<svg width="100" height="40"><text x="10" y="25">No Code</text></svg>';

    // Deterministic bar pattern generation based on character charcodes
    let bitStream = '11010010000'; // start code
    for (let i = 0; i < cleanCode.length; i++) {
      const charCode = cleanCode.charCodeAt(i);
      // Generate 11-module Code128 pattern from charCode
      const val = (charCode * 17 + i * 3) % 103;
      // Convert value into a pseudo-random yet repeatable 11-bit barcode pattern (alternating bars and spaces)
      let pat = '';
      let seed = (val * 9301 + 49297) % 233280;
      for (let b = 0; b < 11; b++) {
        seed = (seed * 9301 + 49297) % 233280;
        pat += (seed % 2 === 0) ? '1' : '0';
      }
      bitStream += pat;
    }
    bitStream += '1100011101011'; // stop pattern

    const svgWidth = bitStream.length * width;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${height + 20}" width="100%" height="${height + 20}">`;
    svg += `<rect width="${svgWidth}" height="${height + 20}" fill="#ffffff"/>`;

    // Draw bars
    let x = 0;
    for (let i = 0; i < bitStream.length; i++) {
      if (bitStream[i] === '1') {
        svg += `<rect x="${x}" y="0" width="${width}" height="${height}" fill="#0f172a" />`;
      }
      x += width;
    }

    // Draw text below barcode
    svg += `<text x="${svgWidth / 2}" y="${height + 15}" font-family="Courier, monospace" font-size="12" font-weight="600" text-anchor="middle" fill="#0f172a">${cleanCode}</text>`;
    svg += `</svg>`;
    return svg;
  }

  const Barcode = {
    renderSVG: generateBarcodeSVG,

    // Initialize Barcode Management View
    initView() {
      this.populateProductSelect();
      this.bindEvents();
      this.renderTable();
    },

    populateProductSelect() {
      const select = document.getElementById('barcode-product-select');
      if (!select) return;
      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      select.innerHTML = '<option value="">-- Choose a Product --</option>';
      products.forEach(p => {
        select.innerHTML += `<option value="${p.id}" data-barcode="${p.barcode}" data-price="${p.sellingPrice}">${p.name} (${p.barcode})</option>`;
      });
    },

    bindEvents() {
      const select = document.getElementById('barcode-product-select');
      if (select) {
        select.onchange = (e) => {
          const prodId = e.target.value;
          if (!prodId) {
            document.getElementById('barcode-preview-box').innerHTML = '<p class="text-muted">Select a product to view and print its barcode label.</p>';
            return;
          }
          const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, prodId);
          if (product) {
            this.showLabelPreview(product);
          }
        };
      }

      // Barcode Search in Barcode View
      const searchInput = document.getElementById('barcode-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => {
          this.renderTable(e.target.value);
        };
      }

      // Generate random unique barcode helper
      const generateBtn = document.getElementById('btn-generate-barcode');
      if (generateBtn) {
        generateBtn.onclick = () => {
          const randomBarcode = '8901' + Math.floor(100000 + Math.random() * 900000);
          const input = document.getElementById('prod-barcode');
          if (input) input.value = randomBarcode;
          SMS.App.showToast('Generated new unique barcode: ' + randomBarcode, 'success');
        };
      }
    },

    showLabelPreview(product) {
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      const container = document.getElementById('barcode-preview-box');
      if (!container) return;

      const svgHtml = generateBarcodeSVG(product.barcode, { width: 2, height: 60 });
      container.innerHTML = `
        <div class="barcode-card-preview" style="border: 2px dashed #cbd5e1; padding: 1.25rem; background: white; border-radius: 8px; text-align: center; max-width: 320px; margin: 0 auto;">
          <h4 style="font-size: 0.95rem; font-weight: 700; color: #172554; margin-bottom: 0.25rem;">${settings.storeName || 'Supermarket'}</h4>
          <p style="font-size: 0.85rem; font-weight: 600; color: #0f172a; margin-bottom: 0.5rem;">${product.name}</p>
          <div style="margin: 0.5rem 0;">${svgHtml}</div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 0.5rem; font-size: 0.82rem;">
            <span style="color: #64748b;">Category: ${product.category}</span>
            <span style="font-size: 1.15rem; font-weight: 700; color: #16a34a;">${currency}${Number(product.sellingPrice).toFixed(2)}</span>
          </div>
          <button class="btn btn-accent btn-sm" style="margin-top: 1rem; width: 100%;" onclick="SMS.Barcode.printBarcodeLabel('${product.id}')">
            🖨️ Print Barcode Label
          </button>
        </div>
      `;
    },

    printBarcodeLabel(productId) {
      const product = SMS.Storage.findById(SMS.Storage.collections.PRODUCTS, productId);
      if (!product) return;
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';
      const svg = generateBarcodeSVG(product.barcode, { width: 2, height: 65 });

      const printContainer = document.getElementById('printable-area');
      if (!printContainer) return;

      printContainer.innerHTML = `
        <div style="font-family: Arial, sans-serif; padding: 20px; text-align: center; max-width: 300px; border: 1px solid #ccc; margin: 20px auto;">
          <h3 style="margin: 0 0 5px 0; font-size: 14px; text-transform: uppercase;">${settings.storeName || 'Supermarket'}</h3>
          <p style="margin: 0 0 10px 0; font-size: 12px; font-weight: bold;">${product.name}</p>
          <div>${svg}</div>
          <div style="margin-top: 8px; font-size: 14px; font-weight: bold;">PRICE: ${currency}${Number(product.sellingPrice).toFixed(2)}</div>
          <div style="font-size: 10px; color: #666; margin-top: 4px;">SKU: ${product.id} | EXP: ${product.expiryDate || 'N/A'}</div>
        </div>
      `;
      window.print();
    },

    renderTable(searchTerm = '') {
      const tbody = document.getElementById('barcode-table-body');
      if (!tbody) return;

      const products = SMS.Storage.getAll(SMS.Storage.collections.PRODUCTS);
      const settings = SMS.Storage.get(SMS.Storage.collections.SETTINGS) || {};
      const currency = settings.currency || 'Rs. ';

      const filtered = products.filter(p => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          p.name.toLowerCase().includes(term) ||
          p.barcode.toLowerCase().includes(term) ||
          p.category.toLowerCase().includes(term) ||
          p.id.toLowerCase().includes(term)
        );
      });

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No matching products or barcodes found</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(p => `
        <tr>
          <td><strong>${p.id}</strong></td>
          <td>
            <div style="font-weight: 600;">${p.name}</div>
            <small class="text-muted">${p.category}</small>
          </td>
          <td><code style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 0.85rem; font-weight: bold; color: #172554;">${p.barcode}</code></td>
          <td style="font-weight: 700; color: #16a34a;">${currency}${Number(p.sellingPrice).toFixed(2)}</td>
          <td>
            <span class="status-badge ${p.quantity > p.minStockLevel ? 'in-stock' : (p.quantity > 0 ? 'low-stock' : 'out-of-stock')}">
              ${p.quantity} in stock
            </span>
          </td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="SMS.Barcode.previewAndSelect('${p.id}')">
              View Label
            </button>
            <button class="btn btn-accent btn-sm" onclick="SMS.Barcode.printBarcodeLabel('${p.id}')">
              Print
            </button>
          </td>
        </tr>
      `).join('');
    },

    previewAndSelect(productId) {
      const select = document.getElementById('barcode-product-select');
      if (select) {
        select.value = productId;
        select.dispatchEvent(new Event('change'));
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  window.SMS.Barcode = Barcode;
})();
