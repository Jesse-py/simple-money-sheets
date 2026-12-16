// FICA tip credit (26 U.S.C. 45B, Form 8846) for restaurants, bars and, from 2025, salons, barbershops, nail, esthetics and spa businesses.
// Shared by the fica-tip-credit-calculator page and scripts/test-tip-credit.js.
// Sources:
//   26 U.S.C. 45B(a)-(b) (LII, read 2026-12-14): the credit is the employer's FICA (section 3111) on tips, to the extent the tips exceed
//     the amount by which the employee's wages (excluding tips) for the month fall short of the FLSA 6(a)(1) minimum wage; "in the case
//     of food or beverage establishments, as in effect on January 1, 2007". (b)(2)(B), added by Pub. L. 119-21 sec. 70201(e) for tax
//     years beginning after December 31, 2024: barbering and hair care, nail care, esthetics, body and spa treatments, where tipping is customary.
//   Instructions for Form 8846 (Rev. December 2026, draft of Oct 15, 2026): food or beverage employers use $5.15 an hour, beauty service
//     employers $7.25; line 2 is figured for each employee by month; the October 2026 example (100 hours, $375 wages, $450 tips -> $310);
//     line 4: 7.65%, and tips above the social security wage base ($184,500 for 2026; $192,300 for 2027) count at 1.45% only.
//   Form 8846 (Rev. December 2026): lines 1-6; line 6 goes to Form 3800, Part III, line 4f (Schedule K for partnerships and S corporations).
//   SSA: 2025 contribution and benefit base $176,100.
(function (root) {
  const MIN_WAGE = { food: 5.15, beauty: 7.25 };
  const WAGE_BASE = { 2025: 176100, 2026: 184500, 2027: 192300 };
  const YEARS = Object.keys(WAGE_BASE).map(Number);
  const FICA = 0.0765, MEDICARE = 0.0145;
  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;

  // "1,234.50" or "$1,234.50" -> 1234.5; '' -> 0; anything else -> NaN.
  function num(s) {
    if (typeof s === 'number') return s;
    const t = String(s == null ? '' : s).replace(/[$,\s]/g, '');
    if (t === '') return 0;
    return /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
  }

  // One employee for one period. Line 2 is figured month by month; a year's totals give the same answer when the
  // hourly pay didn't change and every month's tips covered that month's shortfall (the page says so).
  // e = { kind: 'food' | 'beauty', hours, wages (excluding tips), tips, otherWages (optional: wages from earlier in the year, for the wage base) }
  function employee(e, year) {
    if (!WAGE_BASE[year]) throw new Error('no rates for ' + year);
    if (!MIN_WAGE[e.kind]) throw new Error('kind must be food or beauty');
    const hours = +e.hours || 0, wages = +e.wages || 0, tips = +e.tips || 0, other = +e.otherWages || 0;
    for (const v of [hours, wages, tips, other]) if (!(v >= 0) || !Number.isFinite(v)) throw new Error('amounts must be 0 or more');
    const rate = MIN_WAGE[e.kind];
    const atMinimum = cents(rate * hours);
    const shortfall = Math.max(0, cents(atMinimum - wages));
    const notCreditable = Math.min(tips, shortfall);
    const creditable = cents(tips - notCreditable);
    // Tips above the social security wage base carry only the 1.45% Medicare share. Wages count toward the base first.
    const overBase = Math.max(0, cents(other + wages + tips - WAGE_BASE[year]));
    const medicareOnly = Math.min(creditable, overBase);
    const credit = cents((creditable - medicareOnly) * FICA + medicareOnly * MEDICARE);
    return { kind: e.kind, rate, hours, wages, tips, atMinimum, shortfall, notCreditable, creditable, medicareOnly, credit,
      cashRate: hours > 0 ? wages / hours : null, coversMinimum: wages >= atMinimum };
  }

  // Form 8846 lines 1-4 (and 6 when there is no pass-through credit on line 5).
  function form(list, year, line5) {
    const rows = list.map(e => employee(e, year));
    const sum = k => cents(rows.reduce((s, r) => s + r[k], 0));
    const l1 = sum('tips'), l2 = sum('notCreditable'), l3 = cents(l1 - l2), medicareOnly = sum('medicareOnly');
    const l4 = cents((l3 - medicareOnly) * FICA + medicareOnly * MEDICARE);
    const l5 = cents(+line5 || 0);
    return { year, rows, l1, l2, l3, l4, l4box: medicareOnly > 0, medicareOnly, l5, l6: cents(l4 + l5),
      fullFica: cents(l1 * FICA), lost: cents(l1 * FICA - l4) };
  }

  const api = { MIN_WAGE, WAGE_BASE, YEARS, FICA, MEDICARE, num, cents, employee, form };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TipCreditEngine = api;
})(this);
