// 1099-K threshold checker page. Rules live in k1099-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const K = window.K1099;
  const num = id => { const v = parseFloat(String($(id).value).replace(/,/g, '')); return isFinite(v) ? v : 0; };
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const NAMES = { AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming' };

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function render() {
    const gross = num('gross'), count = num('count'), state = $('state').value;
    const r = K.check({ gross, count, state });
    const fed = r.federal
      ? 'Federal: your payments are over $20,000 and over 200 transactions, so the platform must send a 1099-K to you and the IRS.'
      : 'Federal: not met. A platform files only if payments are over $20,000 <em>and</em> over 200 transactions (you have ' + money(gross) + ' and ' + Math.round(count) + ').';
    let st = '';
    if (!state) st = 'Pick your state to see whether a lower state rule applies.';
    else if (r.stateRule === 'lower') {
      st = esc(r.state.name) + ': ' + (r.stateHit ? 'the lower state rule is met (' + money(r.state.dollars) + '). ' : 'the state rule starts at ' + money(r.state.dollars) + ' and you are under it. ') + esc(r.state.note) + ' <a href="' + r.state.url + '" rel="noopener">Source</a>';
    } else if (r.stateRule === 'unsettled') {
      st = esc(r.state.name) + ': a lower rule may apply and we could not settle it. ' + esc(r.state.note) + ' <a href="' + r.state.url + '" rel="noopener">Source</a>';
    } else {
      st = esc(NAMES[state] || state) + ': we found no state page with a lower threshold. We only checked the states that industry sources list as different, so this is not a guarantee. Ask the platform or your state tax agency if it matters.';
    }
    const head = r.expect === 'yes' ? 'Expect a 1099-K.' : r.expect === 'maybe' ? 'Maybe: it depends on an unsettled state rule.' : 'Probably no form for these numbers.';
    $('verdict').textContent = head;
    $('verdict').className = r.expect === 'yes' ? 'v win' : 'v';
    $('fed').innerHTML = fed;
    $('st').innerHTML = st;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const sel = $('state');
    Object.keys(NAMES).forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = NAMES[c]; sel.appendChild(o); });
    ['gross', 'count', 'state'].forEach(id => $(id).addEventListener('input', render));
    render();
  });
})();
