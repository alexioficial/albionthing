(() => {
  'use strict';

  const { create, text, categoryName, iconUrl, kinds, slots } = AlbionCatalog;
  const { FAME_SCALE, MAX_QUANTITY_DIGITS, parseQuantity, summarize } = AlbionCalculator;
  const catalog = create(AlbionItemData, AlbionJournalData);
  const strings = {
    forgeTitle: ['Diarios de artesanía', 'Crafting Journals'],
    subtitle: ['Calcula cuántos diarios necesitas para fabricar tu equipo en Albion Online.', 'Calculate how many journals you need to craft your gear in Albion Online.'],
    language: ['Idioma', 'Language'],
    categories: ['Categorías', 'Categories'],
    catalog: ['Catálogo', 'Catalog'],
    search: ['Buscar por nombre en español o inglés', 'Search by name in Spanish or English'],
    searchHint: ['Buscar…', 'Search…'],
    tier: ['Tier', 'Tier'],
    enchantment: ['Encantamiento', 'Enchantment'],
    quantity: ['Cantidad', 'Quantity'],
    journal: ['Diario', 'Journal'],
    noJournal: ['Sin diario', 'No journal'],
    crafts: ['Crafteos', 'Crafts'],
    emptyList: ['Selecciona un objeto del catálogo para añadirlo.', 'Select an item from the catalog to add it.'],
    clear: ['Limpiar', 'Clear'],
    confirmClear: ['¿Quitar todos los crafteos?', 'Remove all crafts?'],
    summary: ['Lista de compra', 'Shopping list'],
    copy: ['Copiar lista', 'Copy list'],
    buy: ['Comprar', 'Buy'],
    toBuy: ['Diarios a comprar', 'Journals to buy'],
    full: ['Completos', 'Full'],
    last: ['Último diario', 'Last journal'],
    rowBuy: ['Diarios por separado', 'Journals for this row'],
    totalFame: ['Fama al diario', 'Journal fame'],
    unitFame: ['Fama por unidad', 'Fame per unit'],
    emptySummary: ['Los diarios aparecen al añadir crafteos que aporten fama.', 'Journals appear when you add crafts that earn fame.'],
    noResults: ['No hay objetos con estos filtros.', 'No items match these filters.'],
    remove: ['Quitar', 'Remove'],
    close: ['Cerrar', 'Close'],
    add: ['Añadir crafteo', 'Add craft'],
    added: ['Añadido a crafteos.', 'Added to crafts.'],
    copied: ['Lista copiada.', 'List copied.'],
    copyManual: ['Copia el texto seleccionado.', 'Copy the selected text.'],
    invalidQuantity: ['Introduce una cantidad entera positiva.', 'Enter a positive whole number.'],
    quantityTooLarge: ['La cantidad total supera el límite de 24 cifras.', 'The total quantity exceeds 24 digits.'],
    unresolved: ['Hay crafteos con fama sin verificar. La lista de compra es parcial.', 'Some crafts have unverified fame. The shopping list is partial.'],
    unknownFame: ['Fama sin verificar', 'Unverified fame'],
    zeroFame: ['Esta receta aporta 0 de fama a los diarios.', 'This recipe contributes 0 journal fame.'],
    footerText: ['Encantar una pieza ya fabricada aporta 0 de fama al diario.', 'Enchanting an existing item contributes 0 journal fame.'],
    sources: ['Datos del juego', 'Game data'],
  };
  const state = AlbionStorage.load();
  const storedCrafts = new Map();
  for (const entry of state.crafts) {
    if (catalog.variants.has(entry?.id) && parseQuantity(entry?.quantity) !== null) {
      storedCrafts.set(entry.id, { id: entry.id, quantity: String(entry.quantity) });
    }
  }
  state.crafts = [...storedCrafts.values()];

  const $ = (id) => document.getElementById(id);
  const tr = (key) => text(strings[key], state.language);
  const equipmentName = (variant) => text(variant.names, state.language);
  const category = (path) => categoryName(path, state.language);
  const variantLabel = (variant) => `T${variant.tier}.${variant.level}`;
  const dialog = $('craft-dialog');
  const grid = $('catalog-grid');
  const navigation = $('navigation');
  const openCategories = new Set();
  const rowOutputs = new Map();
  let selectedCategory = [];
  let selectedItem = null;
  let returnFocus = null;
  let currentResults = null;
  let integer;
  let decimal;
  let percentage;

  function element(tag, className = '', content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function image(id, size = 96) {
    const img = element('img', 'item-icon');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => { img.src = 'assets/placeholder.png'; }, { once: true });
    img.src = iconUrl(id, size);
    return img;
  }

  function formatFame(value) {
    if (value === null) return '—';
    const whole = value / FAME_SCALE;
    const fraction = value % FAME_SCALE;
    if (fraction === 0n) return integer.format(whole);
    const decimalMark = decimal.formatToParts(1.1).find(({ type }) => type === 'decimal').value;
    const digits = String(fraction).padStart(2, '0').replace(/0$/, '');
    return `${integer.format(whole)}${decimalMark}${digits}`;
  }

  function journalName(journal) {
    if (!journal) return tr('noJournal');
    return `${text(AlbionJournalData.types[journal.type], state.language)} T${journal.tier}`;
  }

  function describe(variant) {
    const { item } = variant;
    const type = item.category[0] === 'weapons'
      ? text(slots[item.slot], state.language) : category(item.category);
    return item.kind === 'standard' ? type : `${type} · ${text(kinds[item.kind], state.language)}`;
  }

  function options(select, values, preferred, label) {
    select.replaceChildren(...values.map((value) => new Option(label(value), value)));
    select.value = values.includes(preferred) ? preferred : values[0];
    return Number(select.value);
  }

  function updateFilters() {
    const itemsInCategory = catalog.within(selectedCategory);
    const tiers = [...new Set(itemsInCategory.flatMap((item) => Object.keys(item.tiers).map(Number)))].sort((a, b) => a - b);
    const closest = tiers.reduce((best, tier) => Math.abs(tier - state.tier) < Math.abs(best - state.tier) ? tier : best);
    state.tier = options($('tier'), tiers, closest, (tier) => `T${tier}`);
    const levels = [...new Set(itemsInCategory.flatMap((item) => Object.keys(item.tiers[state.tier]?.levels ?? {}).map(Number)))].sort();
    state.enchantment = options($('enchantment'), levels, state.enchantment, (level) => `.${level}`);
  }

  function selectCategory(path) {
    selectedCategory = path;
    const key = path.join('/');
    for (const button of navigation.querySelectorAll('.nav-entry')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === key));
    }
    navigation.classList.remove('open');
    const toggle = $('category-toggle');
    toggle.setAttribute('aria-expanded', 'false');
    if (toggle.getClientRects().length > 0) toggle.focus();
    updateFilters();
    renderCatalog(true);
    AlbionStorage.save(state);
  }

  function categoryEntry(path, children = []) {
    const key = path.join('/');
    const item = element('li');
    const row = element('div', 'nav-row');
    const label = category(path);
    const select = element('button', path.length <= 1 ? 'nav-entry root' : 'nav-entry', label);
    select.type = 'button';
    select.dataset.category = key;
    select.setAttribute('aria-pressed', String(key === selectedCategory.join('/')));
    select.addEventListener('click', () => selectCategory(path));
    row.append(select);
    item.append(row);
    if (children.length) {
      const branch = element('ul', 'nav-list');
      branch.id = `tree-${path.join('-')}`;
      branch.append(...children.map((child) => categoryEntry(child.path, child.children)));
      branch.hidden = !openCategories.has(key);
      const disclosure = element('button', 'disclosure');
      disclosure.type = 'button';
      disclosure.setAttribute('aria-label', label);
      disclosure.setAttribute('aria-controls', branch.id);
      disclosure.setAttribute('aria-expanded', String(!branch.hidden));
      const caret = element('span', 'caret');
      caret.setAttribute('aria-hidden', 'true');
      disclosure.append(caret);
      disclosure.addEventListener('click', () => {
        branch.hidden = !branch.hidden;
        disclosure.setAttribute('aria-expanded', String(!branch.hidden));
        if (branch.hidden) openCategories.delete(key);
        else openCategories.add(key);
      });
      row.append(disclosure);
      item.append(branch);
    }
    return item;
  }

  function renderNavigation() {
    navigation.setAttribute('aria-label', tr('categories'));
    const list = element('ul', 'nav-list');
    list.append(categoryEntry([]), ...catalog.tree.map((node) => categoryEntry(node.path, node.children)));
    navigation.replaceChildren(list);
  }

  function renderCatalog(resetScroll = false) {
    const variants = catalog.filter(selectedCategory, state.tier, state.enchantment, $('search').value, state.language);
    $('catalog-title').textContent = selectedCategory.length
      ? selectedCategory.map((_, index) => category(selectedCategory.slice(0, index + 1))).join(' / ')
      : category([]);
    const name = state.language === 'es'
      ? (variants.length === 1 ? 'objeto' : 'objetos') : (variants.length === 1 ? 'item' : 'items');
    $('result-count').textContent = `${integer.format(variants.length)} ${name}`;
    $('catalog-empty').hidden = variants.length > 0;
    const cards = variants.map((variant) => {
      const button = element('button', 'item-button');
      button.type = 'button';
      button.dataset.id = variant.id;
      const caption = element('span', 'item-caption');
      caption.append(element('span', 'item-name', equipmentName(variant)), element('span', 'item-type', describe(variant)));
      const plus = element('span', 'item-plus', '+');
      plus.setAttribute('aria-hidden', 'true');
      button.append(image(variant.id), caption, plus);
      return button;
    });
    grid.replaceChildren(...cards);
    if (resetScroll) grid.scrollTop = 0;
  }

  function displayDialogVariant() {
    const tier = Number($('dialog-tier').value);
    const level = options($('dialog-level'), Object.keys(selectedItem.tiers[tier].levels).map(Number),
      Number($('dialog-level').value), (value) => `.${value}`);
    const variant = catalog.variantAt(selectedItem, tier, level);
    $('dialog-icon').replaceChildren(image(variant.id));
    $('dialog-title').textContent = equipmentName(variant);
    $('dialog-category').textContent = describe(variant);
    $('dialog-journal').textContent = journalName(variant.journal);
    $('dialog-fame').textContent = variant.fame === null ? tr('unknownFame') : formatFame(BigInt(variant.fame));
    const note = $('dialog-note');
    const stations = variant.stations.map((station) => station[state.language]).join(' / ');
    note.textContent = variant.fame === 0 ? `${stations} · ${tr('zeroFame')}` : stations;
  }

  function openDialog(id, button) {
    const variant = catalog.variants.get(id);
    if (!variant) return;
    selectedItem = variant.item;
    returnFocus = button;
    const tiers = Object.keys(selectedItem.tiers).map(Number);
    options($('dialog-tier'), tiers, variant.tier, (tier) => `T${tier}`);
    const levels = Object.keys(selectedItem.tiers[variant.tier].levels).map(Number);
    options($('dialog-level'), levels, variant.level, (level) => `.${level}`);
    const quantity = $('dialog-quantity');
    quantity.value = '1';
    quantity.setCustomValidity('');
    displayDialogVariant();
    $('dialog-note').hidden = false;
    dialog.showModal();
    quantity.select();
  }

  function editQuantity(craft, input) {
    const quantity = parseQuantity(input.value);
    input.setAttribute('aria-invalid', String(quantity === null && input.value !== ''));
    if (quantity === null && input.value !== '') return;
    craft.quantity = (quantity ?? 0n).toString();
    updateSummary();
    AlbionStorage.save(state);
  }

  function renderCraftList() {
    const list = $('craft-list');
    rowOutputs.clear();
    list.replaceChildren(...state.crafts.map((craft) => {
      const variant = catalog.variants.get(craft.id);
      const row = element('article', 'craft-row');
      const identity = element('div', 'craft-identity');
      const title = element('div');
      title.append(element('p', 'item-name', equipmentName(variant)),
        element('p', 'item-type', `${variantLabel(variant)} · ${journalName(variant.journal)}`));
      const remove = element('button', 'icon-button', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `${tr('remove')} ${equipmentName(variant)} ${variantLabel(variant)}`);
      remove.addEventListener('click', () => {
        const index = state.crafts.indexOf(craft);
        state.crafts.splice(index, 1);
        commitCrafts();
        const target = list.querySelectorAll('input')[Math.min(index, state.crafts.length - 1)] ?? $('search');
        target.focus();
      });
      identity.append(image(variant.id), title, remove);
      const metrics = element('div', 'craft-metrics');
      const label = element('label');
      const input = element('input');
      input.inputMode = 'numeric';
      input.autocomplete = 'off';
      input.maxLength = MAX_QUANTITY_DIGITS;
      input.value = craft.quantity;
      input.setAttribute('aria-label', `${tr('quantity')} · ${equipmentName(variant)} ${variantLabel(variant)}`);
      input.addEventListener('input', () => editQuantity(craft, input));
      input.addEventListener('blur', () => {
        input.value = craft.quantity;
        input.removeAttribute('aria-invalid');
      });
      label.append(element('span', 'metric-label', tr('quantity')), input);

      const fame = element('output');
      const buy = element('output');
      const fameCell = element('div');
      fameCell.append(element('span', 'metric-label', tr('totalFame')), fame);
      const buyCell = element('div');
      buyCell.append(element('span', 'metric-label', tr('rowBuy')), buy);
      metrics.append(label, fameCell, buyCell);
      row.append(identity, metrics);
      rowOutputs.set(craft.id, { fame, buy });
      return row;
    }));
    $('craft-empty').hidden = state.crafts.length > 0;
    $('clear').disabled = state.crafts.length === 0;
    $('mobile-craft-count').textContent = integer.format(state.crafts.length);
  }

  function lastPercent(group) {
    return group.remainder === 0n ? '—' : percentage.format(group.percent / 100);
  }

  function summaryTable(groups) {
    const table = element('table', 'summary-table');
    table.setAttribute('aria-label', tr('summary'));
    const headings = table.createTHead().insertRow();
    for (const key of ['journal', 'buy', 'full', 'last']) {
      const heading = element('th', '', tr(key));
      heading.scope = 'col';
      headings.append(heading);
    }
    const body = table.createTBody();
    for (const group of groups) {
      const { journal } = group;
      const row = body.insertRow();
      const journalCell = row.insertCell();
      const name = element('div', 'journal-cell');
      const label = element('span', '', journalName(journal));
      label.title = text(journal.names, state.language);
      name.append(image(journal.emptyId, 64), label);
      journalCell.append(name);
      row.insertCell().textContent = integer.format(group.buy);
      row.insertCell().textContent = integer.format(group.full);
      const last = row.insertCell();
      last.textContent = lastPercent(group);
      if (group.remainder > 0n) {
        const progress = element('progress');
        progress.max = 100;
        progress.value = group.percent;
        progress.setAttribute('aria-label', `${tr('last')} · ${journalName(journal)}`);
        progress.title = `${formatFame(group.remainder)} / ${integer.format(journal.capacity)}`;
        last.append(progress);
      }
    }
    return table;
  }

  function updateSummary() {
    const result = summarize(state.crafts.map((craft) => ({ ...craft, variant: catalog.variants.get(craft.id) })));
    state.crafts.forEach((craft, index) => {
      const output = rowOutputs.get(craft.id);
      const row = result.rows[index];
      output.fame.value = formatFame(row.fame);
      output.buy.value = row.buy === null ? '—' : integer.format(row.buy);
    });
    const groups = [...result.groups.values()].sort((a, b) => journalName(a.journal).localeCompare(journalName(b.journal), state.language));
    currentResults = { ...result, groups };
    $('total-buy').textContent = integer.format(result.buy);
    $('total-full').textContent = integer.format(result.full);
    $('summary-list').replaceChildren(...(groups.length ? [summaryTable(groups)] : []));
    $('summary-empty').hidden = groups.length > 0 || result.unresolved > 0;
    $('unresolved').hidden = result.unresolved === 0;
    $('unresolved').textContent = tr('unresolved');
    $('copy-fallback').hidden = true;
    $('copy').disabled = groups.length === 0;
    $('status').textContent = '';
  }

  function commitCrafts() {
    renderCraftList();
    updateSummary();
    AlbionStorage.save(state);
  }

  function renderLanguage() {
    document.documentElement.lang = state.language;
    integer = new Intl.NumberFormat(state.language, { maximumFractionDigits: 0 });
    decimal = new Intl.NumberFormat(state.language);
    percentage = new Intl.NumberFormat(state.language, { style: 'percent', maximumFractionDigits: 2 });
    for (const element of document.querySelectorAll('[data-text]')) element.textContent = tr(element.dataset.text);
    $('search').placeholder = tr('searchHint');
    $('close-dialog').setAttribute('aria-label', tr('close'));
    $('copy-fallback').setAttribute('aria-label', tr('summary'));
    renderNavigation();
    renderCatalog();
    renderCraftList();
    updateSummary();
  }

  async function copyList() {
    const { groups, buy, full, unresolved } = currentResults;
    const lines = [
      tr('summary'),
      ...groups.map((group) => `${journalName(group.journal)} — ${tr('buy')} ${integer.format(group.buy)} · ${tr('full')} ${integer.format(group.full)} · ${tr('last')} ${lastPercent(group)}`),
      `${tr('toBuy')} ${integer.format(buy)} · ${tr('full')} ${integer.format(full)}`,
    ];
    if (unresolved) lines.push(tr('unresolved'));
    const content = lines.join('\n');
    try {
      await navigator.clipboard.writeText(content);
      $('status').textContent = tr('copied');
    } catch {
      const field = $('copy-fallback');
      field.hidden = false;
      field.value = content;
      field.focus();
      field.select();
      try {
        if (document.execCommand('copy')) {
          field.hidden = true;
          $('copy').focus();
          $('status').textContent = tr('copied');
          return;
        }
      } catch {
        // Keep the selection available for manual copying.
      }
      $('status').textContent = tr('copyManual');
    }
  }

  $('language').value = state.language;
  $('language').addEventListener('change', (event) => {
    state.language = event.target.value;
    renderLanguage();
    AlbionStorage.save(state);
  });
  $('category-toggle').addEventListener('click', (event) => {
    event.currentTarget.setAttribute('aria-expanded', String(navigation.classList.toggle('open')));
  });
  $('tier').addEventListener('change', (event) => {
    state.tier = Number(event.target.value);
    updateFilters();
    renderCatalog(true);
    AlbionStorage.save(state);
  });
  $('enchantment').addEventListener('change', (event) => {
    state.enchantment = Number(event.target.value);
    renderCatalog(true);
    AlbionStorage.save(state);
  });
  $('search').addEventListener('input', () => renderCatalog(true));
  grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-id]');
    if (button) openDialog(button.dataset.id, button);
  });
  $('dialog-tier').addEventListener('change', displayDialogVariant);
  $('dialog-level').addEventListener('change', displayDialogVariant);
  $('dialog-quantity').maxLength = MAX_QUANTITY_DIGITS;
  $('dialog-quantity').addEventListener('input', (event) => event.target.setCustomValidity(''));
  $('close-dialog').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => returnFocus?.focus());
  $('add-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('dialog-quantity');
    const quantity = parseQuantity(input.value);
    if (!quantity) {
      input.setCustomValidity(tr('invalidQuantity'));
      input.reportValidity();
      return;
    }
    const variant = catalog.variantAt(selectedItem, Number($('dialog-tier').value), Number($('dialog-level').value));
    const existing = state.crafts.find((craft) => craft.id === variant.id);
    const total = quantity + BigInt(existing?.quantity ?? 0);
    if (String(total).length > MAX_QUANTITY_DIGITS) {
      input.setCustomValidity(tr('quantityTooLarge'));
      input.reportValidity();
      return;
    }
    if (existing) existing.quantity = String(total);
    else state.crafts.push({ id: variant.id, quantity: String(quantity) });
    dialog.close();
    commitCrafts();
    $('status').textContent = tr('added');
  });
  $('clear').addEventListener('click', () => {
    if (!confirm(tr('confirmClear'))) return;
    state.crafts = [];
    commitCrafts();
    $('search').focus();
  });
  $('copy').addEventListener('click', copyList);
  updateFilters();
  renderLanguage();
})();
