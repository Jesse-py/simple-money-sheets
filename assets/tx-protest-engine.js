// Texas property tax protest quick check, shared by the calculator page and scripts/test-pages.js.
// Same core math as the Texas Property Tax Protest Worksheet (products/tx-protest-worksheet/build.py), without the
// per-comp adjustments: median price per sq ft of the comps times your living area = indicated value.
// Deadline: Texas Tax Code 41.44(a)(1): the later of May 15 or the 30th day after the notice was delivered.
// Homestead cap: Tax Code 23.23 (the taxed appraised value is the lower of market value and the capped value).
(function (root) {
  const DAY = 86400000;
  const utc = (y, m, d) => Date.UTC(y, m - 1, d);
  const pos = x => (isFinite(x) && x > 0 ? x : 0);
  const round = x => Math.floor(x + 0.5);

  function median(a) {
    const s = a.slice().sort((x, y) => x - y), n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }

  // comps: [{price, sqft}] (rows with a zero or blank price or size are ignored); notice and on: {y, m, d} or null.
  function compute({ market, cap, exempt, rate, sqft, comps, year, notice, on, minGap = 0.05, minSave = 100 }) {
    market = pos(market); cap = pos(cap); exempt = pos(exempt); rate = pos(rate); sqft = pos(sqft);
    const psf = comps.filter(c => pos(c.price) > 0 && pos(c.sqft) > 0).map(c => c.price / c.sqft);
    const out = { n: psf.length };
    const dl = Math.max(utc(year, 5, 15), notice ? utc(notice.y, notice.m, notice.d) + 30 * DAY : 0);
    out.deadline = new Date(dl);
    out.daysLeft = Math.round((dl - utc(on.y, on.m, on.d)) / DAY);
    if (!psf.length || !sqft || !market) { out.verdict = psf.length < 3 ? 'need-comps' : 'need-inputs'; return out; }
    out.median = median(psf); out.low = Math.min(...psf); out.high = Math.max(...psf);
    out.indicated = round(out.median * sqft);
    out.lowValue = round(out.low * sqft); out.highValue = round(out.high * sqft);
    out.gap = market - out.indicated; out.gapPct = out.gap / market;
    out.position = market > out.highValue ? 'above' : market < out.lowValue ? 'below' : 'inside';
    out.taxedNow = cap ? Math.min(market, cap) : market;
    out.taxedNew = Math.min(out.taxedNow, cap ? Math.min(out.indicated, cap) : out.indicated);
    out.savings = rate ? Math.round((Math.max(0, out.taxedNow - exempt) - Math.max(0, out.taxedNew - exempt)) * rate) / 100 : null;
    out.verdict = psf.length < 3 ? 'need-comps' : out.gap <= 0 ? 'no' : out.gapPct < minGap ? 'small-gap'
      : out.savings === null ? 'need-rate' : out.savings < minSave ? 'small-savings' : 'worth';
    return out;
  }

  const api = { compute, median };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TxProtest = api;
})(typeof window !== 'undefined' ? window : globalThis);
