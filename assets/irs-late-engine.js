// IRS late-filing and late-payment penalties and interest on a Form 1040 balance due.
// Sources:
//   IRC 6651(a)(1): failure to file, 5% of the net amount due for each month or fraction, up to 25%; return more than 60 days late
//     (counting extensions): not less than the lesser of the minimum or 100% of the tax required to be shown.
//   IRC 6651(a)(2): failure to pay the tax shown, 0.5% for each month or fraction, up to 25%; due date without extension.
//   IRC 6651(b): both penalties figured on the net amount after tax paid on time and credits; (b)(2) later payments lower the
//     failure-to-pay base from the month after they are made. IRC 6651(c)(1): the failure-to-file penalty is reduced by the
//     failure-to-pay penalty for any month both apply, but never below the 60-day minimum.
//   Treas. Reg. 301.6651-1(b): a month ends on the numerically corresponding date of the next calendar month; weekends and
//     holidays don't change the count. 301.6651-1(c)(3): with a valid Form 4868 extension, no failure-to-pay penalty for the
//     extension period if at least 90% of the tax shown was paid by the regular due date and the rest is paid with the return.
//     301.6651-1(d)(2): a late payment lowers the base for each month that begins on or after it. 301.6651-1(f) Example 1 is a test.
//   Minimum failure-to-file penalty by return due date: IRS "Failure to file penalty" page ($435 for 2020-2022, $450 2023,
//     $485 2024, $510 2025, $525 after 12/31/2025).
//   IRC 6601(a), 6621, 6622: interest at the underpayment rate, compounded daily, from the original due date; 6601(e)(2)(B):
//     interest on the failure-to-file penalty from the due date including extensions; 6601(e)(2)(A): interest on the
//     failure-to-pay penalty only after an IRS notice goes unpaid 21 days (left out here).
//   Underpayment rates: IRS "Quarterly interest rates" page (2021-2026) and IR-2026-144 (8% for Q1 2027).
(function (root) {
  const DAY = 86400000;
  const dn = s => { const [y, m, d] = String(s).split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  const ds = n => new Date(n * DAY).toISOString().slice(0, 10);
  const cents = x => Math.round(x * 100) / 100;
  const pos = x => (isFinite(x) && x > 0 ? Number(x) : 0);
  const valid = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ds(dn(s)) === s;

  // Underpayment rate for individuals, by the first day of each quarter.
  const RATES = [
    ['2021-01-01', 0.03], ['2021-04-01', 0.03], ['2021-07-01', 0.03], ['2021-10-01', 0.03],
    ['2022-01-01', 0.03], ['2022-04-01', 0.04], ['2022-07-01', 0.05], ['2022-10-01', 0.06],
    ['2023-01-01', 0.07], ['2023-04-01', 0.07], ['2023-07-01', 0.07], ['2023-10-01', 0.08],
    ['2024-01-01', 0.08], ['2024-04-01', 0.08], ['2024-07-01', 0.08], ['2024-10-01', 0.08],
    ['2025-01-01', 0.07], ['2025-04-01', 0.07], ['2025-07-01', 0.07], ['2025-10-01', 0.07],
    ['2026-01-01', 0.07], ['2026-04-01', 0.06], ['2026-07-01', 0.07], ['2026-10-01', 0.07],
    ['2027-01-01', 0.08],
  ].map(([d, r]) => [dn(d), r]);
  const RATES_KNOWN_THROUGH = '2027-03-31';

  // due/ext: the statutory dates months and interest are counted from. onTime/extOnTime: the last day filing still counts as on
  // time (next business day after a weekend or Emancipation Day). min: minimum failure-to-file penalty for that due date.
  const YEARS = {
    2025: { due: '2026-04-15', onTime: '2026-04-15', ext: '2026-10-15', extOnTime: '2026-10-15', min: 525 },
    2024: { due: '2025-04-15', onTime: '2025-04-15', ext: '2025-10-15', extOnTime: '2025-10-15', min: 510 },
    2023: { due: '2024-04-15', onTime: '2024-04-15', ext: '2024-10-15', extOnTime: '2024-10-15', min: 485 },
    2022: { due: '2023-04-15', onTime: '2023-04-18', ext: '2023-10-15', extOnTime: '2023-10-16', min: 450 },
    2021: { due: '2022-04-15', onTime: '2022-04-18', ext: '2022-10-15', extOnTime: '2022-10-17', min: 435 },
  };

  function addMonths(s, k) {
    const [y, m, d] = s.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + k, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, last)) / DAY;
  }
  // Months (or fractions) from the statutory date `from` to day `to`; 0 if `to` is on or before the on-time date.
  function monthsLate(from, onTime, to) {
    if (to <= dn(onTime)) return 0;
    let k = 1;
    while (addMonths(from, k) < to) k++;
    return k;
  }
  function rateOn(day) {
    let r = RATES[0][1];
    for (const [start, rate] of RATES) if (day >= start) r = rate;
    return r;
  }
  const yearDays = day => { const y = new Date(day * DAY).getUTCFullYear(); return (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 366 : 365; };

  // inp: { year, taxShown, paidOnTime (withholding, estimates, extension payment, refundable credits by the due date),
  //        taxRequired (optional, default taxShown: tax that should have been shown), extension (Form 4868 filed),
  //        filed ('yyyy-mm-dd' or ''), payments: [{ date, amount }], asOf ('yyyy-mm-dd'), noPenalties (relief applied) }
  function compute(inp) {
    const year = Number(inp.year) in YEARS ? Number(inp.year) : 2025;
    const Y = YEARS[year];
    if (!valid(inp.asOf)) return { ok: false, error: 'asOf' };
    if (inp.filed && !valid(inp.filed)) return { ok: false, error: 'filed' };
    const end = dn(inp.asOf), dueN = dn(Y.due), onTimeN = dn(Y.onTime);
    const taxShown = pos(inp.taxShown);
    const taxRequired = inp.taxRequired === undefined || inp.taxRequired === null || inp.taxRequired === '' ? taxShown : pos(inp.taxRequired);
    const pays = (inp.payments || []).filter(p => valid(p.date) && pos(p.amount) > 0)
      .map(p => ({ day: dn(p.date), amount: cents(pos(p.amount)) })).sort((a, b) => a.day - b.day);
    const timely = cents(pos(inp.paidOnTime) + pays.filter(p => p.day <= onTimeN).reduce((s, p) => s + p.amount, 0));
    const late = pays.filter(p => p.day > onTimeN && p.day <= end);
    const ignored = pays.filter(p => p.day > end).length;
    const balance = cents(Math.max(0, taxShown - timely)); // unpaid tax shown on the return: failure-to-pay base
    const ftfBase = cents(Math.max(0, taxRequired - timely));

    // Filing: through the filing date, or through asOf if not filed by then.
    const filedN = inp.filed ? dn(inp.filed) : null;
    const notFiled = filedN === null || filedN > end;
    const fileEnd = notFiled ? end : filedN;
    const fileFrom = inp.extension ? Y.ext : Y.due, fileOnTime = inp.extension ? Y.extOnTime : Y.onTime;
    const ftfMonths = Math.min(5, monthsLate(fileFrom, fileOnTime, fileEnd));
    const daysLateFiling = Math.max(0, fileEnd - dn(fileFrom));

    // When the shown tax was paid in full (null = not by asOf).
    let left = balance, paidInFull = balance === 0 ? onTimeN : null;
    for (const p of late) { if (paidInFull !== null) break; left = cents(left - p.amount); if (left <= 0) paidInFull = p.day; }
    const payEnd = paidInFull === null ? end : paidInFull;

    // Extension safe harbor (Reg. 301.6651-1(c)(3)).
    const harbor = !!inp.extension && taxShown > 0 && timely >= 0.9 * taxShown && !notFiled && filedN <= dn(Y.extOnTime) &&
      paidInFull !== null && paidInFull <= filedN;

    // Failure to pay, month by month.
    const months = [];
    let ftp = 0;
    const cap = cents(0.25 * balance);
    if (balance > 0 && payEnd > onTimeN) {
      for (let k = 1; ; k++) {
        const start = addMonths(Y.due, k - 1) + 1;
        if (start > payEnd) break;
        const paidBy = late.filter(p => p.day <= start).reduce((s, p) => s + p.amount, 0);
        const base = cents(Math.max(0, balance - paidBy));
        let amt = harbor ? 0 : cents(0.005 * base);
        if (ftp + amt > cap) amt = cents(cap - ftp);
        ftp = cents(ftp + amt);
        months.push({ k, start: ds(start), end: ds(addMonths(Y.due, k)), base, ftp: amt, ftf: 0 });
      }
    }
    // Failure to file: 5% a month of the net amount, less the failure-to-pay penalty for the same month.
    const ftfGross = cents(0.05 * ftfMonths * ftfBase);
    let reduction = 0;
    for (let j = 1; j <= ftfMonths; j++) {
      const start = ds(addMonths(fileFrom, j - 1) + 1);
      let m = months.find(x => x.start === start);
      if (!m) { m = { k: null, start, end: ds(addMonths(fileFrom, j)), base: 0, ftp: 0, ftf: 0 }; months.push(m); }
      m.ftf = cents(0.05 * ftfBase - m.ftp);
      reduction = cents(reduction + m.ftp);
    }
    months.sort((a, b) => (a.start < b.start ? -1 : 1));
    const ftfNet = cents(ftfGross - reduction);
    const minApplies = daysLateFiling > 60 && ftfBase > 0;
    const minAmount = minApplies ? cents(Math.min(Y.min, ftfBase)) : 0;
    let ftf = Math.max(ftfNet, minAmount);

    const relief = !!inp.noPenalties;
    const ftfCharged = relief ? 0 : ftf, ftpCharged = relief ? 0 : ftp;

    // Interest: daily compounding from the original due date on unpaid tax, plus the failure-to-file penalty from the
    // filing due date (with extensions). Payments go to tax, then the penalties, then interest.
    let T = balance, P = ftfCharged, F = ftpCharged, I = 0, accrued = 0;
    const fileFromN = dn(fileFrom);
    const rateAssumed = end > dn(RATES_KNOWN_THROUGH);
    for (let t = dueN + 1; t <= end; t++) {
      const base = T + I + (t > fileFromN ? P : 0);
      if (base > 0) { const x = base * rateOn(t) / yearDays(t); I += x; accrued += x; }
      for (const p of late) {
        if (p.day !== t) continue;
        let a = p.amount;
        const take = x => { const u = Math.min(a, x); a -= u; return x - u; };
        T = take(T); P = take(P); F = take(F); I = take(I);
      }
    }
    const interest = cents(accrued);
    const latePaid = cents(late.reduce((s, p) => s + p.amount, 0));
    const totalCharges = cents(ftfCharged + ftpCharged + interest);
    const stillOwed = cents(Math.max(0, T + P + F + I));
    return {
      ok: true, year, dates: Y, timely, balance, ftfBase, notFiled, fileEnd: ds(fileEnd), daysLateFiling, ftfMonths,
      ftfGross, reduction, ftfNet, minApplies, minAmount, ftf: cents(ftf), ftp, ftpMonths: months.filter(m => m.k !== null && m.ftp > 0).length,
      harbor, paidInFull: paidInFull === null ? null : ds(paidInFull), relief, ftfCharged, ftpCharged, interest,
      totalCharges, latePaid, stillOwed, months, rateAssumed, ignored,
    };
  }

  const api = { RATES, RATES_KNOWN_THROUGH, YEARS, dn, ds, valid, addMonths, monthsLate, rateOn, yearDays, compute };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IrsLateEngine = api;
})(typeof window !== 'undefined' ? window : this);
