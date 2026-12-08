// 1099-K "will I get one?" checker math, shared by the page and scripts/test-k1099.js.
// Federal (IRS news release IR-2025-107, Oct 23 2025): a payment app or marketplace files a 1099-K only if gross payments to you
// EXCEED $20,000 AND the number of transactions EXCEEDS 200 (reinstated by the 2025 law, P.L. 119-21).
// State rules below are only what a state page or statute we read says. Everything else is 'unsettled' or 'federal'.
(function (root) {
  const pos = x => (isFinite(x) && x > 0 ? x : 0);
  const FED = { dollars: 20000, count: 200 };

  // kind: 'lower' = a state page says a lower payee threshold; 'unsettled' = a lower rule may apply but our sources did not settle it.
  const STATES = {
    MA: { name: 'Massachusetts', kind: 'lower', dollars: 600, anyCount: true,
      note: 'The Massachusetts Department of Revenue says the state filing requirement for Form 1099-K is $600 or more in gross payments, regardless of the number of transactions, for payees with a Massachusetts address (mass.gov, page updated Dec. 1, 2026).',
      url: 'https://www.mass.gov/info-details/form-1099-filing-requirements' },
    VT: { name: 'Vermont', kind: 'lower', dollars: 2000, anyCount: true,
      note: 'The Vermont Department of Taxes says a payment processor, gig platform, or marketplace that pays an individual $2,000 or more will issue a 1099-K and provide it to the Department.',
      url: 'https://tax.vermont.gov/business-and-corp/withholding-tax/1099-k' },
    IL: { name: 'Illinois', kind: 'unsettled',
      note: 'Illinois Publication 110 (R-10/26) says a Form 1099-K for a payee with an Illinois address must be filed with the state electronically if the IRS requires it or if the payee has four or more separate transactions totaling more than $1,000. It describes the platform\'s filing duty with Illinois; it does not say whether you get a copy at that level.',
      url: 'https://tax.illinois.gov/research/publications/pubs/filing-and-storage-requirements-for-employers-and-payers.html' },
    VA: { name: 'Virginia', kind: 'unsettled',
      note: 'Virginia law (Va. Code 58.1-356) applies the dollar limit of federal section 6041(a) instead of the 1099-K federal limit for payees with a Virginia address. Virginia Tax\'s 2021 page says $600. The federal limit is $2,000 for payments made in 2026 and $2,100 for 2027 (IRS Instructions for Forms 1099-MISC and 1099-NEC; Rev. Proc. 2026-35). Confirm the amount Virginia applies with Virginia Tax.',
      url: 'https://law.lis.virginia.gov/vacode/title58.1/chapter3/section58.1-356/' },
    MD: { name: 'Maryland', kind: 'unsettled',
      note: 'Maryland Tax-General 10-825 requires platforms to report to the Comptroller and the payee at the federal section 6041(a) limit instead of the 1099-K federal limit. The statute gives no dollar figure. The federal limit is $2,000 for payments made in 2026 and $2,100 for 2027 (IRS Instructions for Forms 1099-MISC and 1099-NEC; Rev. Proc. 2026-35), so confirm the amount Maryland applies with the Comptroller.',
      url: 'https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gtg&section=10-825&enactments=false' },
    DC: { name: 'District of Columbia', kind: 'unsettled',
      note: 'DC\'s 2025 electronic filing instructions say copies of federal Form 1099 must be filed for income of $600 or more paid to a DC resident, and list 1099-K among the forms. They do not set a separate platform threshold, so ask DC\'s Office of Tax and Revenue.',
      url: 'https://otr.cfo.dc.gov/' },
    NJ: { name: 'New Jersey', kind: 'unsettled',
      note: 'New Jersey\'s withholding guidance sets a general $1,000 filing rule for payors of Form 1099 returns. It does not mention 1099-K, so we cannot say whether it changes when a platform sends you one. Ask the Division of Taxation.',
      url: 'https://www.nj.gov/treasury/taxation/' },
    AR: { name: 'Arkansas', kind: 'unsettled',
      note: 'Industry sources list $2,500 for Arkansas, but the Arkansas Department of Finance and Administration pages we read mention no 1099-K rule. Ask the department.',
      url: 'https://www.dfa.arkansas.gov/' },
    MT: { name: 'Montana', kind: 'unsettled',
      note: 'Industry sources list $600 for Montana, but the Montana Department of Revenue pages we read mention no 1099-K rule. Ask the department.',
      url: 'https://revenue.mt.gov/' },
  };

  // gross: payments through the platform in the calendar year; count: number of transactions; state: two-letter code or ''.
  function check({ gross, count, state }) {
    const g = pos(gross), n = pos(count);
    const federal = g > FED.dollars && n > FED.count;
    const s = STATES[state] || null;
    let stateRule = 'federal'; // no lower state threshold known to us
    let stateHit = null;
    if (s && s.kind === 'lower') {
      stateRule = 'lower';
      stateHit = g >= s.dollars;
    } else if (s && s.kind === 'unsettled') {
      stateRule = 'unsettled';
      stateHit = state === 'IL' ? (n >= 4 && g > 1000) : null;
    }
    // 'expect' = a form is expected on the rules we could confirm; 'maybe' = depends on an unsettled rule; 'no' = neither rule is met.
    const expect = federal || (stateRule === 'lower' && stateHit) ? 'yes' : (stateRule === 'unsettled' ? 'maybe' : 'no');
    return { federal, stateRule, stateHit, expect, state: s };
  }

  const api = { FED, STATES, check };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.K1099 = api;
})(typeof window !== 'undefined' ? window : globalThis);
