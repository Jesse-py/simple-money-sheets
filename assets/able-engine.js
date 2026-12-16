// ABLE account contribution limit, ABLE-to-Work room, and the Saver's Credit on the beneficiary's own ABLE contributions.
// Shared by the able-contribution-calculator page and scripts/test-able.js.
// Sources:
//   26 U.S.C. 529A(b)(2)(B): contributions from all contributors for the year may not exceed (i) the 2503(b) amount figured
//     with 1996 as the base year ($20,000 for 2026 per the IRS ABLE page; $20,000 for 2027 per Rev. Proc. 2026-35 sec. 3.36)
//     plus (ii) for a beneficiary described in (b)(7), the lesser of compensation (219(f)(1)) includible in gross income for the
//     year or the one-person poverty line for the calendar year before. (b)(7)(A): an employee (incl. self-employed, 401(c))
//     for whom no contribution is made for the year to a 401(a)/403(a) defined contribution plan, a 403(b) or a 457(b).
//     (e)(1): blindness or disability before age 46 (from 2026).
//   26 CFR 1.529A-2(g)(2): (ii)(A) the beneficiary's own contributions count against the ABLE-to-Work amount first; once it's
//     used up, more of their contributions count against the base limit; (iii)(B) poverty guideline of the state of residence
//     (48 states + DC, Alaska, Hawaii), the state lived in longest if more than one.
//   HHS poverty guidelines, one person: 2025 (FR 2025-01377) for 2026 contributions, 2026 (ASPE) for 2027 contributions.
//   26 U.S.C. 4973(h): 6% excise tax on excess contributions left in the account.
//   26 U.S.C. 25B: (a) credit = applicable percentage x the eligible individual's contributions up to $2,000 ($2,100 for years
//     after 2026, Pub. L. 119-21 sec. 70116); (b) 50/20/10/0% by AGI, joint amounts, head of household 3/4, everyone else
//     (incl. qualifying surviving spouse) 1/2; (c) 18 by year end, not a dependent, not a student; (d)(1)(A) the beneficiary's
//     own ABLE contributions (plus, before 2027 only, their own IRA and plan contributions); (d)(2) reduced by distributions in
//     the testing period (the year, the 2 years before, up to the return due date with extensions), a spouse's included on a
//     joint return; (e) AGI without 911/931/933. Nonrefundable: limited to tax (Form 8880 line 11).
//   AGI tiers: Notice 2025-67 (2026) and Notice 2026-66 (2027). Form 8880 (2026) line 4 lists ABLE accounts among the
//     distributions that reduce the credit.
(function (root) {
  // Base annual limit by calendar year (529A(b)(2)(B)(i)). Add 2028 from the Rev. Proc. each fall (state/UPKEEP.md).
  const BASE = { 2026: 20000, 2027: 20000 };
  // One-person poverty guideline for the calendar year BEFORE the contribution year, by region.
  const POVERTY = {
    2026: { c48: 15650, ak: 19550, hi: 17990 }, // 2025 guidelines
    2027: { c48: 15960, ak: 19950, hi: 18360 }, // 2026 guidelines
  };
  // Saver's Credit: contribution cap and AGI tier tops [50%, 20%, 10%] for joint returns, head of household, everyone else.
  const SAVERS = {
    2026: { cap: 2000, mfj: [48500, 52500, 80500], hoh: [36375, 39375, 60375], other: [24250, 26250, 40250] },
    2027: { cap: 2100, mfj: [50000, 54000, 83000], hoh: [37500, 40500, 62250], other: [25000, 27000, 41500] },
  };
  const YEARS = [2026, 2027];
  const REGIONS = ['c48', 'ak', 'hi'];
  const STATUSES = ['single', 'mfj', 'hoh', 'mfs', 'qss'];

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };

  function check(year) { if (!BASE[year]) throw new Error('No ABLE amounts for ' + year); }

  // ABLE-to-Work extra amount and why it is 0 (null = available).
  function toWork(o) {
    check(o.year);
    const poverty = POVERTY[o.year][o.region || 'c48'];
    if (!o.works) return { amount: 0, poverty, reason: 'notWorking' };
    if (o.planContribution) return { amount: 0, poverty, reason: 'planContribution' };
    const comp = o.compensation || 0;
    if (comp <= 0) return { amount: 0, poverty, reason: 'noCompensation' };
    return { amount: cents(Math.min(comp, poverty)), poverty, reason: null, byCompensation: comp < poverty };
  }

  // o: {year, region, others, own, works, compensation, planContribution}
  function limits(o) {
    check(o.year);
    const base = BASE[o.year];
    const w = toWork(o);
    const others = o.others || 0, own = o.own || 0;
    // The beneficiary's own contributions use the ABLE-to-Work amount first (1.529A-2(g)(2)(ii)(A)).
    const ownToWork = Math.min(own, w.amount);
    const ownBase = cents(own - ownToWork);
    const baseUsed = cents(others + ownBase);
    const excess = cents(Math.max(0, baseUsed - base));
    const baseRoom = cents(Math.max(0, base - baseUsed));
    const workRoom = cents(w.amount - ownToWork);
    return {
      base, toWork: w.amount, poverty: w.poverty, toWorkReason: w.reason, byCompensation: !!w.byCompensation,
      total: cents(base + w.amount), contributed: cents(others + own),
      ownToWork: cents(ownToWork), ownBase, baseUsed, excess,
      othersRoom: baseRoom, ownRoom: cents(baseRoom + workRoom), workRoom,
      exciseIfLeft: cents(excess * 0.06),
    };
  }

  function tiers(year, status) {
    const s = SAVERS[year];
    if (!s) throw new Error('No Saver\'s Credit amounts for ' + year);
    return status === 'mfj' ? s.mfj : status === 'hoh' ? s.hoh : s.other;
  }

  // Credit rate (0, 0.1, 0.2 or 0.5) for an AGI, with excluded foreign/territory income added back (25B(e)).
  function saversRate(year, status, agi) {
    const t = tiers(year, status);
    return agi <= t[0] ? 0.5 : agi <= t[1] ? 0.2 : agi <= t[2] ? 0.1 : 0;
  }

  // o: {year, status, agi, foreignExcluded, ownAble, otherRetirement (2026 only), distributions, under18, dependent,
  //     student, tax (optional: income tax before this credit, Form 8880 Credit Limit Worksheet line 3)}
  function savers(o) {
    const s = SAVERS[o.year];
    if (!s) throw new Error('No Saver\'s Credit amounts for ' + o.year);
    const why = [];
    if (o.under18) why.push('under18');
    if (o.dependent) why.push('dependent');
    if (o.student) why.push('student');
    const agi = cents((o.agi || 0) + (o.foreignExcluded || 0));
    const rate = saversRate(o.year, o.status, agi);
    // From 2027 only ABLE contributions count (25B(d)(1)(B) ends); retirement savings go to the Saver's Match instead.
    const otherRet = o.year < 2027 ? (o.otherRetirement || 0) : 0;
    const contributions = cents((o.ownAble || 0) + otherRet);
    const distributions = cents(o.distributions || 0);
    const counted = cents(Math.min(s.cap, Math.max(0, contributions - distributions)));
    const eligible = why.length === 0;
    const beforeTax = eligible ? cents(counted * rate) : 0;
    const hasTax = typeof o.tax === 'number' && Number.isFinite(o.tax);
    const credit = hasTax ? cents(Math.min(beforeTax, Math.max(0, o.tax))) : beforeTax;
    const t = tiers(o.year, o.status);
    return {
      cap: s.cap, agi, rate, tiers: t, contributions, distributions, counted, eligible, why, beforeTax, credit,
      limitedByTax: hasTax && credit < beforeTax, taxKnown: hasTax,
      toMax: cents(Math.max(0, s.cap + distributions - contributions)),
      maxCredit: eligible ? cents(s.cap * rate) : 0,
    };
  }

  const api = { BASE, POVERTY, SAVERS, YEARS, REGIONS, STATUSES, toWork, limits, tiers, saversRate, savers, num, cents };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AbleEngine = api;
})(typeof window !== 'undefined' ? window : this);
