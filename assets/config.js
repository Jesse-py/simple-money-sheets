// Where each product is sold. Leave url empty until the product is live; links tagged with
// data-product="<key>" then show a "coming soon" state instead of a dead link.
window.SITE_PRODUCTS = {
  debtPlanner: { url: 'https://jamccormick.gumroad.com/l/debt-payoff-planner', price: '$9' },
  budgetKit: { url: 'https://jamccormick.gumroad.com/l/monthly-budget-kit', price: '$7' },
  sinkingFunds: { url: 'https://jamccormick.gumroad.com/l/sinking-funds-tracker', price: '$6' },
  bundle: { url: 'https://jamccormick.gumroad.com/l/money-sheets-bundle', price: '$15' },
  moHomeschool: { url: 'https://jamccormick.gumroad.com/l/mo-homeschool-hours-log', price: '$7' },
  nyHomeschool: { url: 'https://jamccormick.gumroad.com/l/ny-homeschool-hours-log', price: '$7' },
  txProtest: { url: 'https://jamccormick.gumroad.com/l/texas-property-tax-protest-worksheet', price: '$12' },
  estateLedger: { url: 'https://jamccormick.gumroad.com/l/executor-estate-ledger', price: '$24' },
  hoaReserve: { url: 'https://jamccormick.gumroad.com/l/hoa-reserve-planner', price: '$12' },
  householdPayroll: { url: 'https://jamccormick.gumroad.com/l/household-payroll-workbook', price: '$12' },
  daycareMealLog: { url: 'https://jamccormick.gumroad.com/l/daycare-meal-log', price: '$12' },
  taxTracker: { url: 'https://jamccormick.gumroad.com/l/freelancer-tax-tracker', price: '$12' },
  guaranteeRecord: { url: 'https://jamccormick.gumroad.com/l/three-fourths-guarantee-record', price: '$19' },
  tipCreditRecord: { url: 'https://jamccormick.gumroad.com/l/fica-tip-credit-record', price: '$12' },
  paidLeaveRecord: { url: 'https://jamccormick.gumroad.com/l/paid-leave-credit-record', price: '$12' },
  crewShareRecord: { url: 'https://jamccormick.gumroad.com/l/crew-settlement-record', price: '$12' },
  drillTravelLog: { url: 'https://jamccormick.gumroad.com/l/drill-travel-log', price: '$6' },
  customCalc: { url: 'https://www.fiverr.com/smalltoolshop/build-a-custom-price-or-quote-calculator-for-your-website', price: '$90' },
};

// Cookieless page-view counting (GoatCounter: no cookies, no personal data). Empty = off.
window.SITE_ANALYTICS = { goatcounter: 'simplemoneysheets' };
(function () {
  const code = window.SITE_ANALYTICS.goatcounter;
  if (!code || !/(\.github\.io|simpletoolshop\.com)$/.test(location.hostname)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
  document.head.appendChild(s);
})();

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-product]').forEach(el => {
    const p = window.SITE_PRODUCTS[el.dataset.product];
    if (p && p.url) {
      el.href = p.url;
      el.querySelectorAll('[data-price]').forEach(s => { s.textContent = p.price; });
    } else {
      el.removeAttribute('href');
      el.classList.add('ghost');
      el.setAttribute('aria-disabled', 'true');
      el.textContent = 'Coming soon';
    }
  });
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
});
