// California Statement of Information due dates, shared by the california-statement-of-information-due-date page
// and scripts/test-ca-soi.js.
// Rules: CA Secretary of State "Statements of Information Filing Tips" (filing window = the month of registration and
// the 5 months before it; "Date Filed" on Business Search) and FAQ (stock + qualified out-of-state corporations file
// every year; nonprofit corporations and all LLCs every two years, in odd or even years matching the registration year;
// delinquency notice, then 60 more days before SOS notifies FTB). Due within 90 days of initial registration and fees
// ($25 stock/foreign corporation SI-550, $20 nonprofit SI-100, $20 LLC LLC-12): SOS forms pages, read 2026-12-02.
// Penalty $250, $50 for domestic nonprofits: FTB 1138 (rev 07-2026), R&TC 19141, Corp. Code 2204, 6810, 17713.09.
// Dates are 'YYYY-MM-DD' strings.
(function (root) {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const TYPES = {
    llc: { label: 'California LLC', every: 2, fee: 20, penalty: 250, form: 'LLC-12' },
    'foreign-llc': { label: 'Out-of-state LLC registered in California', every: 2, fee: 20, penalty: 250, form: 'LLC-12' },
    stock: { label: 'California stock corporation', every: 1, fee: 25, penalty: 250, form: 'SI-550' },
    'foreign-corp': { label: 'Out-of-state corporation qualified in California', every: 1, fee: 25, penalty: 250, form: 'SI-550' },
    nonprofit: { label: 'California nonprofit corporation', every: 2, fee: 20, penalty: 50, form: 'SI-100' },
  };
  const INITIAL_DAYS = 90;
  const NOTICE_DAYS = 60;

  const ms = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(ms(s) + n * 86400000);
  const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / 86400000); // b - a
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && iso(ms(s)) === s;
  const lastDay = (y, m) => iso(Date.UTC(y, m, 0)); // m is 1-12
  const pad = n => String(n).padStart(2, '0');

  // The 6-month filing period that ends in the registration month of `year`.
  function period(regMonth, year) {
    let sm = regMonth - 5, sy = year;
    if (sm < 1) { sm += 12; sy -= 1; }
    return { year, opens: `${sy}-${pad(sm)}-01`, due: lastDay(year, regMonth), label: `${MONTHS[sm - 1]} ${sy} to ${MONTHS[regMonth - 1]} ${year}` };
  }

  // Periodic filing periods after the initial statement: every year, or every 2 years in years that match the
  // registration year's odd/even.
  function periods(type, registered, count) {
    const t = TYPES[type];
    const [ry, rm] = registered.split('-').map(Number);
    const out = [];
    for (let i = 1; out.length < (count || 4); i++) out.push(period(rm, ry + i * t.every));
    return out;
  }

  // opts: { type, registered, today, lastFiled?, quote? }
  // phase: 'initial' (initial statement not yet due), 'initial-late' (past the 90 days, no filing entered),
  //        'open' (a filing period is open), 'covered' (open period, and lastFiled falls in it),
  //        'between' (no period open; next one shown), 'missed' (the last period closed and lastFiled isn't in it).
  function status(opts) {
    const type = TYPES[opts.type] ? opts.type : 'llc';
    const t = TYPES[type];
    const { registered, today } = opts;
    const lastFiled = valid(opts.lastFiled) ? opts.lastFiled : '';
    const initialDue = addDays(registered, INITIAL_DAYS);
    const list = periods(type, registered, Math.ceil((Number(today.slice(0, 4)) - Number(registered.slice(0, 4))) / t.every) + 3);
    const out = { type, info: t, registered, today, initialDue, fee: t.fee, penalty: t.penalty, every: t.every };
    const cur = list.find(p => today >= p.opens && today <= p.due);
    const next = list.find(p => p.opens > today);
    const prev = [...list].reverse().find(p => p.due < today);
    out.current = cur || null;
    out.next = next;
    out.prev = prev || null;
    const inP = p => lastFiled && lastFiled >= p.opens && lastFiled <= p.due;
    if (today <= initialDue && !prev) {
      out.phase = lastFiled && lastFiled >= registered ? 'between' : 'initial';
      out.daysLeft = daysBetween(today, initialDue);
    } else if (cur) {
      out.phase = inP(cur) ? 'covered' : 'open';
      out.daysLeft = daysBetween(today, cur.due);
    } else if (prev && lastFiled && !inP(prev) && lastFiled < prev.opens) {
      out.phase = 'missed';
      out.daysLate = daysBetween(prev.due, today);
    } else if (!prev && !(lastFiled && lastFiled >= registered)) {
      out.phase = 'initial-late';
      out.daysLate = daysBetween(initialDue, today);
    } else {
      out.phase = 'between';
    }
    // The period after the one in play: when the next filing is owed once the current one is done.
    out.after = cur ? list[list.indexOf(cur) + 1] : next;
    const q = Number(opts.quote);
    if (q > 0) out.extra = Math.round((q - t.fee) * 100) / 100;
    return out;
  }

  // The next `n` periods whose due date is today or later.
  function upcoming(type, registered, today, n) {
    const t = TYPES[type] || TYPES.llc;
    const all = periods(type in TYPES ? type : 'llc', registered, Math.ceil((Number(today.slice(0, 4)) - Number(registered.slice(0, 4))) / t.every) + (n || 3) + 1);
    return all.filter(p => p.due >= today).slice(0, n || 3);
  }

  // Calendar file for one filing period: the day it opens and a reminder a week before the due date.
  function ics(name, p, fee, stamp) {
    const day = s => s.replace(/-/g, '');
    const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const label = name ? `${name}: ` : '';
    const ev = (date, uid, summary, desc, alarm) => [
      'BEGIN:VEVENT',
      `UID:ca-soi-${uid}-${day(p.due)}@simpletoolshop.com`,
      `DTSTAMP:${stamp || '20261202T000000Z'}`,
      `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(date, 1))}`,
      `SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(desc)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(summary)}`, `TRIGGER:${alarm}`, 'END:VALARM',
      'END:VEVENT',
    ];
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Simple Money Sheets//CA Statement of Information//EN', 'CALSCALE:GREGORIAN',
      ...ev(p.opens, 'opens', `${label}California Statement of Information filing period opens`,
        `${label}file the Statement of Information any day from today through ${p.due} at bizfileOnline.sos.ca.gov. The state fee is $${fee}.`, 'PT9H'),
      ...ev(p.due, 'due', `${label}California Statement of Information due today`,
        `${label}last day of the filing period. File at bizfileOnline.sos.ca.gov ($${fee}). Late statements can lead to a penalty and suspension.`, '-P7D'),
      'END:VCALENDAR', '',
    ].join('\r\n');
  }

  const api = { MONTHS, TYPES, INITIAL_DAYS, NOTICE_DAYS, addDays, daysBetween, valid, period, periods, upcoming, status, ics };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CaSoiEngine = api;
})(typeof window !== 'undefined' ? window : this);
