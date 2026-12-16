// Saver's Match (2027 on): the federal matching contribution to a low- or moderate-income saver's retirement account.
// Shared by the savers-match-calculator page and scripts/test-savers-match.js.
// Sources:
//   26 U.S.C. 6433 (SECURE 2.0 Act sec. 103): (a)(1) match = applicable percentage x qualified retirement savings contributions
//     up to $2,000; (a)(2)(B) a match over $0 and under $100 can be elected as a subpart C (refundable) credit instead;
//     (b)(1) 50%; (b)(2) reduced by points in the ratio (MAGI - applicable amount) / phaseout range x 50, a reduction that isn't
//     a whole point rounded to the next lowest whole point; (b)(3) joint/surviving spouse $41,000 + $30,000 range, head of
//     household 3/4, everyone else 1/2; (c) 18 by year end, not a dependent, not a 152(f)(2) student, not a nonresident
//     alien; (d)(1) contributions = 219(e) IRA contributions + 402(g)(3) elective deferrals + governmental 457(b) deferrals +
//     voluntary employee contributions; (d)(2) reduced by distributions in the testing period (the year, the 2 years before,
//     and up to the return due date with extensions), except loans, corrective distributions, rollovers and conversions;
//     a spouse's distributions count on a joint return; (e)(2) paid into a non-Roth 401(k)/403(b)/governmental 457(b) or a
//     non-Roth IRA; (f)(1) MAGI = AGI without 911/931/933 and without the exclusion or deduction for that year's qualified
//     contributions; (h) only the $41,000 is indexed after 2027.
//   IRS "Saver's Match" page (reviewed 10-Nov-2026): the 2027 table (MFJ/QSS $41,000 / $71,000, HoH $30,750 / $53,250,
//     single/MFS $20,500 / $35,500), up to $1,000 per person, Form 8880-A with the 2027 return.
(function (root) {
  const CAP = 2000, FULL = 50, SMALL_ELECTION = 100;
  // Joint-return amounts by tax year: applicable dollar amount and phaseout range (6433(b)(3)(A)). Add 2028 when the IRS
  // publishes the indexed $41,000 (state/UPKEEP.md).
  const JOINT = { 2027: { base: 41000, range: 30000 } };
  const STATUSES = ['mfj', 'qss', 'hoh', 'single', 'mfs'];

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };

  // Applicable dollar amount and phaseout range for a filing status.
  function amounts(year, status) {
    const j = JOINT[year];
    if (!j) throw new Error('No Saver\'s Match amounts for ' + year);
    const f = status === 'mfj' || status === 'qss' ? 1 : status === 'hoh' ? 0.75 : 0.5;
    return { base: j.base * f, range: j.range * f };
  }

  // Match percentage (whole number 0-50) for a MAGI. The reduction is rounded down to a whole point (6433(b)(2)).
  function rate(year, status, magi) {
    const a = amounts(year, status);
    const excessCents = Math.max(0, Math.round(magi * 100) - Math.round(a.base * 100));
    // Integer numerator and denominator, so the floor is exact.
    const reduction = Math.min(FULL, Math.floor((FULL * excessCents) / Math.round(a.range * 100)));
    const pct = FULL - reduction;
    return { pct, reduction, base: a.base, range: a.range, zeroAt: a.base + a.range, perPoint: a.range / FULL };
  }

  // MAGI: AGI plus the year's pre-tax deferrals and deducted traditional IRA contributions (both spouses), plus excluded
  // foreign or territory income (6433(f)(1)).
  function magi(agi, people, foreignExcluded) {
    let m = agi + (foreignExcluded || 0);
    for (const p of people) m += (p.pretax || 0) + (p.tradIraDeducted == null ? (p.tradIra || 0) : p.tradIraDeducted);
    return cents(m);
  }

  // Why a person isn't an eligible individual (6433(c)); empty = eligible.
  function ineligible(p) {
    const why = [];
    if (p.under18) why.push('under18');
    if (p.dependent) why.push('dependent');
    if (p.student) why.push('student');
    if (p.nonresident) why.push('nonresident');
    return why;
  }

  // o: {year, status, agi, foreignExcluded, people: [{pretax, roth, tradIra, rothIra, afterTax, distributions,
  //      under18, dependent, student, nonresident, tradIraDeducted?}, spouse (mfj only)]}
  function compute(o) {
    const joint = o.status === 'mfj';
    const people = joint ? o.people.slice(0, 2) : o.people.slice(0, 1);
    const m = magi(o.agi, people, o.foreignExcluded);
    const r = rate(o.year, o.status, m);
    // On a joint return each spouse's distributions are treated as received by the other too (6433(d)(2)(D)).
    const allDist = people.reduce((s, p) => s + (p.distributions || 0), 0);
    const each = people.map(p => {
      const contributions = cents((p.pretax || 0) + (p.roth || 0) + (p.tradIra || 0) + (p.rothIra || 0) + (p.afterTax || 0));
      const distributions = cents(joint ? allDist : (p.distributions || 0));
      const qualified = cents(Math.max(0, contributions - distributions));
      const counted = Math.min(CAP, qualified);
      const why = ineligible(p);
      const eligible = why.length === 0;
      const match = eligible ? cents(counted * r.pct / 100) : 0;
      // Contribution that reaches the $2,000 cap after the distribution reduction.
      const toMax = cents(Math.max(0, CAP + distributions - contributions));
      const nonRoth = (p.pretax || 0) + (p.tradIra || 0) + (p.afterTax || 0) > 0;
      return {
        contributions, distributions, qualified, counted, eligible, why, match, toMax,
        maxMatch: eligible ? cents(CAP * r.pct / 100) : 0,
        needsNonRoth: match > 0 && !nonRoth,
        smallElection: match > 0 && match < SMALL_ELECTION,
      };
    });
    return { magi: m, pct: r.pct, reduction: r.reduction, base: r.base, range: r.range, zeroAt: r.zeroAt, perPoint: r.perPoint, people: each, total: cents(each.reduce((s, p) => s + p.match, 0)) };
  }

  // Highest MAGI that still gets `pct` percent (pct 1-50): the reduction stays below 50 - pct + 1 points.
  function maxMagiFor(year, status, pct) {
    const a = amounts(year, status);
    if (pct <= 0) return Infinity;
    // reduction = floor(50 * excess / range) <= 50 - pct  <=>  excess < (51 - pct) * range / 50
    const limitCents = Math.round(a.base * 100) + Math.ceil(((FULL + 1 - pct) * Math.round(a.range * 100)) / FULL) - 1;
    return limitCents / 100;
  }

  const api = { CAP, FULL, SMALL_ELECTION, JOINT, STATUSES, amounts, rate, magi, ineligible, compute, maxMagiFor, num, cents };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SaversMatchEngine = api;
})(typeof window !== 'undefined' ? window : this);
