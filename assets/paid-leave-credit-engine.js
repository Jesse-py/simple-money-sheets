// Employer credit for paid family and medical leave (26 U.S.C. 45S, Form 8994), as changed by Pub. L. 119-21 for tax years beginning after 2025.
// Shared by the paid-family-leave-credit-calculator page and scripts/test-paid-leave-credit.js.
// Sources:
//   26 U.S.C. 45S (LII, read 2026-12-14): (a)(1) wage method (A) or premium method (B), as elected; (a)(2) applicable percentage 12.5% plus
//     0.25 point per point the rate of payment exceeds 50%, at most 25%; (a)(3) premium-method rate without regard to leave taken;
//     (b)(1) wages capped at normal hourly rate x hours of leave; (b)(3) at most 12 weeks a year per employee; (c)(1) written policy:
//     >= 2 weeks (pro rata for part-time) at >= 50% of normal wages; (c)(4) state or local leave counts toward eligibility but not the credit;
//     (d) qualifying employee: employed 1 year (or 6 months, by election), prior-year compensation <= 60% of the 414(q)(1)(B)(i) amount,
//     customarily employed >= 20 hours a week.
//   Instructions for Form 8994 (Rev. December 2026, draft of Nov 12, 2026): compensation limits $96,000 (2026) and $102,000 (2027);
//     part-time = fewer than 30 hours a week; Examples 14 (18.75%), 16 ($562.50) and 17 ($1,281.25); worksheet Parts 1 and 2;
//     lines 1a (wages), 1b (premiums), 2 (pass-through), 3 -> Form 3800, Part III, line 4j.
//   Notice 2026-28: premium method; only the premium share for creditable coverage counts (blended premiums are allocated);
//     wage and premium methods can't both be used for the same leave.
(function (root) {
  const COMP_LIMIT = { 2026: 96000, 2027: 102000 };
  const YEARS = Object.keys(COMP_LIMIT).map(Number);
  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;

  // "1,234.50" or "$1,234.50" or "75%" -> number; '' -> 0; anything else -> NaN.
  function num(s) {
    if (typeof s === 'number') return s;
    const t = String(s == null ? '' : s).replace(/[$,%\s]/g, '');
    if (t === '') return 0;
    return /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
  }

  // Applicable percentage (in percent) for a rate of payment (percent of normal wages). Below 50%: no credit (0).
  function applicable(rate) {
    if (!(rate >= 50)) return 0;
    return Math.min(25, 12.5 + 0.25 * (rate - 50));
  }

  // Is the written policy good enough to claim anything? p = { weeks, rate, statePct, fmlaOnly, nonInterference }
  //   weeks: annual weeks of paid family and medical leave for full-time qualifying employees;
  //   rate: % of normal wages the employer pays; statePct: % a state program pays at the same time (counts toward the 50% test since 2026);
  //   fmlaOnly: leave is set aside for FMLA purposes only (not general PTO/vacation/sick);
  //   nonInterference: true if the policy has the language, false if not, null if every qualifying employee is covered by FMLA title I.
  function policy(p) {
    const problems = [];
    const weeks = +p.weeks || 0, rate = +p.rate || 0, state = +p.statePct || 0;
    if (!p.fmlaOnly) problems.push('fmla');
    if (weeks < 2) problems.push('weeks');
    if (rate + state < 50) problems.push('rate');
    if (p.nonInterference === false) problems.push('noninterference');
    return { ok: problems.length === 0, problems, combinedRate: rate + state };
  }

  // One qualifying-employee test. e = { hoursPerWeek, monthsEmployed, priorComp }; sixMonth = the employer's 6-month election.
  function qualifies(e, year, sixMonth) {
    if (!COMP_LIMIT[year]) throw new Error('no limits for ' + year);
    const reasons = [];
    if ((+e.monthsEmployed || 0) < (sixMonth ? 6 : 12)) reasons.push('tenure');
    if ((+e.hoursPerWeek || 0) < 20) reasons.push('hours');
    if ((+e.priorComp || 0) > COMP_LIMIT[year]) reasons.push('pay');
    return { ok: reasons.length === 0, reasons, limit: COMP_LIMIT[year], partTime: (+e.hoursPerWeek || 0) < 30 };
  }

  // Wage method for one employee.
  // e = { hoursPerWeek, weeklyPay (normal wages a week), rate (% the employer pays on leave), statePct (optional), weeksLeave,
  //       leavePaid (optional: what the employer actually paid for that leave; default weeklyPay x rate x weeks), monthsEmployed, priorComp }
  // Returns low and high credit: they differ only when a state program also pays (the rate used for the percentage isn't settled yet).
  function employee(e, year, sixMonth) {
    const vals = ['hoursPerWeek', 'weeklyPay', 'rate', 'statePct', 'weeksLeave', 'leavePaid', 'monthsEmployed', 'priorComp'].map(k => +e[k] || 0);
    for (const v of vals) if (!(v >= 0) || !Number.isFinite(v)) throw new Error('amounts must be 0 or more');
    const q = qualifies(e, year, sixMonth);
    const weekly = +e.weeklyPay || 0, rate = +e.rate || 0, state = +e.statePct || 0, weeks = +e.weeksLeave || 0;
    const paid = e.leavePaid != null && e.leavePaid !== '' && +e.leavePaid > 0 ? +e.leavePaid : cents(weekly * rate / 100 * weeks);
    const weeksCounted = Math.min(weeks, 12);
    const share = weeks > 0 ? weeksCounted / weeks : 0;
    const cap = cents(weekly * weeksCounted);              // 45S(b)(1): normal pay for the hours of leave
    const counted = q.ok ? Math.min(cents(paid * share), cap) : 0;
    const rateOk = rate + state >= 50;
    const pctLow = !rateOk ? 0 : rate >= 50 ? applicable(rate) : 12.5;
    const pctHigh = !rateOk ? 0 : applicable(Math.min(rate + state, 100));
    return { q, paid, weeks, weeksCounted, cap, counted: rateOk ? counted : 0, rateOk, pctLow, pctHigh,
      creditLow: rateOk ? cents(counted * pctLow / 100) : 0, creditHigh: rateOk ? cents(counted * pctHigh / 100) : 0,
      capped: q.ok && cents(paid * share) > cap, overTwelve: weeks > 12 };
  }

  // Premium method for one policy. p = { premium, creditablePct (share of the premium for creditable coverage, default 100), rate }
  function premium(p) {
    const amount = +p.premium || 0, share = p.creditablePct == null || p.creditablePct === '' ? 100 : +p.creditablePct, rate = +p.rate || 0;
    for (const v of [amount, share, rate]) if (!(v >= 0) || !Number.isFinite(v)) throw new Error('amounts must be 0 or more');
    if (share > 100) throw new Error('creditable share is at most 100%');
    const counted = cents(amount * share / 100);
    const pct = applicable(rate);
    return { amount, share, counted, pct, credit: cents(counted * pct / 100) };
  }

  // Form 8994 lines 1a, 1b, 2, 3. Line 1a uses the low (settled) figure; high shows the state-program upside.
  function form(emps, prems, year, sixMonth, line2) {
    const rows = (emps || []).map(e => employee(e, year, sixMonth));
    const pols = (prems || []).map(premium);
    const l1a = cents(rows.reduce((s, r) => s + r.creditLow, 0));
    const l1aHigh = cents(rows.reduce((s, r) => s + r.creditHigh, 0));
    const l1b = cents(pols.reduce((s, r) => s + r.credit, 0));
    const l2 = cents(+line2 || 0);
    return { year, rows, pols, l1a, l1aHigh, l1b, l2, l3: cents(l1a + l1b + l2), l3High: cents(l1aHigh + l1b + l2) };
  }

  const api = { COMP_LIMIT, YEARS, num, cents, applicable, policy, qualifies, employee, premium, form };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PaidLeaveCreditEngine = api;
})(this);
