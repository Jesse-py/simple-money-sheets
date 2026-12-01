// HOA reserve calculator page. Math lives in hoa-reserve-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const H = window.HoaReserve;
  const num = el => { const v = parseFloat(String(el.value).replace(/,/g, '')); return isFinite(v) ? v : 0; };
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const SAMPLE = [['Roof', 120000, 20, 12], ['Paving', 60000, 15, 5], ['Exterior paint', 30000, 10, 2]];

  function addRow(v) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td><input type="text" aria-label="Component" value="' + (v ? v[0] : '') + '"></td>' +
      '<td><input type="number" min="0" step="any" inputmode="decimal" aria-label="Replacement cost today" value="' + (v ? v[1] : '') + '"></td>' +
      '<td><input type="number" min="0" step="any" inputmode="decimal" aria-label="Useful life in years" value="' + (v ? v[2] : '') + '"></td>' +
      '<td><input type="number" min="0" step="any" inputmode="decimal" aria-label="Years remaining" value="' + (v ? v[3] : '') + '"></td>' +
      '<td class="out"></td><td class="out"></td>' +
      '<td><button type="button" class="rm" aria-label="Remove row">&times;</button></td>';
    tr.querySelector('.rm').addEventListener('click', () => { tr.remove(); render(); });
    $('rows').appendChild(tr);
  }

  function render() {
    const trs = Array.from($('rows').children);
    const comps = trs.map(tr => {
      const i = tr.querySelectorAll('input');
      return { name: i[0].value, cost: num(i[1]), life: num(i[2]), remaining: num(i[3]), life0: i[2].value, rem0: i[3].value };
    });
    const r = H.compute({ components: comps, balance: num($('balance')), inflation: num($('inflation')) / 100, units: num($('units')) });
    // Map engine rows (blank rows skipped) back onto the table rows, in order.
    let k = 0;
    trs.forEach((tr, idx) => {
      const c = comps[idx], out = tr.querySelectorAll('.out');
      if (c.cost > 0 && c.life > 0) {
        const row = r.rows[k++];
        out[0].textContent = money(row.ffb); out[1].textContent = money(row.yearly);
        const bad = c.remaining > c.life || c.remaining < 0;
        tr.classList.toggle('warn', bad);
        tr.title = bad ? 'Years remaining cannot be more than the useful life; it was treated as ' + row.remaining + '.' : '';
      } else { out[0].textContent = out[1].textContent = ''; tr.classList.remove('warn'); tr.title = ''; }
    });
    $('pct').textContent = r.percentFunded === null ? 'n/a' : (r.percentFunded * 100).toFixed(1) + '%';
    $('stats').innerHTML = [
      ['Replacement cost, all components', money(r.totalCost)],
      ['Fully funded balance', money(r.totalFfb)],
      ['Short of fully funded', money(r.shortfall)],
      ['Yearly contribution', money(r.yearly)],
      ['Per month', money(r.monthly)],
      ['Per home per month', r.perUnitMonthly === null ? 'Enter homes' : money(r.perUnitMonthly)],
    ].map(([k2, v]) => '<div class="stat"><div class="k">' + k2 + '</div><div class="v">' + v + '</div></div>').join('');
    $('note').textContent = r.percentFunded === null
      ? 'Fill in at least one component with a cost and a useful life that has some of its life used up (years remaining less than the life).'
      : r.above70 ? 'Above 70% funded. Association Reserves says associations above 70% are relatively safe from reserve cash flow problems.'
        : 'Under 70% funded. Association Reserves says associations close to 0% funded are at higher risk of a special assessment.';
  }

  document.addEventListener('DOMContentLoaded', () => {
    SAMPLE.forEach(addRow);
    $('add').addEventListener('click', () => { addRow(); render(); });
    document.addEventListener('input', render);
    render();
  });
})();
