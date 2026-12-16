// CSA share price calculator page. Math lives in csa-pricing-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const C = window.CsaPricing;
  const STORE = 'csa-pricing-v1';
  const money = (n, d) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: d === 0 ? 0 : 2, maximumFractionDigits: d === 0 ? 0 : 2 });
  const whole = n => (Number.isInteger(n) ? money(n, 0) : money(n));
  const pct = n => Math.round(n * 100) + '%';

  // Example farm: made-up numbers, replaced by the farm's own.
  const EXAMPLE = {
    weeks: 20, fullShares: 40, halfShares: 30, halfType: 'small', halfSizePct: 50, unsoldPct: 10,
    growing: 11000, ownerHours: 700, ownerRate: 18, overhead: 2500, perBox: 3, marginPct: 10, feePct: 3, roundTo: 5,
    boxValue: 38, discountPct: 15,
    market: [{ name: 'Farm A', price: 600, weeks: 20 }, { name: 'Farm B', price: 700, weeks: 22 }, { name: 'Farm C', price: 520, weeks: 18 }],
  };
  const IDS = ['weeks', 'fullShares', 'halfShares', 'halfType', 'halfSizePct', 'unsoldPct', 'growing', 'ownerHours', 'ownerRate', 'overhead',
    'perBox', 'marginPct', 'feePct', 'roundTo', 'boxValue', 'discountPct'];
  const ERR = {
    weeks: 'Season length must be a whole number of weeks from 1 to 52.',
    'no-shares': 'Plan at least one full or half share.',
    'half-size': 'A smaller half-share box must be more than 0% and less than 100% of a full box.',
    unsold: 'The unsold allowance must be less than 100%.',
    margin: 'Profit margin must be 200% or less.',
    fee: 'The card or platform fee must be less than 20%.',
    discount: 'The member discount must be less than 100%.',
  };

  let state = JSON.parse(JSON.stringify(EXAMPLE));
  try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && typeof s === 'object') state = Object.assign(state, s); } catch (e) { /* private mode */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* private mode */ } };

  function fill() {
    IDS.forEach(id => { $(id).value = state[id] == null ? '' : state[id]; });
    const rows = $('market').querySelectorAll('tbody tr');
    rows.forEach((tr, i) => {
      const m = state.market[i] || {};
      tr.querySelectorAll('input').forEach(inp => { inp.value = m[inp.dataset.f] == null ? '' : m[inp.dataset.f]; });
    });
  }

  function read() {
    IDS.forEach(id => { state[id] = $(id).value; });
    state.market = Array.from($('market').querySelectorAll('tbody tr')).map(tr => {
      const m = {}; tr.querySelectorAll('input').forEach(inp => { m[inp.dataset.f] = inp.value; }); return m;
    });
  }

  function render() {
    $('halfSizeBox').classList.toggle('hidden', state.halfType === 'biweekly');
    const r = C.price(state);
    const warn = $('warning');
    if (r.errors.length) {
      warn.textContent = r.errors.map(e => ERR[e]).join(' ');
      warn.classList.remove('hidden');
      ['stats', 'lines', 'season', 'valueNote', 'marketOut'].forEach(id => { $(id).innerHTML = ''; });
      return;
    }
    warn.classList.add('hidden');
    const st = r.settings, F = r.full, H = r.half;
    const stat = (label, val, sub) => `<div class="stat"><div class="k">${label}</div><div class="v">${val}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
    $('stats').innerHTML =
      (F ? stat('Full share', whole(F.price), `${money(F.perPickup)} a pickup, ${F.pickups} pickups`) : '') +
      (H ? stat(st.halfType === 'biweekly' ? 'Half share (every other week)' : 'Half share', whole(H.price),
        `${money(H.perPickup)} a pickup, ${H.pickups} pickups${F ? `, ${pct(r.halfRatio)} of full` : ''}`) : '') +
      stat('Break-even', r.breakEven == null ? 'not reachable' : `${r.breakEven} of ${r.plannedTotal} shares`, 'shares sold that cover every cost, your pay included') +
      (r.ownerHourly != null ? stat('Your pay per hour', money(r.ownerHourly), `if ${fmtN(r.members)} shares sell`) : '');

    const cols = [F && ['Full share', F], H && ['Half share', H]].filter(Boolean);
    const row = (label, f, cls) => `<tr${cls ? ` class="${cls}"` : ''}><th scope="row">${label}</th>${cols.map(([, s]) => `<td>${f(s)}</td>`).join('')}</tr>`;
    $('lines').innerHTML = `<table><thead><tr><th scope="col"></th>${cols.map(([n]) => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>` +
      row('Produce (full-box weeks)', s => fmtN(s.boxWeeks)) +
      row('Growing cost incl. your pay', s => money(s.grow)) +
      row(`Box, packing, delivery (${s0(st.perBox)} x pickups)`, s => money(s.boxCosts)) +
      row('Overhead per member', s => money(s.overhead)) +
      row('Cost per share', s => money(s.cost), 'sub') +
      row(`With ${pct(st.margin)} margin and ${fmtN(st.fee * 100)}% fee`, s => money(s.exact)) +
      row(st.step ? `Price (rounded up to $${st.step})` : 'Price', s => whole(s.price), 'grand') +
      row('Per pickup', s => money(s.perPickup)) +
      (st.boxValue ? row('Retail value of the produce', s => money(s.retail)) + row(`Value price (retail less ${pct(st.discount)})`, s => money(s.value)) +
        row('Price vs value price', s => (s.vsValue >= 0 ? '+' : '') + pct(s.vsValue)) : '') +
      '</tbody></table>';

    $('season').innerHTML = `<table><tbody>
      <tr><th scope="row">Season costs at ${fmtN(r.members)} sold shares (your pay ${money(r.ownerPay, 0)} included)</th><td>${money(r.totalCost)}</td></tr>
      <tr><th scope="row">Share sales if ${fmtN(r.members)} sell</th><td>${money(r.revenueSold)}</td></tr>
      <tr><th scope="row">Left over after fees and costs</th><td>${money(r.netSold)}</td></tr>
      <tr><th scope="row">Left over if all ${r.plannedTotal} planned shares sell</th><td>${money(r.netAll)}</td></tr></tbody></table>`;

    const notes = [];
    if (st.boxValue) {
      cols.forEach(([n, s]) => {
        if (s.vsValue > 0.1) notes.push(`The ${n.toLowerCase()} costs members ${pct(s.vsValue)} more than its produce is worth at retail less your discount. Members compare, so look at costs, box size or a longer season, or say clearly what else the share gives them.`);
        else if (s.vsValue < -0.2) notes.push(`The ${n.toLowerCase()} is ${pct(-s.vsValue)} under its value price: there may be room to charge more.`);
      });
      if (!notes.length) notes.push('Both prices are within the range of the produce\'s retail value less your member discount.');
    }
    $('valueNote').textContent = notes.join(' ');

    const m = C.market(state.market);
    if (m.list.length && F) {
      const diff = F.perPickup / m.avgPerWeek - 1;
      $('marketOut').textContent = `Nearby full shares average ${money(m.avgPerWeek)} a week (${m.list.map(x => `${x.name || 'unnamed'} ${money(x.perWeek)}`).join(', ')}). ` +
        `Your full share is ${money(F.perPickup)} a pickup, ${Math.abs(Math.round(diff * 100))}% ${diff >= 0 ? 'above' : 'below'} that.`;
    } else $('marketOut').textContent = m.list.length ? 'Add a full share to compare with nearby CSAs.' : '';
  }
  const fmtN = n => (+n).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const s0 = n => money(n);

  document.addEventListener('input', e => { if (e.target.closest('#calc')) { read(); save(); render(); } });
  document.addEventListener('change', e => { if (e.target.closest('#calc')) { read(); save(); render(); } });
  $('reset').addEventListener('click', () => { state = JSON.parse(JSON.stringify(EXAMPLE)); save(); fill(); render(); });
  $('printIt').addEventListener('click', () => window.print());
  fill();
  render();
})();
