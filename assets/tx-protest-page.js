// Texas property tax protest quick check page. Math lives in tx-protest-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const T = window.TxProtest;
  const num = id => { const v = parseFloat($(id).value); return isFinite(v) ? v : 0; };
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const usd2 = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function parseDate(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }
  function today() {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }

  function render() {
    const on = parseDate($('on').value) || today();
    const year = num('year') || on.y;
    const comps = [1, 2, 3, 4, 5, 6].map(i => ({ price: num('p' + i), sqft: num('s' + i) }));
    const r = T.compute({ market: num('market'), cap: num('cap'), exempt: num('exempt'), rate: num('rate'), sqft: num('sqft'),
      comps, year, notice: parseDate($('notice').value), on });
    const dl = r.deadline;
    const dlText = `${MONTHS[dl.getUTCMonth()]} ${dl.getUTCDate()}, ${dl.getUTCFullYear()}`;
    $('deadline').textContent = r.daysLeft < 0
      ? `Deadline ${dlText}: passed ${-r.daysLeft} days ago. A late protest needs good cause and must be filed before the review board approves the records (Tax Code 41.44(b)). Check your notice.`
      : r.daysLeft === 0 ? `Deadline ${dlText}: today.` : `Deadline ${dlText}: ${r.daysLeft} days left. Your notice prints your deadline; go by it if it differs.`;
    const msgs = {
      'need-comps': `Enter at least 3 comparable sales (you have ${r.n}).`,
      'need-inputs': 'Enter the value on your notice and your living area.',
      no: 'Your notice value is at or below what these comps indicate. A protest on value is unlikely to help.',
      'small-gap': 'The gap is under 5%. Probably not worth a protest on value alone.',
      'need-rate': 'Enter your tax rate to see the savings.',
      'small-savings': 'The yearly savings are under $100: your call.',
      worth: 'Worth a closer look: the notice is above what your comps indicate by enough to matter.',
    };
    const stats = [];
    if (r.indicated !== undefined) {
      stats.push(['Median price per sq ft', usd2(r.median), false], ['Indicated value', usd(r.indicated), false],
        ['Range of comps', `${usd(r.lowValue)} to ${usd(r.highValue)}`, false],
        ['Gap: notice minus indicated', `${usd(r.gap)} (${(r.gapPct * 100).toFixed(1)}%)`, r.gap > 0]);
      if (r.savings !== null) stats.push(['Estimated tax savings per year', usd2(r.savings), r.savings > 0]);
    }
    $('stats').innerHTML = stats.map(([k, v, win]) => `<div class="stat${win ? ' win' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    $('verdict').textContent = msgs[r.verdict];
  }

  document.addEventListener('DOMContentLoaded', () => {
    const t = today();
    $('on').value = `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
    $('year').value = t.y;
    document.querySelectorAll('input').forEach(el => el.addEventListener('input', render));
    render();
  });
})();
