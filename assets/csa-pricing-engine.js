// CSA share price math for a farm, shared by the calculator page and scripts/test-csa-pricing.js.
// Method: cost-plus pricing (Penn State, NC State, Utah State and UK extension CSA guides: season costs / shares, plus margin),
// checked against the retail value of the box (Local Line: retail value less a 10-20% member discount) and nearby CSAs.
//   sold shares         = planned shares x (1 - unsold allowance)
//   box-weeks           = full shares x weeks + half shares x half-share produce (small weekly box: weeks x size; every other week: full boxes x pickups)
//   growing per box     = (growing costs + your own hours x pay) / box-weeks        (produce cost scales with the produce in the share)
//   share cost          = growing per box x the share's box-weeks + per-box costs x pickups + overhead / members   (packing, box and
//                         delivery cost the same for a small box; insurance, marketing and admin are per member)
//   share price         = share cost x (1 + margin) / (1 - card fee), rounded up to the step
// Half shares come out above half price because per-box and per-member costs don't shrink with the box (Penn State: "not exactly half").
(function (root) {
  const pos = x => { const v = +x; return isFinite(v) && v > 0 ? v : 0; };
  const cents = x => Math.round(+(x * 100).toFixed(6)) / 100;
  // Round up from the cent figure shown, so $650.00 stays $650 and float noise never adds a step.
  const roundUp = (x, step) => (step > 0 ? Math.ceil(+(cents(x) / step).toFixed(9)) * step : cents(x));

  function read(s) {
    s = s || {};
    const errors = [];
    const weeks = +s.weeks;
    if (!(Number.isInteger(weeks) && weeks >= 1 && weeks <= 52)) errors.push('weeks');
    const full = Math.floor(pos(s.fullShares)), half = Math.floor(pos(s.halfShares));
    if (full + half < 1) errors.push('no-shares');
    const halfType = s.halfType === 'biweekly' ? 'biweekly' : 'small';
    const halfSize = pos(s.halfSizePct) / 100;
    if (half > 0 && halfType === 'small' && !(halfSize > 0 && halfSize < 1)) errors.push('half-size');
    const unsold = pos(s.unsoldPct) / 100;
    if (unsold >= 1) errors.push('unsold');
    const margin = pos(s.marginPct) / 100;
    if (margin > 2) errors.push('margin');
    const fee = pos(s.feePct) / 100;
    if (fee >= 0.2) errors.push('fee');
    const step = [0, 1, 5, 10].includes(+s.roundTo) ? +s.roundTo : 5;
    const discount = pos(s.discountPct) / 100;
    if (discount >= 1) errors.push('discount');
    return {
      errors, weeks, full, half, halfType, halfSize, unsold, margin, fee, step, discount,
      growing: pos(s.growing), ownerHours: pos(s.ownerHours), ownerRate: pos(s.ownerRate), overhead: pos(s.overhead), perBox: pos(s.perBox),
      boxValue: pos(s.boxValue),
    };
  }

  function price(input) {
    const st = read(input);
    if (st.errors.length) return { errors: st.errors };
    const { weeks } = st;
    // Pickups and produce (in full-box weeks) for each share type.
    const halfPickups = st.halfType === 'biweekly' ? Math.ceil(weeks / 2) : weeks;
    const halfBoxWeeks = st.halfType === 'biweekly' ? halfPickups : weeks * st.halfSize;
    const soldFull = st.full * (1 - st.unsold), soldHalf = st.half * (1 - st.unsold);
    const members = soldFull + soldHalf;
    const boxWeeks = soldFull * weeks + soldHalf * halfBoxWeeks;
    const ownerPay = st.ownerHours * st.ownerRate;
    const totalCost = st.growing + ownerPay + st.overhead + st.perBox * (soldFull * weeks + soldHalf * halfPickups);
    const growPerBox = (st.growing + ownerPay) / boxWeeks;
    const perMember = st.overhead / members;
    const gross = 1 / (1 - st.fee) * (1 + st.margin);
    const share = (boxW, pickups, count) => {
      const cost = growPerBox * boxW + st.perBox * pickups + perMember;
      const exact = cost * gross;
      const p = roundUp(exact, st.step);
      const value = st.boxValue ? cents(st.boxValue * boxW * (1 - st.discount)) : null;
      return {
        planned: count, pickups, boxWeeks: boxW, cost: cents(cost), exact: cents(exact), price: p,
        perPickup: cents(p / pickups), grow: cents(growPerBox * boxW), boxCosts: cents(st.perBox * pickups), overhead: cents(perMember),
        retail: st.boxValue ? cents(st.boxValue * boxW) : null, value, vsValue: value ? p / value - 1 : null,
      };
    };
    const full = st.full ? share(weeks, weeks, st.full) : null;
    const half = st.half ? share(halfBoxWeeks, halfPickups, st.half) : null;
    // Money in at the rounded prices: if the planned shares sell, and if only the sold-share estimate does.
    const rev = (f, h) => (full ? full.price * f : 0) + (half ? half.price * h : 0);
    const net = r => r * (1 - st.fee);
    const revSold = rev(soldFull, soldHalf), revAll = rev(st.full, st.half);
    // Extra per-box costs for the shares that sell beyond the estimate.
    const costAll = totalCost + st.perBox * ((st.full - soldFull) * weeks + (st.half - soldHalf) * halfPickups);
    // Fewest sold shares (same full/half mix) that cover every cost at these prices, owner pay included.
    let breakEven = null;
    const unitNet = net(rev(st.full, st.half)) - st.perBox * (st.full * weeks + st.half * halfPickups);
    const fixed = st.growing + ownerPay + st.overhead;
    if (unitNet > 0) breakEven = Math.ceil(+(fixed / unitNet * (st.full + st.half)).toFixed(9));
    return {
      errors: [], settings: st, full, half, halfRatio: full && half ? half.price / full.price : null,
      soldFull, soldHalf, members, boxWeeks, ownerPay, totalCost: cents(totalCost), growPerBox: cents(growPerBox),
      revenueSold: cents(revSold), netSold: cents(net(revSold) - totalCost),
      revenueAll: cents(revAll), netAll: cents(net(revAll) - costAll),
      ownerHourly: st.ownerHours ? cents((net(revSold) - totalCost + ownerPay) / st.ownerHours) : null,
      breakEven, plannedTotal: st.full + st.half,
    };
  }

  // Nearby CSAs: price per pickup week for each, then the average. Rows with no price or weeks are skipped.
  function market(rows) {
    const list = (rows || []).map(r => ({ name: String(r.name || '').trim(), price: pos(r.price), weeks: Math.floor(pos(r.weeks)) }))
      .filter(r => r.price && r.weeks).map(r => ({ ...r, perWeek: cents(r.price / r.weeks) }));
    const avg = list.length ? cents(list.reduce((a, r) => a + r.price / r.weeks, 0) / list.length) : null;
    return { list, avgPerWeek: avg };
  }

  const api = { read, price, market, roundUp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CsaPricing = api;
})(typeof window !== 'undefined' ? window : this);
