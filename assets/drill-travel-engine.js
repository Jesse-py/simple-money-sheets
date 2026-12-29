// Armed Forces reservist travel deduction (drill, annual training) for Form 2106 and Schedule 1 line 12.
// Shared by the reservist-drill-travel-deduction-calculator page and scripts/test-drill-travel.js.
// Sources:
//   26 U.S.C. 62(a)(2)(E): above-the-line deduction for a reserve component member's 162 expenses, "determined at a rate not in
//     excess of the rates for travel expenses (including per diem in lieu of subsistence) authorized for employees of agencies
//     under subchapter I of chapter 57 of title 5", for any period the member is more than 100 miles away from home in
//     connection with that service. 162(p): treated as away from home in pursuit of a trade or business.
//   Instructions for Form 2106 (2026), line 10: the Schedule 1 line 12 amount is limited to the regular federal per diem rate
//     (lodging, meals and incidental expenses) and the standard mileage rate (car), plus parking fees, ferry fees and tolls.
//     Line 2: parking, tolls and transportation without overnight travel; line 3: lodging and transportation connected with
//     overnight travel, not meals; line 5: meals while away from the tax home overnight, actual or the federal M&IE rate;
//     line 7 reimbursement allocation worksheet; line 9: 50% of meals.
//   Form 2106 (2026) line 22: 72.5 cents January 1-June 30, 76 cents July 1-December 31 (IR-2025-128, IR-2026-29).
//     2025: 70 cents (IRS standard mileage rates page). 2027: 76.5 cents all year (IR-2026-155, Notice 2027-2).
//   Pub. 463: 3/4 of the M&IE rate on the day you leave and the day you return (Method 1); travel that doesn't take you more
//     than 100 miles from home can't be an adjustment. Itemized employee expenses are gone for good (67(h)).
//   GSA per diem, standard CONUS rate (api.gsa.gov, read 2026-12-12): lodging $110 in FY2025 and FY2026, $113 in FY2027
//     (from October 1, 2026); M&IE $68 in all three, tiers 68/74/80/86/92.
// Per-component caps: lodging up to the lodging rate for each night, meals up to the M&IE allowance, cars at the standard
// mileage rate, common-carrier fares and parking/ferry/tolls at cost (federal travelers are paid actual fares).
(function (root) {
  // Standard mileage rate in cents by date ranges. Add 2028 the day the IRS posts it (state/UPKEEP.md).
  const MILEAGE = {
    2025: [['2025-01-01', 70]],
    2026: [['2026-01-01', 72.5], ['2026-07-01', 76]],
    2027: [['2027-01-01', 76.5]],
  };
  // GSA standard CONUS rates by federal fiscal year start (October 1).
  const STANDARD = [
    ['2024-10-01', { lodging: 110, mie: 68 }], // FY2025
    ['2025-10-01', { lodging: 110, mie: 68 }], // FY2026
    ['2026-10-01', { lodging: 113, mie: 68 }], // FY2027; also used from 2027-10-01 until GSA posts FY2028 (~Aug 2027)
  ];
  const MIE_TIERS = [68, 74, 80, 86, 92];
  const YEARS = Object.keys(MILEAGE).map(Number);
  const DAY = 86400000;

  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  // Money/number input: blank or junk -> NaN; commas, spaces and $ allowed; negatives rejected.
  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };
  const parse = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return NaN;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(t);
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : NaN;
  };
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const pick = (table, date) => { let v = null; for (const [from, x] of table) if (date >= from) v = x; return v; };
  const mileageRate = date => {
    const y = Number(date.slice(0, 4));
    if (!MILEAGE[y]) throw new Error('no mileage rate for ' + y);
    return pick(MILEAGE[y], date);
  };
  const standard = date => pick(STANDARD, date);

  // One trip. o: { start, end ('YYYY-MM-DD'), oneWay, miles (driven, round trip; default 2 x oneWay; 0 if you flew),
  //   lodgingPaid, lodgingRate (locality max per night; blank = standard), mieRate (default standard),
  //   meals: 'standard' | 'actual', mealsPaid, fares (air, train, bus, rental car), parking (parking, ferry, tolls) }
  function trip(o) {
    const s = parse(o.start), e = parse(o.end);
    if (Number.isNaN(s) || Number.isNaN(e)) throw new Error('bad date');
    if (e < s) throw new Error('end before start');
    const year = new Date(s).getUTCFullYear();
    if (new Date(e).getUTCFullYear() !== year) throw new Error('trip crosses the year end');
    if (!MILEAGE[year]) throw new Error('no rates for ' + year);
    const days = Math.round((e - s) / DAY) + 1, nights = days - 1;
    const oneWay = o.oneWay || 0;
    const miles = o.miles == null ? 2 * oneWay : o.miles;
    const base = { year, days, nights, oneWay, miles, eligible: oneWay > 100 };
    const zero = { vehicle: 0, lodging: 0, lodgingCap: 0, lodgingOver: 0, mieRate: 0, mealsAllowance: 0, meals: 0, mealsOver: 0, fares: 0, parking: 0, line2: 0, line3: 0, colA: 0, colB: 0, rateOut: 0, rateBack: 0 };
    if (!base.eligible) return Object.assign(base, zero, { reason: 'notOver100' });

    // Car: half the miles at the rate on the day you leave, half on the day you return.
    const rateOut = mileageRate(iso(s)), rateBack = mileageRate(iso(e));
    const vehicle = cents(miles / 2 * rateOut / 100 + miles / 2 * rateBack / 100);
    // Lodging: up to the lodging rate for each night (the night of each date from start to end - 1).
    let lodgingCap = 0;
    for (let t = s; t < e; t += DAY) lodgingCap += o.lodgingRate ? o.lodgingRate : standard(iso(t)).lodging;
    lodgingCap = cents(lodgingCap);
    const lodgingPaid = o.lodgingPaid || 0;
    const lodging = cents(Math.min(lodgingPaid, lodgingCap));
    // Meals: only with an overnight stay; 3/4 of the M&IE rate on the first and last day.
    const mieRate = o.mieRate ? o.mieRate : standard(iso(s)).mie;
    const mealsAllowance = nights === 0 ? 0 : cents(mieRate * 0.75 * 2 + mieRate * (days - 2));
    const paid = o.meals === 'actual' ? (o.mealsPaid || 0) : mealsAllowance;
    const meals = cents(Math.min(paid, mealsAllowance));
    const fares = cents(o.fares || 0), parking = cents(o.parking || 0);
    const line2 = nights === 0 ? parking : 0;
    const line3 = cents(lodging + fares + (nights === 0 ? 0 : parking));
    return Object.assign(base, {
      reason: null, rateOut, rateBack, vehicle, lodgingCap, lodging, lodgingOver: cents(Math.max(0, lodgingPaid - lodgingCap)),
      mieRate, mealsAllowance, meals, mealsOver: o.meals === 'actual' ? cents(Math.max(0, (o.mealsPaid || 0) - mealsAllowance)) : 0,
      fares, parking, line2, line3, colA: cents(vehicle + line2 + line3), colB: meals,
    });
  }

  // Form 2106 Part I from a list of trips plus nontaxable reimbursements for them (not in W-2 box 1).
  function form(trips, reimbursed) {
    const T = trips.map(trip);
    const sum = k => cents(T.reduce((a, t) => a + t[k], 0));
    const l1 = sum('vehicle'), l2 = sum('line2'), l3 = sum('line3'), l5 = sum('meals');
    const l6A = cents(l1 + l2 + l3), l6B = l5;
    const R = reimbursed || 0;
    // Reimbursement Allocation Worksheet: meals share of total expenses, rounded to three places.
    const total = cents(l6A + l6B);
    const ratio = total > 0 ? Math.round(l6B / total * 1000) / 1000 : 0;
    const l7B = cents(R * ratio), l7A = cents(R - l7B);
    const l8A = cents(Math.max(0, l6A - l7A)), l8B = cents(Math.max(0, l6B - l7B));
    const l9A = l8A, l9B = cents(l8B * 0.5);
    const l10 = cents(l9A + l9B);
    return {
      trips: T, eligibleTrips: T.filter(t => t.eligible).length, skipped: T.filter(t => !t.eligible).length,
      miles: T.filter(t => t.eligible).reduce((a, t) => a + t.miles, 0),
      l1, l2, l3, l4: 0, l5, l6A, l6B, ratio, l7A, l7B, l8A, l8B, l9A, l9B, l10,
      excessIncome: cents(Math.max(0, l7A - l6A)),
      lodgingOver: sum('lodgingOver'), mealsOver: sum('mealsOver'), mealsHalf: cents(l8B - l9B),
    };
  }

  const api = { MILEAGE, STANDARD, MIE_TIERS, YEARS, mileageRate, standard, trip, form, num, cents, parse, iso };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DrillTravelEngine = api;
})(typeof window !== 'undefined' ? window : this);
