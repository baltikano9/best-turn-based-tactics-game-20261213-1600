// enemy-ai.js - simple readable enemy brain. Looks at every tile it can reach, scores each attack from there
// (expected damage, kills, wounded targets, cover, high ground) and takes the best. If nothing is in reach it
// advances toward its favourite prey, preferring cover.
(function (AB) {
  'use strict';

  const G = AB.grid;
  const C = AB.combat;
  const U = AB.units;

  function squishy(f) {
    return f.cls === 'mage' || f.cls === 'archer' || f.cls === 'cleric';
  }

  function decide(state, u) {
    const map = state.map;
    const reach = G.reachable(map, state.units, u, u.move);
    const spots = [{ x: u.x, y: u.y, cost: 0 }].concat(G.destinations(reach, state.units));
    const foes = U.list(state.units, 'p');
    const a = U.abilitiesOf(u)[0];
    let best = null;

    for (const s of spots) {
      const tt = G.terrainAt(map, s.x, s.y);
      const range = C.rangeFor(state, u, a, s.x, s.y);
      for (const f of foes) {
        const d = G.manhattan(s.x, s.y, f.x, f.y);
        if (d < range[0] || d > range[1]) continue;
        const h = C.hitChance(state, u, a, f, s.x, s.y);
        const r = C.dmgRange(u, a, f);
        let score = ((r.min + r.max) / 2) * (h.pct / 100) * 5;
        if (r.max >= f.hp) score += 30 * (h.pct / 100);
        score += (1 - f.hp / f.maxHp) * 12;
        if (u.cls === 'wolf' && squishy(f)) score += 8;
        if (a.ranged) score += d * 1.2;
        score += tt.cover * 0.25 + (tt.high ? 3 : 0);
        score -= s.cost * 0.3;
        if (a.melee) {
          let crowd = 0;
          for (const o of foes) if (o !== f && G.manhattan(s.x, s.y, o.x, o.y) === 1) crowd++;
          score -= crowd * 1.5;
        } else {
          // Ranged units keep their distance: standing next to a hero invites a counter-strike.
          let near = 0;
          for (const o of foes) if (G.manhattan(s.x, s.y, o.x, o.y) <= 1) near++;
          score -= near * 4;
        }
        if (!best || score > best.score) best = { x: s.x, y: s.y, foe: f, score };
      }
    }

    if (best) {
      return { path: G.pathTo(reach, best.x, best.y) || [], action: { ab: a, tx: best.foe.x, ty: best.foe.y }, note: 'attack' };
    }

    // Nothing in reach: advance toward the preferred prey.
    let prey = null;
    let preyMap = null;
    let preyScore = Infinity;
    for (const f of foes) {
      const cm = G.costMapFrom(map, f.x, f.y);
      const dist = cm[G.idx(map, u.x, u.y)];
      let sc = dist - (u.cls === 'wolf' && squishy(f) ? 3 : 0) - (1 - f.hp / f.maxHp) * 3;
      if (sc < preyScore) { preyScore = sc; prey = f; preyMap = cm; }
    }
    if (!prey) return { path: [], action: null, note: 'idle' };
    let pick = { x: u.x, y: u.y, score: preyMap[G.idx(map, u.x, u.y)] };
    for (const s of spots) {
      const t = G.terrainAt(map, s.x, s.y);
      const sc = preyMap[G.idx(map, s.x, s.y)] - t.cover * 0.04 - (t.high ? 0.1 : 0);
      if (sc < pick.score) pick = { x: s.x, y: s.y, score: sc };
    }
    return { path: G.pathTo(reach, pick.x, pick.y) || [], action: null, note: 'advance' };
  }

  AB.ai = { decide };
})(window.AB = window.AB || {});
