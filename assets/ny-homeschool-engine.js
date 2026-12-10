// New York home instruction hours math, shared by the calculator page and scripts/test-ny-homeschool.js.
// Same rules as the New York Homeschool Hours Log spreadsheet (products/ny-homeschool-log/build.py):
// 8 NYCRR 100.10(f)(2): 900 hours a year for grades 1-6, 990 for grades 7-12.
// 100.10(b)(1): the school year runs July 1 to June 30. 100.10(g): each quarterly report gives the hours of instruction
// in that quarter, on the dates the parent set in the IHIP (100.10(d)(3): "spaced in even and logical periods").
(function (root) {
  const TARGETS = { elementary: 900, secondary: 990 };
  // NYC DOE's suggested report dates (month, day); families use the dates in their own IHIP.
  const NYC_DATES = [[11, 15], [1, 31], [4, 15], [6, 30]];
  const DAY = 86400000;
  const pos = x => (isFinite(x) && x > 0 ? x : 0);
  const utc = (y, m, d) => Date.UTC(y, m - 1, d);

  // The school year containing a date (year it starts): July 1 or later -> that year, otherwise the year before.
  function schoolYear(y, m) { return m >= 7 ? y : y - 1; }
  function target(grade) { return grade <= 6 ? TARGETS.elementary : TARGETS.secondary; }
  // NYC's suggested dates as {y, m, d} for the school year starting July 1 of `year`.
  function nycDates(year) { return NYC_DATES.map(([m, d]) => ({ y: m >= 7 ? year : year + 1, m, d })); }

  // grade: 1-12. quarters: hours logged in each quarter so far [q1, q2, q3, q4].
  // dates: the 4 report dates as {y, m, d}. on: today as {y, m, d}.
  // Quarter k runs from the day after report k-1 (July 1 for the first) to report date k.
  // Hours after the 4th report date but by June 30 still count toward the year (shown in quarter 4).
  function compute({ grade, quarters, dates, on }) {
    const errors = [];
    const g = Math.round(+grade);
    if (!(g >= 1 && g <= 12)) errors.push('grade');
    const year = schoolYear(on.y, on.m);
    const start = utc(year, 7, 1), end = utc(year + 1, 6, 30), today = utc(on.y, on.m, on.d);
    const ends = (dates || []).map(x => (x ? utc(x.y, x.m, x.d) : NaN));
    if (ends.length !== 4 || ends.some(x => !isFinite(x))) errors.push('dates');
    else if (ends.some(x => x < start || x > end)) errors.push('dates-outside');
    else if (ends.some((x, i) => i > 0 && x <= ends[i - 1])) errors.push('dates-order');
    if (errors.length) return { year, errors };

    const T = target(g);
    const share = T / 4;
    const hrs = [0, 1, 2, 3].map(i => pos((quarters || [])[i]));
    const total = hrs.reduce((a, b) => a + b, 0);
    const need = Math.max(T - total, 0);
    const daysInYear = (end - start) / DAY + 1;
    const daysLeft = Math.max(0, (end - Math.max(today, start)) / DAY + 1);
    const over = today > end;
    const pace = T * Math.min(1, Math.max(0, ((today - start) / DAY + 1) / daysInYear));
    const periods = ends.map((e, i) => ({ from: i === 0 ? start : ends[i - 1] + DAY, to: i === 3 ? end : e, report: e }));
    // The quarter today falls in (0-3); 4 once the year is over.
    const q = over ? 4 : periods.findIndex(p => today <= p.to);
    let current = null;
    if (q >= 0 && q < 4) {
      const p = periods[q];
      const left = Math.max(0, share - hrs[q]);
      const daysToReport = Math.max(0, (p.report - Math.max(today, p.from)) / DAY + 1);
      const cumTarget = share * (q + 1);
      current = {
        quarter: q + 1, from: p.from, report: p.report, hours: hrs[q], left, daysToReport,
        // Weeks to the report date, counting today. Past the 4th report date (late June) there is no report left to aim at.
        perWeek: left === 0 ? 0 : daysToReport === 0 ? null : left / (daysToReport / 7),
        cumTarget, cumGap: Math.max(0, cumTarget - total),
      };
    }
    return {
      year, errors, target: T, share, hours: hrs, total, need,
      pct: Math.min(1, total / T), daysLeft,
      perWeek: need === 0 ? 0 : over ? null : need / (daysLeft / 7),
      pace, vsPace: total - pace, perDay180: T / 180,
      status: total >= T ? 'Requirement met' : over ? 'Short at year end' : total >= pace ? 'On pace' : 'Behind pace',
      periods, current,
    };
  }

  // Starting subject list for the quarterly report, from the subjects 100.10(e)(2) requires for the grade band.
  // Families replace it with the subjects in their own IHIP.
  const SUBJECTS = {
    elementary: ['Arithmetic', 'Reading', 'Spelling', 'Writing', 'English language', 'Geography', 'United States history',
      'Science', 'Health education', 'Music', 'Visual arts', 'Physical education'],
    middle: ['English', 'History and geography', 'Science', 'Mathematics', 'Physical education', 'Health education',
      'Art', 'Music', 'Practical arts', 'Library skills'],
    high: ['English', 'Social studies', 'Mathematics', 'Science', 'Art and/or music', 'Health education', 'Physical education', 'Electives'],
  };
  function subjects(grade) { return (grade <= 6 ? SUBJECTS.elementary : grade <= 8 ? SUBJECTS.middle : SUBJECTS.high).slice(); }

  // The numbers for quarterly report k (1-4) from a compute() result: that quarter's dates and hours (100.10(g)(1)),
  // plus the year's hours through that quarter against the 900 / 990 target.
  function report(r, k) {
    if (!r || r.errors.length || !(k >= 1 && k <= 4)) return null;
    const p = r.periods[k - 1];
    const toDate = r.hours.slice(0, k).reduce((a, b) => a + b, 0);
    return { quarter: k, from: p.from, to: p.to, report: p.report, hours: r.hours[k - 1], toDate, target: r.target,
      left: Math.max(0, r.target - toDate), evenToDate: r.share * k };
  }

  const api = { TARGETS, NYC_DATES, SUBJECTS, schoolYear, target, nycDates, compute, subjects, report };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NyHomeschool = api;
})(typeof window !== 'undefined' ? window : globalThis);
