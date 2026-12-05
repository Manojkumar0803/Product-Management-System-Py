/* ==========================================================================
   products.js - product table (search / filter / sort / pagination),
   add form, edit modal, view modal and delete confirmation.
   Used by index.html (dashboard) and products.html.
   ========================================================================== */
(function () {
  'use strict';

  const { api, toast, escapeHtml: esc, formatMoney, formatNumber, statusBadge, stockStatusFor, STATUS_META } = PMS;

  const state = {
    data: [],            // rows returned by the API (all products, or search results)
    search: '',
    category: '',
    status: '',
    sort: 'newest',
    page: 1,
    pageSize: PMS.settings.pageSize
  };
  let categories = [];
  const DEFAULT_CATEGORIES = ['Electronics', 'Furniture', 'Stationery', 'Clothing', 'Groceries',
    'Home & Kitchen', 'Beauty & Personal Care', 'Sports & Outdoors', 'Toys & Games', 'Books'];
  const OTHER = '__other__';

  /** Dropdown = default categories + categories already in the database + "Other". */
  function fillCategoryOptions() {
    const map = new Map();
    DEFAULT_CATEGORIES.concat(categories).forEach(c => map.set(c.toLowerCase(), c)); // database spelling wins
    const all = [...map.values()].sort((a, b) => a.localeCompare(b));
    document.querySelectorAll('select[name="category"]').forEach(sel => {
      const cur = sel.value;
      sel.innerHTML = '<option value="">Select a category</option>' +
        all.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('') +
        '<option value="' + OTHER + '">+ Other (new category)...</option>';
      if (cur) sel.value = cur;
    });
  }
  let editingId = null;
  let deleteTarget = null;
  let els = {};
  let modals = {};

  /* ============================== Forms ============================== */

  function formFields(p) {
    return '' +
      '<div class="row g-3">' +
      '<div class="col-md-8 field"><label class="form-label" for="' + p + 'Name">Product name <span class="req">*</span></label>' +
      '<input class="form-control" id="' + p + 'Name" name="productName" maxlength="100" placeholder="e.g. Wireless Ergonomic Mouse" autocomplete="off" required>' +
      '<div class="invalid-feedback"></div></div>' +
      '<div class="col-md-4 field"><label class="form-label" for="' + p + 'Category">Category <span class="req">*</span></label>' +
      '<select class="form-select" id="' + p + 'Category" name="category" required><option value="">Select a category</option></select>' +
      '<input class="form-control mt-2 d-none" id="' + p + 'NewCategory" name="newCategory" maxlength="100" placeholder="Enter new category name" autocomplete="off">' +
      '<div class="invalid-feedback"></div></div>' +
      '<div class="col-12 field"><label class="form-label" for="' + p + 'Description">Description</label>' +
      '<textarea class="form-control" id="' + p + 'Description" name="description" rows="3" maxlength="500" placeholder="Short description, key features or notes (optional)"></textarea>' +
      '<div class="d-flex justify-content-between"><div class="invalid-feedback"></div><div class="form-text ms-auto"><span data-counter>0</span>/500</div></div></div>' +
      '<div class="col-md-4 field"><label class="form-label" for="' + p + 'Price">Price <span class="req">*</span></label>' +
      '<div class="input-group"><span class="input-group-text" data-currency>' + esc(PMS.currencySymbol()) + '</span>' +
      '<input class="form-control" id="' + p + 'Price" name="price" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" required></div>' +
      '<div class="invalid-feedback"></div></div>' +
      '<div class="col-md-4 field"><label class="form-label" for="' + p + 'Quantity">Quantity <span class="req">*</span></label>' +
      '<input class="form-control" id="' + p + 'Quantity" name="quantity" type="number" inputmode="numeric" step="1" min="0" placeholder="0" required>' +
      '<div class="invalid-feedback"></div></div>' +
      '<div class="col-md-4"><label class="form-label">Stock status <span class="form-text">(automatic)</span></label>' +
      '<div class="stock-preview" data-stock-preview aria-live="polite"><span class="text-muted small">Enter a quantity</span></div></div>' +
      '</div>';
  }

  const $f = (root, name) => root.querySelector('[name="' + name + '"]');

  function setError(root, name, message) {
    const input = $f(root, name);
    const err = input.closest('.field').querySelector('.invalid-feedback');
    if (message) {
      input.classList.add('is-invalid');
      err.textContent = message;
      err.style.display = 'block';
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.classList.remove('is-invalid');
      err.textContent = '';
      err.style.display = '';
      input.removeAttribute('aria-invalid');
    }
  }
  function clearErrors(root) {
    ['productName', 'category', 'description', 'price', 'quantity'].forEach(n => setError(root, n, null));
  }

  function updateStockPreview(root) {
    const box = root.querySelector('[data-stock-preview]');
    const raw = $f(root, 'quantity').value.trim();
    const status = /^\d+$/.test(raw) ? stockStatusFor(parseInt(raw, 10)) : null;
    box.innerHTML = status ? statusBadge(status) : '<span class="text-muted small">Enter a quantity</span>';
  }

  function bindForm(root) {
    $f(root, 'quantity').addEventListener('input', () => updateStockPreview(root));
    const desc = $f(root, 'description');
    desc.addEventListener('input', () => { root.querySelector('[data-counter]').textContent = desc.value.length; });
    root.querySelectorAll('input,textarea').forEach(i => i.addEventListener('input', () => setError(root, i.name, null)));
    const catSel = $f(root, 'category'), newCat = $f(root, 'newCategory');
    catSel.addEventListener('change', () => {
      setError(root, 'category', null);
      const other = catSel.value === OTHER;
      newCat.classList.toggle('d-none', !other);
      if (other) newCat.focus(); else newCat.value = '';
    });
  }

  function resetForm(root) {
    root.querySelectorAll('input,textarea').forEach(i => { i.value = ''; });
    $f(root, 'category').value = '';
    $f(root, 'newCategory').classList.add('d-none');
    clearErrors(root);
    root.querySelector('[data-counter]').textContent = '0';
    updateStockPreview(root);
  }

  function fillForm(root, p) {
    $f(root, 'productName').value = p.productName || '';
    const sel = $f(root, 'category');
    if (p.category && ![...sel.options].some(o => o.value === p.category)) {
      sel.add(new Option(p.category, p.category), sel.options[sel.options.length - 1]);
    }
    sel.value = p.category || '';
    const nc = $f(root, 'newCategory'); nc.value = ''; nc.classList.add('d-none');
    $f(root, 'description').value = p.description || '';
    $f(root, 'price').value = p.price != null ? Number(p.price).toFixed(2) : '';
    $f(root, 'quantity').value = p.quantity != null ? p.quantity : '';
    root.querySelector('[data-counter]').textContent = ($f(root, 'description').value || '').length;
    clearErrors(root);
    updateStockPreview(root);
  }

  /** Client-side validation mirroring the server rules. Returns a payload or null. */
  function readAndValidate(root) {
    clearErrors(root);
    let ok = true;
    const fail = (name, msg) => { setError(root, name, msg); ok = false; };

    const productName = $f(root, 'productName').value.trim();
    const catValue = $f(root, 'category').value;
    const category = (catValue === OTHER ? $f(root, 'newCategory').value : catValue).trim();
    const description = $f(root, 'description').value;
    const priceRaw = $f(root, 'price').value.trim();
    const qtyRaw = $f(root, 'quantity').value.trim();

    if (!productName) fail('productName', 'Product name is required');
    else if (productName.length > 100) fail('productName', 'Product name must not exceed 100 characters');

    if (!category) fail('category', 'Category is required');
    else if (category.length > 100) fail('category', 'Category must not exceed 100 characters');

    if (description.length > 500) fail('description', 'Description must not exceed 500 characters');

    const price = Number(priceRaw);
    if (!priceRaw || !Number.isFinite(price)) fail('price', 'Price is required');
    else if (price <= 0) fail('price', 'Price must be greater than zero');
    else if (!/^\d{1,8}(\.\d{1,2})?$/.test(priceRaw)) fail('price', 'Use at most 8 digits and 2 decimal places');

    let quantity = null;
    if (qtyRaw === '') fail('quantity', 'Quantity is required');
    else if (!/^-?\d+$/.test(qtyRaw)) fail('quantity', 'Quantity must be a whole number');
    else if (parseInt(qtyRaw, 10) < 0) fail('quantity', 'Quantity cannot be negative');
    else if (parseInt(qtyRaw, 10) > 2147483647) fail('quantity', 'Quantity is too large');
    else quantity = parseInt(qtyRaw, 10);

    if (!ok) {
      const firstBad = root.querySelector('.is-invalid');
      if (firstBad) firstBad.focus();
      return null;
    }
    return { productName, category, description: description.trim() || null, price, quantity };
  }

  /** Show server-side validation / duplicate errors next to the fields. */
  function showServerErrors(root, err) {
    if (err.fieldErrors && Object.keys(err.fieldErrors).length) {
      Object.keys(err.fieldErrors).forEach(k => { if ($f(root, k)) setError(root, k, err.fieldErrors[k]); });
    } else if (err.status === 409) {
      setError(root, 'productName', err.message);
      $f(root, 'productName').focus();
    }
  }

  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) {
      btn.dataset.label = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>' + (label || 'Saving...');
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  }

  /* ============================== Data ============================== */

  async function loadCategories() {
    try {
      categories = await api('/categories');
    } catch (e) { categories = []; }
    fillCategoryOptions();
    // category filter
    if (els.category) {
      const cur = els.category.value;
      els.category.innerHTML = '<option value="">All categories</option>' +
        categories.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
      els.category.value = categories.includes(cur) ? cur : '';
      state.category = els.category.value;
    }
  }

  async function loadStats() {
    if (!document.getElementById('statTotal')) return;
    try {
      const s = await api('/stats');
      document.getElementById('statTotal').textContent = formatNumber(s.totalProducts);
      document.getElementById('statCategories').textContent = formatNumber(s.totalCategories);
      document.getElementById('statLow').textContent = formatNumber(s.lowStockProducts);
      document.getElementById('statLowNote').textContent = formatNumber(s.outOfStockProducts) + ' out of stock';
      document.getElementById('statValue').textContent = formatMoney(s.totalInventoryValue);
      document.getElementById('statInStockNote').textContent = formatNumber(s.inStockProducts) + ' fully in stock';
    } catch (e) {
      toast(e.message, 'danger');
      ['statTotal', 'statCategories', 'statLow', 'statValue'].forEach(id => { document.getElementById(id).textContent = '-'; });
    }
  }

  function showSkeleton() {
    const rows = [];
    for (let i = 0; i < Math.min(state.pageSize, 5); i++) {
      rows.push('<tr class="skeleton-row">' + '<td><span class="skeleton"></span></td>'.repeat(8) + '</tr>');
    }
    els.body.innerHTML = rows.join('');
  }

  async function loadProducts() {
    showSkeleton();
    try {
      state.data = state.search
        ? await api('/search' + PMS.qs({ name: state.search }))
        : await api('');
      render();
    } catch (e) {
      state.data = [];
      els.body.innerHTML = '<tr><td colspan="8">' +
        PMS.emptyState('bi-wifi-off', 'Could not load products', e.message) + '</td></tr>';
      els.pager.innerHTML = '';
      els.info.textContent = '';
      toast(e.message, 'danger');
    }
  }

  async function refreshAll() {
    await Promise.all([loadCategories(), loadStats()]);
    await loadProducts();
    PMS.refreshNotifications();
  }

  /* ============================== Table ============================== */

  function visibleRows() {
    let rows = state.data.slice();
    if (state.category) rows = rows.filter(p => (p.category || '').toLowerCase() === state.category.toLowerCase());
    if (state.status) rows = rows.filter(p => p.stockStatus === state.status);
    const cmp = {
      'newest': (a, b) => b.productId - a.productId,
      'oldest': (a, b) => a.productId - b.productId,
      'price-asc': (a, b) => Number(a.price) - Number(b.price),
      'price-desc': (a, b) => Number(b.price) - Number(a.price),
      'name-asc': (a, b) => a.productName.localeCompare(b.productName, undefined, { sensitivity: 'base' }),
      'name-desc': (a, b) => b.productName.localeCompare(a.productName, undefined, { sensitivity: 'base' })
    }[state.sort];
    return rows.sort(cmp);
  }

  function render() {
    const rows = visibleRows();
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * state.pageSize;
    const slice = rows.slice(start, start + state.pageSize);

    if (!slice.length) {
      const filtered = state.search || state.category || state.status;
      els.body.innerHTML = '<tr><td colspan="8">' + (filtered
        ? PMS.emptyState('bi-search', 'No matching products', 'Try a different search term or clear the filters.')
        : PMS.emptyState('bi-box-seam', 'No products yet', 'Add your first product to start managing inventory.')) + '</td></tr>';
    } else {
      els.body.innerHTML = slice.map(p =>
        '<tr>' + PMS.productRowCells(p) +
        '<td class="text-end text-nowrap">' +
        '<button type="button" class="btn btn-outline-secondary btn-icon view" data-act="view" data-id="' + p.productId + '" title="View" aria-label="View ' + esc(p.productName) + '"><i class="bi bi-eye"></i></button> ' +
        '<button type="button" class="btn btn-outline-secondary btn-icon edit" data-act="edit" data-id="' + p.productId + '" title="Edit" aria-label="Edit ' + esc(p.productName) + '"><i class="bi bi-pencil"></i></button> ' +
        '<button type="button" class="btn btn-outline-secondary btn-icon del" data-act="delete" data-id="' + p.productId + '" title="Delete" aria-label="Delete ' + esc(p.productName) + '"><i class="bi bi-trash3"></i></button>' +
        '</td></tr>').join('');
    }

    els.info.textContent = total
      ? 'Showing ' + (start + 1) + '–' + (start + slice.length) + ' of ' + total + ' product' + (total === 1 ? '' : 's')
      : '0 products';
    renderPager(pages);
  }

  function renderPager(pages) {
    if (pages <= 1) { els.pager.innerHTML = ''; return; }
    const cur = state.page;
    const nums = new Set([1, pages, cur - 1, cur, cur + 1]);
    const list = [...nums].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    let html = '<li class="page-item ' + (cur === 1 ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + (cur - 1) + '" aria-label="Previous page"><i class="bi bi-chevron-left"></i></a></li>';
    let prev = 0;
    list.forEach(n => {
      if (n - prev > 1) html += '<li class="page-item disabled"><span class="page-link">&hellip;</span></li>';
      html += '<li class="page-item ' + (n === cur ? 'active' : '') + '"><a class="page-link" href="#" data-page="' + n + '"' + (n === cur ? ' aria-current="page"' : '') + '>' + n + '</a></li>';
      prev = n;
    });
    html += '<li class="page-item ' + (cur === pages ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + (cur + 1) + '" aria-label="Next page"><i class="bi bi-chevron-right"></i></a></li>';
    els.pager.innerHTML = html;
  }

  function bindTable() {
    let timer;
    els.search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { state.search = els.search.value.trim(); state.page = 1; loadProducts(); }, 300);
    });
    els.category.addEventListener('change', () => { state.category = els.category.value; state.page = 1; render(); });
    els.statusFilter.addEventListener('change', () => { state.status = els.statusFilter.value; state.page = 1; render(); });
    els.sort.addEventListener('change', () => { state.sort = els.sort.value; state.page = 1; render(); });
    els.reset.addEventListener('click', () => {
      els.search.value = ''; els.category.value = ''; els.statusFilter.value = ''; els.sort.value = 'newest';
      Object.assign(state, { search: '', category: '', status: '', sort: 'newest', page: 1 });
      loadProducts();
    });
    els.pager.addEventListener('click', e => {
      const a = e.target.closest('a[data-page]');
      if (!a) return;
      e.preventDefault();
      const n = parseInt(a.dataset.page, 10);
      if (n >= 1) { state.page = n; render(); }
    });
    els.body.addEventListener('click', e => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const id = parseInt(b.dataset.id, 10);
      if (b.dataset.act === 'view') openView(id);
      if (b.dataset.act === 'edit') openEdit(id);
      if (b.dataset.act === 'delete') openDelete(id);
    });
  }

  /* ============================== Modals ============================== */

  function injectModals() {
    document.body.insertAdjacentHTML('beforeend',
      /* view */
      '<div class="modal fade" id="viewModal" tabindex="-1" aria-labelledby="viewTitle" aria-hidden="true"><div class="modal-dialog modal-dialog-centered modal-lg"><div class="modal-content">' +
      '<div class="modal-header"><h2 class="modal-title" id="viewTitle">Product details</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>' +
      '<div class="modal-body" id="viewBody"></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Close</button><button type="button" class="btn btn-primary" id="viewEditBtn"><i class="bi bi-pencil me-1"></i>Edit</button></div></div></div></div>' +
      /* edit */
      '<div class="modal fade" id="editModal" tabindex="-1" aria-labelledby="editTitle" aria-hidden="true"><div class="modal-dialog modal-dialog-centered modal-lg"><div class="modal-content">' +
      '<form id="editForm" novalidate><div class="modal-header"><h2 class="modal-title" id="editTitle">Edit product</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>' +
      '<div class="modal-body"><div class="text-muted small mb-3" id="editMeta"></div>' + formFields('edit') + '</div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="submit" class="btn btn-primary" id="editSave"><i class="bi bi-check2-circle me-1"></i>Save changes</button></div></form></div></div></div>' +
      /* delete */
      '<div class="modal fade" id="deleteModal" tabindex="-1" aria-labelledby="deleteTitle" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><div class="modal-content">' +
      '<div class="modal-header"><h2 class="modal-title" id="deleteTitle">Delete product?</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>' +
      '<div class="modal-body"><p>This permanently removes the product from the database. This action cannot be undone.</p>' +
      '<dl class="row mb-0 p-3 rounded-3" style="background:#FAF9F5;border:1px solid var(--border)"><dt class="col-4 text-muted fw-normal">Product ID</dt><dd class="col-8 fw-semibold mb-1" id="delId"></dd>' +
      '<dt class="col-4 text-muted fw-normal">Product name</dt><dd class="col-8 fw-semibold mb-0" id="delName"></dd></dl></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button type="button" class="btn btn-danger" id="delConfirm"><i class="bi bi-trash3 me-1"></i>Delete</button></div></div></div></div>');

    modals.view = new bootstrap.Modal(document.getElementById('viewModal'));
    modals.edit = new bootstrap.Modal(document.getElementById('editModal'));
    modals.del = new bootstrap.Modal(document.getElementById('deleteModal'));

    const editForm = document.getElementById('editForm');
    bindForm(editForm);
    editForm.addEventListener('submit', onEditSubmit);
    document.getElementById('delConfirm').addEventListener('click', onDeleteConfirm);
    document.getElementById('viewEditBtn').addEventListener('click', () => {
      const id = Number(document.getElementById('viewModal').dataset.id);
      document.getElementById('viewModal').addEventListener('hidden.bs.modal', () => openEdit(id), { once: true });
      modals.view.hide();
    });
  }

  async function openView(id) {
    try {
      const p = await api('/' + id);
      document.getElementById('viewModal').dataset.id = p.productId;
      document.getElementById('viewBody').innerHTML =
        '<div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3"><div><div class="text-muted small">#' + esc(p.productId) + '</div>' +
        '<h3 class="h4 mb-1">' + esc(p.productName) + '</h3><span class="cat-chip">' + esc(p.category) + '</span></div>' + statusBadge(p.stockStatus) + '</div>' +
        '<p class="text-muted">' + esc(p.description || 'No description provided.') + '</p>' +
        '<dl class="row detail-grid mb-0">' +
        '<div class="col-sm-4"><dt>Price</dt><dd>' + formatMoney(p.price) + '</dd></div>' +
        '<div class="col-sm-4"><dt>Quantity</dt><dd>' + formatNumber(p.quantity) + '</dd></div>' +
        '<div class="col-sm-4"><dt>Stock value</dt><dd>' + formatMoney(Number(p.price) * Number(p.quantity)) + '</dd></div>' +
        '<div class="col-sm-6"><dt>Created</dt><dd>' + esc(PMS.formatDate(p.createdAt)) + '</dd></div></dl>';
      modals.view.show();
    } catch (e) { handleLoadError(e); }
  }

  async function openEdit(id) {
    try {
      const p = await api('/' + id);          // retrieve fresh values from the database
      editingId = p.productId;
      const form = document.getElementById('editForm');
      fillForm(form, p);
      document.getElementById('editMeta').textContent = 'Product ID ' + p.productId + ' · Created ' + PMS.formatDate(p.createdAt);
      modals.edit.show();
      document.getElementById('editModal').addEventListener('shown.bs.modal', () => $f(form, 'productName').focus(), { once: true });
    } catch (e) { handleLoadError(e); }
  }

  async function onEditSubmit(ev) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const payload = readAndValidate(form);
    if (!payload) return;
    const btn = document.getElementById('editSave');
    setBusy(btn, true);
    try {
      const saved = await api('/' + editingId, { method: 'PUT', body: payload });
      modals.edit.hide();
      toast('"' + saved.productName + '" updated successfully');
      await refreshAll();
    } catch (e) {
      showServerErrors(form, e);
      toast(e.message, 'danger');
      if (e.status === 404) { modals.edit.hide(); refreshAll(); }
    } finally { setBusy(btn, false); }
  }

  async function openDelete(id) {
    const p = state.data.find(x => x.productId === id);
    deleteTarget = { id: id, name: p ? p.productName : '' };
    document.getElementById('delId').textContent = '#' + id;
    document.getElementById('delName').textContent = deleteTarget.name;
    modals.del.show();
  }

  async function onDeleteConfirm() {
    const btn = document.getElementById('delConfirm');
    setBusy(btn, true, 'Deleting...');
    try {
      await api('/' + deleteTarget.id, { method: 'DELETE' });
      modals.del.hide();
      toast('"' + deleteTarget.name + '" deleted');
      await refreshAll();
    } catch (e) {
      modals.del.hide();
      toast(e.message, 'danger');
      if (e.status === 404) refreshAll();
    } finally { setBusy(btn, false); }
  }

  function handleLoadError(e) {
    toast(e.message, 'danger');
    if (e.status === 404) refreshAll();
  }

  /* ============================== Add form (products.html) ============================== */

  function initAddForm() {
    const form = document.getElementById('addForm');
    if (!form) return;
    document.getElementById('addFields').innerHTML = formFields('add');
    bindForm(form);
    document.getElementById('addReset').addEventListener('click', () => resetForm(form));
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const payload = readAndValidate(form);
      if (!payload) return;
      const btn = document.getElementById('addSave');
      setBusy(btn, true);
      try {
        const saved = await api('', { method: 'POST', body: payload });
        toast('Product "' + saved.productName + '" added (ID ' + saved.productId + ', ' + (STATUS_META[saved.stockStatus] || {}).label + ')');
        resetForm(form);
        $f(form, 'productName').focus();
        await refreshAll();
      } catch (e) {
        showServerErrors(form, e);
        toast(e.message, 'danger');
      } finally { setBusy(btn, false); }
    });

    const showView = () => {
      const adding = location.hash === '#add';
      document.getElementById('listView').classList.toggle('d-none', adding);
      document.getElementById('addView').classList.toggle('d-none', !adding);
      PMS.setTitle(adding ? 'Add New Product' : 'All Products', adding ? 'Add New Product' : 'All Products');
      if (adding) $f(form, 'productName').focus();
    };
    window.addEventListener('hashchange', showView);
    document.getElementById('addCancel').addEventListener('click', () => { resetForm(form); location.hash = ''; history.replaceState(null, '', location.pathname + location.search); showView(); });
    showView();
  }

  /* ============================== Init ============================== */

  document.addEventListener('DOMContentLoaded', () => {
    els = {
      body: document.getElementById('productsBody'),
      pager: document.getElementById('pager'),
      info: document.getElementById('pageInfo'),
      search: document.getElementById('searchInput'),
      category: document.getElementById('categoryFilter'),
      statusFilter: document.getElementById('statusFilter'),
      sort: document.getElementById('sortSelect'),
      reset: document.getElementById('resetFilters')
    };
    if (!els.body) return;

    const fixed = parseInt(document.body.dataset.pagesize || '', 10);
    if (fixed) state.pageSize = fixed;

    const initialSearch = new URLSearchParams(location.search).get('search');
    if (initialSearch) { state.search = initialSearch.trim(); els.search.value = state.search; }

    PMS.onGlobalSearch = term => {
      els.search.value = term; state.search = term; state.page = 1;
      if (location.hash === '#add') { history.replaceState(null, '', location.pathname); window.dispatchEvent(new HashChangeEvent('hashchange')); }
      loadProducts();
    };

    injectModals();
    bindTable();
    initAddForm();
    refreshAll();
  });
})();
