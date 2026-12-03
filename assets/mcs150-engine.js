// USDOT biennial update (Form MCS-150) schedule, shared by the usdot-biennial-update-checker page and scripts/test-mcs150.js.
// Rules: 49 CFR 390.19(b) (eCFR, current as of 2026-11-27): file every 24 months by the last day of the month set by the
// USDOT Number's last digit (1 = January ... 9 = September, 0 = October), in odd-numbered calendar years when the
// next-to-last digit is odd and even-numbered years when it is even. FMCSA FAQ "When am I required to file a biennial
// update?": an update reported within the 12 months before the due date counts. Dates are 'YYYY-MM-DD' strings.
(function (root) {
  const fmt = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const year = s => Number(s.slice(0, 4));
  // FMCSA's temporary suspension page (updated 2026-09-10): updates due on or after this date get more time and no inactivation.
  const PAUSE_FROM = '2026-06-01';

  // '0123-456' or 'USDOT 123456' -> '123456' ('' if there are no digits).
  const cleanDot = s => String(s || '').replace(/\D/g, '').replace(/^0+/, '');

  // Census dates come as 'YYYYMMDD' (sometimes with a time); return 'YYYY-MM-DD' or ''.
  function iso(s) {
    const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(s || ''));
    return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
  }

  // Due month (1-10) and year parity (0 even, 1 odd). A one-digit USDOT Number has no next-to-last digit; it's read as 0 (even).
  function schedule(dot) {
    const s = cleanDot(dot);
    const last = Number(s[s.length - 1]);
    const ntl = s.length > 1 ? Number(s[s.length - 2]) : 0;
    return { month: last === 0 ? 10 : last, parity: ntl % 2 };
  }

  const dueIn = (y, month) => fmt(y, month, daysIn(y, month));

  // First day of the 12-month window that counts for a due date: the 1st of the next month, one year earlier.
  function windowStart(due) {
    const y = year(due), m = Number(due.slice(5, 7));
    return m === 12 ? fmt(y, 1, 1) : fmt(y - 1, m + 1, 1);
  }

  // The first due date on or after `today`, and the one 24 months before it.
  function dueDates(dot, today) {
    const { month, parity } = schedule(dot);
    let y = year(today);
    if (y % 2 !== parity) y++;
    let next = dueIn(y, month);
    if (next < today) next = dueIn(y + 2, month);
    return { next, prev: dueIn(year(next) - 2, month), month, parity };
  }

  // Status of one USDOT record on `today`. rec: { dot, mcs150, added, statusCode } with ISO dates ('' when missing).
  function status(rec, today) {
    const d = dueDates(rec.dot, today);
    const out = Object.assign({}, d, { opens: windowStart(d.next), prevOpens: windowStart(d.prev) });
    out.inactive = rec.statusCode === 'I';
    out.pending = rec.statusCode === 'P';
    let last = rec.mcs150 || '';
    // No MCS-150 date in the file: a registration made inside the last window is itself the latest filing.
    if (!last && rec.added && rec.added >= out.prevOpens) last = rec.added;
    out.last = last;
    if (!last) { out.code = 'unknown'; return out; }
    if (last >= out.opens) {
      out.code = 'done';
      out.after = dueIn(year(d.next) + 2, d.month);
      out.afterOpens = windowStart(out.after);
    } else if (last < out.prevOpens && !(rec.added && rec.added >= out.prevOpens)) {
      out.code = 'overdue';
      out.paused = d.prev >= PAUSE_FROM;
      out.covers = today >= out.opens; // one update filed now also counts for the next due date
    } else if (today >= out.opens) {
      out.code = 'open';
    } else {
      out.code = 'current';
    }
    return out;
  }

  // A one-event calendar file for a due date, with a reminder 30 days before.
  function ics(dot, name, due, stamp) {
    const day = due.replace(/-/g, '');
    const [y, m, dd] = due.split('-').map(Number);
    const end = new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Simple Money Sheets//USDOT biennial update//EN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:usdot-${cleanDot(dot)}-${day}@simpletoolshop.com`,
      `DTSTAMP:${stamp || '20261202T000000Z'}`,
      `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${esc(`USDOT ${cleanDot(dot)} biennial update (MCS-150) due`)}`,
      `DESCRIPTION:${esc(`${name ? name + ': ' : ''}last day to file the free biennial update for USDOT ${cleanDot(dot)}. File it in Motus (motus.dot.gov). FMCSA charges no fee.`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:USDOT biennial update due in 30 days', 'TRIGGER:-P30D', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n');
  }

  const api = { cleanDot, iso, schedule, dueIn, windowStart, dueDates, status, ics, PAUSE_FROM };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Mcs150Engine = api;
})(typeof window !== 'undefined' ? window : this);
