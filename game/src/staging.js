// staging.js - deterministic scenes for screenshots (?shot=play|start|mid|end). They build real game state, so what
// the picture shows is exactly what the game draws; nothing here is used in normal play.
(function (AB) {
  'use strict';

  const D = AB.data;
  const G = AB.game;
  const U = AB.units;
  const Rn = AB.render;
  const A = AB.anim;
  const st = G.state;

  function place(u, x, y) {
    u.x = x; u.y = y; u.vx = x; u.vy = y;
  }

  function unit(cls, team, nth) {
    return st.units.filter((u) => u.cls === cls && u.team === team)[nth || 0];
  }

  function remove(u) {
    u.alive = false; u.fade = 0; u.hp = 0;
  }

  // Put the round in mid-flight: `u` is the active unit of a round whose order is already sorted by initiative.
  function activate(u, round) {
    st.round = round;
    st.order = st.units.filter((x) => x.alive).sort((a, b) => b.init - a.init);
    st.turnIdx = st.order.indexOf(u);
    st.active = u;
    st.phase = u.team === 'p' ? 'player' : 'enemy';
    st.busy = false;
    st.pending = null;
    st.selAbility = 0;
    st.mode = 'move';
    u.moved = false;
    u.acted = false;
    G.refreshReach();
  }

  function holdFloat(x, y, text, color, sub) {
    const c = Rn.tileCenter(x, y);
    A.float(c.x, c.y - 4, text, color, sub, { hold: true });
  }

  // Hollow Ridge, round 3: the Archer is lined up on a Marked Raider hiding in a forest.
  function play() {
    G.setupMap(1);
    const knight = unit('knight', 'p');
    const archer = unit('archer', 'p');
    const mage = unit('mage', 'p');
    const cleric = unit('cleric', 'p');
    place(knight, 4, 3); place(archer, 3, 1); place(mage, 1, 3); place(cleric, 2, 4);
    knight.hp = 19; cleric.hp = 14;
    const brute = unit('brute', 'e');
    const raider = unit('raider', 'e', 0);
    const hexer = unit('hexer', 'e');
    const wolf = unit('wolf', 'e', 0);
    remove(unit('raider', 'e', 1));
    remove(unit('wolf', 'e', 1));
    place(raider, 5, 1); place(brute, 5, 4); place(hexer, 7, 2); place(wolf, 4, 5);
    brute.hp = 15; raider.hp = 8; wolf.hp = 6;
    U.addStatus(raider, 'mark', mage.id);
    U.addStatus(knight, 'shield', knight.id, 4);
    U.addStatus(cleric, 'curse', hexer.id);
    activate(archer, 3);
    st.pending = { x: 5, y: 1 };
    st.hover = { x: 5, y: 1 };
    G.say('Archer: the Mark (+25%) outweighs forest cover (-20%) and the trees in the way (-15%). Click again to fire.');
  }

  function start() {
    G.setupMap(0);
    st.phase = 'title';
    st.hover = null;
  }

  // Ashen Keep: the Mage lines a Fireball on the war-band's cluster; earlier floating text still on the board.
  function mid() {
    G.setupMap(2);
    const knight = unit('knight', 'p');
    const archer = unit('archer', 'p');
    const mage = unit('mage', 'p');
    const cleric = unit('cleric', 'p');
    place(knight, 6, 3); place(archer, 5, 4); place(mage, 4, 3); place(cleric, 5, 2);
    knight.hp = 20; archer.hp = 12;
    const wolf = unit('wolf', 'e');
    const captain = unit('captain', 'e');
    const brute = unit('brute', 'e');
    const raider = unit('raider', 'e');
    place(wolf, 8, 3);
    brute.hp = 19; captain.hp = 28;
    U.addStatus(captain, 'mark', mage.id);
    U.addStatus(knight, 'shield', knight.id, 4);
    activate(mage, 2);
    st.mode = 'act';
    st.selAbility = 0;
    st.hover = { x: 8, y: 3 };
    holdFloat(raider.x, raider.y, 'MISS', '#ffffff', 'Ruins cover -15% | rolled 82 vs 60');
    holdFloat(knight.x, knight.y, '-3', '#ff5a4a', 'Shield -4');
    holdFloat(captain.x, captain.y, 'MARKED', '#ff6a50', 'Allies hit +25%');
    G.say('Mage: one Fireball catches four foes. Marked Captain takes +2. Nobody friendly is in the blast.');
  }

  // Campaign finished: stats and chosen upgrades.
  function end() {
    G.setupMap(2);
    D.UPGRADES.filter((x) => x.id === 'whetstone' || x.id === 'bulwark').forEach((up) => { up.apply(st.mods); st.picked.push(up.id); });
    const places = { knight: [7, 3], archer: [5, 2], mage: [5, 4], cleric: [6, 4] };
    for (const u of st.units) {
      if (u.team === 'e') remove(u);
      else place(u, places[u.cls][0], places[u.cls][1]);
    }
    unit('knight', 'p').hp = 17;
    unit('archer', 'p').hp = 9;
    st.stats = { rounds: 19, kills: 17, dealt: 318, taken: 96, healed: 41, drowned: 2, shots: 33, hits: 24, lost: 0 };
    st.mapStats = { rounds: 7, kills: 6, dealt: 120, taken: 31, healed: 12, drowned: 1, shots: 11, hits: 8, lost: 0 };
    st.order = [];
    st.active = null;
    st.phase = 'victory';
    G.say('Campaign complete.');
  }

  function stage(name, seed) {
    G.newCampaign(seed);
    if (name === 'play') play();
    else if (name === 'mid') mid();
    else if (name === 'end') end();
    else start();
    AB.input.mouse.x = -1;
    AB.input.mouse.y = -1;
  }

  AB.staging = { stage };
})(window.AB = window.AB || {});
