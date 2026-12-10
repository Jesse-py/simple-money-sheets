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

  // Quarterly report (100.10(g)): subjects and text are kept in this browser only (localStorage).
  const KEY = 'nyQuarterlyReport.v1';
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = t => String(t).replace(/[&<>"']/g, c => ENT[c]);
  const multi = t => esc(t).replace(/\n/g, '<br>');
  const blankSubject = name => ({ name, material: '', grade: '', ok: true, why: '' });
  const fresh = grade => N.subjects(grade).map(blankSubject);
  let rep = null;
  let lastResult = null;
  function load() {
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && Array.isArray(v.subjects)) return v; } catch (e) { /* nothing saved */ }
    return null;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(rep)); } catch (e) { /* private mode: no saving */ } }

  function drawSubjects() {
    $('rSubjects').innerHTML = rep.subjects.map((x, i) => `<div class="subj" data-i="${i}">
      <div><label for="sn${i}">Subject</label><input id="sn${i}" data-f="name" type="text" value="${esc(x.name)}"></div>
      <div><label for="sm${i}">Material covered this quarter</label><textarea id="sm${i}" data-f="material">${esc(x.material)}</textarea></div>
      <div><label for="sg${i}">Grade or narrative</label><textarea id="sg${i}" data-f="grade">${esc(x.grade)}</textarea></div>
      <div class="wide row"><label><input type="checkbox" data-f="ok"${x.ok ? ' checked' : ''}> At least 80% of the planned material covered</label>
        <button type="button" class="btn ghost" data-remove style="padding:.15rem .6rem;font-size:.85rem">Remove ${esc(x.name || 'subject')}</button></div>
      <div class="wide${x.ok ? ' hidden' : ''}" data-why><label for="sw${i}">Why less than 80% was covered</label><textarea id="sw${i}" data-f="why">${esc(x.why)}</textarea></div>
    </div>`).join('');
  }

  function drawReport() {
    const r = lastResult;
    const doc = $('qrDoc');
    const k = +$('rq').value;
    const q = N.report(r, k);
    if (!q) { doc.innerHTML = '<p class="small">Fix the grade and report dates above to fill in the hours.</p>'; return; }
    const line = (label, v) => `<div><strong>${label}:</strong> ${v ? esc(v) : '&nbsp;'}</div>`;
    const rows = rep.subjects.filter(x => x.name.trim() || x.material.trim() || x.grade.trim());
    const short = rows.filter(x => !x.ok);
    doc.innerHTML = `<h2>Home instruction quarterly report</h2>
      <p class="small" style="margin:0">New York, 8 NYCRR 100.10(g)</p>
      <div class="meta">${line('Student', rep.student)}${line('Grade', $('grade').value)}
        ${line('School year', `${r.year}-${r.year + 1}`)}${line('School district', rep.district)}
        ${line('Parent or instructor', rep.parent)}${line('Report', `Quarter ${k} of 4, due ${show(q.report)}`)}</div>
      <p style="margin:.25rem 0">Period covered: ${show(q.from)} to ${show(q.to)}</p>
      <p style="margin:.25rem 0"><strong>Hours of instruction this quarter: ${fmt(q.hours)}</strong></p>
      <p style="margin:.25rem 0">Hours this school year through this quarter: ${fmt(q.toDate)} of ${q.target}${q.left === 0 ? ' (the yearly requirement is met)' : ` (${fmt(q.left)} to go by June 30)`}.</p>
      <table><thead><tr><th scope="col" style="width:22%">Subject</th><th scope="col">Material covered</th><th scope="col" style="width:30%">Grade or narrative</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td>${esc(x.name)}</td><td class="${x.material.trim() ? '' : 'blank'}">${multi(x.material)}</td><td>${multi(x.grade)}</td></tr>`).join('')}
      </tbody></table>
      ${short.length
        ? '<p style="margin:.5rem 0 .25rem"><strong>Less than 80 percent of the planned material was covered in:</strong></p>'
          + short.map(x => `<p style="margin:.15rem 0">${esc(x.name)}: ${x.why.trim() ? multi(x.why) : '<br><br>'}</p>`).join('')
        : '<p style="margin:.5rem 0">At least 80 percent of the material planned for this quarter was covered in each subject.</p>'}
      ${k === 4 ? '<p style="margin:.25rem 0">The annual assessment is filed with this report (100.10(h)).</p>' : ''}
      <div class="sign"><span>Parent signature</span><span>Date</span></div>`;
  }

  function initReport(currentQuarter) {
    rep = load() || { student: '', parent: '', district: '', touched: false, subjects: fresh(+$('grade').value) };
    const textFields = { rStudent: 'student', rParent: 'parent', rDistrict: 'district' };
    Object.entries(textFields).forEach(([id, f]) => {
      $(id).value = rep[f] || '';
      $(id).addEventListener('input', () => { rep[f] = $(id).value; save(); drawReport(); });
    });
    if (currentQuarter) $('rq').value = String(currentQuarter);
    drawSubjects();
    $('rq').addEventListener('change', drawReport);
    const box = $('rSubjects');
    const onEdit = e => {
      const f = e.target.dataset.f; const row = e.target.closest('.subj');
      if (!f || !row) return;
      const x = rep.subjects[+row.dataset.i];
      x[f] = f === 'ok' ? e.target.checked : e.target.value;
      if (f === 'ok') row.querySelector('[data-why]').classList.toggle('hidden', x.ok);
      rep.touched = true; save(); drawReport();
    };
    box.addEventListener('input', onEdit);
    box.addEventListener('change', onEdit);
    box.addEventListener('click', e => {
      if (!e.target.closest('[data-remove]')) return;
      rep.subjects.splice(+e.target.closest('.subj').dataset.i, 1);
      rep.touched = true; save(); drawSubjects(); drawReport();
    });
    $('rAdd').addEventListener('click', () => {
      rep.subjects.push(blankSubject(''));
      rep.touched = true; save(); drawSubjects(); drawReport();
      $('sn' + (rep.subjects.length - 1)).focus();
    });
    $('rReset').addEventListener('click', () => {
      rep.subjects = fresh(+$('grade').value); rep.touched = false; save(); drawSubjects(); drawReport();
    });
    $('grade').addEventListener('input', () => {
      // An untouched list follows the grade band; an edited one is the family's own and stays.
      if (!rep.touched) { rep.subjects = fresh(+$('grade').value); save(); drawSubjects(); drawReport(); }
    });
    $('rPrint').addEventListener('click', () => window.print());
    drawReport();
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
    lastResult = r;
    if (rep) drawReport();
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
    initReport(lastResult.current ? lastResult.current.quarter : null);
  });
})();
