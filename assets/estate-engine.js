// Estate cash check math, shared by the executor-estate-ledger page and scripts/test-pages.js.
// An organizing aid only: it adds up numbers the user types in. It is not an accounting, valuation or legal opinion.
(function (root) {
  const pos = x => (isFinite(x) && x > 0 ? x : 0);

  // assets: estate assets at date-of-death value; liens: loans against them; debts: claims and bills still owed;
  // expenses: costs still to come (funeral, court fees, upkeep); cash: money already in the estate account.
  function compute({ assets, liens, debts, expenses, cash }) {
    const a = pos(assets), l = pos(liens), d = pos(debts), e = pos(expenses), c = pos(cash);
    const net = a - l;
    const cashNeeded = d + e;
    const gap = c - cashNeeded;               // positive = cash covers it, negative = short
    return {
      net, cashNeeded, gap,
      covered: gap >= 0,
      lienTooBig: l > a,
      coverPct: cashNeeded === 0 ? 1 : Math.min(1, c / cashNeeded),
    };
  }

  const api = { compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EstateCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
