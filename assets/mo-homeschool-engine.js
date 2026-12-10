// Missouri home school hours math, shared by the calculator page and scripts/test-pages.js.
// Same rules as the Missouri Homeschool Hours Log spreadsheet (products/mo-homeschool-log/build.py):
// RSMo 167.012.2(2): at least 1,000 hours of instruction, at least 600 of them core, at least 400 of the core at home.
// School year: July 1 to June 30 (RSMo 167.031.3).
(function (root) {
  const TARGETS = { total: 1000, core: 600, home: 400 };
  const DAY = 86400000;
  const pos = x => (isFinite(x) && x > 0 ? x : 0);
  const utc = (y, m, d) => Date.UTC(y, m - 1, d);

  // The school year containing a date (year it starts): July 1 or later -> that year, otherwise the year before.
  function schoolYear(y, m) { return m >= 7 ? y : y - 1; }

  // done: hours logged so far {total, core, home}; on: today as {y, m, d}. Returns progress, what is left, and pace.
  function compute({ total, core, home, on, targets = TARGETS }) {
    const t = pos(total), c = pos(core), h = pos(home);
    const year = schoolYear(on.y, on.m);
    const start = utc(year, 7, 1), end = utc(year + 1, 6, 30), today = utc(on.y, on.m, on.d);
    const need = Math.max(targets.total - t, targets.core - c, targets.home - h, 0);
    const daysInYear = (end - start) / DAY + 1;
    const daysLeft = (end - Math.max(today, start)) / DAY + 1;
    const met = t >= targets.total && c >= targets.core && h >= targets.home;
    const over = today > end;
    const pace = targets.total * Math.min(1, Math.max(0, ((today - start) / DAY + 1) / daysInYear));
    return {
      year, total: t, core: c, home: h, need,
      totalPct: Math.min(1, t / targets.total), corePct: Math.min(1, c / targets.core), homePct: Math.min(1, h / targets.home),
      daysLeft: Math.max(0, daysLeft),
      perWeek: need === 0 ? 0 : over ? null : need / (daysLeft / 7),
      pace, vsPace: t - pace,
      status: met ? 'Requirements met' : over ? 'Short at year end' : t >= pace ? 'On pace' : 'Behind pace',
      // Hours entered that cannot be right (core can't exceed total; core at home can't exceed core).
      inconsistent: c > t + 1e-9 || h > c + 1e-9,
    };
  }

  // Hours by subject for the printable record. rows: [{ core, home, away }]; blank or negative hours count as 0.
  // Every hour counts toward the total; core rows count toward the 600, and their home hours toward the 400 (RSMo 167.012.2(2)).
  function summarize(rows) {
    const s = { total: 0, core: 0, home: 0, away: 0, atHome: 0 };
    for (const x of rows) {
      const h = pos(+x.home), a = pos(+x.away);
      s.total += h + a; s.atHome += h; s.away += a;
      if (x.core) { s.core += h + a; s.home += h; }
    }
    return s;
  }

  const api = { TARGETS, schoolYear, compute, summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MoHomeschool = api;
})(typeof window !== 'undefined' ? window : globalThis);
