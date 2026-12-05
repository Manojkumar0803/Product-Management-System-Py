/* ==========================================================================
   reports.js - category-wise, price-wise and stock-wise reports.
   Every result comes from /api/v1/products/reports/* (live database rows).
   ========================================================================== */
(function () {
  'use strict';
  const { api, qs, toast, escapeHtml: esc, formatMoney, formatNumber } = PMS;

  function resultTable(rows) {
    if (!rows.length) {
      return PMS.emptyState('bi-inbox', 'No products match this report', 'Adjust the criteria and generate the report again.');
    }
    const value = rows.reduce((s, p) => s + Number(p.price) * Number(p.quantity), 0);
    const units = rows.reduce((s, p) => s + Number(p.quantity), 0);
    return '<div class="d-flex flex-wrap gap-3 px-3 py-2 small text-muted border-bottom" style="background:#FAF9F5">' +
      '<span><strong class="text-body">' + rows.length + '</strong> product' + (rows.length === 1 ? '' : 's') + '</span>' +
      '<span><strong class="text-body">' + formatNumber(units) + '</strong> units</span>' +
      '<span>Stock value <strong class="text-body">' + formatMoney(value) + '</strong></span></div>' +
      '<div class="table-responsive"><table class="table table-hover align-middle"><thead><tr>' +
      '<th>ID</th><th>Product</th><th>Category</th><th>Description</th><th>Price</th><th>Qty</th><th>Status</th></tr></thead><tbody>' +
      rows.map(p => '<tr>' + PMS.productRowCells(p) + '</tr>').join('') + '</tbody></table></div>';
  }

  async function run(btn, target, path, params) {
    const out = document.getElementById(target);
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Generating...';
    out.innerHTML = '<div class="p-4"><span class="skeleton mb-2"></span><span class="skeleton mb-2" style="width:80%"></span><span class="skeleton" style="width:60%"></span></div>';
    try {
      const rows = await api(path + qs(params));
      out.innerHTML = resultTable(rows);
      return rows;
    } catch (e) {
      out.innerHTML = PMS.emptyState('bi-exclamation-triangle', 'Report could not be generated', e.message);
      toast(e.message, 'danger');
      return null;
    } finally {
      btn.disabled = false;
      btn.innerHTML = label;
    }
  }

  function fieldError(id, message) {
    const el = document.getElementById(id);
    const err = document.getElementById(id + 'Err');
    el.classList.toggle('is-invalid', !!message);
    err.textContent = message || '';
    err.style.display = message ? 'block' : '';
  }

  document.addEventListener('DOMContentLoaded', async () => {
    document.querySelectorAll('[data-cur]').forEach(s => { s.textContent = PMS.currencySymbol(); });

    // Category dropdown from the database
    const sel = document.getElementById('repCategory');
    try {
      const cats = await api('/categories');
      sel.innerHTML = '<option value="">Select a category</option>' + cats.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
    } catch (e) {
      sel.innerHTML = '<option value="">Categories unavailable</option>';
      toast(e.message, 'danger');
    }

    document.getElementById('categoryForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!sel.value) { fieldError('repCategory', 'Please select a category'); return; }
      fieldError('repCategory', '');
      const rows = await run(document.getElementById('categoryBtn'), 'categoryResult', '/reports/category', { category: sel.value });
      if (rows) toast('Category report generated (' + rows.length + ' result' + (rows.length === 1 ? '' : 's') + ')');
    });

    document.getElementById('priceForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      const min = document.getElementById('repMin').value.trim();
      const max = document.getElementById('repMax').value.trim();
      let ok = true;
      fieldError('repMin', ''); fieldError('repMax', '');
      if (min === '' || Number(min) < 0 || !Number.isFinite(Number(min))) { fieldError('repMin', 'Enter a minimum price (0 or more)'); ok = false; }
      if (max === '' || Number(max) < 0 || !Number.isFinite(Number(max))) { fieldError('repMax', 'Enter a maximum price (0 or more)'); ok = false; }
      if (ok && Number(min) > Number(max)) { fieldError('repMax', 'Maximum price must be greater than or equal to minimum'); ok = false; }
      if (!ok) return;
      const rows = await run(document.getElementById('priceBtn'), 'priceResult', '/reports/price', { minPrice: min, maxPrice: max });
      if (rows) toast('Price report generated (' + rows.length + ' result' + (rows.length === 1 ? '' : 's') + ')');
    });

    const stockSel = document.getElementById('repStatus');
    document.getElementById('stockForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!stockSel.value) { fieldError('repStatus', 'Please select a stock status'); return; }
      fieldError('repStatus', '');
      const rows = await run(document.getElementById('stockBtn'), 'stockResult', '/reports/stock', { status: stockSel.value });
      if (rows) toast('Stock report generated (' + rows.length + ' result' + (rows.length === 1 ? '' : 's') + ')');
    });

    // Deep links from notifications: reports.html?status=LOW_STOCK
    const params = new URLSearchParams(location.search);
    const status = (params.get('status') || '').toUpperCase();
    if (['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'].includes(status)) {
      stockSel.value = status;
      document.getElementById('stockForm').requestSubmit();
      document.getElementById('stock-report').scrollIntoView();
    }
  });
})();
