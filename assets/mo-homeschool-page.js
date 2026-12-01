// Missouri homeschool hours calculator page. Math lives in mo-homeschool-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const M = window.MoHomeschool;
  const num = id => { const v = parseFloat($(id).value); return isFinite(v) ? v : 0; };
  const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

  function today() {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  }
  function parseDate(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }

  function bar(label, pct, have, of) {
    return `<div class="bar"><span>${label}</span><span class="track"><span class="fill" style="display:block;width:${(pct * 100).toFixed(1)}%"></span></span><span>${fmt(have)} of ${of}</span></div>`;
  }

  function render() {
    const on = parseDate($('on').value) || parseDate(today());
    const r = M.compute({ total: num('total'), core: num('core'), home: num('home'), on });
    $('year').textContent = `School year ${r.year}-${r.year + 1} (July 1, ${r.year} to June 30, ${r.year + 1}). ${r.daysLeft} days left.`;
    const warn = $('warning');
    warn.classList.toggle('hidden', !r.inconsistent);
    warn.textContent = r.inconsistent
      ? 'Check the numbers: core hours are part of the total, and core hours at home are part of the core hours, so each can be no bigger than the one before it.'
      : '';
    const t = M.TARGETS;
    const perWeek = r.perWeek === null ? 'Year over' : r.need === 0 ? '0' : fmt(Math.ceil(r.perWeek * 10) / 10) + ' hrs';
    $('stats').innerHTML = [
      ['Hours still needed', r.need === 0 ? '0' : fmt(r.need), r.need > 0],
      ['Hours per week to finish by June 30', perWeek, false],
      ['Even pace by today', fmt(r.pace) + ' hrs', false],
      ['Status', r.status, false],
    ].map(([k, v, win]) => `<div class="stat${win ? ' win' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    $('bars').innerHTML = bar('Total', r.totalPct, r.total, t.total) + bar('Core', r.corePct, r.core, t.core) + bar('Core at home', r.homePct, r.home, t.home);
    const short = [];
    if (r.total < t.total) short.push(`${fmt(t.total - r.total)} total`);
    if (r.core < t.core) short.push(`${fmt(t.core - r.core)} core`);
    if (r.home < t.home) short.push(`${fmt(t.home - r.home)} core at home`);
    $('advice').textContent = r.need === 0
      ? 'All three numbers are met for this school year.'
      : `Still short: ${short.join(', ')}. A core hour done at home counts toward all three, so the fewest extra hours that finish everything is ${fmt(r.need)}.`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('on').value = today();
    ['on', 'total', 'core', 'home'].forEach(id => $(id).addEventListener('input', render));
    render();
  });
})();
