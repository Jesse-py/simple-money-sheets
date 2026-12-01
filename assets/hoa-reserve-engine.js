// HOA reserve planner math, shared by the calculator page, the Excel planner (products/hoa-reserve-planner/build.py) and scripts/test-hoa-reserve.js.
// Component method, simple version: each component has a replacement cost in today's dollars, a useful life, and years left.
//   fully funded balance (FFB) of a component = cost * (life - remaining) / life   (the share of its life already used)
//   percent funded = reserve balance / total FFB
//   future cost = cost * (1 + inflation)^remaining
// The reserve balance is spread across components in proportion to their FFB (a fully funded plan spreads it exactly).
// Yearly contribution for a component = (future cost - its share of the balance) / max(remaining, 1), never below 0.
// No interest earned on reserves, no timing of one-off projects: this is an estimate, not a reserve study.
(function (root) {
  const pos = x => (isFinite(x) && x > 0 ? x : 0);

  // components: [{ name, cost, life, remaining }]; balance: current reserve cash; inflation: yearly rate (0.03 = 3%); units: number of homes.
  function compute({ components, balance, inflation, units }) {
    const infl = isFinite(inflation) ? Math.max(inflation, 0) : 0;
    const bal = pos(balance);
    const rows = [];
    for (const c of components) {
      const cost = pos(c.cost), life = pos(c.life);
      if (!cost || !life) continue; // blank or incomplete row
      // A component cannot have more years left than its life, or a negative number.
      const remaining = Math.min(Math.max(isFinite(c.remaining) ? c.remaining : 0, 0), life);
      const ffb = cost * (life - remaining) / life;
      rows.push({ name: c.name || '', cost, life, remaining, ffb, future: cost * Math.pow(1 + infl, remaining) });
    }
    const totalFfb = rows.reduce((s, r) => s + r.ffb, 0);
    const totalCost = rows.reduce((s, r) => s + r.cost, 0);
    for (const r of rows) {
      // With nothing yet used (FFB 0 everywhere) there is no basis to split on, so split by cost.
      const share = totalFfb > 0 ? r.ffb / totalFfb : (totalCost > 0 ? r.cost / totalCost : 0);
      r.allocated = bal * share;
      r.yearly = Math.max(0, (r.future - r.allocated) / Math.max(r.remaining, 1));
    }
    const yearly = rows.reduce((s, r) => s + r.yearly, 0);
    const n = pos(units);
    const percentFunded = totalFfb > 0 ? bal / totalFfb : null;
    return {
      rows, balance: bal, totalCost, totalFfb, percentFunded,
      shortfall: Math.max(0, totalFfb - bal), // how far under the fully funded balance
      yearly, monthly: yearly / 12,
      perUnitMonthly: n ? yearly / 12 / n : null,
      // Association Reserves (reservestudy.com): near 0% funded is at higher risk of a special assessment; above 70% is relatively safe. No other cut-offs are claimed.
      above70: percentFunded !== null && percentFunded > 0.7,
    };
  }

  const api = { compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HoaReserve = api;
})(typeof window !== 'undefined' ? window : globalThis);
