// Federal alcohol excise tax (TTB F 5000.24) with the Craft Beverage Modernization Act (CBMA) reduced rates and credits,
// shared by the ttb-excise-tax-calculator page and scripts/test-ttb-excise.js.
// Rates: TTB "Tax Rates" page (ttb.gov/tax-and-fee-rates, alcohol rates for calendar years 2018 to present):
//   Beer per barrel: domestic brewer producing <= 2,000,000 bbl a year: $3.50 first 60,000, $16.00 over 60,000 up to 2,000,000;
//     larger domestic brewer (or importer with an assigned rate): $16.00 first 6,000,000; general rate $18.00.
//   Wine per wine gallon by tax class, less a credit per calendar year: $1.00 first 30,000 gal, $0.90 over 30,000 up to 130,000,
//     $0.535 over 130,000 up to 750,000; hard cider credits 6.2, 5.6 and 3.3 cents.
//   Spirits per proof gallon: DSP that distilled or processed (more than bottling): $2.70 first 100,000, $13.34 over 100,000 up to
//     22,230,000; general rate $13.50.
// Return periods: 27 CFR 24.271 (wine), 25.164 (beer), 19.235 (spirits): annual if not more than $1,000 last calendar year and
// reasonably expected this year, quarterly if not more than $50,000, otherwise semimonthly; due the 14th day after the period
// ends, moved to the preceding day that isn't a Saturday, Sunday or legal holiday.
(function (root) {
  const INF = Infinity;
  const GAL_PER_L = 1 / 3.785411784;
  const BEER_GAL_PER_BBL = 31;

  const BEER = {
    small: [{ upTo: 60000, rate: 3.5 }, { upTo: 2000000, rate: 16 }, { upTo: INF, rate: 18 }],
    large: [{ upTo: 6000000, rate: 16 }, { upTo: INF, rate: 18 }],
    none: [{ upTo: INF, rate: 18 }],
  };
  const SPIRITS = {
    reduced: [{ upTo: 100000, rate: 2.7 }, { upTo: 22230000, rate: 13.34 }, { upTo: INF, rate: 13.5 }],
    none: [{ upTo: INF, rate: 13.5 }],
  };
  const WINE_CLASSES = {
    still16: { label: 'Still wine, 16% ABV or less', rate: 1.07 },
    still21: { label: 'Still wine, over 16% to 21% ABV', rate: 1.57 },
    still24: { label: 'Still wine, over 21% to 24% ABV', rate: 3.15 },
    mead: { label: 'Mead (under 8.5% ABV)', rate: 1.07 },
    lowabv: { label: 'Low-alcohol grape wine (under 8.5% ABV)', rate: 1.07 },
    carbonated: { label: 'Artificially carbonated wine', rate: 3.3 },
    sparkling: { label: 'Sparkling wine', rate: 3.4 },
    cider: { label: 'Hard cider', rate: 0.226 },
  };
  const WINE_CREDIT = [{ upTo: 30000, credit: 1 }, { upTo: 130000, credit: 0.9 }, { upTo: 750000, credit: 0.535 }, { upTo: INF, credit: 0 }];
  const CIDER_CREDIT = [{ upTo: 30000, credit: 0.062 }, { upTo: 130000, credit: 0.056 }, { upTo: 750000, credit: 0.033 }, { upTo: INF, credit: 0 }];

  const cents = x => Math.round(x * 100 + 1e-9) / 100;
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };

  // Cut `qty` units removed after `prior` units already removed this calendar year into the tiers it falls in.
  function split(prior, qty, tiers) {
    const out = [];
    let at = prior, left = qty, from = 0;
    for (const t of tiers) {
      if (left <= 0) break;
      if (at < t.upTo) {
        const take = Math.min(left, t.upTo - at);
        out.push(Object.assign({ from: Math.max(from, at), to: at + take, qty: take }, t));
        at += take; left -= take;
      }
      from = t.upTo;
    }
    return out;
  }

  // Beer or spirits: one rate schedule, tax per tier line.
  function flat(tiers, prior, qty) {
    const lines = split(prior, qty, tiers).map(l => ({ from: l.from, to: l.to, qty: l.qty, rate: l.rate, tax: cents(l.qty * l.rate) }));
    const tax = cents(lines.reduce((s, l) => s + l.tax, 0));
    return { lines, tax, effective: qty > 0 ? tax / qty : 0, ytdAfter: prior + qty, prior, qty };
  }

  function beer(opts) {
    const tiers = BEER[opts.status] || BEER.none;
    return Object.assign(flat(tiers, num(opts.prior) || 0, num(opts.qty) || 0), { kind: 'beer', status: BEER[opts.status] ? opts.status : 'none' });
  }

  function spirits(opts) {
    const tiers = SPIRITS[opts.status] || SPIRITS.none;
    return Object.assign(flat(tiers, num(opts.prior) || 0, num(opts.qty) || 0), { kind: 'spirits', status: SPIRITS[opts.status] ? opts.status : 'none' });
  }

  // Wine: rows [{ cls, gallons }] in the order they were removed. Every class counts toward the same yearly credit tiers;
  // the credit per gallon is the same for every class except hard cider, so row order only matters when cider is mixed in.
  function wine(opts) {
    const eligible = opts.eligible !== false;
    let at = num(opts.prior) || 0;
    const prior = at;
    const lines = [];
    for (const r of opts.rows || []) {
      const c = WINE_CLASSES[r.cls];
      const g = num(r.gallons);
      if (!c || !(g > 0)) continue;
      const tiers = (r.cls === 'cider' ? CIDER_CREDIT : WINE_CREDIT).map(t => ({ upTo: t.upTo, credit: eligible ? t.credit : 0 }));
      for (const l of split(at, g, tiers)) {
        const gross = cents(l.qty * c.rate), credit = cents(l.qty * l.credit);
        lines.push({ cls: r.cls, label: c.label, from: l.from, to: l.to, qty: l.qty, rate: c.rate, credit: l.credit, net: Math.round((c.rate - l.credit) * 1e6) / 1e6, gross, creditAmt: credit, tax: cents(gross - credit) });
      }
      at += g;
    }
    const sum = k => cents(lines.reduce((s, l) => s + l[k], 0));
    const qty = at - prior;
    const tax = sum('tax');
    return { kind: 'wine', eligible, lines, gross: sum('gross'), credit: sum('creditAmt'), tax, effective: qty > 0 ? tax / qty : 0, prior, qty, ytdAfter: at };
  }

  // Unit helpers.
  const litersToGallons = l => l * GAL_PER_L;
  const gallonsToBarrels = g => g / BEER_GAL_PER_BBL;
  const proofGallons = (wineGallons, abv) => wineGallons * abv * 2 / 100;

  // Return period a taxpayer may choose (27 CFR 24.271(b)(1), 25.164, 19.235). lastYear blank = new taxpayer (expected only).
  function returnPeriod(lastYear, expected) {
    const e = num(expected);
    if (!(e >= 0)) return null;
    const l = lastYear === '' || lastYear == null ? null : num(lastYear);
    const both = lim => e <= lim && (l === null || l <= lim);
    if (both(1000)) return 'annual';
    if (both(50000)) return 'quarterly';
    return 'semimonthly';
  }

  // Dates are 'YYYY-MM-DD' strings.
  const ms = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(ms(s) + n * 86400000);
  const dow = s => new Date(ms(s)).getUTCDay();
  const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const nthWeekday = (y, m, wd, n) => { const first = dow(ymd(y, m, 1)); return ymd(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7); };
  const lastWeekday = (y, m, wd) => { const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); const d = dow(ymd(y, m, last)); return ymd(y, m, last - ((d - wd + 7) % 7)); };
  const observed = s => { const d = dow(s); return d === 6 ? addDays(s, -1) : d === 0 ? addDays(s, 1) : s; };

  // Federal legal holidays (5 U.S.C. 6103), with the Friday/Monday observed day for fixed dates that fall on a weekend.
  function holidays(y) {
    return [
      observed(ymd(y, 1, 1)), nthWeekday(y, 1, 1, 3), nthWeekday(y, 2, 1, 3), lastWeekday(y, 5, 1), observed(ymd(y, 6, 19)),
      observed(ymd(y, 7, 4)), nthWeekday(y, 9, 1, 1), nthWeekday(y, 10, 1, 2), observed(ymd(y, 11, 11)), nthWeekday(y, 11, 4, 4),
      observed(ymd(y, 12, 25)), observed(ymd(y + 1, 1, 1)),
    ];
  }
  const isOff = s => { const d = dow(s); return d === 0 || d === 6 || holidays(Number(s.slice(0, 4))).includes(s); };

  // 14th day after the period's last day, moved back to the preceding business day.
  function dueDate(periodEnd) {
    let d = addDays(periodEnd, 14);
    while (isOff(d)) d = addDays(d, -1);
    return d;
  }

  // Return periods of a calendar year with their due dates (annual or quarterly; semimonthly has 24 periods plus a September split).
  function schedule(period, year) {
    const y = Number(year);
    if (period === 'annual') return [{ label: `Calendar year ${y}`, end: ymd(y, 12, 31), due: dueDate(ymd(y, 12, 31)) }];
    if (period === 'quarterly') {
      return [[1, 3, 31], [2, 6, 30], [3, 9, 30], [4, 12, 31]].map(([q, m, d]) => ({ label: `Q${q} ${y}`, end: ymd(y, m, d), due: dueDate(ymd(y, m, d)) }));
    }
    return [];
  }

  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && iso(ms(s)) === s;

  const api = { BEER, SPIRITS, WINE_CLASSES, WINE_CREDIT, CIDER_CREDIT, GAL_PER_L, BEER_GAL_PER_BBL, num, split, beer, spirits, wine,
    litersToGallons, gallonsToBarrels, proofGallons, returnPeriod, holidays, isOff, dueDate, schedule, addDays, valid };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TtbExciseEngine = api;
})(typeof window !== 'undefined' ? window : this);
