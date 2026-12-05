/* ==========================================================================
   inventory.js - stock overview, category summary and quick quantity updates.
   ========================================================================== */
(function () {
  'use strict';
  const { api, toast, escapeHtml: esc, formatMoney, formatNumber, statusBadge } = PMS;

  let products = [];
  let filter = '';

  function setText(id, v) { document.getElementById(id).textContent = v; }

  async function load() {
    const body = document.getElementById('stockBody');
    body.innerHTML = '<tr class="skeleton-row">' + '<td><span class="skeleton"></span></td>'.repeat(7) + '</tr>';
    try {
      const [stats, rows] = await Promise.all([api('/stats'), api('')]);
      products = rows;
      setText('invIn', formatNumber(stats.inStockProducts));
      setText('invLow', formatNumber(stats.lowStockProducts));
      setText('invOut', formatNumber(stats.outOfStockProducts));
      setText('invValue', formatMoney(stats.totalInventoryValue));
      renderCategories();
      renderStock();
    } catch (e) {
      body.innerHTML = '<tr><td colspan="7">' + PMS.emptyState('bi-wifi-off', 'Could not load inventory', e.message) + '</td></tr>';
      toast(e.message, 'danger');
    }
  }

  function renderCategories() {
    const body = document.getElementById('categoryBody');
    const map = new Map();
    products.forEach(p => {
      const key = p.category.toLowerCase();
      const row = map.get(key) || { name: p.category, count: 0, units: 0, value: 0 };
      row.count += 1;
      row.units += Number(p.quantity);
      row.value += Number(p.price) * Number(p.quantity);
      map.set(key, row);
    });
    const rows = [...map.values()].sort((a, b) => b.value - a.value);
    const total = rows.reduce((s, r) => s + r.value, 0);
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="5">' + PMS.emptyState('bi-tags', 'No categories yet', 'Categories appear automatically when you add products.') + '</td></tr>';
      return;
    }
    body.innerHTML = rows.map(r => {
      const pct = total > 0 ? Math.round(r.value / total * 100) : 0;
      return '<tr><td><span class="cat-chip">' + esc(r.name) + '</span></td><td class="num">' + r.count + '</td><td class="num">' + formatNumber(r.units) +
        '</td><td class="num fw-semibold">' + formatMoney(r.value) + '</td>' +
        '<td style="min-width:150px"><div class="d-flex align-items-center gap-2"><div class="bar-track flex-grow-1" role="img" aria-label="' + pct + ' percent of inventory value"><div class="bar-fill" style="width:' + pct + '%"></div></div><span class="small text-muted num">' + pct + '%</span></div></td></tr>';
    }).join('');
  }

  function renderStock() {
    const body = document.getElementById('stockBody');
    let rows = products.slice();
    if (filter) rows = rows.filter(p => p.stockStatus === filter);
    rows.sort((a, b) => a.quantity - b.quantity || a.productName.localeCompare(b.productName));
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7">' + PMS.emptyState('bi-clipboard-check', 'Nothing to show', filter ? 'No products have this stock status.' : 'Add products to track their stock.') + '</td></tr>';
      return;
    }
    body.innerHTML = rows.map(p =>
      '<tr><td class="num">' + p.productId + '</td><td class="cell-name">' + esc(p.productName) + '</td>' +
      '<td><span class="cat-chip">' + esc(p.category) + '</span></td>' +
      '<td class="num">' + formatMoney(p.price) + '</td>' +
      '<td>' + statusBadge(p.stockStatus) + '</td>' +
      '<td class="num fw-semibold">' + formatMoney(Number(p.price) * Number(p.quantity)) + '</td>' +
      '<td class="text-end"><div class="qty-adjust">' +
      '<button class="btn btn-outline-secondary btn-icon" type="button" data-adj="-1" data-id="' + p.productId + '" aria-label="Decrease quantity of ' + esc(p.productName) + '"><i class="bi bi-dash"></i></button>' +
      '<input class="form-control form-control-sm" type="number" min="0" step="1" value="' + p.quantity + '" data-qty="' + p.productId + '" aria-label="Quantity of ' + esc(p.productName) + '">' +
      '<button class="btn btn-outline-secondary btn-icon" type="button" data-adj="1" data-id="' + p.productId + '" aria-label="Increase quantity of ' + esc(p.productName) + '"><i class="bi bi-plus"></i></button>' +
      '<button class="btn btn-primary btn-sm ms-1" type="button" data-save="' + p.productId + '">Update</button></div></td></tr>').join('');
  }

  async function saveQuantity(id, button) {
    const input = document.querySelector('input[data-qty="' + id + '"]');
    const raw = input.value.trim();
    if (!/^\d+$/.test(raw)) { input.classList.add('is-invalid'); toast('Quantity must be a whole number of 0 or more', 'danger'); return; }
    input.classList.remove('is-invalid');
    const p = products.find(x => x.productId === id);
    if (!p) return;
    const qty = parseInt(raw, 10);
    if (qty === p.quantity) { toast('Quantity is unchanged', 'warning'); return; }
    button.disabled = true;
    try {
      const saved = await api('/' + id, { method: 'PUT', body: {
        productName: p.productName, category: p.category, description: p.description, price: Number(p.price), quantity: qty } });
      toast(saved.productName + ': quantity set to ' + saved.quantity + ' (' + PMS.STATUS_META[saved.stockStatus].label + ')');
      PMS.refreshNotifications();
      await load();
    } catch (e) {
      toast(e.message, 'danger');
      button.disabled = false;
      if (e.status === 404) load();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('stockFilter').addEventListener('click', e => {
      const b = e.target.closest('button[data-status]');
      if (!b) return;
      filter = b.dataset.status;
      document.querySelectorAll('#stockFilter .nav-link').forEach(x => x.classList.toggle('active', x === b));
      renderStock();
    });
    document.getElementById('stockBody').addEventListener('click', e => {
      const adj = e.target.closest('button[data-adj]');
      if (adj) {
        const input = document.querySelector('input[data-qty="' + adj.dataset.id + '"]');
        input.value = Math.max(0, (parseInt(input.value, 10) || 0) + parseInt(adj.dataset.adj, 10));
        return;
      }
      const save = e.target.closest('button[data-save]');
      if (save) saveQuantity(parseInt(save.dataset.save, 10), save);
    });
    document.getElementById('stockBody').addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.matches('input[data-qty]')) {
        e.preventDefault();
        saveQuantity(parseInt(e.target.dataset.qty, 10), document.querySelector('button[data-save="' + e.target.dataset.qty + '"]'));
      }
    });
    load();
  });
})();
