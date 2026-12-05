// Household employer (nanny) taxes for one employee and one year: social security and Medicare (the $3,000 / $3,100 test),
// FUTA, the Form W-2 boxes, the Schedule H amounts, and the family's own cost. Withheld, or paid from the family's own funds.
// Shared by the nanny-tax-w2-schedule-h-calculator page and scripts/test-household-tax.js.
// Sources:
//   IRS Pub. 926 (2026), Household Employer's Tax Guide: $3,000 cash-wage test for 2026; 6.2% + 1.45% each for employee and
//     employer; wage base $184,500; "all cash wages you pay to that employee in 2026 ... up to $184,500 are social security
//     wages and all cash wages are Medicare wages"; wages not counted: spouse, child under 21, parent (with exceptions),
//     employee under 18 unless household work is the principal occupation (a student's isn't); FUTA: $1,000 in any calendar
//     quarter of 2025 or 2026 to all household employees, first $7,000 per employee, 6.0% less up to 5.4% credit = 0.6%,
//     FUTA excludes spouse, child under 21 and parent but not the under-18 rule; "Not withholding the employee's share":
//     taxes the employer pays for the employee are income-tax wages (W-2 box 1) but not social security, Medicare or FUTA
//     wages, and go in boxes 4 and 6; Additional Medicare Tax 0.9% withheld over $200,000, no employer share; W-2 to the
//     employee and the SSA by February 1, 2027; income tax withholding only if the employee asks and you agree.
//   SSA Office of the Chief Actuary (read 2026-12-04): domestic employee coverage threshold $3,100 for 2027 (CovThresh.html);
//     contribution and benefit base $184,500 for 2026 and $192,300 for 2027 (cbb.html).
//   DOL ETA FUTA Credit Reductions (oui.doleta.gov/unemploy/futa_credit.asp, updated 2026-11-12): final 2026 list,
//     California 1.5%. 2027 reductions aren't set until November 2027.
(function (root) {
  const YEAR = {
    2026: { threshold: 3000, base: 184500, w2Due: '2027-02-01', creditReduction: { CA: 0.015 } },
    2027: { threshold: 3100, base: 192300, w2Due: '2028-01-31', creditReduction: null },
  };
  const SS = 0.062, MED = 0.0145, ADDL = 0.009, ADDL_OVER = 200000, FUTA_BASE = 7000, FUTA_NET = 0.006;
  // Who is left out: 'spouse', 'child' (under 21), 'parent' (the usual case), 'parentCare' (a parent caring for your child
  // under the Pub. 926 exception: social security and Medicare apply, FUTA doesn't), 'minor' (under 18, not their main job).
  const NO_FICA = ['spouse', 'child', 'parent', 'minor'];
  const NO_FUTA = ['spouse', 'child', 'parent', 'parentCare'];

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };

  // o: {year, wages (cash wages paid in the year), relation ('none' | one of NO_FICA), mode ('withheld' | 'paid'),
  //     fit (federal income tax withheld), futaQuarter (bool: $1,000+ to all household employees in a quarter this year or last),
  //     state ('CA' or other), stateOnTime (bool: state unemployment paid by the due date of the return)}
  function compute(o) {
    const Y = YEAR[o.year];
    const wages = cents(o.wages);
    const rel = o.relation || 'none';
    const fica = wages >= Y.threshold && NO_FICA.indexOf(rel) < 0;
    const ssWages = fica ? Math.min(wages, Y.base) : 0;
    const medWages = fica ? wages : 0;
    const ssEach = cents(ssWages * SS), medEach = cents(medWages * MED);
    const paid = o.mode === 'paid' && fica;
    const tooHigh = paid && medWages > ADDL_OVER;
    const addl = !paid ? cents(Math.max(0, medWages - ADDL_OVER) * ADDL) : 0;
    const fit = cents(o.fit || 0);
    const box1 = cents(wages + (paid ? ssEach + medEach : 0));

    const futa = !!o.futaQuarter && NO_FUTA.indexOf(rel) < 0 && wages > 0;
    const futaWages = futa ? Math.min(wages, FUTA_BASE) : 0;
    const reduction = futa && Y.creditReduction && Y.creditReduction[o.state] ? Y.creditReduction[o.state] : 0;
    // Late state contributions cut the 5.4% credit to 90% of itself (Pub. 926): 6.0% - 0.9 x 5.4% = 1.14%.
    const futaRate = Math.round(((o.stateOnTime === false ? 0.06 - 0.9 * 0.054 : FUTA_NET) + reduction) * 1e6) / 1e6;
    const futaTax = cents(futaWages * futaRate);

    const scheduleH = {
      ssWages, ssTax: cents(2 * ssEach), medWages, medTax: cents(2 * medEach), addlWages: paid ? 0 : Math.max(0, medWages - ADDL_OVER), addl,
      fit, futaWages, futaTax,
    };
    scheduleH.total = cents(scheduleH.ssTax + scheduleH.medTax + addl + fit + futaTax);
    const employeeShare = cents(ssEach + medEach + addl);
    const familyCost = cents(ssEach + medEach + futaTax + (paid ? ssEach + medEach : 0));
    const netPay = cents(wages - (paid ? 0 : employeeShare) - fit);
    const w2 = fica || fit > 0;
    return {
      year: o.year, threshold: Y.threshold, base: Y.base, wages, relation: rel, fica, paid, tooHigh, futa, futaRate, reduction,
      w2, w2Due: Y.w2Due, scheduleH: fica || fit > 0 || futaTax > 0, h: scheduleH, employeeShare, familyCost, netPay,
      box: { 1: box1, 2: fit, 3: ssWages, 4: ssEach, 5: medWages, 6: cents(medEach + addl) },
    };
  }

  const api = { YEAR, compute, cents, num, NO_FICA, NO_FUTA };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HouseholdTaxEngine = api;
})(this);
