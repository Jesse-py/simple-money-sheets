// Schedule J (Form 1040) farm and fishing income averaging: the Schedule J tax for an amount of elected farm income, the
// regular tax without it, and the elected amount that gives the lowest tax.
// Sources:
//   IRC 1301; Treas. Reg. 1.1301-1(a)(2): election-year tax = section 1 tax on taxable income reduced by elected farm income,
//     plus the increase in each base year's section 1 tax from adding one-third of it. (e)(2)(i)(D): elected farm income
//     can't exceed taxable income; its net capital gain part can't exceed total net capital gain; any mix of ordinary
//     income and net capital gain may be averaged.
//   2025 Schedule J and its instructions (irs.gov/instructions/i1040sj): lines 1-23; line 7 floors at 0, lines 11 and 15
//     may be negative; 2022-2024 Tax Rate Schedules and Qualified Dividends and Capital Gain Tax Worksheet amounts;
//     1/3 of line 2b allocated to each base year.
//   2025 Form 1040 instructions: Tax Table ($5/$10/$25 rows under $3,000, $50 rows to $100,000), 2025 Tax Computation
//     Worksheet, 2025 QDCG worksheet (0% and 15% breakpoints).
//   Rev. Proc. 2025-32 sec. 4.01 and 4.03: 2026 tax rate tables and maximum zero / 15% rate amounts.
(function (root) {
  // Bracket floors: [start, rate]. qss uses mfj.
  const B = (a, r = [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]) => [0].concat(a).map((x, i) => [x, r[i]]);
  const YEARS = {
    2022: {
      brackets: {
        single: B([10275, 41775, 89075, 170050, 215950, 539900]),
        mfj: B([20550, 83550, 178150, 340100, 431900, 647850]),
        mfs: B([10275, 41775, 89075, 170050, 215950, 323925]),
        hoh: B([14650, 55900, 89050, 170050, 215950, 539900]),
      },
      cg0: { single: 41675, mfj: 83350, mfs: 41675, hoh: 55800 },
      cg15: { single: 459750, mfj: 517200, mfs: 258600, hoh: 488500 },
    },
    2023: {
      brackets: {
        single: B([11000, 44725, 95375, 182100, 231250, 578125]),
        mfj: B([22000, 89450, 190750, 364200, 462500, 693750]),
        mfs: B([11000, 44725, 95375, 182100, 231250, 346875]),
        hoh: B([15700, 59850, 95350, 182100, 231250, 578100]),
      },
      cg0: { single: 44625, mfj: 89250, mfs: 44625, hoh: 59750 },
      cg15: { single: 492300, mfj: 553850, mfs: 276900, hoh: 523050 },
    },
    2024: {
      brackets: {
        single: B([11600, 47150, 100525, 191950, 243725, 609350]),
        mfj: B([23200, 94300, 201050, 383900, 487450, 731200]),
        mfs: B([11600, 47150, 100525, 191950, 243725, 365600]),
        hoh: B([16550, 63100, 100500, 191950, 243700, 609350]),
      },
      cg0: { single: 47025, mfj: 94050, mfs: 47025, hoh: 63000 },
      cg15: { single: 518900, mfj: 583750, mfs: 291850, hoh: 551350 },
    },
    2025: {
      brackets: {
        single: B([11925, 48475, 103350, 197300, 250525, 626350]),
        mfj: B([23850, 96950, 206700, 394600, 501050, 751600]),
        mfs: B([11925, 48475, 103350, 197300, 250525, 375800]),
        hoh: B([17000, 64850, 103350, 197300, 250500, 626350]),
      },
      cg0: { single: 48350, mfj: 96700, mfs: 48350, hoh: 64750 },
      cg15: { single: 533400, mfj: 600050, mfs: 300000, hoh: 566700 },
    },
    2026: {
      brackets: {
        single: B([12400, 50400, 105700, 201775, 256225, 640600]),
        mfj: B([24800, 100800, 211400, 403550, 512450, 768700]),
        mfs: B([12400, 50400, 105700, 201775, 256225, 384350]),
        hoh: B([17700, 67450, 105700, 201750, 256200, 640600]),
      },
      cg0: { single: 49450, mfj: 98900, mfs: 49450, hoh: 66200 },
      cg15: { single: 545500, mfj: 613700, mfs: 306850, hoh: 579600 },
    },
  };
  const ELECTION_YEARS = [2026, 2025];
  const st = s => (s === 'qss' ? 'mfj' : s);

  // Tax from the Tax Rate Schedules (exact, cents).
  function rateTax(year, status, ti) {
    if (!(ti > 0)) return 0;
    const b = YEARS[year].brackets[st(status)];
    let tax = 0;
    for (let i = 0; i < b.length; i++) {
      const lo = b[i][0], hi = i + 1 < b.length ? b[i + 1][0] : Infinity;
      if (ti <= lo) break;
      tax += (Math.min(ti, hi) - lo) * b[i][1];
    }
    return Math.round(tax * 100) / 100;
  }
  // Tax Table: under $100,000 the tax is figured at the middle of the row and rounded to whole dollars.
  function tableTax(year, status, ti) {
    if (!(ti > 0)) return 0;
    if (ti >= 100000) return rateTax(year, status, ti);
    let lo, w;
    if (ti < 5) return 0;
    if (ti < 15) { lo = 5; w = 10; } else if (ti < 25) { lo = 15; w = 10; } else if (ti < 3000) { w = 25; lo = Math.floor(ti / w) * w; } else { w = 50; lo = Math.floor(ti / w) * w; }
    return Math.round(rateTax(year, status, lo + w / 2) + 1e-6);
  }
  // Qualified Dividends and Capital Gain Tax Worksheet (2025 line numbers). pref = qualified dividends + net capital gain.
  function qdcgTax(year, status, ti, pref, table) {
    const tax = table ? tableTax : rateTax;
    if (!(ti > 0)) return 0;
    pref = Math.max(0, pref || 0);
    if (pref === 0) return tax(year, status, ti);
    const s = st(status), y = YEARS[year];
    const l1 = ti, l4 = pref, l5 = Math.max(0, l1 - l4);
    const l7 = Math.min(l1, y.cg0[s]), l8 = Math.min(l5, l7), l9 = l7 - l8;
    const l10 = Math.min(l1, l4), l12 = l10 - l9;
    const l14 = Math.min(l1, y.cg15[s]), l16 = Math.max(0, l14 - (l5 + l9)), l17 = Math.min(l12, l16);
    const l20 = l10 - (l9 + l17);
    const l23 = 0.15 * l17 + 0.20 * l20 + tax(year, status, l5);
    return Math.round(Math.min(l23, tax(year, status, l1)) * 100) / 100;
  }

  // inp: { year, status, ti, pref, efi, efiCg, base: [{ status, ti, pref, tax }] x3 (oldest first; tax blank = estimate) }
  // exact: use the rate schedules instead of the Tax Table for line 4 and the regular tax (the optimizer does, so Tax Table
  // rounding of a few dollars doesn't pull the answer off a bracket edge).
  function compute(inp, exact) {
    const table = !exact;
    const year = inp.year, ys = [year - 3, year - 2, year - 1];
    const efi = Math.max(0, inp.efi || 0), efiCg = Math.max(0, Math.min(inp.efiCg || 0, efi));
    const third = efi / 3, cgThird = efiCg / 3;
    const L = {};
    L[1] = inp.ti; L['2a'] = efi; L['2b'] = efiCg;
    L[3] = inp.ti - efi;
    L[4] = qdcgTax(year, inp.status, L[3], (inp.pref || 0) - efiCg, table);
    const base = inp.base.map((b, i) => {
      const estimated = typeof b.tax !== 'number' || !isFinite(b.tax) || b.tax < 0;
      const tax = estimated ? qdcgTax(ys[i], b.status, b.ti, b.pref, true) : b.tax;
      return { year: ys[i], status: b.status, ti: b.ti, pref: b.pref || 0, tax, estimated };
    });
    L[5] = base[0].ti; L[6] = third; L[7] = Math.max(0, L[5] + third);
    L[8] = L[7] > 0 ? qdcgTax(ys[0], base[0].status, L[7], base[0].pref + cgThird, false) : 0;
    L[9] = base[1].ti; L[10] = third; L[11] = L[9] + third;
    L[12] = qdcgTax(ys[1], base[1].status, L[11], base[1].pref + cgThird, false);
    L[13] = base[2].ti; L[14] = third; L[15] = L[13] + third;
    L[16] = qdcgTax(ys[2], base[2].status, L[15], base[2].pref + cgThird, false);
    L[17] = L[4] + L[8] + L[12] + L[16]; L[18] = L[17];
    L[19] = base[0].tax; L[20] = base[1].tax; L[21] = base[2].tax;
    L[22] = L[19] + L[20] + L[21];
    L[23] = L[18] - L[22];
    const regular = qdcgTax(year, inp.status, inp.ti, inp.pref, table);
    const r2 = n => Math.round(n * 100) / 100;
    Object.keys(L).forEach(k => { L[k] = r2(L[k]); });
    return { year, years: ys, lines: L, base, regular, scheduleJ: L[23], saving: r2(regular - L[23]) };
  }

  // Lowest Schedule J tax over ordinary elected income o in [0, maxOrd] and capital gain part c in [0, maxCg],
  // with o + c <= taxable income. Checks every bracket and capital gain breakpoint, a grid, then a local search, on the
  // rate schedules; ties (within 50 cents, from rounding thirds) go to the smaller amount. The result is then figured the way the return is (Tax Table under $100,000).
  function best(inp, maxOrd, maxCg) {
    const ti = Math.max(0, inp.ti);
    maxCg = Math.max(0, Math.min(maxCg || 0, inp.pref || 0, ti));
    maxOrd = Math.max(0, Math.min(maxOrd || 0, ti));
    const cost = (o, c) => {
      if (o < 0 || c < 0 || o > maxOrd || c > maxCg || o + c > ti + 1e-9) return Infinity;
      return compute(Object.assign({}, inp, { efi: o + c, efiCg: c }), true).scheduleJ;
    };
    // Thresholds where the slope can change, as amounts of elected income.
    const pts = new Set([0]);
    const thresholds = (y, s) => {
      const Y = YEARS[y], k = st(s);
      return Y.brackets[k].map(b => b[0]).concat([Y.cg0[k], Y.cg15[k], 100000]);
    };
    thresholds(inp.year, inp.status).forEach(T => [0, inp.pref || 0].forEach(p => pts.add(ti - T - p)));
    const ys = [inp.year - 3, inp.year - 2, inp.year - 1];
    inp.base.forEach((b, i) => thresholds(ys[i], b.status).forEach(T => [0, b.pref || 0].forEach(p => pts.add(3 * (T + p - b.ti)))));
    const cand = v => [...pts].concat(Array.from({ length: 41 }, (_, i) => (v * i) / 40)).map(x => Math.round(x)).filter(x => x >= 0 && x <= v);
    const os = [...new Set(cand(maxOrd).concat([maxOrd]))], cs = maxCg > 0 ? [...new Set(cand(maxCg).concat([maxCg]))] : [0];
    let bo = 0, bc = 0, bv = cost(0, 0);
    const consider = (o, c) => {
      const v = cost(o, c);
      if (v < bv - 0.5 || (v <= bv + 0.5 && o + c < bo + bc)) { bv = Math.min(bv, v); bo = o; bc = c; }
    };
    os.forEach(o => cs.forEach(c => consider(o, c)));
    if (maxCg > 0) os.forEach(o => consider(o, Math.max(0, Math.min(maxCg, ti - o))));
    // Local search in whole dollars.
    for (let step = 1024; step >= 1; step /= 2) {
      let moved = true;
      while (moved) {
        moved = false;
        for (const [dO, dC] of [[step, 0], [-step, 0], [0, step], [0, -step], [step, -step], [-step, step]]) {
          const v = cost(bo + dO, bc + dC);
          if (v < bv - 0.5) { bv = v; bo += dO; bc += dC; moved = true; }
        }
      }
    }
    return { efi: bo + bc, efiCg: bc, result: compute(Object.assign({}, inp, { efi: bo + bc, efiCg: bc })) };
  }

  const api = { YEARS, ELECTION_YEARS, rateTax, tableTax, qdcgTax, compute, best };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FarmAvgEngine = api;
})(typeof window !== 'undefined' ? window : this);
