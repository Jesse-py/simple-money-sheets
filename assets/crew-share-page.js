// Fishing crew share calculator page. Math lives in crew-share-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const C = window.CrewShare;
  const STORE = 'crew-share-v1';
  const money = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtN = n => (+n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // Example trip: made-up numbers, replaced by the boat's own.
  const EXAMPLE = {
    tripName: '', gross: 18400, fuel: 2150, ice: 380, bait: 1240, groceries: 460, otherExp: 0, expenseMode: 'top', boatPct: 40, skipperPct: 0, avgCrew: '',
    crew: [{ name: 'Captain', shares: 1.5 }, { name: 'Deckhand A', shares: 1 }, { name: 'Deckhand B', shares: 1, duty: 75 }, { name: 'Greenhorn', shares: 0.5, advance: 200 }],
  };
  const IDS = ['tripName', 'gross', 'fuel', 'ice', 'bait', 'groceries', 'otherExp', 'expenseMode', 'boatPct', 'skipperPct', 'avgCrew'];
  const ERR = {
    gross: 'Enter what the catch sold for (more than $0).',
    pcts: 'The boat share and the skipper\'s bonus must add up to less than 100%.',
    shares: 'Give at least one crew member some shares.',
    'row-no-shares': 'A crew row has cash or advances but no shares. Give it shares or clear it.',
  };

  let state = JSON.parse(JSON.stringify(EXAMPLE));
  try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && typeof s === 'object') state = Object.assign(state, s); } catch (e) { /* private mode */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* private mode */ } };

  function fill() {
    IDS.forEach(id => { $(id).value = state[id] == null ? '' : state[id]; });
    $('crew').querySelectorAll('tbody tr').forEach((tr, i) => {
      const m = (state.crew || [])[i] || {};
      tr.querySelectorAll('input').forEach(inp => { inp.value = m[inp.dataset.f] == null ? '' : m[inp.dataset.f]; });
    });
  }

  function read() {
    IDS.forEach(id => { state[id] = $(id).value; });
    state.crew = Array.from($('crew').querySelectorAll('tbody tr')).map(tr => {
      const m = {}; tr.querySelectorAll('input').forEach(inp => { m[inp.dataset.f] = inp.value; }); return m;
    });
  }

  function render() {
    const trip = String(state.tripName || '').trim();
    $('tripOut').textContent = trip ? `: ${trip}` : '';
    const r = C.settle(state);
    const warn = $('warning');
    if (r.errors.length) {
      warn.textContent = r.errors.map(e => ERR[e]).join(' ');
      warn.classList.remove('hidden');
      ['stats', 'split', 'members', 'taxNote'].forEach(id => { $(id).innerHTML = ''; });
      return;
    }
    const st = r.settings;
    const warnings = [];
    if (r.brokeTrip) warnings.push(`Broken trip: the crew's part is ${money(r.pool)} after expenses, so each share is a debt. Follow your crew agreement on who absorbs it.`);
    if (r.boatNet < 0) warnings.push(`The boat's part is ${money(r.boatNet)} after what it pays.`);
    warn.textContent = warnings.join(' ');
    warn.classList.toggle('hidden', !warnings.length);

    const stat = (label, val, sub) => `<div class="stat"><div class="k">${label}</div><div class="v">${val}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
    $('stats').innerHTML =
      stat('One share', money(r.perShare), `${fmtN(st.totalShares)} crew shares`) +
      stat('Net stock', money(r.netStock), st.mode === 'top' ? `catch less ${money(r.expenses)} expenses` : 'the full catch') +
      stat('Boat keeps', money(r.boatNet), 'after what the boat pays') +
      stat('Crew total', money(r.pool + r.skipper), `${fmtN(r.crewPct)}% of the catch`);

    const rows = [
      ['Catch sold for (gross stock)', st.gross],
      st.mode === 'top' && ['Less trip expenses (off the top)', -r.expenses],
      ['Net stock', r.netStock, 'sub'],
      r.skipper && [`Skipper's bonus (${fmtN(st.skipPct * 100)}%)`, -r.skipper],
      [`Boat share (${fmtN(st.boatPct * 100)}%)`, -r.boatShare],
      st.mode === 'crew' && ['Less trip expenses (crew\'s part)', -r.expenses],
      ['Crew pool', r.pool, 'grand'],
    ].filter(Boolean);
    const boatRows = [
      [`Boat share`, r.boatShare],
      st.mode === 'boat' && ['Less trip expenses (boat\'s part)', -r.expenses],
      r.duty && ['Less extra-duty cash', -r.duty],
      r.leftover && ['Plus leftover cents from the split', r.leftover],
      r.skipperUnpaid && ['Plus skipper\'s bonus (no captain in row 1)', r.skipper],
      ['Boat keeps', r.boatNet, 'grand'],
    ].filter(Boolean);
    const tr = ([label, v, cls]) => `<tr${cls ? ` class="${cls}"` : ''}><th scope="row">${label}</th><td>${money(v)}</td></tr>`;
    $('split').innerHTML = `<table><tbody>${rows.map(tr).join('')}</tbody></table><table><tbody>${boatRows.map(tr).join('')}</tbody></table>`;

    const showBox5 = r.box5;
    const head = ['Crew member', 'Shares', 'Share', r.skipper ? 'Skipper\'s bonus' : null, r.duty ? 'Extra-duty cash' : null, 'Advances, charges', 'Check', showBox5 ? '1099-MISC box 5' : null].filter(Boolean);
    const body = r.members.map(m => {
      const cells = [esc(m.name) + (m.dutyOver ? ' <span style="color:#b42318">(cash over $100)</span>' : ''), fmtN(m.shares), money(m.share),
        r.skipper ? money(m.bonus) : null, r.duty ? money(m.duty) : null, m.advance ? '-' + money(m.advance) : money(0), `<strong>${money(m.check)}</strong>`,
        showBox5 ? money(m.box5) : null].filter(x => x !== null);
      return `<tr>${cells.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`;
    }).join('');
    $('members').innerHTML = `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;

    const crewTxt = `${fmtN(r.crewCount)} ${r.crewFromTrip ? 'on this trip (no 4-quarter average entered)' : 'on average over the last 4 calendar quarters'}`;
    let note;
    if (!r.smallCrew) note = `Crew size ${crewTxt}: 10 or more, so the 3121(b)(20) self-employment exception doesn't apply. The crew's shares are generally wages (withholding and a W-2), not 1099-MISC box 5 proceeds. Check with a tax professional.`;
    else if (!r.dutyOk) note = `Crew size ${crewTxt}: under 10, but at least one member gets more than $100 of extra-duty cash on this trip, which is outside the 3121(b)(20) exception; that member's pay may be wages, not box 5 proceeds. Box 5 amounts are hidden until every extra-duty payment is $100 or less.`;
    else note = `Crew size ${crewTxt}: under 10, and no extra-duty cash over $100, so on these numbers the crew are treated as self-employed and the box 5 column is each member's share of proceeds plus extra-duty cash for this trip. Add up every trip in the year for the 1099-MISC, due to each member by January 31. The extra-duty cash must also be contingent on a minimum catch.`;
    $('taxNote').textContent = note;
  }

  document.addEventListener('input', e => { if (e.target.closest('#calc')) { read(); save(); render(); } });
  document.addEventListener('change', e => { if (e.target.closest('#calc')) { read(); save(); render(); } });
  $('reset').addEventListener('click', () => { state = JSON.parse(JSON.stringify(EXAMPLE)); save(); fill(); render(); });
  $('printIt').addEventListener('click', () => window.print());
  fill();
  render();
})();
