// Wedding / event florist recipe pricing math, shared by the calculator page and scripts/test-florist-pricing.js.
// No industry standard exists (Curate: "a single industry standard doesn't exist"), so every rate is the florist's own input:
//   flower cost per design   = sum(stems x cost per stem) x (1 + buffer)     buffer = extra stems bought for breakage and waste
//   materials retail         = flower cost x flower markup + hard goods x hard-goods markup
//   labor (percent method)   = materials retail x labor %
//   labor (hours method)     = labor hours per design x hourly rate
//   price per design         = materials retail + labor
// Event total = designs + flat fees (delivery, setup, teardown), sales tax on what the florist marks taxable, then the deposit.
// The order list groups stems by flower name across designs, adds the buffer, and rounds up to whole bunches.
(function (root) {
  const pos = x => { const v = +x; return isFinite(v) && v > 0 ? v : 0; };
  // Round to the cent the way hand math does: 640.715 -> 640.72 (plain Math.round(x * 100) gives 640.71 from float noise).
  const cents = x => Math.round(+(x * 100).toFixed(6)) / 100;
  const key = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

  function readSettings(s) {
    s = s || {};
    const errors = [];
    const flowerMarkup = +s.flowerMarkup, hardMarkup = +s.hardMarkup;
    if (!(flowerMarkup >= 1 && flowerMarkup <= 20)) errors.push('flower-markup');
    if (!(hardMarkup >= 1 && hardMarkup <= 20)) errors.push('hard-markup');
    const buffer = pos(s.bufferPct) / 100;
    if (buffer > 1) errors.push('buffer');
    const laborMethod = s.laborMethod === 'hours' ? 'hours' : 'percent';
    const laborPct = pos(s.laborPct) / 100;
    if (laborMethod === 'percent' && laborPct > 2) errors.push('labor-pct');
    const taxPct = pos(s.taxPct) / 100;
    if (taxPct > 0.3) errors.push('tax');
    const depositPct = pos(s.depositPct) / 100;
    if (depositPct > 1) errors.push('deposit');
    return {
      errors, flowerMarkup, hardMarkup, buffer, laborMethod, laborPct, laborRate: pos(s.laborRate), taxPct, depositPct,
      taxFees: !!s.taxFees, delivery: pos(s.delivery), setup: pos(s.setup), teardown: pos(s.teardown),
    };
  }

  // One design (bouquet, centerpiece...): {name, qty, hardGoods, laborHours, stems: [{flower, count, cost, bunch}]}.
  function priceDesign(d, st) {
    const stems = (d.stems || []).filter(x => key(x.flower) || pos(x.count) || pos(x.cost));
    const stemCost = stems.reduce((a, x) => a + pos(x.count) * pos(x.cost), 0);
    const stemCount = stems.reduce((a, x) => a + pos(x.count), 0);
    const flowerCost = stemCost * (1 + st.buffer);
    const hardGoods = pos(d.hardGoods);
    const flowerRetail = flowerCost * st.flowerMarkup;
    const hardRetail = hardGoods * st.hardMarkup;
    const materialsRetail = flowerRetail + hardRetail;
    const labor = st.laborMethod === 'hours' ? pos(d.laborHours) * st.laborRate : materialsRetail * st.laborPct;
    const unitPrice = cents(materialsRetail + labor);
    const qty = Math.floor(pos(d.qty));
    const unitCost = flowerCost + hardGoods;
    return {
      name: String(d.name || '').trim() || 'Design', qty, stemCount, stemCost, flowerCost, hardGoods,
      flowerRetail, hardRetail, labor, unitPrice, unitCost, lineTotal: cents(unitPrice * qty), lineCost: unitCost * qty,
    };
  }

  // Stems to order: same flower name (case and spaces ignored) and same cost are one line.
  function orderList(designs, st) {
    const map = new Map();
    for (const d of designs) {
      const q = Math.floor(pos(d.qty));
      for (const x of d.stems || []) {
        const n = pos(x.count) * q;
        if (!n || !key(x.flower)) continue;
        const k = key(x.flower) + '|' + pos(x.cost);
        const line = map.get(k) || { flower: String(x.flower).trim(), cost: pos(x.cost), bunch: 0, needed: 0 };
        line.needed += n;
        if (!line.bunch && Math.floor(pos(x.bunch)) > 0) line.bunch = Math.floor(pos(x.bunch));
        map.set(k, line);
      }
    }
    const lines = [...map.values()].map(l => {
      // Round before ceil so 40 x 1.15 = 46.000000000000004 orders 46 stems, not 47.
      const withBuffer = Math.ceil(Math.round(l.needed * (1 + st.buffer) * 1e6) / 1e6);
      const bunches = l.bunch ? Math.ceil(withBuffer / l.bunch) : null;
      const order = l.bunch ? bunches * l.bunch : withBuffer;
      return { ...l, withBuffer, bunches, order, orderCost: cents(order * l.cost) };
    });
    return lines.sort((a, b) => b.orderCost - a.orderCost || a.flower.localeCompare(b.flower));
  }

  function quote(input) {
    const st = readSettings(input && input.settings);
    const raw = (input && input.designs) || [];
    if (!raw.some(d => Math.floor(pos(d.qty)) > 0)) st.errors.push('no-designs');
    if (st.errors.length) return { errors: st.errors };
    const designs = raw.map(d => priceDesign(d, st)).filter(d => d.qty > 0);
    const designsTotal = cents(designs.reduce((a, d) => a + d.lineTotal, 0));
    const fees = cents(st.delivery + st.setup + st.teardown);
    const taxable = designsTotal + (st.taxFees ? fees : 0);
    const tax = cents(taxable * st.taxPct);
    const total = cents(designsTotal + fees + tax);
    const deposit = cents(total * st.depositPct);
    const materialsCost = designs.reduce((a, d) => a + d.lineCost, 0);
    const flowerCost = designs.reduce((a, d) => a + d.flowerCost * d.qty, 0);
    const order = orderList(raw.filter(d => Math.floor(pos(d.qty)) > 0), st);
    const orderFlowerCost = cents(order.reduce((a, l) => a + l.orderCost, 0));
    // Stems in the order that the prices don't already pay for (bunch rounding beyond the buffer); flowers with no name are skipped.
    const namedFlowerCost = raw.filter(d => Math.floor(pos(d.qty)) > 0).reduce((a, d) =>
      a + Math.floor(pos(d.qty)) * (d.stems || []).filter(x => key(x.flower)).reduce((b, x) => b + pos(x.count) * pos(x.cost), 0) * (1 + st.buffer), 0);
    const roundingGap = cents(Math.max(orderFlowerCost - namedFlowerCost, 0));
    return {
      errors: [], settings: st, designs, designsTotal, fees, taxable: cents(taxable), tax, total, deposit, balance: cents(total - deposit),
      materialsCost: cents(materialsCost), flowerCost: cents(flowerCost),
      costShare: designsTotal > 0 ? materialsCost / designsTotal : null,
      order, orderFlowerCost, roundingGap,
    };
  }

  // Reverse: a client's budget for one design -> the most you can spend on its stems at wholesale, before the buffer.
  // Percent method: B = (F x Mf + H x Mh) x (1 + L), F = stems x (1 + buffer). Hours method: B = F x Mf + H x Mh + hours x rate.
  function budgetToStems({ budget, hardGoods, laborHours, settings }) {
    const st = readSettings(settings);
    if (st.errors.length) return { errors: st.errors };
    const B = pos(budget), H = pos(hardGoods);
    if (!B) return { errors: ['budget'] };
    const forMaterials = st.laborMethod === 'hours' ? B - pos(laborHours) * st.laborRate : B / (1 + st.laborPct);
    const forFlowers = forMaterials - H * st.hardMarkup;
    const flowerCost = forFlowers / st.flowerMarkup;
    const stemSpend = flowerCost / (1 + st.buffer);
    // The price of the design with no flowers at all: hard goods at markup plus labor.
    const floor = st.laborMethod === 'hours' ? H * st.hardMarkup + pos(laborHours) * st.laborRate : H * st.hardMarkup * (1 + st.laborPct);
    return {
      errors: [], budget: B, labor: B - forMaterials, hardRetail: H * st.hardMarkup, floor: cents(floor),
      stemSpend: stemSpend > 0 ? Math.floor(stemSpend * 100) / 100 : 0, shortBy: stemSpend > 0 ? 0 : cents(floor - B),
    };
  }

  const api = { readSettings, priceDesign, orderList, quote, budgetToStems };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FloristPricing = api;
})(typeof window !== 'undefined' ? window : this);
