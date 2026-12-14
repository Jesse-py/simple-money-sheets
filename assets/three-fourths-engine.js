// H-2A and H-2B three-fourths guarantee: the guarantee periods, the hours owed in each, and any shortfall pay.
// Shared by the h2a-h2b-three-fourths-guarantee-calculator page, scripts/test-three-fourths.js and
// products/guest-worker-guarantee/verify.py (which checks the Excel record against tally()).
// Sources (text read 2026-12-12 on LII):
//   H-2A, 20 CFR 655.122(i): offer at least 3/4 of the workdays of the whole period, from the first workday after the worker
//     arrives or the advertised first date of need, whichever is later, to the contract end date (with extensions). A workday is
//     the job order's hours for that day and excludes the worker's Sabbath and Federal holidays. Reg examples: 10 weeks x 6 days x
//     8 hours = 480 x 75% = 360; with one Federal holiday (480 - 8) x 75% = 354. Hours offered but not worked count up to the
//     job order's hours for that day; all hours actually worked count (including over 8, Sabbath and holidays). (i)(2): piece-rate
//     workers are owed the higher of average hourly piece earnings and the required hourly rate. (n)(1): a worker who abandons the
//     job or is fired for cause, with notice to the NPC and DHS within 2 working days, is not entitled to the guarantee.
//     (o): contract impossibility (fire, weather, Act of God, as the CO decides): guarantee for the time elapsed to termination.
//   H-2B, 20 CFR 655.20(f) (= 29 CFR 503.16(f)): 3/4 of the workdays in each 12-week period, or each 6-week period if the job
//     order's period of employment is less than 120 days. Periods follow the employer's pay workweek; the first period also takes
//     any partial first week (up to 12 weeks 6 days), the final one is whatever is left (both pro rata). No Sabbath or holiday
//     exclusion. Reg examples: 32 weeks, 5 x 7 hours -> 315, 315, 210; 16 weeks -> 157.5, 157.5, 105. (f)(6) piece rate as H-2A.
//     (g): impossibility: guarantee for the time elapsed to termination. (y): abandonment (5 consecutive working days no-show) or
//     termination for cause, with notice: the guarantee ends with the last full period before the separation.
// Choices this engine makes where the regs are silent (written on the page):
//   - Pro rata partial periods count the job-order hours of the actual dates in them.
//   - "Less than 120 days" counts the first date of need through the end date, both days included.
//   - Hours offered but refused count only on days with job-order hours that aren't the Sabbath or a holiday (H-2A), and only up
//     to that day's job-order hours; on other days only hours worked count.
//   - Federal holidays are the 11 legal public holidays of 5 U.S.C. 6103(a) on their dates, or optionally the weekday federal
//     offices observe when one falls on a weekend (Saturday -> Friday, Sunday -> Monday).
//   - The impossibility termination date is the last day of the shortened contract.
(function (root) {
  const DAY = 86400000;
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MAX_DAYS = 1100;

  function num(s) {
    if (typeof s === 'number') return s;
    const t = String(s).replace(/[$,\s]/g, '');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
  }
  // ISO yyyy-mm-dd -> UTC day number; NaN if not a real date.
  function parse(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return NaN;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(t);
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t / DAY : NaN;
  }
  const iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const weekday = n => new Date(n * DAY).getUTCDay();
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;

  // n-th weekday (0 = Sunday) of a month; n = -1 for the last one.
  function nth(y, m, wd, n) {
    if (n > 0) { const first = Date.UTC(y, m, 1) / DAY; return first + ((wd - weekday(first) + 7) % 7) + 7 * (n - 1); }
    const last = Date.UTC(y, m + 1, 0) / DAY;
    return last - ((weekday(last) - wd + 7) % 7);
  }
  // 5 U.S.C. 6103(a) legal public holidays for a year: [day number, name].
  function legalHolidays(y) {
    const d = (m, day) => Date.UTC(y, m, day) / DAY;
    return [
      [d(0, 1), "New Year's Day"], [nth(y, 0, 1, 3), 'Martin Luther King Jr. Day'], [nth(y, 1, 1, 3), "Washington's Birthday"],
      [nth(y, 4, 1, -1), 'Memorial Day'], [d(5, 19), 'Juneteenth'], [d(6, 4), 'Independence Day'], [nth(y, 8, 1, 1), 'Labor Day'],
      [nth(y, 9, 1, 2), 'Columbus Day'], [d(10, 11), 'Veterans Day'], [nth(y, 10, 4, 4), 'Thanksgiving Day'], [d(11, 25), 'Christmas Day'],
    ];
  }
  // Holidays between two day numbers (inclusive) as [{date, name}], actual or observed dates.
  function holidays(from, to, observed) {
    const out = [];
    for (let y = new Date(from * DAY).getUTCFullYear() - 1; y <= new Date(to * DAY).getUTCFullYear() + 1; y++) {
      for (const [h, name] of legalHolidays(y)) {
        let day = h;
        if (observed) { const w = weekday(h); if (w === 6) day = h - 1; else if (w === 0) day = h + 1; }
        if (day >= from && day <= to) out.push({ date: iso(day), name });
      }
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  // o: { program: 'H-2A' | 'H-2B', needDate, endDate, arrival?, hours: [Sun..Sat job-order hours], sabbath?: 0-6 or -1 (H-2A),
  //      observed?: bool (H-2A holiday dates), payWeekStart?: 0-6 (H-2B), separation?: 'none' | 'abandoned' | 'impossible',
  //      separationDate? }
  // Returns { start, end, periodWeeks, periods: [{ n, from, to, days, jobHours, guaranteed, counts, excluded: [{date, why, hours}] }],
  //           guaranteed, noGuarantee, dropped, warnings }.
  function schedule(o) {
    const prog = o.program;
    if (prog !== 'H-2A' && prog !== 'H-2B') throw new Error('program');
    const need = parse(o.needDate), end0 = parse(o.endDate);
    if (Number.isNaN(need) || Number.isNaN(end0)) throw new Error('dates');
    if (end0 < need) throw new Error('end before need');
    if (end0 - need + 1 > MAX_DAYS) throw new Error('too long');
    const hours = (o.hours || []).map(Number);
    if (hours.length !== 7 || hours.some(h => !(h >= 0 && h <= 24))) throw new Error('hours');
    if (!hours.some(h => h > 0)) throw new Error('no workdays');
    const sabbath = prog === 'H-2A' && o.sabbath != null && o.sabbath >= 0 ? Number(o.sabbath) : -1;
    const sep = o.separation || 'none';
    if (!['none', 'abandoned', 'impossible'].includes(sep)) throw new Error('separation');
    const sepDay = sep === 'none' ? NaN : parse(o.separationDate);
    if (sep !== 'none' && Number.isNaN(sepDay)) throw new Error('separation date');

    const hol = prog === 'H-2A' ? holidays(need - 400, end0 + 400, !!o.observed) : [];
    const holSet = new Map(hol.map(h => [parse(h.date), h.name]));
    // Job-order hours that count toward the guarantee on a date (0 on the Sabbath and Federal holidays for H-2A).
    const why = n => (weekday(n) === sabbath ? 'Sabbath' : holSet.get(n) || '');
    const workHours = n => (why(n) ? 0 : hours[weekday(n)]);

    let start = need;
    if (o.arrival) {
      const arr = parse(o.arrival);
      if (Number.isNaN(arr)) throw new Error('arrival');
      let first = arr + 1;
      while (workHours(first) === 0 && first - arr < 30) first++;
      start = Math.max(first, need);
    }
    let end = end0;
    if (sep === 'impossible') end = Math.min(end0, sepDay);
    const warnings = [];
    if (sep !== 'none' && (sepDay < start || sepDay > end0)) warnings.push('separationOutside');
    if (start > end) {
      return { start: iso(start), end: iso(end), periodWeeks: null, periods: [], guaranteed: 0, noGuarantee: false, dropped: 0, warnings: warnings.concat('startAfterEnd') };
    }

    // Period boundaries.
    const bounds = [];
    let periodWeeks = null;
    if (prog === 'H-2A') bounds.push([start, end]);
    else {
      periodWeeks = end0 - need + 1 < 120 ? 6 : 12;
      const pws = o.payWeekStart == null ? 0 : Number(o.payWeekStart);
      if (!(pws >= 0 && pws <= 6)) throw new Error('pay week');
      const partial = (pws - weekday(start) + 7) % 7;
      let from = start, to = start + partial + 7 * periodWeeks - 1;
      while (from <= end) { bounds.push([from, Math.min(to, end)]); from = to + 1; to = from + 7 * periodWeeks - 1; }
    }

    const noGuarantee = prog === 'H-2A' && sep === 'abandoned';
    let total = 0, dropped = 0;
    const periods = bounds.map(([from, to], i) => {
      let jobHours = 0, days = 0;
      const excluded = [];
      for (let d = from; d <= to; d++) {
        const h = workHours(d);
        if (h > 0) { jobHours += h; days++; } else if (hours[weekday(d)] > 0) excluded.push({ date: iso(d), why: why(d), hours: hours[weekday(d)] });
      }
      // H-2B (y): only full periods ending before the separation keep the guarantee.
      const counts = !noGuarantee && !(prog === 'H-2B' && sep === 'abandoned' && to >= sepDay);
      if (!counts && !noGuarantee) dropped++;
      const guaranteed = counts ? r2(jobHours * 0.75) : 0;
      total += guaranteed;
      return { n: i + 1, from: iso(from), to: iso(to), calendarDays: to - from + 1, days, jobHours: r2(jobHours), guaranteed, counts, excluded };
    });
    return { start: iso(start), end: iso(end), periodWeeks, periods, guaranteed: r2(total), noGuarantee, dropped, warnings };
  }

  // Hours that count toward the guarantee on one day: all hours worked, plus refused offered hours up to the job-order hours
  // (only on a day with job-order hours that isn't the Sabbath or a holiday).
  function countDay(offered, worked, jobHours) {
    const w = Math.max(0, worked || 0), off = Math.max(0, offered || 0);
    return jobHours > 0 ? Math.max(w, Math.min(off, jobHours)) : w;
  }

  // Shortfall for each period from the hours that count in it. counted: array of numbers (one per period).
  // rate: the hourly rate the guarantee is paid at; piece: average hourly piece-rate earnings (optional).
  function shortfall(S, counted, rate, piece) {
    const pay = Math.max(rate || 0, piece || 0);
    const rows = S.periods.map((p, i) => {
      const c = r2(Math.max(0, counted[i] || 0));
      const short = p.counts ? r2(Math.max(0, p.guaranteed - c)) : 0;
      return { n: p.n, guaranteed: p.guaranteed, counted: c, short, owed: r2(short * pay), met: short === 0 };
    });
    return { rows, pay, short: r2(rows.reduce((a, r) => a + r.short, 0)), owed: r2(rows.reduce((a, r) => a + r.owed, 0)) };
  }

  // Daily records -> hours that count in each period. days: [{ date, offered, worked }] (other dates = 0).
  function tally(S, o, days) {
    const hours = o.hours.map(Number);
    const sabbath = o.program === 'H-2A' && o.sabbath != null && o.sabbath >= 0 ? Number(o.sabbath) : -1;
    const hol = new Set(o.program === 'H-2A' ? holidays(parse(S.start) - 1, parse(S.end) + 1, !!o.observed).map(h => h.date) : []);
    const counted = S.periods.map(() => 0);
    for (const r of days) {
      const d = parse(r.date);
      const i = S.periods.findIndex(p => r.date >= p.from && r.date <= p.to);
      if (i < 0) continue;
      const jh = weekday(d) === sabbath || hol.has(r.date) ? 0 : hours[weekday(d)];
      counted[i] += countDay(num(r.offered || 0), num(r.worked || 0), jh);
    }
    return counted.map(r2);
  }

  const api = { num, parse, iso, weekday, WEEKDAYS, legalHolidays, holidays, schedule, countDay, shortfall, tally, MAX_DAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThreeFourthsEngine = api;
})(this);
