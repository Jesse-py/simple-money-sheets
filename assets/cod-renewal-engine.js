// Coast Guard Certificate of Documentation (COD) renewal timing and cost, shared by the
// coast-guard-documentation-renewal page and scripts/test-cod-renewal.js.
// Rules: NVDC "Certificate of Documentation Application for Renewal" (NVDCINST 16713, revised 06/2026):
// recreational-only CODs renew for 1 to 5 years at $26.00 per year, commercial for 1 year at $26.00; renewed more than
// 60 days before expiration = new issue/expiration date (shortens the current document); 60 days or less = keeps the
// same expiration month; received up to 30 days after expiration = late, $5 late fee on top; 31 days or more after =
// expired, needs reinstatement in eStorefront. Fee table: NVDC Table of Fees (revised 09/2025): REC renewal $26/$52/$78/$104/$130.
// Dates are 'YYYY-MM-DD' strings.
(function (root) {
  const PER_YEAR = 26;
  const LATE_FEE = 5;
  const WINDOW_DAYS = 60;
  const LATE_DAYS = 30;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const ms = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(ms(s) + n * 86400000);
  const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / 86400000); // b - a
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && iso(ms(s)) === s;

  // Cost paid straight to the NVDC. Commercial CODs only renew for one year.
  function cost(kind, years, late) {
    const y = kind === 'com' ? 1 : Math.min(5, Math.max(1, Math.round(Number(years) || 1)));
    return { years: y, renewal: PER_YEAR * y, late: late ? LATE_FEE : 0, total: PER_YEAR * y + (late ? LATE_FEE : 0) };
  }

  // Where a COD stands on `today`. opts: { expires, today, kind: 'rec' | 'com', years, quote }.
  // phase: 'early' (> 60 days left), 'window' (0-60 days left), 'late' (1-30 days past), 'expired' (31+ days past).
  function status(opts) {
    const { expires, today } = opts;
    const kind = opts.kind === 'com' ? 'com' : 'rec';
    const left = daysBetween(today, expires);
    const out = {
      kind, expires, today, daysLeft: left,
      windowOpens: addDays(expires, -WINDOW_DAYS),
      lateEnds: addDays(expires, LATE_DAYS),
    };
    if (left > WINDOW_DAYS) out.phase = 'early';
    else if (left >= 0) out.phase = 'window';
    else if (left >= -LATE_DAYS) out.phase = 'late';
    else out.phase = 'expired';
    out.cost = out.phase === 'expired' ? null : cost(kind, opts.years, out.phase === 'late');
    if (out.cost && out.phase !== 'late') {
      // Renewed in the 60-day window, the COD keeps its expiration month, `years` years on.
      const [y, m] = expires.split('-').map(Number);
      out.newMonth = { year: y + out.cost.years, month: m, label: `${MONTHS[m - 1]} ${y + out.cost.years}` };
    }
    const q = Number(opts.quote);
    if (out.cost && q > 0) out.extra = Math.round((q - out.cost.total) * 100) / 100;
    return out;
  }

  // Calendar file: one event the day the 60-day window opens and one on the expiration date, each with a reminder.
  function ics(name, expires, stamp) {
    const opens = addDays(expires, -WINDOW_DAYS);
    const day = s => s.replace(/-/g, '');
    const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const label = name ? `${name}: ` : '';
    const ev = (date, uid, summary, desc, alarm) => [
      'BEGIN:VEVENT',
      `UID:cod-${uid}-${day(expires)}@simpletoolshop.com`,
      `DTSTAMP:${stamp || '20261202T000000Z'}`,
      `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(date, 1))}`,
      `SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(desc)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(summary)}`, `TRIGGER:${alarm}`, 'END:VALARM',
      'END:VEVENT',
    ];
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Simple Money Sheets//COD renewal//EN', 'CALSCALE:GREGORIAN',
      ...ev(opens, 'window', `${label}Coast Guard documentation renewal window opens`,
        `${label}renew your Certificate of Documentation from today through ${expires} and it keeps its expiration month. Renew directly with the NVDC in eStorefront (uscg.mil/nvdc): $26 per year.`, 'PT9H'),
      ...ev(expires, 'expires', `${label}Coast Guard documentation expires today`,
        `${label}your Certificate of Documentation expires today. Renewals received up to 30 days late cost a $5 late fee; 31 days or more needs reinstatement.`, '-P7D'),
      'END:VCALENDAR', '',
    ].join('\r\n');
  }

  const api = { PER_YEAR, LATE_FEE, WINDOW_DAYS, LATE_DAYS, MONTHS, addDays, daysBetween, valid, cost, status, ics };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CodRenewalEngine = api;
})(typeof window !== 'undefined' ? window : this);
