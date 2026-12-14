// hud.js - everything around the board: top bar, turn-order sidebar, active-unit panel with ability buttons,
// the damage preview panel (hit %, damage, every modifier with its reason) and the message bar.
(function (AB) {
  'use strict';

  const D = AB.data;
  const L = D.LAYOUT;
  const P = D.PAL;
  const UI = AB.ui;
  const C = AB.combat;
  const U = AB.units;

  const hud = { buttons: [], orderRects: [] };
  const STATUS_COLOR = { mark: '#e8452c', shield: '#2f7bff', curse: '#8b2fa8' };
  const STATUS_LETTER = { mark: 'M', shield: 'S', curse: 'C' };

  function hovered(r, mouse) {
    return !!mouse && UI.inRect(r, mouse.x, mouse.y);
  }

  function addButton(c, id, r, label, mouse, opt) {
    const o = opt || {};
    hud.buttons.push({ id, x: r.x, y: r.y, w: r.w, h: r.h, enabled: o.enabled !== false });
    UI.button(c, r, label, { enabled: o.enabled, primary: o.primary, hover: hovered(r, mouse), size: o.size });
  }

  function portrait(c, u, cx, cy, rad) {
    const player = u.team === 'p';
    c.beginPath();
    c.arc(cx, cy, rad, 0, Math.PI * 2);
    c.fillStyle = player ? '#eaf3ff' : '#ffe4df';
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = player ? '#2b66d9' : '#d6342c';
    c.stroke();
    AB.render.drawGlyph(c, u.cls, cx, cy, rad * 0.68, u.facing);
  }

  // ---------------------------------------------------------------- top bar
  function drawTopBar(c, state, mouse) {
    c.fillStyle = '#243456';
    c.fillRect(0, 0, L.W, 52);
    c.fillStyle = P.gold;
    c.fillRect(0, 50, L.W, 3);
    UI.text(c, 'ASHEN BANNER', 18, 33, { size: 24, bold: true, color: P.gold });
    const map = state.map;
    UI.text(c, 'Map ' + (state.mapIndex + 1) + '/3 - ' + (map ? map.name : ''), 214, 32, { size: 16, bold: true, color: '#e8eefc' });
    let label = '';
    let color = '#ffffff';
    if (state.phase === 'player' && state.active) { label = 'ROUND ' + state.round + '   YOUR TURN: ' + state.active.name.toUpperCase(); color = '#9be7b4'; }
    else if (state.phase === 'enemy' && state.active) { label = 'ROUND ' + state.round + '   ENEMY PHASE: ' + state.active.name.toUpperCase(); color = '#ffb3a8'; }
    else if (state.phase === 'victory' || state.phase === 'between') { label = 'VICTORY'; color = P.gold; }
    else if (state.phase === 'defeat') { label = 'DEFEAT'; color = '#ffb3a8'; }
    UI.text(c, label, 700, 33, { size: 17, bold: true, align: 'center', color, maxW: 440 });
    const foes = state.units.filter((u) => u.team === 'e' && u.alive).length;
    const allies = state.units.filter((u) => u.team === 'p' && u.alive).length;
    UI.text(c, 'Heroes ' + allies + '   Foes ' + foes, 1040, 32, { size: 14, bold: true, align: 'right', color: '#e8eefc' });
    const r = { x: 1100, y: 9, w: 80, h: 34 };
    addButton(c, 'mute', r, AB.audio.isMuted() ? 'Sound off' : 'Sound on', mouse, { size: 13 });
    const r2 = { x: 1188, y: 9, w: 78, h: 34 };
    addButton(c, 'help', r2, 'Help (H)', mouse, { size: 13 });
  }

  // ---------------------------------------------------------------- turn order
  function drawOrder(c, state, view, mouse) {
    const x = L.PX;
    const y = 60;
    const w = L.PW;
    UI.panel(c, x, y, w, 270);
    UI.text(c, 'TURN ORDER', x + 14, y + 20, { size: 14, bold: true, color: P.inkSoft });
    UI.text(c, 'Round ' + Math.max(1, state.round), x + 132, y + 20, { size: 14, bold: true, color: P.ink });
    UI.text(c, 'HP', x + 232, y + 20, { size: 10, bold: true, color: P.inkSoft, align: 'center' });
    UI.text(c, 'INIT', x + w - 20, y + 20, { size: 10, bold: true, color: P.inkSoft, align: 'center' });
    hud.orderRects = [];
    const rows = state.order.filter((u) => u.alive);
    rows.forEach((u, i) => {
      const ry = y + 28 + i * 21;
      const r = { x: x + 8, y: ry, w: w - 16, h: 20 };
      const idxInOrder = state.order.indexOf(u);
      const done = idxInOrder < state.turnIdx;
      const isActive = state.active === u && (state.phase === 'player' || state.phase === 'enemy');
      const isHover = view.hoverUnit === u;
      c.save();
      c.globalAlpha = done && !isActive ? 0.5 : 1;
      UI.rr(c, r.x, r.y, r.w, r.h, 6);
      c.fillStyle = isActive ? '#fff0b3' : isHover ? '#eaf3ff' : '#ffffff';
      c.fill();
      c.lineWidth = isActive ? 2.5 : 1;
      c.strokeStyle = isActive ? P.gold : '#cfc8b0';
      c.stroke();
      c.fillStyle = u.team === 'p' ? '#2b66d9' : '#d6342c';
      c.fillRect(r.x + 1, r.y + 3, 4, r.h - 6);
      portrait(c, u, r.x + 20, r.y + 10, 9);
      UI.text(c, u.name, r.x + 36, r.y + 14.5, { size: 13, bold: true, color: P.ink, maxW: 96 });
      UI.text(c, u.hp + '/' + u.maxHp, r.x + 150, r.y + 14.5, { size: 12, color: P.ink, align: 'right' });
      UI.bar(c, r.x + 156, r.y + 6, 56, 8, u.hp / u.maxHp, UI.hpColor(u.hp / u.maxHp));
      let k = 0;
      for (const s of u.statuses) {
        const sx = r.x + 220 + k * 15;
        c.fillStyle = STATUS_COLOR[s.id];
        UI.rr(c, sx, r.y + 4, 13, 12, 3);
        c.fill();
        UI.text(c, STATUS_LETTER[s.id], sx + 6.5, r.y + 10.5, { size: 9, bold: true, color: '#fff', align: 'center', base: 'middle' });
        k++;
      }
      c.beginPath();
      c.arc(r.x + r.w - 14, r.y + 10, 9, 0, Math.PI * 2);
      c.fillStyle = isActive ? P.gold : '#243456';
      c.fill();
      UI.text(c, String(Math.floor(u.init)), r.x + r.w - 14, r.y + 10.5, { size: 11, bold: true, color: isActive ? P.ink : '#fff', align: 'center', base: 'middle' });
      c.restore();
      if (isActive) UI.text(c, '>', r.x - 1, r.y + 14, { size: 13, bold: true, color: P.goldDark });
      hud.orderRects.push({ x: r.x, y: r.y, w: r.w, h: r.h, unit: u });
    });
    // Next round preview strip.
    const next = state.units.filter((u) => u.alive).sort((a, b) => b.init - a.init);
    UI.text(c, 'NEXT', x + 14, y + 255, { size: 11, bold: true, color: P.inkSoft });
    next.forEach((u, i) => portrait(c, u, x + 62 + i * 29, y + 251, 11));
  }

  // ---------------------------------------------------------------- active unit panel
  function drawUnitPanel(c, state, mouse) {
    const x = L.PX;
    const y = 338;
    const w = L.PW;
    UI.panel(c, x, y, w, 100);
    const u = state.active;
    if (!u || !u.alive || (state.phase !== 'player' && state.phase !== 'enemy')) {
      UI.text(c, 'Waiting...', x + 16, y + 50, { size: 16, color: P.inkSoft });
      return;
    }
    portrait(c, u, x + 30, y + 34, 21);
    UI.text(c, u.name, x + 60, y + 24, { size: 18, bold: true, color: P.ink });
    UI.text(c, state.phase === 'player' ? 'YOUR TURN' : 'ENEMY TURN', x + w - 14, y + 22, { size: 12, bold: true, align: 'right', color: state.phase === 'player' ? P.good : P.bad });
    UI.bar(c, x + 60, y + 31, 130, 10, u.hp / u.maxHp, UI.hpColor(u.hp / u.maxHp));
    UI.text(c, 'HP ' + u.hp + '/' + u.maxHp, x + 198, y + 40, { size: 12, bold: true, color: P.ink });
    UI.text(c, 'Move ' + u.move + '   Init ' + Math.floor(u.init) + (u.moved ? '   (moved)' : '') + (u.acted ? '   (acted)' : ''), x + 60, y + 56, { size: 12, color: P.inkSoft });
    if (state.phase === 'player') {
      const abs = U.abilitiesOf(u);
      const bw = 117;
      const by = y + 62;
      abs.forEach((a, i) => {
        const r = { x: x + 8 + i * (bw + 6), y: by, w: bw, h: 32 };
        const selected = state.selAbility === i;
        addButton(c, 'ability:' + i, r, (i + 1) + '  ' + a.name, mouse, { enabled: !u.acted && !state.busy, primary: selected && !u.acted, size: 13 });
      });
      if (abs.length < 2) {
        const r = { x: x + 8 + abs.length * (bw + 6), y: by, w: bw, h: 32 };
        addButton(c, 'movemode', r, 'Move  (Esc)', mouse, { enabled: !u.moved && !u.acted && !state.busy, primary: state.mode === 'move' && !u.moved, size: 13 });
      }
      addButton(c, 'endturn', { x: x + 8 + 2 * (bw + 6), y: by, w: bw, h: 32 }, 'End Turn  (Enter)', mouse, { enabled: !state.busy, size: 13 });
    } else {
      const a = U.abilitiesOf(u)[0];
      UI.text(c, a.name + '  -  ' + D.CLASSES[u.cls].role, x + 14, y + 84, { size: 13, bold: true, color: P.ink, maxW: w - 28 });
    }
  }

  // ---------------------------------------------------------------- preview panel
  function modRow(c, x, y, w, label, v, size) {
    const good = v > 0;
    UI.text(c, label, x, y, { size: size || 14, color: P.ink });
    UI.text(c, (good ? '+' : '') + v + '%', x + w, y, { size: size || 14, bold: true, align: 'right', color: good ? P.good : P.bad });
  }

  function hitColor(p) {
    return p >= 70 ? P.good : p >= 45 ? P.warn : P.bad;
  }

  function targetHeader(c, x, y, w, t, afterMin, afterMax, map) {
    portrait(c, t, x + 18, y + 18, 17);
    UI.text(c, t.name, x + 44, y + 15, { size: 16, bold: true, color: P.ink });
    const tt = AB.grid.terrainAt(map, t.x, t.y);
    UI.text(c, 'on ' + tt.name, x + 44, y + 31, { size: 12, color: P.inkSoft });
    UI.bar(c, x + 150, y + 8, w - 150, 12, t.hp / t.maxHp, UI.hpColor(t.hp / t.maxHp));
    let s = 'HP ' + t.hp + '/' + t.maxHp;
    if (afterMin !== undefined) s += '  ->  ' + Math.max(0, t.hp - afterMax) + (afterMin !== afterMax ? '-' + Math.max(0, t.hp - afterMin) : '') + ' if hit';
    UI.text(c, s, x + 150, y + 36, { size: 12, bold: true, color: P.ink, maxW: w - 150 });
  }

  function drawPreview(c, state, view, mouse) {
    const x = L.PX;
    const y = 446;
    const w = L.PW;
    const h = 238;
    UI.panel(c, x, y, w, h);
    const ix = x + 14;
    const iw = w - 28;
    const p = view.preview;
    const u = state.active;
    if (p && p.valid && u && state.phase === 'player') {
      UI.text(c, p.ab.name.toUpperCase(), ix, y + 20, { size: 14, bold: true, color: P.goldDark });
      UI.text(c, 'Distance ' + p.dist + '   Range ' + p.range[0] + '-' + p.range[1], x + w - 14, y + 20, { size: 12, align: 'right', color: P.inkSoft });
      let cy = y + 30;
      if (p.kind === 'attack') {
        targetHeader(c, ix, cy, iw, p.target, p.dmgMin, p.dmgMax, state.map);
        cy += 54;
        UI.text(c, 'HIT ' + p.hit + '%', ix, cy + 18, { size: 32, bold: true, color: hitColor(p.hit) });
        UI.text(c, 'DMG ' + p.dmgMin + (p.dmgMax !== p.dmgMin ? '-' + p.dmgMax : ''), ix + 150, cy + 16, { size: 22, bold: true, color: P.ink });
        if (p.maybeKill) UI.text(c, p.kill ? 'LETHAL' : 'CAN KILL', x + w - 14, cy + 16, { size: 14, bold: true, color: P.bad, align: 'right' });
        cy += 34;
        UI.text(c, 'Base ' + p.base + '%', ix, cy + 12, { size: 13, color: P.inkSoft });
        cy += 16;
        for (const m of p.mods.slice(0, 6)) { modRow(c, ix, cy + 12, iw, m.label, m.v, 13); cy += 16; }
        for (const n of p.notes) { UI.text(c, n.label, ix, cy + 12, { size: 13, color: P.ink }); UI.text(c, n.v + ' dmg', ix + iw, cy + 12, { size: 13, bold: true, align: 'right', color: P.bad }); cy += 16; }
        if (p.effect && cy < y + h - 56) { for (const ln of UI.wrap(c, p.effect, iw, 12, false).slice(0, 2)) { UI.text(c, ln, ix, cy + 12, { size: 12, color: '#6a2a88' }); cy += 14; } }
      } else if (p.kind === 'aoe') {
        UI.text(c, 'Centre ' + p.tx + ',' + p.ty + '. Blast hits every unit marked:', ix, cy + 12, { size: 12, color: P.inkSoft });
        cy += 20;
        if (p.aoe.length === 0) UI.text(c, 'Nobody inside the blast.', ix, cy + 14, { size: 14, color: P.inkSoft });
        for (const e of p.aoe.slice(0, 6)) {
          const col = e.friendly ? P.bad : P.ink;
          UI.text(c, (e.friendly ? 'FRIENDLY FIRE  ' : '') + e.unit.name + (e.center ? ' (centre)' : ''), ix, cy + 14, { size: 14, bold: true, color: col, maxW: iw - 90 });
          UI.text(c, e.min + (e.max !== e.min ? '-' + e.max : '') + ' dmg' + (e.kill ? ' KO' : ''), ix + iw, cy + 14, { size: 14, bold: true, align: 'right', color: col });
          const extra = e.notes.map((n) => n.label + ' ' + (n.v > 0 ? '+' : '') + n.v).join(', ');
          if (extra) { UI.text(c, extra, ix + 10, cy + 28, { size: 11, color: P.inkSoft }); cy += 14; }
          cy += 22;
        }
      } else if (p.kind === 'heal') {
        targetHeader(c, ix, cy, iw, p.target, undefined, undefined, state.map);
        cy += 56;
        UI.text(c, 'Heals +' + p.heal + ' HP', ix, cy + 18, { size: 26, bold: true, color: P.good });
        UI.text(c, '-> ' + Math.min(p.target.maxHp, p.target.hp + p.heal) + '/' + p.target.maxHp, ix + iw, cy + 18, { size: 16, bold: true, align: 'right', color: P.ink });
      } else if (p.kind === 'mark') {
        targetHeader(c, ix, cy, iw, p.target, undefined, undefined, state.map);
        cy += 56;
        UI.text(c, 'Always lands.', ix, cy + 14, { size: 15, bold: true, color: P.ink });
        for (const ln of UI.wrap(c, p.effect, iw, 13, false)) { cy += 18; UI.text(c, ln, ix, cy + 14, { size: 13, color: '#9a2a1c' }); }
      } else if (p.kind === 'push') {
        targetHeader(c, ix, cy, iw, p.target, p.push.dmg, p.push.dmg, state.map);
        cy += 56;
        const doom = p.push.drown || p.push.kill;
        for (const ln of UI.wrap(c, p.push.text, iw, 17, true)) { UI.text(c, ln, ix, cy + 18, { size: 17, bold: true, color: doom ? P.bad : P.ink }); cy += 22; }
        if (p.push.kill && !p.push.drown) UI.text(c, 'Lethal!', ix, cy + 18, { size: 15, bold: true, color: P.bad });
      } else if (p.kind === 'shield') {
        for (const ln of UI.wrap(c, p.allies.length + ' unit(s) shielded: -' + p.power + ' damage from every hit until the Knight acts again.', iw, 14, false)) { UI.text(c, ln, ix, cy + 18, { size: 14, color: P.ink }); cy += 18; }
        cy += 6;
        UI.text(c, p.allies.map((a) => a.name).join(', '), ix, cy + 16, { size: 13, bold: true, color: '#1e5cc8', maxW: iw });
      }
      if (!p.inRange) {
        UI.rr(c, ix, y + h - 62, iw, 24, 6);
        c.fillStyle = '#ffe1dc'; c.fill();
        UI.text(c, p.reason + ' - move so it sits inside the red outline.', ix + 8, y + h - 50, { size: 12, bold: true, color: P.bad, base: 'middle', maxW: iw - 16 });
      }
      if (view.pending) {
        addButton(c, 'confirm', { x: ix, y: y + h - 34, w: iw - 92, h: 28 }, 'Confirm  (Enter / click again)', mouse, { primary: true, size: 13, enabled: !state.busy });
        addButton(c, 'cancel', { x: ix + iw - 86, y: y + h - 34, w: 86, h: 28 }, 'Cancel (Esc)', mouse, { size: 12 });
      } else if (p.inRange) {
        UI.text(c, 'Click the target to select it, click again to confirm.', ix, y + h - 14, { size: 12, color: P.inkSoft, maxW: iw });
      }
      return;
    }
    // Info mode: describe a unit or give a hint.
    const info = view.infoUnit;
    if (info) {
      portrait(c, info, ix + 22, y + 34, 22);
      UI.text(c, info.name, ix + 54, y + 28, { size: 18, bold: true, color: P.ink });
      UI.text(c, D.CLASSES[info.cls].role, ix + 54, y + 46, { size: 12, color: P.inkSoft, maxW: iw - 56 });
      UI.bar(c, ix, y + 64, iw, 12, info.hp / info.maxHp, UI.hpColor(info.hp / info.maxHp));
      UI.text(c, 'HP ' + info.hp + '/' + info.maxHp + '    Move ' + info.move + '    Init ' + Math.floor(info.init), ix, y + 94, { size: 13, bold: true, color: P.ink });
      let cy = y + 110;
      for (const a of U.abilitiesOf(info)) {
        const hint = a.hint || (a.hit + '% base, ' + a.dmg[0] + '-' + a.dmg[1] + ' dmg, range ' + a.range[0] + '-' + a.range[1]);
        UI.text(c, a.name, ix, cy + 12, { size: 13, bold: true, color: P.ink });
        for (const ln of UI.wrap(c, hint, iw, 12, false).slice(0, 2)) { cy += 14; UI.text(c, ln, ix, cy + 12, { size: 12, color: P.inkSoft }); }
        cy += 20;
      }
      for (const s of info.statuses) { UI.text(c, D.STATUS[s.id].name + ': ' + D.STATUS[s.id].desc, ix, cy + 12, { size: 12, bold: true, color: STATUS_COLOR[s.id] }); cy += 16; }
      return;
    }
    UI.text(c, 'PREVIEW', ix, y + 22, { size: 14, bold: true, color: P.goldDark });
    const lines = state.phase === 'enemy'
      ? ['Enemy phase: watch each foe move and strike.', 'Hover any unit for details.']
      : ['Hover a foe to preview hit chance and damage.', 'Every modifier is listed with its reason: cover, high ground, marks, flanking.', 'Blue tiles = where you can move. Red outline = attack range.']
    ;
    let cy = y + 36;
    for (const t of lines) for (const ln of UI.wrap(c, t, iw, 14, false)) { UI.text(c, ln, ix, cy + 12, { size: 14, color: P.ink }); cy += 20; }
  }

  // ---------------------------------------------------------------- bottom bar
  function drawBottom(c, state, view) {
    c.fillStyle = '#243456';
    c.fillRect(0, 690, L.W, 30);
    let msg = state.msg || '';
    if (view.tileInfo) msg = view.tileInfo;
    UI.text(c, msg, 16, 710, { size: 14, bold: true, color: '#fff3c4', maxW: 880 });
    UI.text(c, 'Tab target   1-2 ability   Enter end turn   Esc cancel   Z undo move   M sound', L.W - 14, 710, { size: 12, align: 'right', color: '#c9d4f0', maxW: 360 });
  }

  function draw(c, state, view, mouse) {
    hud.buttons = [];
    drawTopBar(c, state, mouse);
    drawOrder(c, state, view, mouse);
    drawUnitPanel(c, state, mouse);
    drawPreview(c, state, view, mouse);
    drawBottom(c, state, view);
  }

  function buttonAt(x, y) {
    for (let i = hud.buttons.length - 1; i >= 0; i--) {
      const b = hud.buttons[i];
      if (b.enabled && UI.inRect(b, x, y)) return b.id;
    }
    return null;
  }

  function unitRowAt(x, y) {
    for (const r of hud.orderRects) if (UI.inRect(r, x, y)) return r.unit;
    return null;
  }

  AB.hud = { draw, buttonAt, unitRowAt, state: hud, portrait };
})(window.AB = window.AB || {});
