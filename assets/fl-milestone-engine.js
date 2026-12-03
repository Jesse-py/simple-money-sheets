// Florida condo and co-op milestone inspection + structural integrity reserve study (SIRS) deadlines, shared by the
// florida-milestone-inspection-deadline page and scripts/test-fl-milestone.js.
// Rules (Florida Statutes 2026, read on flsenate.gov 2026-12-02):
// - s. 553.899(3)(a): 3+ habitable stories, residential condo (ch. 718) or co-op (ch. 719): milestone inspection by
//   December 31 of the year the building reaches 30 years of age (from the certificate of occupancy), then every 10 years.
//   Reached 30 before 7-1-2022: before 12-31-2024. Reaches 30 on/after 7-1-2022 and before 12-31-2024: before 12-31-2025.
// - 553.899(3)(b): the local enforcement agency may require it at 25 years (e.g. near salt water). (3)(c) extensions for
//   good cause. (3)(d) an accepted pre-7-1-2022 report counts, and the next 10-year inspection is based on its date.
// - 553.899(5)-(11): owners told within 14 days of the agency's notice; phase one within 180 days of the notice; phase two
//   progress report within 180 days of the phase one report; summary to owners within 45 days of receiving a report;
//   repairs commenced within 365 days of a phase two report.
// - s. 718.112(2)(g) (condo) and 719.106(1)(k) (co-op): SIRS at least every 10 years; associations existing on or before
//   7-1-2022 and owner-controlled: by 12-31-2025 (condo) or 12-31-2024 (co-op); may be done with a milestone inspection
//   due on or before 12-31-2026, but in no event after 12-31-2026.
// Dates are 'YYYY-MM-DD' strings.
(function (root) {
  const TRANSITION = { cutoff: '2022-07-01', early: '2024-12-31', late: '2025-12-31' };
  const SIRS_FIRST = { condo: '2025-12-31', coop: '2024-12-31' };
  const SIRS_LAST = '2026-12-31';
  const DAYS = { ownerNotice: 14, phaseOne: 180, phaseTwoProgress: 180, summary: 45, repairs: 365 };

  const ms = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(ms(s) + n * 86400000);
  const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / 86400000); // b - a
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && iso(ms(s)) === s;
  // Same month and day n years later; Feb 29 becomes Feb 28 in a non-leap year.
  function addYears(s, n) {
    const [y, m, d] = s.split('-').map(Number);
    const t = iso(Date.UTC(y + n, m - 1, d));
    return t.slice(5, 7) === s.slice(5, 7) ? t : iso(Date.UTC(y + n, m, 0));
  }
  const year = s => Number(s.slice(0, 4));

  // First milestone inspection deadline for a given age trigger (30 by statute, 25 if the local agency requires it).
  // The 2024/2025 transition dates in (3)(a) are written for the 30-year rule only.
  function firstDue(co, age) {
    const birthday = addYears(co, age);
    if (age === 30) {
      if (birthday < TRANSITION.cutoff) return { due: TRANSITION.early, birthday, rule: 'reached 30 before July 1, 2022' };
      if (birthday < TRANSITION.early) return { due: TRANSITION.late, birthday, rule: 'reached 30 between July 1, 2022 and December 30, 2024' };
    }
    return { due: `${year(co) + age}-12-31`, birthday, rule: `December 31 of the year it turns ${age}` };
  }

  // opts: { co, today, form: 'condo'|'coop', stories (number), local25: 'no'|'yes'|'unsure',
  //         lastInspection?, notice?, phaseOne?, phaseTwo?, existed2022: true|false, ownerControlled: true|false, lastSirs? }
  function status(opts) {
    const { co, today } = opts;
    const form = opts.form === 'coop' ? 'coop' : 'condo';
    const out = { co, today, form, applies: Number(opts.stories) >= 3 };
    if (!out.applies) return out;
    const d = k => (valid(opts[k]) ? opts[k] : '');
    const last = d('lastInspection'), notice = d('notice'), p1 = d('phaseOne'), p2 = d('phaseTwo'), lastSirs = d('lastSirs');

    // Milestone inspection.
    const m = { at30: firstDue(co, 30) };
    if (opts.local25 === 'yes' || opts.local25 === 'unsure') m.at25 = firstDue(co, 25);
    m.target = opts.local25 === 'yes' ? m.at25 : m.at30;
    if (last) {
      m.phase = 'done';
      m.next = addYears(last, 10);
      m.daysLeft = daysBetween(today, m.next);
    } else {
      m.next = m.target.due;
      m.daysLeft = daysBetween(today, m.next);
      m.phase = m.daysLeft < 0 ? 'past' : m.daysLeft <= 730 ? 'soon' : 'later';
    }
    out.milestone = m;

    // The clock that starts with the local agency's certified-mail notice.
    if (notice) {
      const steps = [
        { key: 'ownerNotice', label: 'Tell unit owners about the inspection and its deadline', due: addDays(notice, DAYS.ownerNotice) },
        { key: 'phaseOne', label: 'Phase one report submitted to the building department', due: addDays(notice, DAYS.phaseOne), done: p1 || '' },
      ];
      if (p1) steps.push({ key: 'summaryOne', label: 'Send owners the inspector\'s summary of the phase one report', due: addDays(p1, DAYS.summary) });
      if (p1 && opts.needPhaseTwo) steps.push({ key: 'phaseTwoProgress', label: 'Phase two progress report (with a timeline) to the building department', due: addDays(p1, DAYS.phaseTwoProgress), done: p2 || '' });
      if (p2) {
        steps.push({ key: 'summaryTwo', label: 'Send owners the inspector\'s summary of the phase two report', due: addDays(p2, DAYS.summary) });
        steps.push({ key: 'repairs', label: 'Repairs for substantial structural deterioration commenced (your local ordinance may require sooner)', due: addDays(p2, DAYS.repairs) });
      }
      steps.forEach(s => { s.daysLeft = daysBetween(today, s.due); });
      out.steps = steps;
    }

    // Structural integrity reserve study.
    const s = { first: SIRS_FIRST[form], cap: SIRS_LAST };
    if (lastSirs) {
      s.phase = 'done';
      s.next = addYears(lastSirs, 10);
    } else if (opts.existed2022 === false) {
      s.phase = 'new';
    } else if (opts.ownerControlled === false) {
      s.phase = 'developer';
    } else {
      // A milestone inspection due on or before 12-31-2026 lets the study ride along, but never past 12-31-2026.
      s.withMilestone = !last && m.next <= SIRS_LAST;
      s.phase = today > SIRS_LAST ? 'late' : today > s.first ? 'past-first' : 'due';
      s.next = s.phase === 'due' ? s.first : SIRS_LAST;
    }
    if (s.next) s.daysLeft = daysBetween(today, s.next);
    out.sirs = s;
    return out;
  }

  // Calendar file with one all-day event per deadline: [{ date, summary, desc }].
  function ics(events, stamp) {
    const day = s => s.replace(/-/g, '');
    const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Simple Money Sheets//Florida milestone inspection//EN', 'CALSCALE:GREGORIAN'];
    events.forEach((e, i) => lines.push(
      'BEGIN:VEVENT',
      `UID:fl-milestone-${i}-${day(e.date)}@simpletoolshop.com`,
      `DTSTAMP:${stamp || '20261202T000000Z'}`,
      `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(e.date, 1))}`,
      `SUMMARY:${esc(e.summary)}`, `DESCRIPTION:${esc(e.desc)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.summary)}`, 'TRIGGER:-P90D', 'END:VALARM',
      'END:VEVENT'));
    lines.push('END:VCALENDAR', '');
    return lines.join('\r\n');
  }

  const api = { TRANSITION, SIRS_FIRST, SIRS_LAST, DAYS, addDays, addYears, daysBetween, valid, firstDue, status, ics };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FlMilestoneEngine = api;
})(typeof window !== 'undefined' ? window : this);
