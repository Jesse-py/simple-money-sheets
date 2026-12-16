// Fishing crew share settlement math, shared by the calculator page and scripts/test-crew-share.js.
// Lay (share) system as NOAA describes it: trip expenses come off the catch first ("net stock"), the boat takes its share,
// and the rest is split among the crew by shares. Some fleets charge expenses to the crew's part or the boat's part instead.
//   net stock      = gross catch - trip expenses            (expenses "off the top"; else net stock = gross)
//   skipper bonus  = net stock x skipper %                  (goes to crew row 1, the captain)
//   boat share     = net stock x boat %                     (less expenses if the boat pays them, less extra-duty cash)
//   crew pool      = net stock - skipper bonus - boat share (less expenses if the crew pays them)
//   one share      = crew pool / total crew shares; each member = their shares x one share, cut to the cent (leftover cents go to the boat)
// 1099-MISC box 5 (26 U.S.C. 6050A, 3121(b)(20)): each member's share of proceeds + extra-duty cash, if the operating crew is
// normally under 10 and extra-duty cash is at most $100 a trip.
(function (root) {
  const num = x => { const v = +x; return isFinite(v) ? v : 0; };
  const pos = x => Math.max(0, num(x));
  const cents = x => Math.round(+(x * 100).toFixed(6)) / 100;
  const floorCents = x => Math.floor(+(x * 100).toFixed(6)) / 100;
  const EXP = ['fuel', 'ice', 'bait', 'groceries', 'otherExp'];
  const DUTY_CAP = 100;

  function read(s) {
    s = s || {};
    const errors = [];
    const gross = pos(s.gross);
    if (!(gross > 0)) errors.push('gross');
    const mode = ['top', 'crew', 'boat'].includes(s.expenseMode) ? s.expenseMode : 'top';
    const boatPct = pos(s.boatPct) / 100, skipPct = pos(s.skipperPct) / 100;
    if (boatPct + skipPct >= 1) errors.push('pcts');
    const expenses = EXP.reduce((a, k) => a + pos(s[k]), 0);
    const crew = (s.crew || []).map((c, i) => ({
      row: i, name: String((c && c.name) || '').trim() || (i === 0 ? 'Captain' : `Crew ${i + 1}`),
      shares: pos(c && c.shares), duty: pos(c && c.duty), advance: pos(c && c.advance),
    })).filter(c => c.shares > 0 || c.duty > 0 || c.advance > 0);
    const totalShares = crew.reduce((a, c) => a + c.shares, 0);
    if (!(totalShares > 0)) errors.push('shares');
    if (crew.some(c => c.shares === 0 && (c.duty > 0 || c.advance > 0))) errors.push('row-no-shares');
    const avgRaw = String(s.avgCrew == null ? '' : s.avgCrew).trim();
    const avgCrew = avgRaw === '' ? null : pos(avgRaw);
    return { errors, gross, mode, boatPct, skipPct, expenses: cents(expenses), crew, totalShares, avgCrew };
  }

  function settle(input) {
    const st = read(input);
    if (st.errors.length) return { errors: st.errors };
    const exp = st.expenses;
    const netStock = cents(st.mode === 'top' ? st.gross - exp : st.gross);
    const skipper = st.skipPct ? cents(netStock * st.skipPct) : 0;
    const boatShare = cents(netStock * st.boatPct);
    const pool = cents(netStock - skipper - boatShare - (st.mode === 'crew' ? exp : 0));
    const perShare = pool / st.totalShares;
    const captainRow = st.crew.length && st.crew[0].row === 0 ? 0 : -1;
    const members = st.crew.map((c, i) => {
      const share = c.shares ? (pool >= 0 ? floorCents(c.shares * perShare) : -floorCents(-c.shares * perShare)) : 0;
      const bonus = i === captainRow ? skipper : 0;
      const proceeds = cents(share + bonus);
      return { ...c, share, bonus, proceeds, box5: cents(proceeds + c.duty), check: cents(proceeds + c.duty - c.advance),
        dutyOver: c.duty > DUTY_CAP };
    });
    const sharesPaid = cents(members.reduce((a, m) => a + m.share, 0));
    const leftover = cents(pool - sharesPaid);
    const duty = cents(members.reduce((a, m) => a + m.duty, 0));
    const boatNet = cents(boatShare - (st.mode === 'boat' ? exp : 0) - duty + leftover + (captainRow < 0 ? skipper : 0));
    // Who counts as self-employed under 3121(b)(20): crew normally < 10 (average over the previous 4 calendar quarters,
    // the trip's own count if not given) and no member gets more than $100 of extra-duty cash on the trip.
    const crewCount = st.avgCrew == null ? members.length : st.avgCrew;
    const smallCrew = crewCount < 10;
    const dutyOk = members.every(m => !m.dutyOver);
    return {
      errors: [], settings: st, expenses: exp, netStock, skipper, boatShare, pool, perShare: cents(perShare),
      perShareExact: perShare, members, sharesPaid, leftover, duty, boatNet, skipperUnpaid: captainRow < 0 && skipper > 0,
      crewCount, crewFromTrip: st.avgCrew == null, smallCrew, dutyOk, box5: smallCrew && dutyOk,
      brokeTrip: pool < 0, crewPct: st.gross ? cents((pool + skipper) / st.gross * 10000) / 100 : null,
      check: cents(boatNet + members.reduce((a, m) => a + m.proceeds + m.duty, 0) + exp),
    };
  }

  // Season totals for the year-end 1099-MISC box 5 figure: sum each member's box 5 amounts across trips (by name).
  function season(trips) {
    const by = new Map();
    (trips || []).forEach(t => {
      const r = settle(t);
      if (r.errors.length) return;
      r.members.forEach(m => {
        const k = m.name.toLowerCase();
        const cur = by.get(k) || { name: m.name, trips: 0, box5: 0 };
        cur.trips++; cur.box5 = cents(cur.box5 + m.box5);
        by.set(k, cur);
      });
    });
    return Array.from(by.values());
  }

  const api = { read, settle, season, DUTY_CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CrewShare = api;
})(typeof window !== 'undefined' ? window : this);
