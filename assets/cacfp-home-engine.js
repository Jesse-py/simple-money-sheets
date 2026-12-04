// CACFP (Child and Adult Care Food Program) reimbursement for family day care homes, and how it nets against the IRS standard
// meal and snack rates, shared by the cacfp-home-daycare-reimbursement-calculator page and scripts/test-cacfp-home.js.
// Rates: USDA FNA notices "Child and Adult Care Food Program: National Average Payment Rates, Day Care Home Food Service Payment
//   Rates ..." for July 1, 2025 - June 30, 2026 (fns.usda.gov/cacfp/fr-072425) and July 1, 2026 - June 30, 2027 (FR Doc. 2026-15071).
//   Contiguous states and DC; Alaska; Guam, Hawaii, Puerto Rico and Virgin Islands have their own rows.
// Claim limit: 7 CFR 226.18(c): no more than two meals and one snack, or one meal and two snacks, per child per day.
// Provider's own children: 7 CFR 226.18(e): only if enrolled, nonresident enrolled children are present, and they are eligible
//   for free or reduced-price meals (paid at the tier I rate).
// Tier II homes: 7 CFR 226.13(d)(3): children the sponsor finds income-eligible are paid at tier I rates, the rest at tier II.
// Tax: Rev. Proc. 2003-22 sec. 3.04/3.06: standard meal and snack rates = tier I rates in effect on December 31 before the tax year;
//   up to 1 breakfast, 1 lunch, 1 dinner and 3 snacks per eligible child per day. IRS Pub. 587 (2025): CACFP reimbursements are
//   taxable only to the extent they exceed food expenses for eligible children; providers' own children are left out of both.
(function (root) {
  const RATES = {
    '2025-26': {
      contiguous: { I: { b: 1.70, l: 3.22, s: 0.96 }, II: { b: 0.61, l: 1.94, s: 0.26 } },
      alaska: { I: { b: 2.72, l: 5.22, s: 1.55 }, II: { b: 0.95, l: 3.15, s: 0.43 } },
      hawaii: { I: { b: 2.19, l: 4.18, s: 1.24 }, II: { b: 0.77, l: 2.52, s: 0.34 } },
    },
    '2026-27': {
      contiguous: { I: { b: 1.74, l: 3.31, s: 0.98 }, II: { b: 0.62, l: 1.99, s: 0.27 } },
      alaska: { I: { b: 2.79, l: 5.36, s: 1.59 }, II: { b: 0.98, l: 3.23, s: 0.44 } },
      hawaii: { I: { b: 2.25, l: 4.30, s: 1.28 }, II: { b: 0.79, l: 2.59, s: 0.35 } },
    },
  };
  const REGIONS = {
    contiguous: 'All other states and DC',
    alaska: 'Alaska',
    hawaii: 'Hawaii, Guam, Puerto Rico or the U.S. Virgin Islands',
  };
  // Tax year -> program year whose tier I rates were in effect on December 31 before it (the standard rates),
  // and the program years covering January-June and July-December. null = not published yet.
  const TAX_YEARS = {
    2026: { standard: '2025-26', firstHalf: '2025-26', secondHalf: '2026-27' },
    2027: { standard: '2026-27', firstHalf: '2026-27', secondHalf: null },
  };
  // Daily menu slots a home can serve.
  const SLOTS = [
    { key: 'breakfast', label: 'Breakfast', type: 'b' },
    { key: 'amSnack', label: 'Morning snack', type: 's' },
    { key: 'lunch', label: 'Lunch', type: 'l' },
    { key: 'pmSnack', label: 'Afternoon snack', type: 's' },
    { key: 'supper', label: 'Supper', type: 'l' },
    { key: 'eveSnack', label: 'Evening snack', type: 's' },
  ];

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const int = v => { const s = String(v == null ? '' : v).replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? Number(s) : NaN; };

  // What one child can be claimed for in a day: the allowed mix (2 meals + 1 snack, or 1 meal + 2 snacks) that pays the most.
  // Returns counts {b, l, s} (l = lunches and suppers) and which slots they are.
  function claimable(served, rates) {
    const meals = SLOTS.filter(x => x.type !== 's' && served[x.key]).sort((a, c) => rates[c.type] - rates[a.type]);
    const snacks = SLOTS.filter(x => x.type === 's' && served[x.key]);
    let best = null;
    for (const [m, s] of [[2, 1], [1, 2]]) {
      const pick = meals.slice(0, m).concat(snacks.slice(0, s));
      const value = pick.reduce((t, x) => t + rates[x.type], 0);
      if (!best || value > best.value + 1e-9) best = { pick, value };
    }
    const counts = { b: 0, l: 0, s: 0 };
    best.pick.forEach(x => { counts[x.type]++; });
    return { counts, slots: best.pick.map(x => x.key) };
  }

  // IRS standard rates: at most 1 breakfast, 1 lunch, 1 dinner and 3 snacks per eligible child per day; every slot fits.
  function irsCounts(served) {
    const counts = { b: 0, l: 0, s: 0 };
    SLOTS.forEach(x => { if (served[x.key]) counts[x.type]++; });
    return counts;
  }

  const dayValue = (counts, r) => counts.b * r.b + counts.l * r.l + counts.s * r.s;

  // One month of food program payments.
  // o: {year, region, tier: 'I'|'II', children (nonresident enrolled), higher (tier II: how many of them get tier I rates),
  //     own (provider's own enrolled children eligible for free/reduced meals), days (per month), served {slot: bool}}
  function month(o) {
    const region = REGIONS[o.region] ? o.region : 'contiguous';
    const rates = RATES[o.year] && RATES[o.year][region];
    if (!rates) throw new Error('unknown program year');
    const children = o.children, days = o.days;
    const higher = o.tier === 'I' ? children : Math.min(o.higher || 0, children);
    const lower = children - higher;
    const own = children > 0 ? (o.own || 0) : 0;
    const claim = claimable(o.served, rates.I);
    const atI = higher + own;
    const lines = ['b', 'l', 's'].map(t => {
      const perDay = claim.counts[t];
      const nI = perDay * atI * days, nII = perDay * lower * days;
      return { type: t, perDay, countI: nI, countII: nII, rateI: rates.I[t], rateII: rates.II[t], amount: cents(nI * rates.I[t] + nII * rates.II[t]) };
    });
    const total = cents(lines.reduce((t, x) => t + x.amount, 0));
    const ownAmount = cents(dayValue(claim.counts, rates.I) * own * days);
    return {
      year: o.year, region, tier: o.tier, children, higher, lower, own, ownDropped: children === 0 && (o.own || 0) > 0, days,
      claim, lines, total, ownAmount, nonOwn: cents(total - ownAmount),
      perChild: children + own > 0 ? cents(total / (children + own)) : 0,
      unclaimed: SLOTS.filter(x => o.served[x.key] && claim.slots.indexOf(x.key) < 0).map(x => x.key),
    };
  }

  // A tax year: months operated split evenly between January-June and July-December rates (an estimate when the
  // July-December rates aren't published: the latest known rates are used and `estimated` is set).
  // Own children are left out of both the reimbursement and the standard meal amount (Pub. 587).
  function taxYear(o) {
    const ty = TAX_YEARS[o.taxYear];
    if (!ty) throw new Error('unknown tax year');
    const months = o.months == null ? 12 : o.months;
    const region = REGIONS[o.region] ? o.region : 'contiguous';
    const std = RATES[ty.standard][region].I;
    const second = ty.secondHalf || ty.firstHalf;
    const base = Object.assign({}, o, { region, own: 0 });
    const m1 = month(Object.assign({}, base, { year: ty.firstHalf }));
    const m2 = month(Object.assign({}, base, { year: second }));
    const h1 = months / 2, h2 = months / 2;
    const reimbursed = cents(m1.total * h1 + m2.total * h2);
    const counts = irsCounts(o.served);
    const perChildDay = dayValue(counts, std);
    const standard = cents(perChildDay * o.children * o.days * months);
    const net = cents(standard - reimbursed);
    // Meals the program never pays for but the IRS rates cover (beyond the 2 + 1 / 1 + 2 limit).
    const extra = { b: counts.b - m1.claim.counts.b, l: counts.l - m1.claim.counts.l, s: counts.s - m1.claim.counts.s };
    const extraAmount = cents(dayValue(extra, std) * o.children * o.days * months);
    return {
      taxYear: o.taxYear, region, months, standardRates: std, standardFrom: ty.standard, counts, extra, extraAmount,
      reimbursed, standard, net, estimated: !ty.secondHalf, firstHalf: ty.firstHalf, secondHalf: second,
    };
  }

  const api = { RATES, REGIONS, TAX_YEARS, SLOTS, claimable, irsCounts, month, taxYear, int, cents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CacfpHomeEngine = api;
})(typeof window !== 'undefined' ? window : this);
