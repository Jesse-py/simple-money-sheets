// Daycare time-space percentage (Form 8829 Part I for a home daycare), shared by the daycare-time-space-percentage-calculator page
// and scripts/test-daycare-time-space.js.
// Rules: Instructions for Form 8829 (2026): lines 1-7; Line 4 = hours the facility was used for daycare; Line 5 = 8,760 for a full
//   year, or 24 x days available if daycare started or stopped during the year; Line 7 = line 6 x line 3 for daycare space not used
//   exclusively; "Special Computation for Certain Daycare Facilities": exclusive area / total area + (partly used area / total area
//   x line 6), with an attached statement.
// IRS Pub. 587 (2025), Daycare Facility: worked examples (Rene: 50% x 3,000 / 8,760 = 17.12%; nap room 60% -> 20.55%; stopped
//   June 24 -> 1,500 / 4,200 = 35.71%, 17.86%); a direct expense for space used only partly for daycare is multiplied by line 6.
//   Daycare Facility Worksheet (simplified method): line 3 = hours used / hours available as a decimal; Simplified Method
//   Worksheet line 3c = $5 x that decimal to 2 places; at most 300 square feet; not needed if >= 300 sq ft is used exclusively.
(function (root) {
  const RATE = 5, MAX_SQFT = 300;
  const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const daysInYear = y => (leap(y) ? 366 : 365);
  const round = (x, d) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; };
  const num = s => {
    if (typeof s === 'number') return s;
    const t = String(s).replace(/[$,\s]/g, '');
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  };

  // o: { year, homeSqft, regularSqft, exclusiveSqft, hours (daycare hours for the year), daysAvailable (optional),
  //      indirect (whole-home expenses, optional), direct (expenses for the shared daycare rooms only, optional),
  //      directExclusive (expenses for the daycare-only rooms, optional) }
  function compute(o) {
    const year = o.year, fullDays = daysInYear(year);
    const days = o.daysAvailable == null ? fullDays : o.daysAvailable;
    const home = o.homeSqft, reg = o.regularSqft || 0, exc = o.exclusiveSqft || 0;
    const errors = [];
    if (!(home > 0)) errors.push('home');
    if (!(reg >= 0) || !(exc >= 0) || reg + exc <= 0) errors.push('area');
    else if (home > 0 && reg + exc > home) errors.push('areaTooBig');
    if (!(days >= 1 && days <= fullDays && Number.isInteger(days))) errors.push('days');
    const avail = days * 24;
    const hours = o.hours;
    if (reg > 0 && !(hours > 0)) errors.push('hours');
    else if (reg > 0 && !errors.includes('days') && hours > avail) errors.push('hoursTooMany');
    if (errors.length) return { ok: false, errors, avail, fullDays };

    const mode = reg > 0 && exc > 0 ? 'special' : (reg > 0 ? 'regular' : 'exclusive');
    const line1 = mode === 'exclusive' ? exc : reg;
    const line3 = line1 / home;                        // fraction
    const line6 = reg > 0 ? hours / avail : null;      // fraction
    const excPart = mode === 'special' ? exc / home : 0;
    const line7 = mode === 'exclusive' ? line3 : excPart + line3 * line6;
    const pct = f => round(f * 100, 2);                // as entered on the form
    const r = {
      ok: true, mode, year, days, fullDays, partYear: days < fullDays,
      line1, line2: home, line3: pct(line3), line4: reg > 0 ? hours : null, line5: reg > 0 ? avail : null,
      line6: line6 == null ? null : round(line6, 4), timePct: line6 == null ? null : pct(line6),
      exclusivePct: pct(excPart), partlyPct: mode === 'special' ? pct(line3 * line6) : null, line7: pct(line7),
    };

    // Actual-expense amounts at the form's percentages, whole dollars like the form (before the gross income limit and depreciation).
    const indirect = o.indirect || 0, direct = o.direct || 0, directExc = o.directExclusive || 0;
    r.indirectPart = Math.round(indirect * r.line7 / 100);
    r.directPart = reg > 0 ? Math.round(direct * r.line6) : 0;
    r.directExcPart = exc > 0 ? Math.round(directExc) : 0;
    r.actual = r.indirectPart + r.directPart + r.directExcPart;
    r.hasExpenses = indirect + direct + directExc > 0;

    // Simplified method ($5 a square foot, up to 300). Only worked out where Pub. 587 gives the rule plainly.
    if (mode === 'exclusive' || exc >= MAX_SQFT) {
      r.simplified = { area: Math.min(MAX_SQFT, exc), rate: RATE };
    } else if (mode === 'regular') {
      r.simplified = { area: Math.min(MAX_SQFT, reg), rate: round(RATE * r.line6, 2) };
    } else {
      r.simplified = null;                             // mixed areas with under 300 sq ft exclusive: see Pub. 587
    }
    if (r.simplified) r.simplified.amount = round(r.simplified.area * r.simplified.rate, 2);
    return r;
  }

  // Hours from a weekly schedule: hours a day x days a week x weeks open, plus other business hours (prep, cleaning) for the year.
  function scheduleHours(perDay, perWeek, weeks, extra) {
    return round(perDay * perWeek * weeks + (extra || 0), 2);
  }

  const api = { RATE, MAX_SQFT, leap, daysInYear, round, num, compute, scheduleHours };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DaycareTimeSpaceEngine = api;
})(typeof window !== 'undefined' ? window : this);
