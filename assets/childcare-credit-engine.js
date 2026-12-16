// Employer-provided child care credit (26 U.S.C. 45F, Form 8882), as changed by Pub. L. 119-21 sec. 70401 for amounts paid or incurred after 2025.
// Shared by the employer-childcare-tax-credit-calculator page and scripts/test-childcare-credit.js.
// Sources:
//   26 U.S.C. 45F (LII, read 2026-12-14): (a) 40% (50% for an eligible small business) of qualified child care expenditures + 10% of qualified
//     resource and referral expenditures; (b)(1) at most $500,000 ($600,000 small business); (b)(2) indexed for years beginning after 2026;
//     (c)(1)(A)(i)-(iii) facility capital costs, operating costs, contracts with a qualified facility or (new) an intermediate entity;
//     (c)(1)(B) fair market value cap; (c)(2) qualified facility (licensed, principal use, open to employees, 30% rule, no HCE preference);
//     (c)(4) eligible small business = 448(c) gross receipts test over 5 taxable years; (d) recapture of the capital-cost credit (100/85/70/55/40/25/10/0);
//     (f)(1) basis reduced by the credit for capital costs; (f)(2) no deduction or other credit for the credit amount.
//   Rev. Proc. 2025-32 sec. 4.30 ($32,000,000 for 2026) and Rev. Proc. 2026-35 secs. 3.09 ($515,943.67 / $619,132.40 for 2027) and 3.32 ($33,000,000).
//   Form 8882 and instructions (Rev. December 2026 drafts): items A-B, lines 1-8; line 8 -> Form 3800, Part III, line 1k.
//   IRS "Employer-provided child care credit: tax year 2025 and earlier": 25% / 10%, $150,000; intermediate-entity contracts count only after 2025.
(function (root) {
  const YEARS = {
    2025: { rate: 25, small: 25, limit: 150000, smallLimit: 150000, receipts: null, intermediate: false },
    2026: { rate: 40, small: 50, limit: 500000, smallLimit: 600000, receipts: 32000000, intermediate: true },
    2027: { rate: 40, small: 50, limit: 515943.67, smallLimit: 619132.40, receipts: 33000000, intermediate: true },
  };
  const RR_RATE = 10;
  // 45F(d)(2)(A): recapture percentage by year (year 1 = the tax year the facility is placed in service).
  const RECAPTURE = [100, 100, 100, 85, 70, 55, 40, 25, 10, 10];
  const cents = x => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;

  // "1,234.50" or "$1,234.50" or "75%" -> number; '' -> 0; anything else -> NaN.
  function num(s) {
    if (typeof s === 'number') return s;
    const t = String(s == null ? '' : s).replace(/[$,%\s]/g, '');
    if (t === '') return 0;
    return /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
  }

  function rules(year) {
    const r = YEARS[year];
    if (!r) throw new Error('no rules for ' + year);
    return r;
  }

  // Eligible small business (45F(c)(4)): average gross receipts over the 5 tax years before this one (fewer if the business is younger)
  // at most the 448(c) amount. receipts = array of annual gross receipts, most recent first (blank years left out).
  function smallBusiness(receipts, year) {
    const r = rules(year);
    const list = (receipts || []).map(Number).filter(v => Number.isFinite(v));
    for (const v of list) if (v < 0) throw new Error('gross receipts must be 0 or more');
    if (r.receipts == null) return { applies: false, ok: false, average: null, threshold: null, years: list.length };
    const used = list.slice(0, 5);
    const average = used.length ? cents(used.reduce((a, b) => a + b, 0) / used.length) : 0;
    return { applies: true, ok: used.length > 0 && average <= r.receipts, average, threshold: r.receipts, years: used.length };
  }

  // Facility checks (45F(c)(2)). f = { licensed, openToEmployees, noHcePreference, principalBusiness, employeeEnrolleePct, principalUse }.
  function facility(f) {
    const problems = [];
    if (!f.licensed) problems.push('licensed');
    if (f.principalUse === false) problems.push('principalUse');
    if (!f.openToEmployees) problems.push('open');
    if (!f.noHcePreference) problems.push('hce');
    if (f.principalBusiness && !((+f.employeeEnrolleePct || 0) >= 30)) problems.push('thirty');
    return { ok: problems.length === 0, problems };
  }

  // Form 8882 for one tax year.
  // x = { capital, operating, contract, intermediate, rr, passThrough } (dollars paid or incurred this year, already limited to fair market value);
  // small = true if an eligible small business (ignored before 2026).
  function form(x, year, small) {
    const r = rules(year);
    const v = {};
    for (const k of ['capital', 'operating', 'contract', 'intermediate', 'rr', 'passThrough']) {
      v[k] = +x[k] || 0;
      if (!(v[k] >= 0) || !Number.isFinite(v[k])) throw new Error('amounts must be 0 or more');
    }
    const isSmall = !!small && r.receipts != null;
    const intermediateCounted = r.intermediate ? v.intermediate : 0;
    const l1 = cents(v.capital + v.operating + v.contract + intermediateCounted);
    const l2 = isSmall ? r.small : r.rate;
    const l3 = cents(l1 * l2 / 100);
    const l4 = cents(v.rr);
    const l5 = cents(l4 * RR_RATE / 100);
    const l6 = cents(v.passThrough);
    const l7 = cents(l3 + l5 + l6);
    const limit = isSmall ? r.smallLimit : r.limit;
    const l8 = Math.min(l7, limit);
    // Credit that would be lost if the capital costs had been zero (45F(d)(1)(B)); also the basis reduction (45F(f)(1)).
    const withoutCapital = Math.min(cents(l7 - cents(v.capital * l2 / 100)), limit);
    const capitalCredit = cents(l8 - withoutCapital);
    return {
      year, small: isSmall, rate: l2, limit, l1, l2, l3, l4, l5, l6, l7, l8, capped: l7 > limit,
      intermediateIgnored: !r.intermediate && v.intermediate > 0 ? v.intermediate : 0,
      capitalCredit, otherCredit: cents(l8 - l6 - capitalCredit > 0 ? l8 - l6 - capitalCredit : 0),
      recapture: RECAPTURE.map((p, i) => ({ year: i + 1, pct: p, amount: cents(capitalCredit * p / 100) })),
    };
  }

  const api = { YEARS, RR_RATE, RECAPTURE, num, rules, smallBusiness, facility, form };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChildcareCreditEngine = api;
})(typeof window !== 'undefined' ? window : this);
