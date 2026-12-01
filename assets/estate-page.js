// Executor estate cash check page. Math lives in estate-engine.js.
(function () {
  const $ = id => document.getElementById(id);
  const num = id => { const v = parseFloat($(id).value); return isFinite(v) ? v : 0; };
  const usd = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 });

  function render() {
    const r = window.EstateCalc.compute({ assets: num('assets'), liens: num('liens'), debts: num('debts'), expenses: num('expenses'), cash: num('cash') });
    const warn = $('warning');
    warn.classList.toggle('hidden', !r.lienTooBig);
    warn.textContent = r.lienTooBig ? 'The loans are bigger than the assets they are against. Check the numbers; a loan only counts against the asset it is secured by.' : '';
    $('stats').innerHTML = [
      ['Net estate assets', usd(r.net), false],
      ['Cash needed for debts and costs', usd(r.cashNeeded), false],
      [r.covered ? 'Cash left after paying them' : 'Cash short by', usd(Math.abs(r.gap)), r.covered],
    ].map(([k, v, win]) => `<div class="stat${win ? ' win' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    $('advice').textContent = r.covered
      ? 'The cash already in the estate account covers the debts and costs you entered. Distributions to beneficiaries come after those, and your court or an attorney decides when.'
      : 'The cash on hand does not cover what you entered. Before paying anything out, ask the court clerk or a probate attorney how claims are paid when the estate is short; the order of payment is set by state law.';
  }

  document.addEventListener('DOMContentLoaded', () => {
    ['assets', 'liens', 'debts', 'expenses', 'cash'].forEach(id => $(id).addEventListener('input', render));
    render();
  });
})();
