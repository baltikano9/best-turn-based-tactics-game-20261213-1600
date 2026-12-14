// game.js - the game state machine: campaign, maps, initiative queue, player actions, the animated enemy phase,
// event presentation (projectiles, floating text, deaths), win / lose and between-map upgrades.
(function (AB) {
  'use strict';

  const D = AB.data;
  const L = D.LAYOUT;
  const G = AB.grid;
  const U = AB.units;
  const C = AB.combat;
  const A = AB.anim;
  const R = AB.rng;
  const Snd = AB.audio;
  const Rn = AB.render;

  const ABORT = { aborted: true };

  function blankStats() {
    return { rounds: 0, kills: 0, dealt: 0, taken: 0, healed: 0, drowned: 0, shots: 0, hits: 0, lost: 0 };
  }

  const state = {
    phase: 'title', mapIndex: 0, map: null, units: [], round: 0, order: [], turnIdx: -1, active: null,
    selAbility: 0, mode: 'move', pending: null, hover: null, hoverUnit: null, busy: false, epoch: 0,
    mods: D.freshMods(), stats: blankStats(), mapStart: blankStats(), mapStats: blankStats(), picked: [], choices: [],
    msg: '', help: false, reach: null, dests: null, undo: null, seed: 1
  };
  AB.mods = state.mods;

  function say(t) {
    state.msg = t;
  }

  function guard(ep) {
    if (ep !== state.epoch) throw ABORT;
  }

  function curAbility() {
    const u = state.active;
    if (!u) return null;
    const abs = U.abilitiesOf(u);
    return abs[Math.min(state.selAbility, abs.length - 1)];
  }

  // ---------------------------------------------------------------- campaign and maps
  function setupMap(i) {
    A.clear();
    state.epoch++;
    state.mapIndex = i;
    const def = D.MAPS[i];
    state.map = G.load(def);
    U.resetIds();
    state.units = [];
    let n = 0;
    def.players.forEach((p) => state.units.push(U.create(p[0], 'p', p[1], p[2], state.mods, n++)));
    def.enemies.forEach((e) => state.units.push(U.create(e[0], 'e', e[1], e[2], state.mods, n++)));
    state.round = 0;
    state.order = state.units.slice().sort((a, b) => b.init - a.init);
    state.turnIdx = -1;
    state.active = null;
    state.pending = null;
    state.busy = false;
    state.reach = null;
    state.dests = null;
    state.undo = null;
    state.mapStart = Object.assign({}, state.stats);
    say(def.blurb);
  }

  function newCampaign(seed) {
    R.seed(seed);
    state.seed = seed;
    state.mods = D.freshMods();
    AB.mods = state.mods;
    state.stats = blankStats();
    state.picked = [];
    state.choices = [];
    setupMap(0);
  }

  function startCampaign(seed) {
    newCampaign(seed === undefined ? ((Date.now() ^ 0x9e3779b9) >>> 0) : seed);
    beginRound();
  }

  function toTitle() {
    newCampaign(state.seed);
    state.phase = 'title';
  }

  function snapshotMapStats() {
    const s = state.stats;
    const m = state.mapStart;
    state.mapStats = { rounds: s.rounds - m.rounds, kills: s.kills - m.kills, dealt: s.dealt - m.dealt, taken: s.taken - m.taken, healed: s.healed - m.healed, drowned: s.drowned - m.drowned, shots: s.shots - m.shots, hits: s.hits - m.hits, lost: s.lost - m.lost };
  }

  function retryMap() {
    state.stats = Object.assign({}, state.mapStart);
    setupMap(state.mapIndex);
    beginRound();
  }

  function chooseUpgrade(i) {
    const id = state.choices[i];
    const up = D.UPGRADES.find((x) => x.id === id);
    if (!up) return;
    up.apply(state.mods);
    state.picked.push(id);
    Snd.play('upgrade');
    setupMap(state.mapIndex + 1);
    beginRound();
  }

  // ---------------------------------------------------------------- turn queue
  function beginRound() {
    state.round++;
    state.stats.rounds++;
    state.order = state.units.filter((u) => u.alive).sort((a, b) => b.init - a.init);
    state.turnIdx = -1;
    const c = Rn.tileCenter(5, 0);
    A.float(c.x, c.y + 24, 'ROUND ' + state.round, '#f2b705', '', { life: 1400, big: true });
    advanceTurn();
  }

  function advanceTurn() {
    for (;;) {
      state.turnIdx++;
      if (state.turnIdx >= state.order.length) { beginRound(); return; }
      const u = state.order[state.turnIdx];
      if (u.alive) { startTurn(u); return; }
    }
  }

  function refreshReach() {
    const u = state.active;
    if (!u || u.moved || u.acted) { state.reach = null; state.dests = null; return; }
    state.reach = G.reachable(state.map, state.units, u, u.move);
    state.dests = G.destinations(state.reach, state.units);
  }

  function startTurn(u) {
    U.expireBySource(state.units, u.id);
    u.moved = false;
    u.acted = false;
    state.active = u;
    state.pending = null;
    state.undo = null;
    if (u.team === 'p') {
      state.phase = 'player';
      state.selAbility = 0;
      state.mode = 'move';
      state.busy = false;
      refreshReach();
      Snd.play('turn');
      say(u.name + ': move on a blue tile, then act. Hover a foe to preview.');
      const a = curAbility();
      if (a && a.target === 'self') state.pending = { x: u.x, y: u.y };
    } else {
      state.phase = 'enemy';
      state.reach = null;
      state.dests = null;
      state.mode = 'act';
      Snd.play('enemyTurn');
      runEnemyTurn(u);
    }
  }

  function endTurn() {
    if (state.phase !== 'player' || state.busy) return;
    state.pending = null;
    state.reach = null;
    state.dests = null;
    Snd.play('click');
    advanceTurn();
  }

  // ---------------------------------------------------------------- movement
  async function walk(u, path, ep) {
    for (const p of path) {
      if (p.x !== u.x) u.facing = p.x > u.x ? 1 : -1;
      Snd.play('step');
      const sx = u.vx;
      const sy = u.vy;
      await A.tween(125, (k) => { u.vx = sx + (p.x - sx) * k; u.vy = sy + (p.y - sy) * k; });
      guard(ep);
      u.x = p.x;
      u.y = p.y;
    }
  }

  function doMove(x, y) {
    const u = state.active;
    const path = G.pathTo(state.reach, x, y);
    if (!path || !path.length) return;
    const ep = state.epoch;
    state.busy = true;
    state.pending = null;
    state.undo = { x: u.x, y: u.y, facing: u.facing };
    walk(u, path, ep).then(() => {
      guard(ep);
      u.moved = true;
      state.reach = null;
      state.dests = null;
      state.mode = 'act';
      state.busy = false;
      const a = curAbility();
      if (a && a.target === 'self') state.pending = { x: u.x, y: u.y };
      say('Moved. Now pick a target inside the red outline, or press Enter to end your turn.');
    }).catch((e) => { if (e !== ABORT) throw e; });
  }

  function undoMove() {
    const u = state.active;
    if (state.phase !== 'player' || state.busy || !u || !u.moved || u.acted || !state.undo) return;
    u.x = state.undo.x; u.y = state.undo.y; u.vx = u.x; u.vy = u.y; u.facing = state.undo.facing;
    u.moved = false;
    state.undo = null;
    state.pending = null;
    state.mode = 'move';
    refreshReach();
    Snd.play('cancel');
    say('Move undone.');
  }

  // ---------------------------------------------------------------- presenting combat events
  async function kill(d) {
    Snd.play('die');
    const dc = Rn.tileCenter(d.x, d.y);
    A.burst(dc.x, dc.y, d.team === 'e' ? '#d6342c' : '#2b66d9', 14, 170);
    await A.tween(380, (k) => { d.fade = 1 - k; d.scale = 1 - 0.35 * k; });
    d.fade = 0;
  }

  function flash(d) {
    A.tween(240, (k) => { d.flash = 1 - k; });
  }

  function shake(d, amp) {
    A.tween(240, (k) => { d.ox = Math.sin(k * 22) * amp * (1 - k); });
  }

  function dodge(d, dirX) {
    A.tween(260, (k) => { d.ox = Math.sin(k * Math.PI) * 14 * dirX; });
  }

  async function presentAttack(ev, ep) {
    const s = ev.src;
    const d = ev.dst;
    const sc = Rn.tileCenter(s.x, s.y);
    const dc = Rn.tileCenter(d.x, d.y);
    const lx = (dc.x - sc.x) * 0.38;
    const ly = (dc.y - sc.y) * 0.38;
    const hex = ev.ab.id === 'hexbolt';
    if (ev.ab.ranged) {
      Snd.play(hex ? 'hex' : 'arrow');
      await A.projectile(sc.x, sc.y, dc.x, dc.y, 280, hex ? 'hex' : 'arrow');
    } else {
      Snd.play('swing');
      await A.tween(110, (k) => { s.ox = lx * k; s.oy = ly * k; });
    }
    guard(ep);
    if (s.team === 'p') { state.stats.shots++; if (ev.hit) state.stats.hits++; }
    if (ev.hit) {
      Snd.play('hit');
      flash(d);
      shake(d, 6);
      A.burst(dc.x, dc.y, '#ffcf5a', 10, 150);
      const died = C.applyDamage(state, d, ev.dmg);
      const sub = ev.notes.map((n) => n.label + ' ' + n.v).join(', ');
      A.float(dc.x, dc.y - 18, '-' + ev.dmg, '#ff5a4a', sub);
      say(s.name + ' hits ' + d.name + ' for ' + ev.dmg + ' (' + ev.pct + '% chance).' + (died ? ' ' + d.name + ' is defeated!' : ''));
      if (ev.curse && !died) {
        U.addStatus(d, 'curse', s.id);
        A.float(dc.x, dc.y + 14, 'CURSED', '#d58cf0', '-20% to hit');
      }
      if (died) await kill(d);
    } else {
      Snd.play('miss');
      const reason = C.missReason(ev);
      dodge(d, dc.x >= sc.x ? 1 : -1);
      A.float(dc.x, dc.y - 18, 'MISS', '#ffffff', reason + ' | rolled ' + ev.roll + ' vs ' + ev.pct);
      say(s.name + ' missed ' + d.name + ': ' + reason + '. Rolled ' + ev.roll + ', needed ' + ev.pct + ' or less.');
    }
    if (!ev.ab.ranged) await A.tween(130, (k) => { s.ox = lx * (1 - k); s.oy = ly * (1 - k); });
    s.ox = 0; s.oy = 0;
    guard(ep);
  }

  async function presentAoe(ev, ep) {
    const s = ev.src;
    const sc = Rn.tileCenter(s.x, s.y);
    const cc = Rn.tileCenter(ev.cx, ev.cy);
    Snd.play('fire');
    await A.projectile(sc.x, sc.y, cc.x, cc.y, 340, 'fire');
    guard(ep);
    A.ring(cc.x, cc.y, '#ff8a00', 110, 520);
    A.burst(cc.x, cc.y, '#ff8a00', 24, 220);
    const deaths = [];
    for (const h of ev.hits) {
      const d = h.dst;
      const dc = Rn.tileCenter(d.x, d.y);
      flash(d);
      shake(d, 6);
      const died = C.applyDamage(state, d, h.dmg);
      const sub = h.notes.map((n) => n.label + ' ' + (n.v > 0 ? '+' : '') + n.v).join(', ');
      A.float(dc.x, dc.y - 18, '-' + h.dmg, d.team === s.team ? '#ffb347' : '#ff5a4a', (d.team === s.team ? 'FRIENDLY FIRE ' : '') + sub);
      if (died) deaths.push(kill(d));
    }
    Snd.play('hit');
    say('Fireball bursts: ' + (ev.hits.length ? ev.hits.map((h) => h.dst.name + ' -' + h.dmg).join(', ') : 'nobody was caught') + '.');
    await Promise.all(deaths);
    await A.sleep(180);
    guard(ep);
  }

  async function presentHeal(ev, ep) {
    const d = ev.dst;
    const dc = Rn.tileCenter(d.x, d.y);
    Snd.play('heal');
    C.applyHeal(state, d, ev.amt);
    A.burst(dc.x, dc.y, '#5be08a', 16, 120);
    A.ring(dc.x, dc.y, '#5be08a', 50, 500);
    A.float(dc.x, dc.y - 18, '+' + ev.amt, '#5be08a', 'Mend');
    say(ev.src.name + ' mends ' + d.name + ' for ' + ev.amt + ' HP.');
    await A.sleep(420);
    guard(ep);
  }

  async function presentMark(ev, ep) {
    const d = ev.dst;
    const dc = Rn.tileCenter(d.x, d.y);
    Snd.play('mark');
    for (const o of state.units) o.statuses = o.statuses.filter((st) => !(st.id === 'mark' && st.src === ev.src.id));
    U.addStatus(d, 'mark', ev.src.id);
    A.ring(dc.x, dc.y, '#e8452c', 54, 500);
    A.float(dc.x, dc.y - 18, 'MARKED', '#ff6a50', 'Allies hit +25%');
    say(d.name + ' is Marked: every ally gets +25% to hit it until ' + ev.src.name + "'s next turn.");
    await A.sleep(450);
    guard(ep);
  }

  async function presentShield(ev, ep) {
    Snd.play('shield');
    for (const d of ev.dsts) {
      const dc = Rn.tileCenter(d.x, d.y);
      U.addStatus(d, 'shield', ev.src.id, ev.power);
      A.ring(dc.x, dc.y, '#2f7bff', 52, 500);
      A.float(dc.x, dc.y - 18, 'SHIELD', '#7fb0ff', '-' + ev.power + ' damage');
    }
    say('Shield Wall: ' + ev.dsts.map((d) => d.name).join(', ') + ' take -' + ev.power + ' damage until ' + ev.src.name + "'s next turn.");
    await A.sleep(480);
    guard(ep);
  }

  async function presentPush(ev, ep) {
    const d = ev.dst;
    const dc = Rn.tileCenter(d.x, d.y);
    Snd.play('push');
    if (ev.drown) {
      const sx = d.vx;
      const sy = d.vy;
      await A.tween(260, (k) => { d.vx = sx + (ev.to.x - sx) * k; d.vy = sy + (ev.to.y - sy) * k; });
      guard(ep);
      const wc = Rn.tileCenter(ev.to.x, ev.to.y);
      Snd.play('splash');
      A.ring(wc.x, wc.y, '#ffffff', 70, 600);
      A.burst(wc.x, wc.y, '#9fdcff', 22, 200);
      state.stats.drowned++;
      d.x = ev.to.x; d.y = ev.to.y;
      C.applyDamage(state, d, d.hp);
      A.float(wc.x, wc.y - 18, 'DROWNED!', '#7fd6ff', ev.text);
      say(d.name + ' is shoved into the water and drowns!');
      await A.tween(520, (k) => { d.fade = 1 - k; d.scale = 1 - 0.6 * k; });
      d.fade = 0;
    } else if (ev.to) {
      const sx = d.vx;
      const sy = d.vy;
      await A.tween(240, (k) => { d.vx = sx + (ev.to.x - sx) * k; d.vy = sy + (ev.to.y - sy) * k; });
      guard(ep);
      d.x = ev.to.x; d.y = ev.to.y;
      const wc = Rn.tileCenter(d.x, d.y);
      flash(d);
      const died = C.applyDamage(state, d, ev.dmg);
      A.float(wc.x, wc.y - 18, '-' + ev.dmg, '#ff5a4a', ev.text);
      say(ev.text + '.');
      if (died) await kill(d);
    } else {
      shake(d, 8);
      flash(d);
      Snd.play('hit');
      const died = C.applyDamage(state, d, ev.dmg);
      A.float(dc.x, dc.y - 18, '-' + ev.dmg, '#ff5a4a', ev.text);
      const deaths = [];
      if (died) deaths.push(kill(d));
      if (ev.collide) {
        const oc = Rn.tileCenter(ev.collide.x, ev.collide.y);
        flash(ev.collide);
        const od = C.applyDamage(state, ev.collide, ev.collideDmg);
        A.float(oc.x, oc.y - 18, '-' + ev.collideDmg, '#ffb347', 'Collision');
        if (od) deaths.push(kill(ev.collide));
      }
      say(ev.text + '.');
      await Promise.all(deaths);
    }
    await A.sleep(220);
    guard(ep);
  }

  async function present(ev, ep) {
    if (ev.t === 'attack') return presentAttack(ev, ep);
    if (ev.t === 'aoe') return presentAoe(ev, ep);
    if (ev.t === 'heal') return presentHeal(ev, ep);
    if (ev.t === 'mark') return presentMark(ev, ep);
    if (ev.t === 'shield') return presentShield(ev, ep);
    if (ev.t === 'push') return presentPush(ev, ep);
    return undefined;
  }

  async function performAction(u, a, tx, ty, ep) {
    u.acted = true;
    if (tx !== u.x) u.facing = tx > u.x ? 1 : -1;
    const events = C.plan(state, u, a, tx, ty);
    for (const ev of events) {
      await present(ev, ep);
      guard(ep);
    }
  }

  // ---------------------------------------------------------------- end of battle
  async function resolveEnd(ep) {
    const foes = U.list(state.units, 'e').length;
    const heroes = U.list(state.units, 'p').length;
    if (foes > 0 && heroes > 0) return false;
    state.busy = true;
    state.phase = 'ending';
    state.pending = null;
    state.active = null;
    state.reach = null;
    state.dests = null;
    await A.sleep(900);
    guard(ep);
    snapshotMapStats();
    if (foes === 0) {
      Snd.play('victory');
      if (state.mapIndex >= D.MAPS.length - 1) {
        state.phase = 'victory';
      } else {
        const pool = D.UPGRADES.filter((x) => state.picked.indexOf(x.id) < 0).map((x) => x.id);
        state.choices = R.shuffle(pool).slice(0, 3);
        state.phase = 'between';
      }
    } else {
      Snd.play('defeat');
      state.phase = 'defeat';
    }
    state.busy = false;
    return true;
  }

  // ---------------------------------------------------------------- player commands
  function selectAbility(i) {
    const u = state.active;
    if (state.phase !== 'player' || state.busy || !u || u.acted) return;
    const abs = U.abilitiesOf(u);
    if (i < 0 || i >= abs.length) return;
    state.selAbility = i;
    state.mode = 'act';
    state.pending = abs[i].target === 'self' ? { x: u.x, y: u.y } : null;
    Snd.play('select');
    say(abs[i].name + ': ' + abs[i].hint);
  }

  function setMoveMode() {
    const u = state.active;
    if (state.phase !== 'player' || state.busy || !u || u.moved || u.acted) return;
    state.mode = 'move';
    state.selAbility = 0;
    state.pending = null;
    Snd.play('cancel');
    say('Move mode: click a blue tile.');
  }

  function cancel() {
    if (state.pending) {
      const a = curAbility();
      state.pending = null;
      Snd.play('cancel');
      if (a && a.target === 'self') { state.mode = 'move'; state.selAbility = 0; }
      return;
    }
    const u = state.active;
    if (state.phase === 'player' && u && !u.moved && !u.acted && state.mode === 'act') setMoveMode();
  }

  function confirmAction() {
    if (state.phase !== 'player' || state.busy || !state.pending) return;
    const u = state.active;
    const a = curAbility();
    const t = state.pending;
    const p = C.preview(state, u, a, t.x, t.y);
    if (!p.valid) { say('That is not a valid target for ' + a.name + '.'); return; }
    if (!p.inRange) { say(p.reason + '. Move so the target is inside the red outline.'); Snd.play('cancel'); return; }
    const ep = state.epoch;
    state.pending = null;
    state.busy = true;
    state.reach = null;
    state.dests = null;
    performAction(u, a, t.x, t.y, ep)
      .then(async () => {
        await A.sleep(380);
        guard(ep);
        if (await resolveEnd(ep)) return;
        state.busy = false;
        advanceTurn();
      })
      .catch((e) => { if (e !== ABORT) throw e; });
  }

  function clickTile(x, y) {
    if (state.phase !== 'player' || state.busy) return;
    const u = state.active;
    if (!u || u.acted) return;
    const a = curAbility();
    const legal = C.legalTargets(state, u, a, u.x, u.y);
    const isLegal = legal.some((t) => t.x === x && t.y === y);
    const here = G.unitAt(state.units, x, y);
    const inDests = !!state.dests && state.dests.some((d) => d.x === x && d.y === y);
    if (inDests && !here && (state.mode === 'move' || !isLegal)) { doMove(x, y); return; }
    if (isLegal) {
      if (state.pending && state.pending.x === x && state.pending.y === y) { confirmAction(); return; }
      state.pending = { x, y };
      Snd.play('select');
      const p = C.preview(state, u, a, x, y);
      if (p.valid && !p.inRange) say(p.reason + '.');
      return;
    }
    if (here && here.team !== u.team && a.target === 'enemy') {
      const p = C.preview(state, u, a, x, y);
      say(p.reason ? p.reason + '. Move so it sits inside the red outline.' : 'Not a valid target.');
      Snd.play('cancel');
      return;
    }
    if (state.pending) { state.pending = null; Snd.play('cancel'); }
  }

  function cycleTarget(dir) {
    const u = state.active;
    if (state.phase !== 'player' || state.busy || !u || u.acted) return;
    const a = curAbility();
    if (a.target === 'self') return;
    let list = C.legalTargets(state, u, a, u.x, u.y);
    if (a.target === 'tile') list = list.filter((t) => { const o = G.unitAt(state.units, t.x, t.y); return o && o.team !== u.team; });
    list.sort((p, q) => (p.y - q.y) || (p.x - q.x));
    if (!list.length) { say('No target in range. Move closer, or press Enter to end the turn.'); Snd.play('cancel'); return; }
    let i = -1;
    if (state.pending) i = list.findIndex((t) => t.x === state.pending.x && t.y === state.pending.y);
    i = (i + dir + list.length) % list.length;
    state.pending = { x: list[i].x, y: list[i].y };
    state.hover = { x: list[i].x, y: list[i].y };
    Snd.play('select');
  }

  // ---------------------------------------------------------------- enemy phase
  async function runEnemyTurn(u) {
    const ep = state.epoch;
    state.busy = true;
    try {
      await A.sleep(420);
      guard(ep);
      const plan = AB.ai.decide(state, u);
      if (plan.path.length) { await walk(u, plan.path, ep); guard(ep); }
      if (plan.action) {
        say(u.name + ' uses ' + plan.action.ab.name + '...');
        await performAction(u, plan.action.ab, plan.action.tx, plan.action.ty, ep);
        guard(ep);
        await A.sleep(320);
      } else {
        say(u.name + (plan.path.length ? ' advances.' : ' holds position.'));
        await A.sleep(200);
      }
      guard(ep);
      if (await resolveEnd(ep)) return;
      state.busy = false;
      advanceTurn();
    } catch (e) {
      if (e !== ABORT) throw e;
    }
  }

  // ---------------------------------------------------------------- the per-frame view for renderer and HUD
  function tileInfoText(x, y) {
    const t = G.terrainAt(state.map, x, y);
    const o = G.unitAt(state.units, x, y);
    return t.name + ' (' + x + ',' + y + '): ' + t.desc + (o ? '   [' + o.name + ' ' + o.hp + '/' + o.maxHp + ']' : '');
  }

  function makeView() {
    const v = { moveTiles: null, rangeTiles: null, targets: null, aoe: null, path: null, pathStart: null, pathCost: 0, pending: null, hoverTile: state.hover, badges: null, hoverUnit: state.hoverUnit, activeId: state.active && state.active.alive ? state.active.id : null, preview: null, infoUnit: null, tileInfo: '' };
    const u = state.active;
    const hov = state.hover;
    if (state.phase === 'player' && u && u.alive && !state.busy && !u.acted) {
      const a = curAbility();
      const showMove = !u.moved && !!state.dests && !(state.mode === 'act' && a.target === 'tile');
      const hovDest = showMove && hov ? state.dests.find((d) => d.x === hov.x && d.y === hov.y) : null;
      let origin = { x: u.x, y: u.y };
      if (showMove) v.moveTiles = state.dests;
      if (hovDest) {
        origin = hovDest;
        v.path = G.pathTo(state.reach, hovDest.x, hovDest.y);
        v.pathStart = { x: u.x, y: u.y };
        v.pathCost = hovDest.cost;
      }
      if (a.target !== 'self') v.rangeTiles = C.rangeTiles(state, u, a, origin.x, origin.y);
      if (a.target === 'enemy' || a.target === 'ally') v.targets = C.legalTargets(state, u, a, u.x, u.y);
      if (a.target === 'ally') v.targetColor = 'rgba(31,157,85,0.95)';
      if (hovDest && a.kind === 'attack') {
        v.badges = [];
        for (const t of C.legalTargets(state, u, a, origin.x, origin.y)) {
          const tu = G.unitAt(state.units, t.x, t.y);
          if (tu) v.badges.push({ x: t.x, y: t.y, pct: C.hitChance(state, u, a, tu, origin.x, origin.y).pct });
        }
      }
      v.pending = state.pending;
      const focus = state.pending || (hov && !hovDest ? hov : null);
      if (a.target === 'self') {
        v.preview = C.preview(state, u, a, u.x, u.y);
      } else if (focus) {
        const here = G.unitAt(state.units, focus.x, focus.y);
        const relevant = a.target === 'tile' || (here && ((a.target === 'enemy' && here.team !== u.team) || (a.target === 'ally' && here.team === u.team)));
        if (relevant) {
          v.preview = C.preview(state, u, a, focus.x, focus.y);
          if (a.kind === 'aoe' && v.preview.inRange) v.aoe = C.aoeTiles(focus.x, focus.y);
        }
      }
    }
    if (!v.preview) {
      const under = hov ? G.unitAt(state.units, hov.x, hov.y) : null;
      v.infoUnit = state.hoverUnit || under || (state.phase === 'enemy' ? state.active : null);
    }
    if (hov && state.map) v.tileInfo = tileInfoText(hov.x, hov.y);
    return v;
  }

  AB.game = {
    state, makeView, say, curAbility, setupMap, newCampaign, startCampaign, toTitle, retryMap, chooseUpgrade, beginRound,
    endTurn, undoMove, selectAbility, setMoveMode, cancel, confirmAction, clickTile, cycleTarget, refreshReach, snapshotMapStats
  };
})(window.AB = window.AB || {});
