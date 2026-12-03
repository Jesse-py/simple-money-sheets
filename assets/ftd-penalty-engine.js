// Form 941 failure-to-deposit (FTD) penalty for one quarter: deposit due dates, how the IRS applies deposits, and the
// designation that gives the lowest penalty.
// Sources:
//   IRC 6656(a)-(b): 2% if the failure is for not more than 5 days, 5% for 6-15 days, 10% for more than 15 days; 15% if not
//     deposited by the earlier of 10 days after the first delinquency notice or the day notice and demand for immediate
//     payment is given. 6656(e): deposits apply to the most recent period(s) in the return period unless the depositor
//     designates otherwise within 90 days of the penalty notice.
//   Rev. Proc. 2001-58 sec. 4.01: deposits go to the most recently ended deposit period(s) first, any excess to periods ending
//     on or after the deposit date in period-ending-date order; 4.04: a $100,000 next-day liability is a deposit period ending
//     on the day it accumulates. Examples 1 and 3 there are tests.
//   Pub 15 (2026) sec. 11: monthly schedule (15th of the next month), semiweekly schedule (Wed-Fri paydays by the next
//     Wednesday, Sat-Tue by the next Friday, at least 3 business days), $100,000 next-day rule (a monthly depositor becomes
//     semiweekly the next day), deposits due on business days only (DC legal holidays), the $2,500 payment-with-return rule,
//     the 10% rate for amounts paid directly to the IRS instead of deposited, and "calendar days, starting from the due date".
//   IRM 20.1.4.7: days late count from the deposit due date, moved to the next business day under IRC 7503; DC legal holidays
//     include Emancipation Day (April 16) and Inauguration Day.
(function (root) {
  const DAY = 86400000;
  const dn = s => { const [y, m, d] = String(s).split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  const ds = n => new Date(n * DAY).toISOString().slice(0, 10);
  const dow = n => new Date(n * DAY).getUTCDay();
  const valid = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ds(dn(s)) === s;
  const toCents = x => (isFinite(x) && x > 0 ? Math.round(Number(x) * 100) : 0);
  const ymd = (y, m, d) => dn(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  const nthWeekday = (y, m, wd, n) => { const f = ymd(y, m, 1); return f + ((wd - dow(f) + 7) % 7) + (n - 1) * 7; };
  const lastWeekday = (y, m, wd) => { const l = ymd(y, m + 1, 1) - 1; return l - ((dow(l) - wd + 7) % 7); };
  const observed = n => (dow(n) === 6 ? n - 1 : dow(n) === 0 ? n + 1 : n);

  // Legal holidays in the District of Columbia (D.C. Code 28-2701), with Friday/Monday observed days.
  const holidayCache = {};
  function holidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    const h = [
      observed(ymd(y, 1, 1)), nthWeekday(y, 1, 1, 3), nthWeekday(y, 2, 1, 3), lastWeekday(y, 5, 1), nthWeekday(y, 9, 1, 1),
      nthWeekday(y, 10, 1, 2), observed(ymd(y, 11, 11)), nthWeekday(y, 11, 4, 4), observed(ymd(y, 12, 25)), observed(ymd(y + 1, 1, 1)),
      observed(ymd(y, 7, 4)),
    ];
    if (y >= 2005) h.push(observed(ymd(y, 4, 16))); // DC Emancipation Day
    if (y >= 2021) h.push(observed(ymd(y, 6, 19))); // Juneteenth
    if (y % 4 === 1) { const i = ymd(y, 1, 20); h.push(dow(i) === 0 ? i + 1 : i); } // Inauguration Day
    return (holidayCache[y] = h);
  }
  const isBusiness = n => { const w = dow(n); return w !== 0 && w !== 6 && !holidays(new Date(n * DAY).getUTCFullYear()).includes(n); };
  const onOrAfterBusiness = n => { while (!isBusiness(n)) n++; return n; };
  const nthBusinessAfter = (n, k) => { for (let i = 0; i < k; i++) { n++; while (!isBusiness(n)) n++; } return n; };

  function quarterDates(year, q) {
    const start = ymd(year, 3 * q - 2, 1), end = ymd(year, 3 * q + 1, 1) - 1;
    const returnDue = onOrAfterBusiness(ymd(year, 3 * q + 2, 1) - 1); // last day of the month after the quarter
    return { start, end, returnDue };
  }

  // The semiweekly period a payday falls in: Wednesday-Friday or Saturday-Tuesday.
  function semiweekly(n) {
    const w = dow(n);
    if (w >= 3 && w <= 5) return { start: n - (w - 3), end: n + (5 - w) };
    const back = (w + 1) % 7; // Sat 0, Sun 1, Mon 2, Tue 3
    return { start: n - back, end: n + (3 - back) };
  }
  function monthly(n) {
    const d = new Date(n * DAY), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    return { start: ymd(y, m, 1), end: ymd(y, m + 1, 1) - 1, due: onOrAfterBusiness(ymd(y, m + 1, 15)) };
  }

  // Deposit obligations for one quarter from payday liabilities (cents). Applies the $100,000 next-day rule.
  function obligations(schedule, Q, liabs) {
    const byDay = new Map();
    for (const l of liabs) byDay.set(l.day, (byDay.get(l.day) || 0) + l.cents);
    const days = [...byDay.keys()].sort((a, b) => a - b);
    const out = [];
    let sched = schedule, becameSemiweekly = null, cur = null, acc = 0, accStart = null;
    const close = () => {
      if (cur && acc > 0) out.push({ start: accStart, end: Math.min(cur.end, Q.end), due: cur.due, cents: acc, kind: cur.kind });
      acc = 0; accStart = null;
    };
    for (const d of days) {
      let p;
      if (sched === 'monthly') { const m = monthly(d); p = { key: 'm' + m.start, start: m.start, end: m.end, due: m.due, kind: 'monthly' }; }
      else { const s = semiweekly(d); p = { key: 's' + s.start, start: s.start, end: s.end, due: nthBusinessAfter(s.end, 3), kind: 'semiweekly' }; }
      if (!cur || cur.key !== p.key) { close(); cur = p; }
      if (accStart === null) accStart = Math.max(d, cur.start, Q.start);
      acc += byDay.get(d);
      if (acc >= 10000000) { // $100,000 accumulated: due the next business day; this day ends a deposit period
        out.push({ start: accStart, end: d, due: nthBusinessAfter(d, 1), cents: acc, kind: 'next-day' });
        acc = 0; accStart = null;
        if (sched === 'monthly') { sched = 'semiweekly'; becameSemiweekly = d + 1; cur = null; }
      }
    }
    close();
    out.sort((a, b) => a.end - b.end || a.due - b.due);
    out.forEach((o, i) => { o.id = i; });
    return { list: out, becameSemiweekly };
  }

  // Penalty rate (percent) for an amount due on `due` and deposited or paid on day `t`.
  function rateFor(due, t, eft, cutoff) {
    if (t <= due) return eft ? 0 : 10;
    const late = t - due;
    let r = late <= 5 ? 2 : late <= 15 ? 5 : 10;
    if (!eft) r = Math.max(r, 10);
    if (cutoff !== null && t > cutoff) r = 15;
    return r;
  }

  // IRS default application (Rev. Proc. 2001-58 sec. 4.01).
  function applyDefault(obls, deps) {
    const left = obls.map(o => o.cents);
    const alloc = [];
    let excess = 0;
    for (const dep of deps) {
      let x = dep.cents;
      const ended = obls.filter(o => o.end < dep.day).sort((a, b) => b.end - a.end || b.id - a.id);
      const later = obls.filter(o => o.end >= dep.day).sort((a, b) => a.end - b.end || a.id - b.id);
      for (const o of ended.concat(later)) {
        if (x <= 0) break;
        const u = Math.min(x, left[o.id]);
        if (u > 0) { left[o.id] -= u; x -= u; alloc.push({ obl: o.id, dep: dep.idx, cents: u }); }
      }
      excess += x;
    }
    return { alloc, left, excess };
  }

  // Lowest-penalty designation: min-cost flow (successive shortest paths) from deposits to obligations. Unpaid amounts cost
  // their as-of rate plus a large constant, so every deposited dollar is applied before anything is left unpaid.
  function applyBest(obls, deps, unpaidRate, cost) {
    const D = deps.length, O = obls.length;
    const S = 0, U = 1, T = 2 + D + O, N = T + 1;
    const g = Array.from({ length: N }, () => []);
    const add = (a, b, cap, c) => { g[a].push({ to: b, cap, c, rev: g[b].length }); g[b].push({ to: a, cap: 0, c: -c, rev: g[a].length - 1 }); };
    const BIG = 1000;
    const need = obls.reduce((s, o) => s + o.cents, 0);
    deps.forEach((d, i) => add(S, 2 + i, d.cents, 0));
    add(S, U, need, 0);
    obls.forEach((o, j) => {
      add(U, 2 + D + j, o.cents, BIG + unpaidRate[j]);
      deps.forEach((d, i) => add(2 + i, 2 + D + j, o.cents, cost(d, o)));
      add(2 + D + j, T, o.cents, 0);
    });
    let flow = 0;
    while (flow < need) {
      const dist = new Array(N).fill(Infinity), inQ = new Array(N).fill(false), prev = new Array(N).fill(null);
      dist[S] = 0; const q = [S]; inQ[S] = true;
      while (q.length) {
        const u = q.shift(); inQ[u] = false;
        g[u].forEach((e, k) => {
          if (e.cap > 0 && dist[u] + e.c < dist[e.to]) {
            dist[e.to] = dist[u] + e.c; prev[e.to] = [u, k];
            if (!inQ[e.to]) { inQ[e.to] = true; q.push(e.to); }
          }
        });
      }
      if (dist[T] === Infinity) break;
      let f = need - flow;
      for (let v = T; v !== S; v = prev[v][0]) f = Math.min(f, g[prev[v][0]][prev[v][1]].cap);
      for (let v = T; v !== S; v = prev[v][0]) { const e = g[prev[v][0]][prev[v][1]]; e.cap -= f; g[v][e.rev].cap += f; }
      flow += f;
    }
    const alloc = [], left = obls.map(o => o.cents);
    deps.forEach((d, i) => g[2 + i].forEach(e => {
      const j = e.to - 2 - D;
      if (j >= 0 && j < O) { const used = obls[j].cents - e.cap; if (used > 0) { alloc.push({ obl: j, dep: d.idx, cents: used }); left[j] -= used; } }
    }));
    const applied = alloc.reduce((s, a) => s + a.cents, 0);
    const excess = deps.reduce((s, d) => s + d.cents, 0) - applied;
    return { alloc, left, excess };
  }

  // inp: { schedule: 'monthly'|'semiweekly', year, quarter (1-4), liabilities: [{ date, amount }] (paydays),
  //        deposits: [{ date, amount, eft (default true) }], noticeDate, demandDate (optional), asOf, priorSmall }
  function compute(inp) {
    const year = Number(inp.year), q = Number(inp.quarter);
    if (!(year >= 2000 && year <= 2100) || !(q >= 1 && q <= 4)) return { ok: false, error: 'quarter' };
    if (!valid(inp.asOf)) return { ok: false, error: 'asOf' };
    for (const k of ['noticeDate', 'demandDate']) if (inp[k] && !valid(inp[k])) return { ok: false, error: k };
    const Q = quarterDates(year, q);
    const asOf = dn(inp.asOf);
    const rows = (inp.liabilities || []).filter(l => valid(l.date) && toCents(l.amount) > 0).map(l => ({ day: dn(l.date), cents: toCents(l.amount) }));
    const outside = rows.filter(l => l.day < Q.start || l.day > Q.end).length;
    const liabs = rows.filter(l => l.day >= Q.start && l.day <= Q.end);
    const allDeps = (inp.deposits || []).map((d, i) => ({ idx: i, date: d.date, day: valid(d.date) ? dn(d.date) : null, cents: toCents(d.amount), eft: d.eft !== false }))
      .filter(d => d.day !== null && d.cents > 0);
    const deps = allDeps.filter(d => d.day <= asOf).sort((a, b) => a.day - b.day || a.idx - b.idx);
    const ignored = allDeps.length - deps.length;
    const sched = inp.schedule === 'semiweekly' ? 'semiweekly' : 'monthly';
    const O = obligations(sched, Q, liabs);
    const obls = O.list;
    const total = liabs.reduce((s, l) => s + l.cents, 0);
    const nextDay = obls.some(o => o.kind === 'next-day');
    const deMinimis = !nextDay && total > 0 && (total < 250000 || !!inp.priorSmall);

    const n1 = inp.noticeDate ? dn(inp.noticeDate) + 10 : null, n2 = inp.demandDate ? dn(inp.demandDate) : null;
    const cutoff = n1 === null ? n2 : n2 === null ? n1 : Math.min(n1, n2);
    const cost = (d, o) => rateFor(o.due, d.day, d.eft, cutoff);
    const unpaidRate = obls.map(o => rateFor(o.due, asOf, true, cutoff));

    const summarize = res => {
      const per = obls.map(o => ({ ...o, startDate: ds(o.start), endDate: ds(o.end), dueDate: ds(o.due), amount: o.cents / 100, parts: [], penalty: 0 }));
      for (const a of res.alloc) {
        const o = per[a.obl], d = deps.find(x => x.idx === a.dep);
        const rate = rateFor(o.due, d.day, d.eft, cutoff);
        o.parts.push({ date: d.date, amount: a.cents / 100, daysLate: Math.max(0, d.day - o.due), rate, eft: d.eft, penalty: a.cents * rate / 10000 });
      }
      per.forEach((o, j) => {
        o.parts.sort((a, b) => (a.date < b.date ? -1 : 1));
        o.unpaid = res.left[j] / 100;
        o.unpaidRate = o.unpaid > 0 ? unpaidRate[j] : 0;
        o.unpaidDaysLate = o.unpaid > 0 ? Math.max(0, asOf - o.due) : 0;
        o.unpaidPenalty = res.left[j] * o.unpaidRate / 10000;
        const late = o.parts.filter(p => p.rate > 0).reduce((s, p) => s + p.amount, 0);
        o.underdeposit = Math.round((late + o.unpaid) * 100) / 100;
        o.penalty = Math.round((o.parts.reduce((s, p) => s + p.penalty, 0) + o.unpaidPenalty) * 100) / 100;
        o.shortfallNote = o.underdeposit > 0 && o.underdeposit <= Math.max(100, 0.02 * o.amount);
      });
      const penalty = Math.round(per.reduce((s, o) => s + o.penalty, 0) * 100) / 100;
      const paidPenalty = Math.round(per.reduce((s, o) => s + o.parts.reduce((t, p) => t + p.penalty, 0), 0) * 100) / 100;
      const unpaid = Math.round(per.reduce((s, o) => s + o.unpaid, 0) * 100) / 100;
      return { obligations: per, penalty, paidPenalty, unpaid, excess: res.excess / 100 };
    };
    const irs = summarize(applyDefault(obls, deps));
    const best = summarize(applyBest(obls, deps, unpaidRate, cost));
    // Never report a "best" designation that's worse than the default (rounding guard).
    const bestOut = best.penalty <= irs.penalty ? best : irs;
    return {
      ok: true, schedule: sched, year, quarter: q, quarterStart: ds(Q.start), quarterEnd: ds(Q.end), returnDue: ds(Q.returnDue),
      total: total / 100, deposited: deps.reduce((s, d) => s + d.cents, 0) / 100, deMinimis, nextDay,
      becameSemiweekly: O.becameSemiweekly === null ? null : ds(O.becameSemiweekly),
      cutoff: cutoff === null ? null : ds(cutoff), irs, best: bestOut, saving: Math.round((irs.penalty - bestOut.penalty) * 100) / 100,
      outside, ignored, anyCheck: deps.some(d => !d.eft),
    };
  }

  const api = { dn, ds, valid, holidays, isBusiness, onOrAfterBusiness, nthBusinessAfter, quarterDates, semiweekly, monthly, obligations, rateFor, applyDefault, applyBest, compute };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FtdEngine = api;
})(typeof window !== 'undefined' ? window : this);
