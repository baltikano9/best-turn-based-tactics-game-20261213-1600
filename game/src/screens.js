// screens.js - full-screen overlays: title, help, between-map upgrade pick, campaign victory and defeat.
// Each overlay registers its own clickable buttons in screens.buttons.
(function (AB) {
  'use strict';

  const D = AB.data;
  const L = D.LAYOUT;
  const P = D.PAL;
  const UI = AB.ui;
  const screens = { buttons: [] };

  function hovered(r, mouse) {
    return !!mouse && UI.inRect(r, mouse.x, mouse.y);
  }

  function btn(c, id, r, label, mouse, opt) {
    const o = opt || {};
    screens.buttons.push({ id, x: r.x, y: r.y, w: r.w, h: r.h, enabled: o.enabled !== false });
    UI.button(c, r, label, { primary: o.primary, enabled: o.enabled, hover: hovered(r, mouse), size: o.size });
  }

  function veil(c, alpha) {
    c.fillStyle = 'rgba(251,246,230,' + alpha + ')';
    c.fillRect(0, 0, L.W, L.H);
  }

  function token(c, cls, team, cx, cy, rad) {
    c.beginPath();
    c.arc(cx, cy, rad, 0, Math.PI * 2);
    c.fillStyle = team === 'p' ? '#eaf3ff' : '#ffe4df';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = team === 'p' ? '#2b66d9' : '#d6342c';
    c.stroke();
    AB.render.drawGlyph(c, cls, cx, cy, rad * 0.7, team === 'p' ? 1 : -1);
  }

  function rankOf(stats) {
    if (stats.lost === 0 && stats.rounds <= 22) return { letter: 'S', title: 'Ashen Marshal' };
    if (stats.lost <= 1) return { letter: 'A', title: 'Banner Captain' };
    if (stats.lost <= 3) return { letter: 'B', title: 'Sellsword' };
    return { letter: 'C', title: 'Survivor' };
  }

  // ---------------------------------------------------------------- title
  function drawTitle(c, state, mouse, time) {
    veil(c, 0.55);
    const x = 250;
    const y = 62;
    const w = 780;
    const h = 600;
    UI.panel(c, x, y, w, h, { r: 18, lw: 3 });
    UI.text(c, 'ASHEN BANNER', 640, y + 76, { size: 66, bold: true, align: 'center', color: '#243456', outline: P.gold });
    UI.text(c, 'A turn-based tactics campaign in three battles', 640, y + 112, { size: 20, align: 'center', color: P.inkSoft });
    const heroes = [['knight', 'Knight', 'Tank. Shield Wall guards friends.'], ['archer', 'Archer', 'Long range. Hills add reach.'], ['mage', 'Mage', 'Fireball blasts, Mark exposes.'], ['cleric', 'Cleric', 'Heals, or shoves foes in water.']];
    heroes.forEach((h2, i) => {
      const cx = x + 100 + i * 193;
      token(c, h2[0], 'p', cx, y + 175, 36);
      UI.text(c, h2[1], cx, y + 232, { size: 16, bold: true, align: 'center', color: P.ink });
      for (const [k, ln] of UI.wrap(c, h2[2], 170, 12, false).entries()) UI.text(c, ln, cx, y + 250 + k * 15, { size: 12, align: 'center', color: P.inkSoft });
    });
    UI.text(c, 'THE ASH WARBAND', 640, y + 306, { size: 13, bold: true, align: 'center', color: P.bad });
    ['raider', 'wolf', 'hexer', 'brute', 'captain'].forEach((k, i) => token(c, k, 'e', 640 - 2 * 74 + i * 74, y + 344, 26));
    const tips = [
      'Move on blue tiles. Strike inside the red outline.',
      'Hover a foe: hit %, damage and WHY (cover, hills, marks, flanks).',
      'Combine: Mark, then Archer. Shield Wall. Fireball. Shove into water.',
      'Defeat every foe to win a map, then pick 1 of 3 upgrades.'
    ];
    tips.forEach((t, i) => {
      c.fillStyle = P.gold;
      c.beginPath(); c.arc(x + 80, y + 410 + i * 28 - 5, 5, 0, Math.PI * 2); c.fill();
      UI.text(c, t, x + 98, y + 410 + i * 28, { size: 16, color: P.ink, maxW: w - 150 });
    });
    const pulse = 0.5 + 0.5 * Math.sin(time / 300);
    btn(c, 'start', { x: 640 - 180, y: y + 520 + pulse * 0, w: 360, h: 52 }, 'Begin Campaign  (Enter)', mouse, { primary: true, size: 20 });
    UI.text(c, 'Mouse to play. Keyboard: Tab, 1-2, Enter, Esc, Z, M.   H = help', 640, y + 590, { size: 12, align: 'center', color: P.inkSoft });
  }

  // ---------------------------------------------------------------- help
  function drawHelp(c, state, mouse) {
    veil(c, 0.7);
    const x = 300;
    const y = 100;
    UI.panel(c, x, y, 680, 520, { r: 16, lw: 3 });
    UI.text(c, 'HOW TO PLAY', 640, y + 48, { size: 30, bold: true, align: 'center', color: '#243456' });
    const rows = [
      ['Turns', 'Everyone acts in initiative order (sidebar). Each turn: move once, then act once.'],
      ['Move', 'Click a blue tile. Forest and hills cost 2. Water is impassable. Z undoes a move.'],
      ['Attack', 'Click a foe inside the red outline, then click again (or Enter) to confirm.'],
      ['Hit chance', 'Cover -20/-15%, hill +15%, forest in the way -15%, Marked +25%, flanked +10%.'],
      ['Combos', 'Mage Mark -> Archer shot. Knight Shield Wall. Cleric Shove into water kills.'],
      ['Fireball', 'Hits friends too! Burns foes standing in forest for +2.'],
      ['Keys', 'Tab = next target, 1/2 = ability, Enter = confirm or end turn, Esc = cancel, M = sound.']
    ];
    rows.forEach((r, i) => {
      UI.text(c, r[0], x + 30, y + 100 + i * 52, { size: 16, bold: true, color: P.goldDark });
      for (const [k, ln] of UI.wrap(c, r[1], 500, 14, false).entries()) UI.text(c, ln, x + 150, y + 100 + i * 52 + k * 18, { size: 14, color: P.ink });
    });
    btn(c, 'closehelp', { x: 640 - 90, y: y + 450, w: 180, h: 40 }, 'Got it  (H)', mouse, { primary: true, size: 16 });
  }

  // ---------------------------------------------------------------- upgrade pick
  function drawBetween(c, state, mouse) {
    veil(c, 0.6);
    const x = 190;
    const y = 70;
    const w = 900;
    UI.panel(c, x, y, w, 580, { r: 18, lw: 3 });
    UI.text(c, 'VICTORY', 640, y + 62, { size: 48, bold: true, align: 'center', color: '#243456', outline: P.gold });
    UI.text(c, state.map.name + ' cleared in ' + state.mapStats.rounds + ' rounds. Your heroes are patched up for the next battle.', 640, y + 96, { size: 16, align: 'center', color: P.inkSoft });
    const s = state.mapStats;
    UI.text(c, 'Foes defeated ' + s.kills + '     Damage dealt ' + s.dealt + '     Damage taken ' + s.taken + '     Heroes lost ' + s.lost, 640, y + 126, { size: 15, bold: true, align: 'center', color: P.ink });
    UI.text(c, 'CHOOSE ONE UPGRADE', 640, y + 170, { size: 18, bold: true, align: 'center', color: P.goldDark });
    state.choices.forEach((id, i) => {
      const up = D.UPGRADES.find((u) => u.id === id);
      const r = { x: x + 33 + i * 286, y: y + 190, w: 262, h: 280 };
      const hv = hovered(r, mouse);
      screens.buttons.push({ id: 'upgrade:' + i, x: r.x, y: r.y, w: r.w, h: r.h, enabled: true });
      UI.panel(c, r.x, r.y, r.w, r.h, { r: 14, fill: hv ? '#fff3c4' : '#ffffff', stroke: hv ? P.gold : '#3b4a6b', lw: hv ? 4 : 2 });
      c.beginPath(); c.arc(r.x + r.w / 2, r.y + 62, 40, 0, Math.PI * 2); c.fillStyle = '#243456'; c.fill();
      c.lineWidth = 4; c.strokeStyle = P.gold; c.stroke();
      UI.text(c, up.icon, r.x + r.w / 2, r.y + 63, { size: 26, bold: true, align: 'center', base: 'middle', color: P.gold });
      UI.text(c, up.name, r.x + r.w / 2, r.y + 136, { size: 22, bold: true, align: 'center', color: P.ink, maxW: r.w - 20 });
      for (const [k, ln] of UI.wrap(c, up.desc, r.w - 40, 15, false).entries()) UI.text(c, ln, r.x + r.w / 2, r.y + 168 + k * 20, { size: 15, align: 'center', color: P.inkSoft });
      UI.text(c, 'Press ' + (i + 1), r.x + r.w / 2, r.y + r.h - 20, { size: 14, bold: true, align: 'center', color: P.goldDark });
    });
    UI.text(c, 'Picked so far: ' + (state.picked.length ? state.picked.map((id) => D.UPGRADES.find((u) => u.id === id).name).join(', ') : 'none'), 640, y + 530, { size: 14, align: 'center', color: P.inkSoft, maxW: w - 40 });
  }

  // ---------------------------------------------------------------- campaign victory
  function drawVictory(c, state, mouse) {
    veil(c, 0.55);
    const x = 230;
    const y = 52;
    const w = 820;
    const h = 620;
    UI.panel(c, x, y, w, h, { r: 18, lw: 3 });
    UI.text(c, 'CAMPAIGN VICTORY', 640, y + 70, { size: 52, bold: true, align: 'center', color: '#243456', outline: P.gold });
    UI.text(c, 'The Ash Captain falls. The banner is yours.', 640, y + 104, { size: 18, align: 'center', color: P.inkSoft });
    const st = state.stats;
    const rk = rankOf(st);
    c.beginPath(); c.arc(x + 130, y + 235, 74, 0, Math.PI * 2); c.fillStyle = '#243456'; c.fill();
    c.lineWidth = 6; c.strokeStyle = P.gold; c.stroke();
    UI.text(c, rk.letter, x + 130, y + 242, { size: 96, bold: true, align: 'center', base: 'middle', color: P.gold });
    UI.text(c, rk.title, x + 130, y + 340, { size: 18, bold: true, align: 'center', color: P.ink });
    const acc = st.shots ? Math.round((st.hits / st.shots) * 100) : 0;
    const cells = [
      ['Battles won', '3 / 3'], ['Rounds fought', st.rounds], ['Foes defeated', st.kills],
      ['Damage dealt', st.dealt], ['Damage taken', st.taken], ['HP healed', st.healed],
      ['Drowned by Shove', st.drowned], ['Shot accuracy', acc + '%'], ['Heroes lost', st.lost]
    ];
    cells.forEach((cell, i) => {
      const cx = x + 270 + (i % 3) * 178;
      const cy = y + 150 + Math.floor(i / 3) * 76;
      UI.panel(c, cx, cy, 164, 62, { r: 10, shadow: false, fill: '#ffffff', lw: 1.5 });
      UI.text(c, String(cell[1]), cx + 82, cy + 32, { size: 28, bold: true, align: 'center', color: P.ink });
      UI.text(c, cell[0], cx + 82, cy + 52, { size: 12, align: 'center', color: P.inkSoft });
    });
    UI.text(c, 'UPGRADES CHOSEN', 640, y + 420, { size: 14, bold: true, align: 'center', color: P.goldDark });
    state.picked.forEach((id, i) => {
      const up = D.UPGRADES.find((u) => u.id === id);
      const cx = 640 + (i - (state.picked.length - 1) / 2) * 230;
      UI.panel(c, cx - 105, y + 436, 210, 52, { r: 10, shadow: false, fill: '#fff3c4', lw: 1.5 });
      UI.text(c, up.name, cx, y + 458, { size: 15, bold: true, align: 'center', color: P.ink });
      UI.text(c, up.desc, cx, y + 477, { size: 10, align: 'center', color: P.inkSoft, maxW: 196 });
    });
    ['knight', 'archer', 'mage', 'cleric'].forEach((k, i) => token(c, k, 'p', 640 - 1.5 * 70 + i * 70, y + 536, 26));
    btn(c, 'again', { x: 640 - 190, y: y + 566, w: 380, h: 40 }, 'Play Again  (Enter)', mouse, { primary: true, size: 18 });
  }

  // ---------------------------------------------------------------- defeat
  function drawDefeat(c, state, mouse) {
    veil(c, 0.6);
    const x = 330;
    const y = 160;
    UI.panel(c, x, y, 620, 380, { r: 18, lw: 3 });
    UI.text(c, 'DEFEAT', 640, y + 84, { size: 64, bold: true, align: 'center', color: P.bad, outline: '#ffffff' });
    UI.text(c, 'Your banner falls at ' + state.map.name + '.', 640, y + 126, { size: 18, align: 'center', color: P.inkSoft });
    const s = state.mapStats;
    UI.text(c, 'Rounds ' + s.rounds + '    Foes defeated ' + s.kills + '    Damage dealt ' + s.dealt + '    Damage taken ' + s.taken, 640, y + 166, { size: 15, bold: true, align: 'center', color: P.ink });
    UI.text(c, 'Tip: use cover, hold the hills, Mark a foe before the Archer fires.', 640, y + 204, { size: 14, align: 'center', color: P.inkSoft });
    btn(c, 'retry', { x: 640 - 170, y: y + 244, w: 340, h: 44 }, 'Retry this map  (Enter)', mouse, { primary: true, size: 18 });
    btn(c, 'totitle', { x: 640 - 170, y: y + 304, w: 340, h: 40 }, 'Back to title  (Esc)', mouse, { size: 16 });
  }

  function draw(c, state, mouse, time) {
    screens.buttons = [];
    if (state.phase === 'title') drawTitle(c, state, mouse, time);
    else if (state.phase === 'between') drawBetween(c, state, mouse);
    else if (state.phase === 'victory') drawVictory(c, state, mouse);
    else if (state.phase === 'defeat') drawDefeat(c, state, mouse);
    if (state.help) drawHelp(c, state, mouse);
  }

  function overlayActive(state) {
    return state.phase === 'title' || state.phase === 'between' || state.phase === 'victory' || state.phase === 'defeat' || !!state.help;
  }

  function buttonAt(x, y) {
    for (let i = screens.buttons.length - 1; i >= 0; i--) {
      const b = screens.buttons[i];
      if (b.enabled && UI.inRect(b, x, y)) return b.id;
    }
    return null;
  }

  AB.screens = { draw, overlayActive, buttonAt, rankOf, state: screens };
})(window.AB = window.AB || {});
