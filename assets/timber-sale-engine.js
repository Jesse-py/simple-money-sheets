// Timber sale tax for landowners: depletion, gain, federal tax on the gain and the 3.8% net investment income tax,
// shared by the timber-sale-tax-calculator page and scripts/test-timber-sale.js. Tax brackets come from farm-avg-engine.js.
// Depletion: Treas. Reg. 1.611-3(b)(2): depletion unit = adjusted basis of the timber account / units in the account;
//   depletion = units cut (sold) x depletion unit.
// Character: IRS Pub. 544 (Timber): standing timber held as investment is a capital asset (Form 8949 + Schedule D); outright
//   sales and cutting contracts with a retained economic interest held more than 1 year are section 1231 (Form 4797) under
//   IRC 631(b). Held 1 year or less: ordinary rates.
// Form T: Instructions for Form T (Timber) (12/2013), Who Must File: depletion, a 631(a) election or a 631(b) outright sale,
//   except an occasional sale (one or two sales every 3 or 4 years).
// NIIT: IRC 1411: 3.8% of the lesser of net investment income or MAGI over $250,000 (joint, surviving spouse), $125,000
//   (married separately), $200,000 (others); thresholds are not indexed.
(function (root) {
  const F = typeof module === 'object' && module.exports ? require('./farm-avg-engine.js') : root.FarmAvgEngine;
  const TAX_YEARS = [2026, 2025];
  const NIIT = { single: 200000, hoh: 200000, mfj: 250000, qss: 250000, mfs: 125000 };

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };

  function depletion(basis, unitsInAccount, unitsSold) {
    if (!(basis > 0) || !(unitsInAccount > 0)) return { unit: 0, amount: 0, basisLeft: Math.max(0, basis || 0), unitsLeft: Math.max(0, (unitsInAccount || 0) - (unitsSold || 0)) };
    const sold = Math.min(unitsSold, unitsInAccount);
    const unit = basis / unitsInAccount;
    // Selling the whole account recovers the whole basis (no rounding left over).
    const amount = sold >= unitsInAccount ? basis : cents(unit * sold);
    return { unit, amount, basisLeft: cents(basis - amount), unitsLeft: unitsInAccount - sold };
  }

  // Extra federal income tax from adding `gain` to `ti` (other taxable income, no other capital gains assumed).
  function incomeTax(year, status, ti, gain, longTerm) {
    const base = F.rateTax(year, status, ti);
    if (!(gain > 0)) return 0;
    const withSale = longTerm ? F.qdcgTax(year, status, ti + gain, gain, false) : F.rateTax(year, status, ti + gain);
    return cents(withSale - base);
  }

  function niit(status, magi, gain) {
    if (!(gain > 0)) return 0;
    const over = Math.max(0, magi + gain - NIIT[status]);
    return cents(0.038 * Math.min(gain, over));
  }

  // o: {price, expenses, basis, unitsInAccount, unitsSold, longTerm, business, year, status, ti, magi (blank = ti)}
  function compute(o) {
    const d = depletion(o.basis || 0, o.unitsInAccount || 0, o.unitsSold || 0);
    const gain = cents(o.price - (o.expenses || 0) - d.amount);
    const magi = o.magi == null || Number.isNaN(o.magi) ? o.ti : o.magi;
    const tax = incomeTax(o.year, o.status, o.ti, gain, o.longTerm);
    // Investors pay NIIT on the gain; a business owner who materially participates generally doesn't.
    const surtax = o.business ? 0 : niit(o.status, magi, gain);
    const total = cents(tax + surtax);
    // Same sale with no basis: what the depletion is worth.
    const noBasisGain = cents(o.price - (o.expenses || 0));
    const noBasis = cents(incomeTax(o.year, o.status, o.ti, noBasisGain, o.longTerm) + (o.business ? 0 : niit(o.status, magi, noBasisGain)));
    let forms;
    if (!o.longTerm) forms = o.business ? 'business' : 'short';
    else forms = o.business ? '4797' : '8949';
    return {
      depletion: d, gain, loss: gain < 0, tax, niit: surtax, total, magi,
      net: cents(o.price - (o.expenses || 0) - total),
      effective: gain > 0 ? total / gain : 0,
      noBasis, basisSaves: cents(noBasis - total), forms,
      niitThreshold: NIIT[o.status],
    };
  }

  const api = { TAX_YEARS, NIIT, depletion, incomeTax, niit, compute, num, cents };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TimberSaleEngine = api;
})(typeof window !== 'undefined' ? window : this);
