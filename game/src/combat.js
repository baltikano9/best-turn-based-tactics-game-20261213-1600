// combat.js - rules: ranges, hit chance (with a reason for every modifier), damage, previews and the
// plan/apply split. plan() rolls dice and returns events; the game presents each event and calls apply*.
(function (AB) {
  'use strict';

  const D = AB.data;
  const G = AB.grid;
  const U = AB.units;
  const R = AB.rng;

  function modsNow() {
    return AB.mods || D.freshMods();
  }

  // [min,max] range of an ability from a tile. Ranged abilities gain +1 from a hill; archers gain upgrades.
  function rangeFor(state, u, a, fx, fy) {
    let mn = a.range[0];
    let mx = a.range[1];
    if (a.ranged) {
      const t = G.terrainAt(state.map, fx, fy);
      if (t && t.high) mx += 1;
      if (u.team === 'p' && u.cls === 'archer' && a.id === 'aimed') mx += modsNow().archerRange;
    }
    return [mn, mx];
  }

  function rangeTiles(state, u, a, fx, fy) {
    const r = rangeFor(state, u, a, fx, fy);
    return G.tilesInRange(state.map, fx, fy, r[0], r[1]);
  }

  // Tiles the ability may be aimed at from (fx,fy).
  function legalTargets(state, u, a, fx, fy) {
    const r = rangeFor(state, u, a, fx, fy);
    const out = [];
    if (a.target === 'self') return [{ x: fx, y: fy }];
    if (a.target === 'tile') {
      for (const t of G.tilesInRange(state.map, fx, fy, r[0], r[1])) {
        if (G.terrainAt(state.map, t.x, t.y).passable) out.push(t);
      }
      return out;
    }
    for (const o of state.units) {
      if (!o.alive) continue;
      const d = G.manhattan(fx, fy, o.x, o.y);
      if (d < r[0] || d > r[1]) continue;
      if (a.target === 'enemy' && o.team !== u.team) out.push({ x: o.x, y: o.y });
      if (a.target === 'ally' && o.team === u.team && o.hp < o.maxHp) out.push({ x: o.x, y: o.y });
    }
    return out;
  }

  // Hit chance of attack `a` by u standing on (fx,fy) against target: percent plus every modifier with its reason.
  function hitChance(state, u, a, target, fx, fy) {
    const mods = [];
    let pct = a.hit;
    const add = (label, v) => { mods.push({ label, v }); pct += v; };
    const m = modsNow();
    const dist = G.manhattan(fx, fy, target.x, target.y);
    const tt = G.terrainAt(state.map, target.x, target.y);
    const at = G.terrainAt(state.map, fx, fy);
    if (u.team === 'p' && m.hit) add('Eagle Eye', m.hit);
    if (a.ranged && dist >= 5) add('Long range', -10);
    if (tt.cover) add(tt.name + ' cover', -tt.cover);
    if (at.high && !tt.high) add('High ground', 15);
    else if (tt.high && !at.high) add('Shooting uphill', -10);
    if (a.ranged && G.viewBlockers(state.map, fx, fy, target.x, target.y) > 0) add('Forest blocks view', -15);
    if (U.has(target, 'mark')) add('Marked', 25);
    if (U.has(u, 'curse')) add('Cursed', -20);
    if (a.melee) {
      const ally = G.unitAt(state.units, target.x + (target.x - fx), target.y + (target.y - fy));
      if (ally && ally !== u && ally.team === u.team) add('Flanked', 10);
    }
    pct = Math.max(5, Math.min(95, pct));
    return { pct, base: a.hit, mods };
  }

  // Damage range of a plain attack, after the target's shield.
  function dmgRange(u, a, target) {
    let lo = a.dmg[0];
    let hi = a.dmg[1];
    const notes = [];
    if (u.team === 'p') { lo += modsNow().dmg; hi += modsNow().dmg; }
    const sh = U.statusOf(target, 'shield');
    if (sh) {
      lo = Math.max(1, lo - sh.power);
      hi = Math.max(1, hi - sh.power);
      notes.push({ label: 'Shield', v: -sh.power });
    }
    return { min: lo, max: hi, notes };
  }

  function aoeTiles(cx, cy) {
    const out = [{ x: cx, y: cy, center: true }];
    const wide = modsNow().wide;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (!wide && dx !== 0 && dy !== 0) continue;
        out.push({ x: cx + dx, y: cy + dy, center: false });
      }
    }
    return out;
  }

  function aoeDamage(state, u, a, unit, isCenter) {
    let lo = isCenter ? a.dmg[0] : a.splash[0];
    let hi = isCenter ? a.dmg[1] : a.splash[1];
    const notes = [];
    if (u.team === 'p') { lo += modsNow().dmg; hi += modsNow().dmg; }
    if (G.terrainAt(state.map, unit.x, unit.y).id === 'forest') { lo += 2; hi += 2; notes.push({ label: 'Dry forest burns', v: 2 }); }
    if (U.has(unit, 'mark')) { lo += 2; hi += 2; notes.push({ label: 'Marked', v: 2 }); }
    const sh = U.statusOf(unit, 'shield');
    if (sh) { lo = Math.max(1, lo - sh.power); hi = Math.max(1, hi - sh.power); notes.push({ label: 'Shield', v: -sh.power }); }
    return { min: lo, max: hi, notes };
  }

  // Deterministic outcome of a Shove (no dice).
  function planPush(state, u, t) {
    const dx = Math.sign(t.x - u.x);
    const dy = Math.sign(t.y - u.y);
    const nx = t.x + dx;
    const ny = t.y + dy;
    const ev = { t: 'push', src: u, dst: t, dx, dy, to: null, drown: false, heavy: false, edge: false, collide: null, dmg: 0, collideDmg: 0, kill: false, collideKill: false, text: '' };
    if (U.isHeavy(t)) {
      ev.heavy = true; ev.dmg = 3;
      ev.text = 'Too heavy to move: 3 damage';
    } else if (!G.inBounds(state.map, nx, ny)) {
      ev.edge = true; ev.dmg = 3;
      ev.text = 'Slammed into the map edge: 3 damage';
    } else if (G.terrainAt(state.map, nx, ny).id === 'water') {
      ev.to = { x: nx, y: ny }; ev.drown = true; ev.dmg = t.hp; ev.kill = true;
      ev.text = 'Pushed into water: DROWNS!';
    } else if (G.unitAt(state.units, nx, ny)) {
      ev.collide = G.unitAt(state.units, nx, ny); ev.dmg = 3; ev.collideDmg = 3;
      ev.text = 'Slammed into ' + ev.collide.name + ': 3 damage to both';
      ev.collideKill = ev.collide.hp <= 3;
    } else {
      ev.to = { x: nx, y: ny }; ev.dmg = 2;
      const from = G.terrainAt(state.map, t.x, t.y);
      const into = G.terrainAt(state.map, nx, ny);
      if (from.high && !into.high) { ev.dmg += 2; ev.text = 'Pushed off the hill: 4 damage'; }
      else ev.text = 'Pushed 1 tile: 2 damage';
    }
    if (!ev.kill) ev.kill = ev.dmg >= t.hp;
    return ev;
  }

  // Everything the UI needs to show before the player commits to (tx,ty).
  function preview(state, u, a, tx, ty) {
    const range = rangeFor(state, u, a, u.x, u.y);
    const d = G.manhattan(u.x, u.y, tx, ty);
    const target = G.unitAt(state.units, tx, ty);
    const p = { kind: a.kind, ab: a, tx, ty, target, dist: d, range, inRange: d >= range[0] && d <= range[1], valid: true, reason: '' };
    if (!p.inRange) p.reason = d < range[0] ? 'Too close (min range ' + range[0] + ')' : 'Out of range: ' + d + ' tiles, max ' + range[1];
    if (a.kind === 'attack') {
      if (!target || target.team === u.team) { p.valid = false; return p; }
      const h = hitChance(state, u, a, target, u.x, u.y);
      const r = dmgRange(u, a, target);
      p.hit = h.pct; p.mods = h.mods; p.base = h.base; p.dmgMin = r.min; p.dmgMax = r.max; p.notes = r.notes;
      p.kill = r.min >= target.hp; p.maybeKill = r.max >= target.hp;
      if (a.curse) p.effect = 'A hit also Curses the victim: -20% to hit until the Hexer acts again.';
    } else if (a.kind === 'aoe') {
      p.aoe = [];
      for (const t of aoeTiles(tx, ty)) {
        const o = G.unitAt(state.units, t.x, t.y);
        if (!o) continue;
        const r = aoeDamage(state, u, a, o, t.center);
        p.aoe.push({ unit: o, min: r.min, max: r.max, notes: r.notes, friendly: o.team === u.team, center: t.center, kill: r.min >= o.hp });
      }
    } else if (a.kind === 'heal') {
      if (!target || target.team !== u.team) { p.valid = false; return p; }
      p.heal = Math.min(a.amount + modsNow().heal, target.maxHp - target.hp);
    } else if (a.kind === 'mark') {
      if (!target || target.team === u.team) { p.valid = false; return p; }
      p.effect = 'Marked: +25% hit chance for every ally until your next turn.';
    } else if (a.kind === 'push') {
      if (!target || target.team === u.team) { p.valid = false; return p; }
      p.push = planPush(state, u, target);
    } else if (a.kind === 'shield') {
      p.allies = state.units.filter((o) => o.alive && o.team === u.team && G.manhattan(u.x, u.y, o.x, o.y) <= 1);
      p.power = 4 + modsNow().shield;
    }
    return p;
  }

  // Roll the dice and describe what happens as a list of events (state is NOT changed here).
  function plan(state, u, a, tx, ty) {
    const target = G.unitAt(state.units, tx, ty);
    if (a.kind === 'attack') {
      const h = hitChance(state, u, a, target, u.x, u.y);
      const r = dmgRange(u, a, target);
      const roll = R.int(1, 100);
      const hit = roll <= h.pct;
      const dmg = hit ? R.int(r.min, r.max) : 0;
      return [{ t: 'attack', src: u, dst: target, ab: a, hit, roll, pct: h.pct, mods: h.mods, dmg, notes: r.notes, kill: hit && dmg >= target.hp, curse: hit && !!a.curse }];
    }
    if (a.kind === 'aoe') {
      const hits = [];
      for (const t of aoeTiles(tx, ty)) {
        const o = G.unitAt(state.units, t.x, t.y);
        if (!o) continue;
        const r = aoeDamage(state, u, a, o, t.center);
        const dmg = R.int(r.min, r.max);
        hits.push({ dst: o, dmg, kill: dmg >= o.hp, notes: r.notes, center: t.center });
      }
      return [{ t: 'aoe', src: u, ab: a, cx: tx, cy: ty, hits }];
    }
    if (a.kind === 'heal') {
      return [{ t: 'heal', src: u, dst: target, amt: Math.min(a.amount + modsNow().heal, target.maxHp - target.hp) }];
    }
    if (a.kind === 'mark') return [{ t: 'mark', src: u, dst: target }];
    if (a.kind === 'push') return [planPush(state, u, target)];
    if (a.kind === 'shield') {
      const allies = state.units.filter((o) => o.alive && o.team === u.team && G.manhattan(u.x, u.y, o.x, o.y) <= 1);
      return [{ t: 'shield', src: u, dsts: allies, power: 4 + modsNow().shield }];
    }
    return [];
  }

  // Reduce HP; returns true when the unit died. Clears statuses the dead unit had cast.
  function applyDamage(state, unit, dmg) {
    unit.hp = Math.max(0, unit.hp - dmg);
    if (unit.team === 'e') state.stats.dealt += dmg; else state.stats.taken += dmg;
    if (unit.hp <= 0 && unit.alive) {
      unit.alive = false;
      unit.statuses = [];
      U.expireBySource(state.units, unit.id);
      if (unit.team === 'e') state.stats.kills++; else state.stats.lost++;
      return true;
    }
    return false;
  }

  function applyHeal(state, unit, amt) {
    unit.hp = Math.min(unit.maxHp, unit.hp + amt);
    if (unit.team === 'p') state.stats.healed += amt;
  }

  // Best single reason a shot missed: the biggest negative modifier, else bad luck.
  function missReason(ev) {
    let worst = null;
    for (const m of ev.mods) if (m.v < 0 && (!worst || m.v < worst.v)) worst = m;
    if (worst) return worst.label + ' ' + worst.v + '%';
    return 'Bad luck';
  }

  AB.combat = { rangeFor, rangeTiles, legalTargets, hitChance, dmgRange, aoeTiles, aoeDamage, planPush, preview, plan, applyDamage, applyHeal, missReason };
})(window.AB = window.AB || {});
