// Wedding florist recipe pricing calculator page. Math lives in florist-pricing-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const F = window.FloristPricing;
  const STORE = 'florist-pricing-v1';
  const money = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = n => (n * 100).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // Example wedding: made-up wholesale prices, replaced by the florist's own.
  const EXAMPLE = {
    settings: { flowerMarkup: 3, hardMarkup: 2, bufferPct: 15, laborMethod: 'percent', laborPct: 25, laborRate: 45, taxPct: 0, taxFees: false, depositPct: 30, delivery: 75, setup: 150, teardown: 100 },
    designs: [
      { name: 'Bridal bouquet', qty: 1, hardGoods: 6, laborHours: 1.5, stems: [
        { flower: 'Garden rose', count: 12, cost: 3.5, bunch: 12 }, { flower: 'Spray rose', count: 8, cost: 1.75, bunch: 10 },
        { flower: 'Ranunculus', count: 10, cost: 2.25, bunch: 10 }, { flower: 'Eucalyptus', count: 8, cost: 0.9, bunch: 10 }] },
      { name: 'Bridesmaid bouquet', qty: 4, hardGoods: 3, laborHours: 0.5, stems: [
        { flower: 'Garden rose', count: 5, cost: 3.5, bunch: 12 }, { flower: 'Spray rose', count: 4, cost: 1.75, bunch: 10 },
        { flower: 'Eucalyptus', count: 5, cost: 0.9, bunch: 10 }] },
      { name: 'Boutonniere', qty: 6, hardGoods: 1.5, laborHours: 0.25, stems: [
        { flower: 'Spray rose', count: 1, cost: 1.75, bunch: 10 }, { flower: 'Eucalyptus', count: 1, cost: 0.9, bunch: 10 }] },
      { name: 'Low centerpiece', qty: 10, hardGoods: 8, laborHours: 0.4, stems: [
        { flower: 'Garden rose', count: 3, cost: 3.5, bunch: 12 }, { flower: 'Spray rose', count: 5, cost: 1.75, bunch: 10 },
        { flower: 'Eucalyptus', count: 6, cost: 0.9, bunch: 10 }] },
    ],
  };
  const SETTING_IDS = ['flowerMarkup', 'hardMarkup', 'bufferPct', 'laborPct', 'laborRate', 'taxPct', 'depositPct', 'delivery', 'setup', 'teardown'];
  const ERR = {
    'flower-markup': 'Flower markup must be between 1 and 20 (1 = sell at cost).',
    'hard-markup': 'Hard goods markup must be between 1 and 20.',
    buffer: 'The stem buffer must be 100% or less.',
    'labor-pct': 'Labor percent must be 200% or less.',
    tax: 'Sales tax must be 30% or less.',
    deposit: 'The deposit must be 100% or less.',
    'no-designs': 'Add at least one design with a quantity of 1 or more.',
    budget: 'Enter the client\'s budget for one design.',
  };

  let state = JSON.parse(JSON.stringify(EXAMPLE));

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.settings && Array.isArray(s.designs)) state = s;
    } catch (e) { /* private mode or bad data: keep the example */ }
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ } }

  function stemRow(s, di, si) {
    return `<tr data-s="${si}">
      <td><input aria-label="Flower, design ${di + 1} row ${si + 1}" data-f="flower" value="${esc(s.flower || '')}" placeholder="Flower"></td>
      <td><input aria-label="Stems per design, design ${di + 1} row ${si + 1}" data-f="count" type="number" min="0" step="1" inputmode="numeric" value="${s.count ?? ''}"></td>
      <td><input aria-label="Wholesale cost per stem, design ${di + 1} row ${si + 1}" data-f="cost" type="number" min="0" step="0.01" inputmode="decimal" value="${s.cost ?? ''}"></td>
      <td><input aria-label="Stems per bunch, design ${di + 1} row ${si + 1}" data-f="bunch" type="number" min="0" step="1" inputmode="numeric" value="${s.bunch ?? ''}"></td>
      <td><button type="button" class="x" data-act="del-stem" aria-label="Remove row ${si + 1} of design ${di + 1}">&times;</button></td>
    </tr>`;
  }
  function designCard(d, di) {
    return `<fieldset class="design" data-d="${di}">
      <legend>Design ${di + 1}</legend>
      <div class="fields">
        <div><label for="dn${di}">Name</label><input id="dn${di}" data-f="name" value="${esc(d.name || '')}"></div>
        <div><label for="dq${di}">Quantity</label><input id="dq${di}" data-f="qty" type="number" min="0" step="1" inputmode="numeric" value="${d.qty ?? ''}"></div>
        <div><label for="dh${di}">Hard goods per design ($)</label><input id="dh${di}" data-f="hardGoods" type="number" min="0" step="0.01" inputmode="decimal" value="${d.hardGoods ?? ''}"></div>
        <div class="hours-only"><label for="dl${di}">Labor hours per design</label><input id="dl${di}" data-f="laborHours" type="number" min="0" step="0.05" inputmode="decimal" value="${d.laborHours ?? ''}"></div>
      </div>
      <div class="table-scroll"><table class="recipe"><thead><tr><th scope="col">Flower or greenery</th><th scope="col">Stems per design</th><th scope="col">Cost per stem ($)</th><th scope="col">Stems per bunch</th><th scope="col"><span class="sr">Remove</span></th></tr></thead>
      <tbody>${(d.stems || []).map((s, si) => stemRow(s, di, si)).join('')}</tbody></table></div>
      <p class="row-btns"><button type="button" class="btn ghost small-btn" data-act="add-stem">Add a flower</button>
      <button type="button" class="btn ghost small-btn" data-act="copy-design">Duplicate design</button>
      <button type="button" class="btn ghost small-btn" data-act="del-design">Remove design</button></p>
    </fieldset>`;
  }

  function drawEditor() {
    const s = state.settings;
    SETTING_IDS.forEach(id => { $(id).value = s[id] ?? ''; });
    $('laborMethod').value = s.laborMethod === 'hours' ? 'hours' : 'percent';
    $('taxFees').checked = !!s.taxFees;
    $('designs').innerHTML = state.designs.map(designCard).join('');
    toggleLabor();
  }
  function toggleLabor() {
    const hours = $('laborMethod').value === 'hours';
    document.body.classList.toggle('labor-hours', hours);
    $('laborPctBox').classList.toggle('hidden', hours);
    $('laborRateBox').classList.toggle('hidden', !hours);
    $('rLaborBox').classList.toggle('hidden', !hours);
  }

  // Read the editor back into state (numbers stay as typed strings; the engine parses them).
  function collect() {
    const s = state.settings;
    SETTING_IDS.forEach(id => { s[id] = $(id).value; });
    s.laborMethod = $('laborMethod').value;
    s.taxFees = $('taxFees').checked;
    state.designs = [...document.querySelectorAll('#designs fieldset.design')].map(fs => {
      const d = { stems: [] };
      fs.querySelectorAll(':scope > .fields [data-f]').forEach(el => { d[el.dataset.f] = el.value; });
      fs.querySelectorAll('tbody tr').forEach(tr => {
        const row = {};
        tr.querySelectorAll('[data-f]').forEach(el => { row[el.dataset.f] = el.value; });
        d.stems.push(row);
      });
      return d;
    });
  }

  let last = null;
  function render() {
    const r = F.quote(state);
    last = r;
    const warn = $('warning');
    warn.classList.toggle('hidden', r.errors.length === 0);
    warn.textContent = r.errors.map(e => ERR[e]).join(' ');
    if (r.errors.length) { ['stats', 'lines', 'order'].forEach(id => { $(id).innerHTML = ''; }); $('orderNote').textContent = ''; renderBudget(); return; }

    $('stats').innerHTML = [
      ['Event total', money(r.total), true],
      [`Deposit (${pct(r.settings.depositPct)})`, money(r.deposit), false],
      ['Flowers to order (wholesale)', money(r.orderFlowerCost), false],
      ['Materials cost share of designs', r.costShare === null ? '-' : pct(r.costShare), false],
    ].map(([k, v, win]) => `<div class="stat${win ? ' win' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');

    const lab = r.settings.laborMethod === 'hours' ? 'Labor' : `Labor (${pct(r.settings.laborPct)})`;
    $('lines').innerHTML = `<table><thead><tr><th scope="col">Design</th><th scope="col">Qty</th><th scope="col">Stems</th><th scope="col">Cost each</th><th scope="col">${lab} each</th><th scope="col">Price each</th><th scope="col">Line total</th></tr></thead><tbody>`
      + r.designs.map(d => `<tr><td>${esc(d.name)}</td><td>${d.qty}</td><td>${d.stemCount}</td><td>${money(d.unitCost)}</td><td>${money(d.labor)}</td><td>${money(d.unitPrice)}</td><td>${money(d.lineTotal)}</td></tr>`).join('')
      + `</tbody><tfoot>
        <tr><td colspan="6">Designs</td><td>${money(r.designsTotal)}</td></tr>
        <tr><td colspan="6">Delivery, setup and teardown</td><td>${money(r.fees)}</td></tr>
        ${r.settings.taxPct ? `<tr><td colspan="6">Sales tax (${pct(r.settings.taxPct)} of ${money(r.taxable)})</td><td>${money(r.tax)}</td></tr>` : ''}
        <tr class="grand"><td colspan="6">Event total</td><td>${money(r.total)}</td></tr>
        <tr><td colspan="6">Deposit / balance</td><td>${money(r.deposit)} / ${money(r.balance)}</td></tr>
      </tfoot></table>`;

    $('order').innerHTML = r.order.length ? `<table><thead><tr><th scope="col">Flower</th><th scope="col">Stems in designs</th><th scope="col">With ${pct(r.settings.buffer)} buffer</th><th scope="col">Bunches</th><th scope="col">Stems to order</th><th scope="col">Cost</th></tr></thead><tbody>`
      + r.order.map(l => `<tr><td>${esc(l.flower)}</td><td>${l.needed}</td><td>${l.withBuffer}</td><td>${l.bunches === null ? '-' : `${l.bunches} of ${l.bunch}`}</td><td>${l.order}</td><td>${money(l.orderCost)}</td></tr>`).join('')
      + `</tbody><tfoot><tr><td colspan="5">Flower order</td><td>${money(r.orderFlowerCost)}</td></tr></tfoot></table>` : '';
    $('orderNote').textContent = r.roundingGap > 0
      ? `Rounding up to whole bunches buys ${money(r.roundingGap)} of stems beyond what the prices above cover (they include the ${pct(r.settings.buffer)} buffer). Use the extras in other designs, raise the buffer, or price it in.`
      : (r.order.length ? 'The prices above cover the whole flower order, bunch rounding included.' : '');
    renderBudget();
  }

  function renderBudget() {
    const b = F.budgetToStems({ budget: $('rBudget').value, hardGoods: $('rHard').value, laborHours: $('rLabor').value, settings: state.settings });
    const out = $('rOut');
    if (b.errors.length) { out.textContent = b.errors.map(e => ERR[e]).join(' '); return; }
    out.innerHTML = b.stemSpend > 0
      ? `At your markups, a <strong>${money(b.budget)}</strong> design leaves <strong>${money(b.stemSpend)}</strong> for stems at wholesale, before the buffer. Labor takes ${money(b.labor)} of the price and hard goods ${money(b.hardRetail)}.`
      : `<strong>${money(b.budget)}</strong> doesn't cover this design's hard goods and labor at your rates (${money(b.floor)} before any flowers). It's short by ${money(b.shortBy)}.`;
  }

  function quoteText() {
    const r = last;
    if (!r || r.errors.length) return '';
    const lines = r.designs.map(d => `${d.qty} x ${d.name} @ ${money(d.unitPrice)} = ${money(d.lineTotal)}`);
    lines.push('', `Designs: ${money(r.designsTotal)}`);
    if (r.settings.delivery) lines.push(`Delivery: ${money(r.settings.delivery)}`);
    if (r.settings.setup) lines.push(`Setup: ${money(r.settings.setup)}`);
    if (r.settings.teardown) lines.push(`Teardown: ${money(r.settings.teardown)}`);
    if (r.tax) lines.push(`Sales tax: ${money(r.tax)}`);
    lines.push(`Total: ${money(r.total)}`);
    if (r.deposit) lines.push(`Deposit to book: ${money(r.deposit)} (balance ${money(r.balance)})`);
    return lines.join('\n');
  }

  function onInput() { collect(); save(); render(); }

  document.addEventListener('DOMContentLoaded', () => {
    load();
    drawEditor();
    const editor = $('editor');
    editor.addEventListener('input', e => { if (e.target.id === 'laborMethod') toggleLabor(); onInput(); });
    editor.addEventListener('change', e => { if (e.target.id === 'laborMethod') { toggleLabor(); onInput(); } });
    editor.addEventListener('click', e => {
      const act = e.target.dataset && e.target.dataset.act;
      if (!act) return;
      collect();
      const fs = e.target.closest('fieldset.design');
      const di = fs ? +fs.dataset.d : -1;
      if (act === 'add-design') state.designs.push({ name: '', qty: 1, hardGoods: '', laborHours: '', stems: [{}, {}, {}] });
      if (act === 'add-stem') state.designs[di].stems.push({});
      if (act === 'copy-design') state.designs.splice(di + 1, 0, JSON.parse(JSON.stringify({ ...state.designs[di], name: state.designs[di].name + ' (copy)' })));
      if (act === 'del-design') state.designs.splice(di, 1);
      if (act === 'del-stem') state.designs[di].stems.splice(+e.target.closest('tr').dataset.s, 1);
      if (act === 'reset') state = JSON.parse(JSON.stringify(EXAMPLE));
      if (act === 'clear') state = { settings: { ...state.settings }, designs: [{ name: '', qty: 1, hardGoods: '', laborHours: '', stems: [{}, {}, {}] }] };
      drawEditor(); save(); render();
    });
    ['rBudget', 'rHard', 'rLabor'].forEach(id => $(id).addEventListener('input', renderBudget));
    $('copyQuote').addEventListener('click', () => {
      const t = quoteText();
      const done = ok => { $('copyMsg').textContent = ok ? 'Copied. Paste it into your proposal or email.' : 'Copy failed; select the text below instead.'; };
      $('quoteText').value = t;
      $('quoteText').classList.remove('hidden');
      if (navigator.clipboard && t) navigator.clipboard.writeText(t).then(() => done(true), () => done(false)); else done(false);
    });
    $('printQuote').addEventListener('click', () => window.print());
    render();
  });
})();
