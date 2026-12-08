// New York homeschool hours calculator page. Math lives in ny-homeschool-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const N = window.NyHomeschool;
  const num = id => { const v = parseFloat($(id).value); return isFinite(v) ? v : 0; };
  const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
  const pad = n => String(n).padStart(2, '0');
  const iso = p => `${p.y}-${pad(p.m)}-${pad(p.d)}`;
  const show = ms => new Date(ms).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const perWeekText = w => (w === null ? '-' : w === 0 ? '0' : fmt(Math.ceil(w * 10) / 10) + ' hrs');

  function today() {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }
  function parseDate(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }
  const ERR = {
    grade: 'Pick a grade from 1 to 12.',
    dates: 'Enter all four quarterly report dates.',
    'dates-outside': 'Each report date must fall in the school year shown above (July 1 to June 30).',
    'dates-order': 'The report dates must be in order, each later than the one before.',
  };

  function setNycDates(year) {
    N.nycDates(year).forEach((p, i) => { $('d' + (i + 1)).value = iso(p); });
  }

  function render() {
    const on = parseDate($('on').value) || today();
    const r = N.compute({
      grade: +$('grade').value,
      quarters: [1, 2, 3, 4].map(i => num('q' + i)),
      dates: [1, 2, 3, 4].map(i => parseDate($('d' + i).value)),
      on,
    });
    $('year').textContent = `School year ${r.year}-${r.year + 1} (July 1, ${r.year} to June 30, ${r.year + 1}).`;
    const warn = $('warning');
    warn.classList.toggle('hidden', r.errors.length === 0);
    warn.textContent = r.errors.map(e => ERR[e]).join(' ');
    if (r.errors.length) { $('stats').innerHTML = ''; $('quarters').innerHTML = ''; $('advice').textContent = ''; return; }

    const c = r.current;
    $('stats').innerHTML = [
      ['Hours this school year', `${fmt(r.total)} of ${r.target}`, false],
      ['Hours still needed', r.need === 0 ? '0' : fmt(r.need), r.need > 0],
      ['Hours per week to finish by June 30', r.perWeek === null ? 'Year over' : perWeekText(r.perWeek), false],
      ['Status', r.status, false],
    ].map(([k, v, win]) => `<div class="stat${win ? ' win' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');

    $('quarters').innerHTML = '<table><thead><tr><th scope="col">Quarter</th><th scope="col">Dates</th><th scope="col">Report due</th><th scope="col">Hours</th><th scope="col">Even share</th></tr></thead><tbody>'
      + r.periods.map((p, i) => `<tr${c && c.quarter === i + 1 ? ' class="now"' : ''}><td>${i + 1}${c && c.quarter === i + 1 ? ' (now)' : ''}</td><td>${show(p.from)} to ${show(p.to)}</td><td>${show(p.report)}</td><td>${fmt(r.hours[i])}</td><td>${fmt(r.share)}</td></tr>`).join('')
      + `</tbody><tfoot><tr><td colspan="3">Year</td><td>${fmt(r.total)}</td><td>${r.target}</td></tr></tfoot></table>`;

    let advice;
    if (r.need === 0) advice = `The ${r.target}-hour total for grade ${$('grade').value} is met for this school year. Keep logging; each quarterly report still needs that quarter's hours.`;
    else if (!c) advice = `The school year ended June 30 with ${fmt(r.need)} hours short of ${r.target}.`;
    else if (c.daysToReport === 0) advice = `The 4th report date has passed. Hours through June 30 still count toward the year: ${fmt(r.need)} to go.`;
    else advice = `Quarter ${c.quarter}: ${fmt(c.hours)} hours so far against an even share of ${fmt(r.share)}. `
      + (c.left === 0 ? 'This quarter has its even share. ' : `${fmt(c.left)} more by the ${show(c.report)} report is about ${perWeekText(c.perWeek)} a week. `)
      + (c.cumGap > 0 ? `For the year to be on an even track by that report, ${fmt(c.cumGap)} more hours in total.` : 'Year to date, you are at or ahead of an even split.');
    $('advice').textContent = advice;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const t = today();
    $('on').value = iso(t);
    setNycDates(N.schoolYear(t.y, t.m));
    $('nyc').addEventListener('click', () => {
      const on = parseDate($('on').value) || today();
      setNycDates(N.schoolYear(on.y, on.m));
      render();
    });
    ['on', 'grade', 'q1', 'q2', 'q3', 'q4', 'd1', 'd2', 'd3', 'd4'].forEach(id => $(id).addEventListener('input', render));
    render();
  });
})();
