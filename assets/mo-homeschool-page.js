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

  // Record of subjects, activities and hours (RSMo 167.012.2(1)(a)a + (2)). Kept in this browser only (localStorage).
  const KEY = 'moHoursRecord.v1';
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = t => String(t).replace(/[&<>"']/g, c => ENT[c]);
  const multi = t => esc(t).replace(/\n/g, '<br>');
  const show = p => new Date(Date.UTC(p.y, p.m - 1, p.d)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const DEFAULTS = [['Reading', true], ['Language arts', true], ['Mathematics', true], ['Social studies', true], ['Science', true],
    ['Art', false], ['Music', false], ['Physical education', false]];
  const blankRow = (name, core) => ({ name, core, home: '', away: '', act: '' });
  const fresh = () => DEFAULTS.map(([n, c]) => blankRow(n, c));
  const hrs = v => (String(v).trim() === '' ? '' : fmt(Math.max(0, +v || 0)));
  let rec = null;
  function load() {
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && Array.isArray(v.subjects)) return v; } catch (e) { /* nothing saved */ }
    return null;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* private mode: no saving */ } }

  function drawRows() {
    $('rSubjects').innerHTML = rec.subjects.map((x, i) => `<div class="subj" data-i="${i}">
      <div><label for="sn${i}">Subject</label><input id="sn${i}" data-f="name" type="text" value="${esc(x.name)}"></div>
      <div><label for="sc${i}">Counts as</label><select id="sc${i}" data-f="core"><option value="1"${x.core ? ' selected' : ''}>Core</option><option value="0"${x.core ? '' : ' selected'}>Other</option></select></div>
      <div><label for="sh${i}">Hours at home</label><input id="sh${i}" data-f="home" type="number" min="0" step="0.25" inputmode="decimal" value="${esc(x.home)}"></div>
      <div><label for="sa${i}">Hours away</label><input id="sa${i}" data-f="away" type="number" min="0" step="0.25" inputmode="decimal" value="${esc(x.away)}"></div>
      <div class="wide"><label for="st${i}">Activities and materials</label><textarea id="st${i}" data-f="act">${esc(x.act)}</textarea></div>
      <div class="wide"><button type="button" class="btn ghost" data-remove style="padding:.15rem .6rem;font-size:.85rem">Remove ${esc(x.name || 'subject')}</button></div>
    </div>`).join('');
  }

  function drawRecord() {
    const from = parseDate($('rFrom').value), to = parseDate($('rTo').value) || parseDate(today());
    const year = M.schoolYear(to.y, to.m);
    const warn = [];
    if (from && Date.UTC(from.y, from.m - 1, from.d) > Date.UTC(to.y, to.m - 1, to.d)) warn.push('"Period from" is after "Period to".');
    else if (from && M.schoolYear(from.y, from.m) !== year) warn.push('The period crosses June 30. Missouri counts the hours per school year (July 1 to June 30), so make one record for each year.');
    $('rWarn').textContent = warn.join(' ');
    $('rWarn').classList.toggle('hidden', warn.length === 0);

    const s = M.summarize(rec.subjects);
    const t = M.TARGETS;
    const short = [];
    if (s.total < t.total) short.push(`${fmt(t.total - s.total)} total`);
    if (s.core < t.core) short.push(`${fmt(t.core - s.core)} core`);
    if (s.home < t.home) short.push(`${fmt(t.home - s.home)} core at home`);
    const against = `${fmt(s.total)} of 1,000 total, ${fmt(s.core)} of 600 core, ${fmt(s.home)} of 400 core at home.`;
    $('rTotals').textContent = `This record adds up to ${against}`;

    const rows = rec.subjects.filter(x => x.name.trim() || hrs(x.home) || hrs(x.away) || x.act.trim());
    const line = (label, v) => `<div><strong>${label}:</strong> ${v ? esc(v) : '&nbsp;'}</div>`;
    const rowTotal = x => (hrs(x.home) === '' && hrs(x.away) === '' ? '' : fmt(M.summarize([x]).total));
    // No hours typed yet: print blanks to fill in by hand, not zeros.
    const typed = rows.some(x => rowTotal(x) !== '');
    const sum = v => (typed ? fmt(v) : '');
    const gap = '<span class="gap"></span>';
    $('recDoc').innerHTML = `<h2>Home school record of subjects, activities and hours</h2>
      <p class="small" style="margin:0">Missouri, RSMo 167.012.2</p>
      <div class="meta">${line('Student', rec.student)}${line('Parent or instructor', rec.parent)}
        ${line('School year', `${year}-${year + 1} (July 1 to June 30)`)}${line('Period covered', from ? `${show(from)} to ${show(to)}` : `through ${show(to)}`)}</div>
      <table><thead><tr><th scope="col" style="width:18%">Subject</th><th scope="col" style="width:9%">Core or other</th><th scope="col" style="width:9%">Hours at home</th><th scope="col" style="width:9%">Hours away</th><th scope="col" style="width:8%">Total</th><th scope="col">Activities and materials</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td>${esc(x.name)}</td><td>${x.core ? 'Core' : 'Other'}</td><td>${hrs(x.home)}</td><td>${hrs(x.away)}</td><td>${rowTotal(x)}</td><td class="${x.act.trim() ? '' : 'blank'}">${multi(x.act)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2">All subjects</td><td>${sum(s.atHome)}</td><td>${sum(s.away)}</td><td>${sum(s.total)}</td><td></td></tr></tfoot></table>
      <p style="margin:.25rem 0"><strong>Hours against RSMo 167.012.2(2):</strong> ${typed ? against : `${gap} of 1,000 total, ${gap} of 600 core, ${gap} of 400 core at home.`}</p>
      ${typed ? `<p style="margin:.25rem 0">${short.length ? `Still to go this school year: ${short.join(', ')}.` : 'All three hour requirements are met for this school year.'}</p>` : ''}
      <p class="small" style="margin:.25rem 0">Kept with the daily log, a portfolio of work samples, and a record of evaluations.</p>
      <div class="sign"><span>Parent signature</span><span>Date</span></div>`;
  }

  function initRecord() {
    rec = load() || { student: '', parent: '', subjects: fresh() };
    const t = parseDate(today());
    $('rFrom').value = `${M.schoolYear(t.y, t.m)}-07-01`;
    $('rTo').value = today();
    ['rFrom', 'rTo'].forEach(id => $(id).addEventListener('input', drawRecord));
    Object.entries({ rStudent: 'student', rParent: 'parent' }).forEach(([id, f]) => {
      $(id).value = rec[f] || '';
      $(id).addEventListener('input', () => { rec[f] = $(id).value; save(); drawRecord(); });
    });
    drawRows();
    const box = $('rSubjects');
    const onEdit = e => {
      const f = e.target.dataset.f; const row = e.target.closest('.subj');
      if (!f || !row) return;
      rec.subjects[+row.dataset.i][f] = f === 'core' ? e.target.value === '1' : e.target.value;
      save(); drawRecord();
    };
    box.addEventListener('input', onEdit);
    box.addEventListener('change', onEdit);
    box.addEventListener('click', e => {
      if (!e.target.closest('[data-remove]')) return;
      rec.subjects.splice(+e.target.closest('.subj').dataset.i, 1);
      save(); drawRows(); drawRecord();
    });
    $('rAdd').addEventListener('click', () => {
      rec.subjects.push(blankRow('', true));
      save(); drawRows(); drawRecord();
      $('sn' + (rec.subjects.length - 1)).focus();
    });
    $('rReset').addEventListener('click', () => { rec.subjects = fresh(); save(); drawRows(); drawRecord(); });
    $('rUse').addEventListener('click', () => {
      const s = M.summarize(rec.subjects);
      const r2 = x => String(Math.round(x * 100) / 100);
      $('total').value = r2(s.total); $('core').value = r2(s.core); $('home').value = r2(s.home);
      if (parseDate($('rTo').value)) $('on').value = $('rTo').value;
      render();
      if ($('stats').scrollIntoView) $('stats').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    $('rPrint').addEventListener('click', () => window.print());
    drawRecord();
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('on').value = today();
    ['on', 'total', 'core', 'home'].forEach(id => $(id).addEventListener('input', render));
    render();
    initRecord();
  });
})();
