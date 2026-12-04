// Raffle prize tax: whether a charity raffle prize needs a Form W-2G, the 24% regular gambling withholding, the 31.58%
// gross-up when the organization pays the tax on a non-cash prize, backup withholding, and the winner's extra federal tax.
// Shared by the raffle-prize-tax-calculator page and scripts/test-raffle-prize.js.
// Sources:
//   Instructions for Forms W-2G and 5754 (01/2026), section 2 (Sweepstakes, Wagering Pools, and Lotteries; "apply to church
//     raffles, charity drawings"): report winnings meeting the applicable reporting threshold if at least 300 times the
//     wager; the wager is subtracted for withholding and, at the payer's option, for reporting; "five for $1" = $.20 a
//     ticket; withhold 24% of the proceeds (winnings minus wager) if they exceed $5,000; backup withholding 24% when no TIN
//     and no regular withholding. Noncash payments: winner pays = 24% of FMV minus wager; payer pays = 31.58%, box 1 =
//     noncash payment + the tax, box 4 = the tax. What's New: threshold $2,000 for payments in 2026, indexed after.
//   Pub. 1099 (2026) chart: W-2G to the IRS February 28 (March 31 electronically), to the winner January 31.
//   Rev. Proc. 2026-35 sec. 3.52: section 6041(a) threshold $2,100 for 2027; sec. 3.01: 2027 tax rate tables.
//   Pub. 3079 (Rev. 10-2018): raffles in the $600 / 300-times row (the pre-2026 threshold), $1 ticket wins $6,000 example.
//   IRC 3402(q)(3)(C), (4): proceeds over $5,000 from a lottery or sweepstakes; noncash proceeds at fair market value.
(function (root) {
  const F = typeof module === 'object' && module.exports ? require('./farm-avg-engine.js') : root.FarmAvgEngine;
  const THRESHOLD = { 2025: 600, 2026: 2000, 2027: 2100 };
  const RATE = 0.24, GROSS_UP = 0.3158, WITHHOLD_OVER = 5000;
  // 2027 tax rate tables (Rev. Proc. 2026-35 sec. 3.01); 2025 and 2026 come from farm-avg-engine.js.
  const B27 = {
    single: [12800, 52025, 109125, 208325, 264550, 661375],
    mfj: [25600, 104050, 218250, 416650, 529100, 793650],
    mfs: [12800, 52025, 109125, 208325, 264550, 396825],
    hoh: [18250, 69650, 109100, 208300, 264550, 661350],
  };
  const RATES = [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };

  function rateTax(year, status, ti) {
    if (year !== 2027) return F.rateTax(year, status, ti);
    if (!(ti > 0)) return 0;
    const floors = [0].concat(B27[status === 'qss' ? 'mfj' : status]);
    let tax = 0;
    for (let i = 0; i < floors.length; i++) {
      const lo = floors[i], hi = i + 1 < floors.length ? floors[i + 1] : Infinity;
      if (ti <= lo) break;
      tax += (Math.min(ti, hi) - lo) * RATES[i];
    }
    return cents(tax);
  }

  // o: {year, cash (bool), value (cash amount or fair market value), ticketPrice, ticketsForPrice (5 for $1 -> 5),
  //     orgPays (non-cash only), subtractWager (payer's option for the reporting test), tin (bool)}
  function compute(o) {
    const wager = o.ticketPrice > 0 ? o.ticketPrice / (o.ticketsForPrice > 0 ? o.ticketsForPrice : 1) : 0;
    const value = o.value;
    const proceeds = Math.max(0, value - wager);
    const threshold = THRESHOLD[o.year];
    const testAmount = o.subtractWager ? proceeds : value;
    const meetsThreshold = testAmount >= threshold;
    const meets300 = value >= 300 * wager;
    const regular = proceeds > WITHHOLD_OVER;
    const reportable = meetsThreshold && meets300;
    const orgPays = !o.cash && !!o.orgPays && regular;
    let withholding = 0, kind = 'none';
    if (regular) { withholding = cents(proceeds * (orgPays ? GROSS_UP : RATE)); kind = orgPays ? 'grossup' : 'regular'; }
    else if (reportable && !o.tin) { withholding = cents(RATE * testAmount); kind = 'backup'; }
    // Box 1: the prize, plus the tax the organization paid for the winner under method 2.
    const box1 = cents(value + (orgPays ? withholding : 0));
    const w2g = reportable || regular;
    let winnerCash, orgCost;
    if (o.cash) { winnerCash = cents(value - withholding); orgCost = cents(value); }
    else if (orgPays) { winnerCash = 0; orgCost = cents(value + withholding); }
    else { winnerCash = cents(-withholding); orgCost = cents(value); }
    return {
      wager, proceeds: cents(proceeds), threshold, testAmount: cents(testAmount), meetsThreshold, meets300, reportable, regular,
      w2g, withholding, kind, box1, winnerCash, orgCost, income: box1,
    };
  }

  // Winner's extra federal income tax from the prize income on top of other taxable income (ticket cost ignored).
  function winnerTax(year, status, ti, income) {
    if (!(income > 0)) return 0;
    return cents(rateTax(year, status, ti + income) - rateTax(year, status, ti));
  }

  // Due dates for a raffle held in `year`: winner copy Jan 31, IRS Feb 28 on paper or Mar 31 electronically, each moved
  // to the next weekday when it falls on a weekend (Pub. 1099; Presidents Day is never on Feb 28 or Mar 1).
  function dueDates(year) {
    const next = (m, d) => {
      const x = new Date(Date.UTC(year + 1, m, d));
      while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() + 1);
      return x.toISOString().slice(0, 10);
    };
    return { winner: next(0, 31), paper: next(1, 28), electronic: next(2, 31) };
  }

  const api = { THRESHOLD, RATE, GROSS_UP, WITHHOLD_OVER, rateTax, compute, winnerTax, dueDates, num, cents };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RafflePrizeEngine = api;
})(typeof window !== 'undefined' ? window : this);
