/* ==========================================================================
   app.js - shared helpers: layout shell, REST client, toasts, formatting.
   Loaded on every page before the page-specific script.
   ========================================================================== */
(function () {
  'use strict';

  const API = '/api/v1/products';   // relative path: frontend and backend share one server

  /* ---------------------------- Settings ---------------------------- */
  const DEFAULT_SETTINGS = { pageSize: 10, currency: 'INR' };
  const CURRENCY_LOCALE = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE', GBP: 'en-GB' };

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('pms.settings') || '{}');
      return Object.assign({}, DEFAULT_SETTINGS, saved);
    } catch (e) { return Object.assign({}, DEFAULT_SETTINGS); }
  }
  function saveSettings(s) {
    try { localStorage.setItem('pms.settings', JSON.stringify(s)); } catch (e) { /* storage unavailable */ }
  }
  let settings = loadSettings();

  /* ---------------------------- Utilities ---------------------------- */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatMoney(value) {
    const n = Number(value);
    const safe = Number.isFinite(n) ? n : 0;
    try {
      return new Intl.NumberFormat(CURRENCY_LOCALE[settings.currency] || 'en-US',
        { style: 'currency', currency: settings.currency, minimumFractionDigits: 2 }).format(safe);
    } catch (e) { return safe.toFixed(2); }
  }
  function currencySymbol() {
    try {
      const parts = new Intl.NumberFormat(CURRENCY_LOCALE[settings.currency] || 'en-US',
        { style: 'currency', currency: settings.currency }).formatToParts(0);
      const p = parts.find(x => x.type === 'currency');
      return p ? p.value : '';
    } catch (e) { return ''; }
  }
  function formatNumber(n) { return new Intl.NumberFormat().format(Number(n) || 0); }
  function formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    return isNaN(d) ? '-' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** Mirrors the server rule (server is the source of truth). */
  function stockStatusFor(qty) {
    const q = Number(qty);
    if (!Number.isFinite(q) || q < 0) return null;
    if (q === 0) return 'OUT_OF_STOCK';
    if (q <= 10) return 'LOW_STOCK';
    return 'IN_STOCK';
  }
  const STATUS_META = {
    IN_STOCK: { label: 'In Stock', cls: 'badge-in' },
    LOW_STOCK: { label: 'Low Stock', cls: 'badge-low' },
    OUT_OF_STOCK: { label: 'Out of Stock', cls: 'badge-out' }
  };
  function statusBadge(status) {
    const m = STATUS_META[status] || { label: status || '-', cls: 'badge-low' };
    return '<span class="badge-stock ' + m.cls + '">' + escapeHtml(m.label) + '</span>';
  }

  /* ---------------------------- Loading bar ---------------------------- */
  let pending = 0;
  function loading(on) {
    pending = Math.max(0, pending + (on ? 1 : -1));
    const bar = document.getElementById('progressLine');
    if (bar) bar.classList.toggle('on', pending > 0);
  }

  /* ---------------------------- Toasts ---------------------------- */
  function toast(message, type) {
    type = type || 'success';
    const icons = { success: 'bi-check-circle-fill', danger: 'bi-exclamation-octagon-fill', warning: 'bi-exclamation-triangle-fill' };
    let host = document.getElementById('toastHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'toastHost';
      host.className = 'toast-container position-fixed top-0 end-0 p-3';
      host.style.zIndex = 2100;
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = 'toast t-' + type;
    el.setAttribute('role', type === 'danger' ? 'alert' : 'status');
    el.setAttribute('aria-live', type === 'danger' ? 'assertive' : 'polite');
    el.innerHTML = '<div class="toast-body"><i class="bi ' + (icons[type] || icons.success) + '"></i>' +
      '<div class="flex-grow-1">' + escapeHtml(message) + '</div>' +
      '<button type="button" class="btn-close ms-2" data-bs-dismiss="toast" aria-label="Close"></button></div>';
    host.appendChild(el);
    const t = new bootstrap.Toast(el, { delay: type === 'danger' ? 6000 : 3500 });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    t.show();
  }

  /* ---------------------------- REST client ---------------------------- */
  class ApiError extends Error {
    constructor(message, status, fieldErrors) {
      super(message);
      this.status = status;
      this.fieldErrors = fieldErrors || {};
    }
  }

  async function api(path, options) {
    options = options || {};
    const init = { method: options.method || 'GET', headers: { 'Accept': 'application/json' } };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    loading(true);
    try {
      let res;
      try {
        res = await fetch(API + path, init);
      } catch (networkErr) {
        throw new ApiError('Cannot reach the server. Please check that the application is running.', 0);
      }
      if (res.status === 204) return null;
      const text = await res.text();
      let data = null;
      if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
      if (!res.ok) {
        throw new ApiError((data && data.message) || ('Request failed (HTTP ' + res.status + ')'),
          res.status, data && data.fieldErrors);
      }
      return data;
    } finally {
      loading(false);
    }
  }

  function qs(params) {
    return '?' + Object.keys(params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
  }

  /* ---------------------------- Layout shell ---------------------------- */
  const NAV = [
    { section: 'Overview' },
    { key: 'dashboard', icon: 'bi-grid-1x2', label: 'Dashboard', href: 'index.html' },
    { section: 'Catalogue' },
    { key: 'products', icon: 'bi-box-seam', label: 'All Products', href: 'products.html' },
    { key: 'add', icon: 'bi-plus-circle', label: 'Add New Product', href: 'products.html#add' },
    { key: 'categories', icon: 'bi-tags', label: 'Categories', href: 'inventory.html#categories' },
    { section: 'Operations' },
    { key: 'inventory', icon: 'bi-clipboard-data', label: 'Inventory', href: 'inventory.html' },
    { key: 'reports', icon: 'bi-bar-chart-line', label: 'Product Reports', href: 'reports.html' },
    { section: 'System' },
    { key: 'settings', icon: 'bi-gear', label: 'Settings', action: 'settings' }
  ];

  function activeKey() {
    const base = document.body.dataset.page;
    const hash = location.hash;
    if (base === 'products' && hash === '#add') return 'add';
    if (base === 'inventory' && hash === '#categories') return 'categories';
    return base;
  }

  function renderNav() {
    const key = activeKey();
    document.querySelectorAll('#sidebarNav .nav-link').forEach(a => {
      const on = a.dataset.key === key;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function setTitle(title, crumb) {
    const h = document.getElementById('pageTitle');
    const c = document.getElementById('pageCrumb');
    if (h) h.textContent = title;
    if (c) c.textContent = crumb || title;
    document.title = title + ' | Product Management System';
  }

  function buildShell() {
    const content = document.getElementById('content');
    const navHtml = NAV.map(item => {
      if (item.section) return '<div class="nav-section">' + item.section + '</div>';
      const attrs = item.action
        ? 'href="#" data-action="' + item.action + '"'
        : 'href="' + item.href + '"';
      return '<a class="nav-link" ' + attrs + ' data-key="' + item.key + '"><i class="bi ' + item.icon + '"></i><span>' + item.label + '</span></a>';
    }).join('');

    const sidebar = document.createElement('aside');
    sidebar.className = 'sidebar';
    sidebar.id = 'sidebar';
    sidebar.setAttribute('aria-label', 'Main navigation');
    sidebar.innerHTML =
      '<a class="brand text-decoration-none" href="index.html" aria-label="Product Management System home">' +
      '<span class="brand-mark"><i class="bi bi-gem"></i></span>' +
      '<span class="brand-name">Stockhaven<small>Inventory Suite</small></span></a>' +
      '<nav id="sidebarNav" class="nav flex-column">' + navHtml + '</nav>' +
      '<div class="sidebar-footer"><strong>Live data</strong><br>All figures are read from the MySQL database through the REST API.</div>';

    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.id = 'sidebarBackdrop';

    const main = document.createElement('div');
    main.className = 'main';
    main.innerHTML =
      '<header class="topbar">' +
      '<button class="icon-btn d-lg-none" id="menuToggle" type="button" aria-label="Toggle navigation menu" aria-controls="sidebar"><i class="bi bi-list fs-5"></i></button>' +
      '<div class="me-auto"><h1 id="pageTitle"></h1>' +
      '<nav aria-label="breadcrumb"><ol class="breadcrumb"><li class="breadcrumb-item"><a href="index.html">Home</a></li>' +
      '<li class="breadcrumb-item active" aria-current="page" id="pageCrumb"></li></ol></nav></div>' +
      '<form class="topbar-search" id="globalSearchForm" role="search">' +
      '<i class="bi bi-search"></i>' +
      '<input type="search" class="form-control form-control-sm" id="globalSearch" placeholder="Search products..." aria-label="Search products by name" autocomplete="off">' +
      '<kbd>/</kbd></form>' +
      '<div class="dropdown"><button class="icon-btn" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Notifications" id="notifBtn">' +
      '<i class="bi bi-bell"></i><span class="dot d-none" id="notifDot"></span></button>' +
      '<div class="dropdown-menu dropdown-menu-end p-2" style="min-width:290px" id="notifMenu"><div class="px-2 py-1 text-muted small">Loading...</div></div></div>' +
      '<div class="dropdown"><button class="profile-btn" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Administrator menu">' +
      '<span class="avatar">AD</span><span class="who d-none d-sm-block"><strong>Administrator</strong><small>Inventory Manager</small></span>' +
      '<i class="bi bi-chevron-down small text-muted d-none d-sm-block"></i></button>' +
      '<ul class="dropdown-menu dropdown-menu-end"><li><h6 class="dropdown-header">admin@stockhaven.local</h6></li>' +
      '<li><a class="dropdown-item" href="#" data-action="settings"><i class="bi bi-gear me-2"></i>Settings</a></li>' +
      '<li><a class="dropdown-item" href="reports.html"><i class="bi bi-bar-chart-line me-2"></i>Reports</a></li></ul></div>' +
      '</header>';

    main.appendChild(content);
    const footer = document.createElement('footer');
    footer.className = 'page-footer';
    footer.textContent = 'Product Management System · Python Flask REST API · MySQL';
    main.appendChild(footer);

    const bar = document.createElement('div');
    bar.id = 'progressLine';
    bar.className = 'progress-line';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Loading');

    document.body.prepend(main);
    document.body.prepend(backdrop);
    document.body.prepend(sidebar);
    document.body.prepend(bar);

    setTitle(document.body.dataset.title || 'Dashboard', document.body.dataset.crumb);
    renderNav();
    window.addEventListener('hashchange', renderNav);

    // mobile menu
    const closeNav = () => document.body.classList.remove('nav-open');
    document.getElementById('menuToggle').addEventListener('click', () => document.body.classList.toggle('nav-open'));
    backdrop.addEventListener('click', closeNav);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
    sidebar.addEventListener('click', e => { if (e.target.closest('a.nav-link')) closeNav(); });

    // global search: "/" shortcut, Enter goes to the products list filtered by name
    const gs = document.getElementById('globalSearch');
    document.addEventListener('keydown', e => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag)) { e.preventDefault(); gs.focus(); }
    });
    document.getElementById('globalSearchForm').addEventListener('submit', e => {
      e.preventDefault();
      const term = gs.value.trim();
      if (typeof PMS.onGlobalSearch === 'function') { PMS.onGlobalSearch(term); return; }
      location.href = 'products.html' + (term ? '?search=' + encodeURIComponent(term) : '');
    });

    // settings (sidebar + profile menu)
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-action="settings"]');
      if (a) { e.preventDefault(); openSettings(); }
    });

    loadNotifications();
  }

  async function loadNotifications() {
    const menu = document.getElementById('notifMenu');
    try {
      const s = await api('/stats');
      const alerts = s.lowStockProducts + s.outOfStockProducts;
      document.getElementById('notifDot').classList.toggle('d-none', alerts === 0);
      menu.innerHTML = '<h6 class="dropdown-header">Stock alerts</h6>' +
        (alerts === 0
          ? '<div class="px-3 py-2 text-muted small">Everything is well stocked.</div>'
          : '<a class="dropdown-item d-flex justify-content-between align-items-center" href="reports.html?status=OUT_OF_STOCK"><span><i class="bi bi-x-octagon text-danger me-2"></i>Out of stock</span><strong>' + s.outOfStockProducts + '</strong></a>' +
            '<a class="dropdown-item d-flex justify-content-between align-items-center" href="reports.html?status=LOW_STOCK"><span><i class="bi bi-exclamation-triangle text-warning me-2"></i>Low stock</span><strong>' + s.lowStockProducts + '</strong></a>');
    } catch (e) {
      menu.innerHTML = '<div class="px-3 py-2 text-muted small">Notifications unavailable.</div>';
    }
  }

  /* ---------------------------- Settings modal ---------------------------- */
  function openSettings() {
    let el = document.getElementById('settingsModal');
    if (!el) {
      el = document.createElement('div');
      el.className = 'modal fade';
      el.id = 'settingsModal';
      el.tabIndex = -1;
      el.setAttribute('aria-labelledby', 'settingsTitle');
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML =
        '<div class="modal-dialog modal-dialog-centered"><div class="modal-content">' +
        '<div class="modal-header"><h2 class="modal-title" id="settingsTitle">Settings</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>' +
        '<div class="modal-body">' +
        '<div class="mb-3"><label class="form-label" for="setCurrency">Display currency</label><select class="form-select" id="setCurrency">' +
        '<option value="INR">Indian Rupee (INR)</option><option value="USD">US Dollar (USD)</option><option value="EUR">Euro (EUR)</option><option value="GBP">British Pound (GBP)</option></select>' +
        '<div class="form-text">Only changes how amounts are displayed; stored prices are unchanged.</div></div>' +
        '<div class="mb-1"><label class="form-label" for="setPageSize">Rows per page</label><select class="form-select" id="setPageSize">' +
        '<option>5</option><option>10</option><option>20</option><option>50</option></select></div></div>' +
        '<div class="modal-footer"><button class="btn btn-outline-secondary" data-bs-dismiss="modal" type="button">Cancel</button><button class="btn btn-primary" id="saveSettings" type="button">Save settings</button></div>' +
        '</div></div>';
      document.body.appendChild(el);
      el.querySelector('#saveSettings').addEventListener('click', () => {
        settings = {
          currency: el.querySelector('#setCurrency').value,
          pageSize: parseInt(el.querySelector('#setPageSize').value, 10)
        };
        saveSettings(settings);
        bootstrap.Modal.getInstance(el).hide();
        toast('Settings saved. Refreshing view...');
        setTimeout(() => location.reload(), 600);
      });
    }
    el.querySelector('#setCurrency').value = settings.currency;
    el.querySelector('#setPageSize').value = String(settings.pageSize);
    bootstrap.Modal.getOrCreateInstance(el).show();
  }

  /* ---------------------------- Public API ---------------------------- */
  const PMS = {
    api, qs, ApiError, toast, escapeHtml, formatMoney, formatNumber, formatDate, currencySymbol,
    statusBadge, stockStatusFor, STATUS_META, setTitle,
    get settings() { return settings; },
    onGlobalSearch: null,
    refreshNotifications: loadNotifications,
    emptyState: function (icon, title, text) {
      return '<div class="empty-state"><div class="ring"><i class="bi ' + icon + '"></i></div><h6>' +
        escapeHtml(title) + '</h6><p class="mb-0 small">' + escapeHtml(text) + '</p></div>';
    },
    productRowCells: function (p) {
      return '<td class="num">' + escapeHtml(p.productId) + '</td>' +
        '<td class="cell-name">' + escapeHtml(p.productName) + '</td>' +
        '<td><span class="cat-chip">' + escapeHtml(p.category) + '</span></td>' +
        '<td class="cell-desc" title="' + escapeHtml(p.description || '') + '">' + escapeHtml(p.description || '-') + '</td>' +
        '<td class="num fw-semibold">' + formatMoney(p.price) + '</td>' +
        '<td class="num">' + formatNumber(p.quantity) + '</td>' +
        '<td>' + statusBadge(p.stockStatus) + '</td>';
    }
  };
  window.PMS = PMS;

  document.addEventListener('DOMContentLoaded', buildShell);
})();
