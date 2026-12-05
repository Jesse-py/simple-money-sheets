// Medicaid waiver (difficulty of care) payments and the refundable credits: for a live-in caregiver whose waiver pay is excluded
// from income under Notice 2014-7, compare the earned income credit (EIC) and the additional child tax credit (ACTC) with the
// pay left out of earned income and with all of it counted. Shared by the caregiver page and scripts/test-caregiver-credit.js.
// Sources:
//   IRS Q&A "Certain Medicaid waiver payments may be excludable from income" (Q9, added 5-8-2020): "for open tax years, you may
//     choose to include all, but not part, of these payments in earned income for determining the EIC or the ACTC"; Q11: report
//     on Form 1040 lines 1a / 1d and subtract on Schedule 1 line 8s. Taxpayer Advocate tax tip (5-11-2026): same-home rule,
//     10 / 5 individual limits, include all but not part.
//   Rev. Proc. 2024-40 sec. 3.05-3.06: 2025 EIC table amounts, $11,950 investment income limit, $1,700 refundable CTC.
//   Rev. Proc. 2025-32 sec. 2.03, 2.08: 2025 CTC $2,200 and standard deductions $15,750 / $31,500 / $23,625 (OBBBA);
//     sec. 4.05, 4.06, 4.14: 2026 CTC $2,200, refundable $1,700, EIC table amounts, $12,200 limit, standard deductions.
//   2025 Schedule 8812 instructions: $2,200 CTC, $1,700 ACTC per child, 15% of earned income over $2,500, phase-out over
//     $400,000 (MFJ) / $200,000 (others).
//   IRC 32(b)(1): credit and phaseout percentages (7.65 / 34 / 40 / 45; 7.65 / 15.98 / 21.06 / 21.06).
//   2025 Form 1040 instructions: line 1d (include box 12 code II pay there when counting it; spouses can choose differently),
//     EIC Step 5 worksheet line 2, EIC Table rows "$1 / $50" then $50 rows. 2025 Schedule 8812 Earned Income Worksheet line 4.
//   Tax: farm-avg-engine.js (Tax Table under $100,000; 2025 and 2026 rate tables).
(function (root) {
  const F = typeof module === 'object' && module.exports ? require('./farm-avg-engine.js') : root.FarmAvgEngine;
  // Index = number of qualifying children for the EIC (0, 1, 2, 3 or more).
  const EIC = {
    2025: {
      earned: [8490, 12730, 17880, 17880], max: [649, 4328, 7152, 8046],
      start: [10620, 23350, 23350, 23350], end: [19104, 50434, 57310, 61555],
      startMfj: [17730, 30470, 30470, 30470], endMfj: [26214, 57554, 64430, 68675],
      investLimit: 11950,
    },
    2026: {
      earned: [8680, 13020, 18290, 18290], max: [664, 4427, 7316, 8231],
      start: [10860, 23890, 23890, 23890], end: [19540, 51593, 58629, 62974],
      startMfj: [18140, 31160, 31160, 31160], endMfj: [26820, 58863, 65899, 70244],
      investLimit: 12200,
    },
  };
  const PHASE_IN = [0.0765, 0.34, 0.40, 0.45];
  const PHASE_OUT = [0.0765, 0.1598, 0.2106, 0.2106];
  const CTC = { 2025: { perChild: 2200, refundable: 1700 }, 2026: { perChild: 2200, refundable: 1700 } };
  const STANDARD = { 2025: { single: 15750, hoh: 23625, mfj: 31500 }, 2026: { single: 16100, hoh: 24150, mfj: 32200 } };
  const YEARS = [2026, 2025];

  const num = v => { const s = String(v == null ? '' : v).replace(/[,\s$]/g, ''); const x = s === '' ? NaN : Number(s); return Number.isFinite(x) && x >= 0 ? x : NaN; };
  const dollars = x => Math.round(x + 1e-9);

  // The credit by formula at an exact amount (the IRS EIC Table looks it up at the middle of a $50 row).
  function formula(year, kids, mfj, x) {
    const t = EIC[year], k = Math.min(3, kids);
    const start = (mfj ? t.startMfj : t.start)[k];
    return Math.max(0, Math.min(PHASE_IN[k] * x, t.max[k]) - PHASE_OUT[k] * Math.max(0, x - start));
  }
  // EIC Table: rows of $50 ("at least $1 but less than $50", then $50-$100, ...); the credit is figured at the row's middle.
  // At or above the completed phaseout amount there's no credit (Rev. Proc. definitions); the last, shorter table row may
  // differ from this $50-row midpoint by a dollar or so.
  function table(year, kids, mfj, x) {
    if (!(x >= 1)) return 0;
    const t = EIC[year], k = Math.min(3, kids);
    if (x >= (mfj ? t.endMfj : t.end)[k]) return 0;
    const lo = Math.floor(x / 50) * 50;
    return dollars(formula(year, kids, mfj, lo + 25));
  }

  // EIC Worksheet A (no self-employment): line 2 = table(earned); if AGI is under the phaseout start or equals earned income,
  // that's the credit; otherwise the smaller of table(earned) and table(AGI).
  function eic(year, kids, mfj, earned, agi) {
    const t = EIC[year], k = Math.min(3, kids);
    const c1 = table(year, kids, mfj, earned);
    if (c1 === 0) return 0;
    const start = (mfj ? t.startMfj : t.start)[k];
    if (agi < start || agi === earned) return c1;
    return Math.min(c1, table(year, kids, mfj, agi));
  }

  // Schedule 8812 Parts I and II-A (one qualifying child = $2,200; refundable up to $1,700 each, 15% of earned income over
  // $2,500). Part II-B (3+ children, Social Security taxes) isn't figured; it can only raise the ACTC.
  function childCredit(year, status, ctcKids, agi, tax, earned) {
    const c = CTC[year];
    if (!(ctcKids > 0)) return { ctc: 0, nonrefundable: 0, actc: 0 };
    const limit = status === 'mfj' ? 400000 : 200000;
    const over = Math.max(0, agi - limit);
    const reduction = Math.ceil(over / 1000 - 1e-9) * 50;
    const ctc = Math.max(0, ctcKids * c.perChild - reduction);
    const nonrefundable = Math.min(ctc, tax);
    const left = ctc - nonrefundable;
    const fromEarned = dollars(0.15 * Math.max(0, earned - 2500));
    const actc = Math.min(left, ctcKids * c.refundable, fromEarned);
    return { ctc, nonrefundable, actc };
  }

  // o: {year, status ('single'|'hoh'|'mfj'), eicKids (0-3+), ctcKids, waiver (yours), waiverSpouse (mfj), wages (taxable earned
  //     income other than the waiver pay), otherIncome (rest of AGI), investment, age25to64 (needed with no EIC children)}
  // Returns each choice (which spouse counts the waiver pay) with its EIC, ACTC and total, plus the best one.
  function compute(o) {
    const year = o.year, status = o.status, mfj = status === 'mfj';
    const wages = o.wages || 0, waiver = o.waiver || 0, waiverSpouse = mfj ? (o.waiverSpouse || 0) : 0;
    const agi = wages + (o.otherIncome || 0);
    const ti = Math.max(0, agi - STANDARD[year][status]);
    const tax = F.tableTax(year, status, ti);
    const eicKids = Math.min(3, o.eicKids || 0);
    const t = EIC[year];
    let eicBlocked = '';
    if ((o.investment || 0) > t.investLimit) eicBlocked = 'investment';
    else if (eicKids === 0 && !o.age25to64) eicBlocked = 'age';

    const options = [{ you: false, spouse: false }];
    if (waiver > 0) options.push({ you: true, spouse: false });
    if (waiverSpouse > 0) {
      options.push({ you: false, spouse: true });
      if (waiver > 0) options.push({ you: true, spouse: true });
    }
    const choices = options.map(ch => {
      const earned = wages + (ch.you ? waiver : 0) + (ch.spouse ? waiverSpouse : 0);
      const e = eicBlocked ? 0 : eic(year, eicKids, mfj, earned, agi);
      const cc = childCredit(year, status, o.ctcKids || 0, agi, tax, earned);
      return { you: ch.you, spouse: ch.spouse, earned, eic: e, actc: cc.actc, nonrefundable: cc.nonrefundable, ctc: cc.ctc, total: e + cc.actc };
    });
    // Best = largest refundable total; on a tie, the choice that counts less (nothing extra to report).
    let best = choices[0];
    for (const c of choices) if (c.total > best.total) best = c;
    const base = choices[0];
    // The EIC worksheet (Form 1040 instructions, Step 5 line 2) and the Schedule 8812 Earned Income Worksheet (line 4) each ask
    // separately; neither says the answers must match. Shown on the page as a question to check, never as the main answer.
    const eicBest = choices.reduce((a, c) => (c.eic > a.eic ? c : a), base);
    const actcBest = choices.reduce((a, c) => (c.actc > a.actc ? c : a), base);
    const split = { eicChoice: eicBest, actcChoice: actcBest, total: eicBest.eic + actcBest.actc };
    return { year, status, agi, taxable: ti, tax, eicKids, eicBlocked, investLimit: t.investLimit, choices, best, base, gain: best.total - base.total, split };
  }

  const api = { EIC, PHASE_IN, PHASE_OUT, CTC, STANDARD, YEARS, num, formula, table, eic, childCredit, compute };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CaregiverCreditEngine = api;
})(this);
