// render-board.js - draws the battlefield: terrain art, overlays (move / range / path / blast), unit tokens
// with class silhouettes, status chips, HP bars and floating combat text.
(function (AB) {
  'use strict';

  const D = AB.data;
  const L = D.LAYOUT;
  const T = L.T;
  const UI = AB.ui;

  const GROUND = {
    '.': ['#a8da6c', '#9ccf60'], f: ['#82c25e', '#78b856'], h: ['#dfca88', '#d6c17c'],
    w: ['#6bbfeb', '#60b5e6'], r: ['#d6cfbb', '#ccc5b1'], d: ['#eddeb0', '#e6d5a4']
  };

  function hash(x, y) {
    return ((x * 73856093) ^ (y * 19349663)) >>> 0;
  }

  function tileCenter(x, y) {
    return { x: L.BX + (x + 0.5) * T, y: L.BY + (y + 0.5) * T };
  }

  function tileAt(px, py) {
    const x = Math.floor((px - L.BX) / T);
    const y = Math.floor((py - L.BY) / T);
    if (x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS) return null;
    return { x, y };
  }

  // ---------------------------------------------------------------- small shape helpers
  function poly(c, pts, fill, stroke, lw) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.5; c.stroke(); }
  }

  function circ(c, x, y, r, fill, stroke, lw) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.5; c.stroke(); }
  }

  function ell(c, x, y, rx, ry, fill, stroke, lw) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.5; c.stroke(); }
  }

  function line(c, x0, y0, x1, y1, color, lw) {
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.stroke();
  }

  // ---------------------------------------------------------------- terrain
  function pine(c, x, y, s) {
    c.fillStyle = '#7a4a1f';
    c.fillRect(x - 2 * s, y + 6 * s, 4 * s, 7 * s);
    poly(c, [[x, y - 16 * s], [x - 11 * s, y + 2 * s], [x + 11 * s, y + 2 * s]], '#2f8a3f', '#1f5a2a', 1.5);
    poly(c, [[x, y - 8 * s], [x - 13 * s, y + 9 * s], [x + 13 * s, y + 9 * s]], '#3fa44f', '#1f5a2a', 1.5);
  }

  function tuft(c, x, y) {
    c.strokeStyle = 'rgba(52,112,36,0.55)';
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(x + i * 4, y);
      c.lineTo(x + i * 6, y - 6 - (i === 0 ? 3 : 0));
      c.stroke();
    }
  }

  function drawTile(c, m, x, y, time) {
    const px = L.BX + x * T;
    const py = L.BY + y * T;
    const ch = m.tiles[y][x];
    const alt = (x + y) % 2 === 0 ? 0 : 1;
    const h = hash(x, y);
    c.fillStyle = GROUND[ch][alt];
    c.fillRect(px, py, T, T);

    if (ch === '.') {
      tuft(c, px + T * (0.2 + 0.55 * ((h % 7) / 7)), py + T * (0.35 + 0.4 * (((h >> 3) % 7) / 7)));
      if (h % 3 === 0) tuft(c, px + T * 0.75, py + T * 0.3);
    } else if (ch === 'f') {
      pine(c, px + T * 0.27, py + T * 0.42, 1);
      pine(c, px + T * 0.72, py + T * 0.36, 0.9);
      pine(c, px + T * 0.5, py + T * 0.72, 1.1);
    } else if (ch === 'h') {
      c.beginPath();
      c.ellipse(px + T * 0.36, py + T * 0.7, T * 0.3, T * 0.24, 0, Math.PI, Math.PI * 2);
      c.closePath();
      c.fillStyle = '#c9ad60'; c.fill(); c.strokeStyle = '#8f7430'; c.lineWidth = 2; c.stroke();
      c.beginPath();
      c.ellipse(px + T * 0.62, py + T * 0.74, T * 0.34, T * 0.38, 0, Math.PI, Math.PI * 2);
      c.closePath();
      c.fillStyle = '#d8bd6c'; c.fill(); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 3;
      c.beginPath(); c.arc(px + T * 0.62, py + T * 0.74, T * 0.26, Math.PI * 1.15, Math.PI * 1.55); c.stroke();
      poly(c, [[px + T * 0.86, py + T * 0.2], [px + T * 0.78, py + T * 0.34], [px + T * 0.94, py + T * 0.34]], '#8f7430');
    } else if (ch === 'w') {
      c.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        c.beginPath();
        for (let i = 0; i <= 8; i++) {
          const xx = px + T * 0.1 + (T * 0.8 * i) / 8;
          const yy = py + T * (0.34 + 0.34 * k) + Math.sin(time / 520 + i * 0.9 + x + y * 2 + k * 2) * 3;
          if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
        }
        c.strokeStyle = 'rgba(255,255,255,0.7)';
        c.lineWidth = 2.5;
        c.stroke();
      }
    } else if (ch === 'r') {
      c.fillStyle = '#9a9384'; c.strokeStyle = '#6c665a'; c.lineWidth = 2;
      const blocks = [[0.1, 0.56, 0.36, 0.26], [0.52, 0.3, 0.3, 0.46], [0.16, 0.2, 0.2, 0.26], [0.56, 0.8, 0.3, 0.12]];
      for (const b of blocks) {
        c.fillRect(px + T * b[0], py + T * b[1], T * b[2], T * b[3]);
        c.strokeRect(px + T * b[0], py + T * b[1], T * b[2], T * b[3]);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(px + T * b[0] + 2, py + T * b[1] + 2, T * b[2] - 4, 4);
        c.fillStyle = '#9a9384';
      }
    } else if (ch === 'd') {
      const waterNs = (y > 0 && m.tiles[y - 1][x] === 'w') || (y < m.rows - 1 && m.tiles[y + 1][x] === 'w');
      const waterEw = (x > 0 && m.tiles[y][x - 1] === 'w') || (x < m.cols - 1 && m.tiles[y][x + 1] === 'w');
      if (waterNs || waterEw) {
        c.fillStyle = '#d9ae6e';
        c.fillRect(px, py, T, T);
        c.strokeStyle = '#8a5a2b'; c.lineWidth = 2;
        for (let i = 1; i < 6; i++) {
          c.beginPath();
          if (waterNs) { c.moveTo(px + (T * i) / 6, py); c.lineTo(px + (T * i) / 6, py + T); } else { c.moveTo(px, py + (T * i) / 6); c.lineTo(px + T, py + (T * i) / 6); }
          c.stroke();
        }
        c.fillStyle = '#7a4a1f';
        if (waterNs) { c.fillRect(px, py, T, 5); c.fillRect(px, py + T - 5, T, 5); } else { c.fillRect(px, py, 5, T); c.fillRect(px + T - 5, py, 5, T); }
      } else {
        c.fillStyle = 'rgba(160,120,60,0.35)';
        const sx = (h % 5) * 3;
        for (let i = 0; i < 4; i++) {
          const cx = px + 10 + ((i * 27 + sx) % 56);
          const cy = py + 12 + ((i * 19 + sx) % 48);
          UI.rr(c, cx, cy, 14, 9, 3);
          c.fill();
        }
      }
    }

    if (ch !== 'w') {
      c.fillStyle = ch === 'h' ? 'rgba(80,60,10,0.2)' : 'rgba(30,50,20,0.13)';
      c.fillRect(px, py + T - (ch === 'h' ? 6 : 3), T, ch === 'h' ? 6 : 3);
    }
    c.strokeStyle = 'rgba(20,40,20,0.14)';
    c.lineWidth = 1;
    c.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
  }

  function drawTerrain(c, m, time) {
    for (let y = 0; y < m.rows; y++) for (let x = 0; x < m.cols; x++) drawTile(c, m, x, y, time);
    c.strokeStyle = '#1d2740';
    c.lineWidth = 4;
    c.strokeRect(L.BX - 2, L.BY - 2, L.COLS * T + 4, L.ROWS * T + 4);
  }

  // ---------------------------------------------------------------- overlays
  function drawOutline(c, tiles, color, lw) {
    const set = new Set(tiles.map((t) => t.y * L.COLS + t.x));
    const has = (x, y) => x >= 0 && y >= 0 && x < L.COLS && y < L.ROWS && set.has(y * L.COLS + x);
    c.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.8)' : color;
      c.lineWidth = pass === 0 ? lw + 3 : lw;
      c.beginPath();
      for (const t of tiles) {
        const x0 = L.BX + t.x * T + 2;
        const y0 = L.BY + t.y * T + 2;
        const x1 = x0 + T - 4;
        const y1 = y0 + T - 4;
        if (!has(t.x, t.y - 1)) { c.moveTo(x0, y0); c.lineTo(x1, y0); }
        if (!has(t.x, t.y + 1)) { c.moveTo(x0, y1); c.lineTo(x1, y1); }
        if (!has(t.x - 1, t.y)) { c.moveTo(x0, y0); c.lineTo(x0, y1); }
        if (!has(t.x + 1, t.y)) { c.moveTo(x1, y0); c.lineTo(x1, y1); }
      }
      c.stroke();
    }
  }

  function drawBrackets(c, x, y, color, lw, pad) {
    const x0 = L.BX + x * T + pad;
    const y0 = L.BY + y * T + pad;
    const x1 = L.BX + (x + 1) * T - pad;
    const y1 = L.BY + (y + 1) * T - pad;
    const k = 16;
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x0, y0 + k); c.lineTo(x0, y0); c.lineTo(x0 + k, y0);
    c.moveTo(x1 - k, y0); c.lineTo(x1, y0); c.lineTo(x1, y0 + k);
    c.moveTo(x1, y1 - k); c.lineTo(x1, y1); c.lineTo(x1 - k, y1);
    c.moveTo(x0 + k, y1); c.lineTo(x0, y1); c.lineTo(x0, y1 - k);
    c.stroke();
  }

  function drawOverlays(c, state, view, time) {
    if (view.moveTiles) {
      for (const t of view.moveTiles) {
        const x = L.BX + t.x * T;
        const y = L.BY + t.y * T;
        c.fillStyle = 'rgba(47,123,255,0.27)';
        c.fillRect(x + 1, y + 1, T - 2, T - 2);
        c.strokeStyle = 'rgba(30,90,230,0.75)';
        c.lineWidth = 2;
        c.strokeRect(x + 4, y + 4, T - 8, T - 8);
      }
    }
    if (view.rangeTiles && view.rangeTiles.length) {
      c.fillStyle = 'rgba(232,48,31,0.06)';
      for (const t of view.rangeTiles) c.fillRect(L.BX + t.x * T, L.BY + t.y * T, T, T);
      drawOutline(c, view.rangeTiles, '#e8301f', 3);
    }
    if (view.aoe) {
      for (const t of view.aoe) {
        if (!D.TERRAIN[state.map.tiles[t.y] && state.map.tiles[t.y][t.x]]) continue;
        const x = L.BX + t.x * T;
        const y = L.BY + t.y * T;
        c.fillStyle = t.center ? 'rgba(255,120,0,0.42)' : 'rgba(255,170,0,0.32)';
        c.fillRect(x + 1, y + 1, T - 2, T - 2);
        c.strokeStyle = t.center ? '#e8301f' : '#e08a00';
        c.lineWidth = t.center ? 4 : 2.5;
        c.setLineDash(t.center ? [] : [7, 5]);
        c.strokeRect(x + 3, y + 3, T - 6, T - 6);
        c.setLineDash([]);
      }
    }
    if (view.path && view.path.length) {
      c.lineJoin = 'round';
      const pts = [tileCenter(view.pathStart.x, view.pathStart.y)].concat(view.path.map((p) => tileCenter(p.x, p.y)));
      for (let pass = 0; pass < 2; pass++) {
        c.beginPath();
        c.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
        c.strokeStyle = pass === 0 ? 'rgba(10,40,120,0.85)' : '#ffffff';
        c.lineWidth = pass === 0 ? 9 : 5;
        c.stroke();
      }
      const e = pts[pts.length - 1];
      circ(c, e.x, e.y, 15, '#2f7bff', '#ffffff', 3);
      UI.text(c, String(view.pathCost), e.x, e.y + 1, { size: 15, bold: true, align: 'center', base: 'middle', color: '#fff' });
    }
    if (view.targets) {
      const pulse = 0.5 + 0.5 * Math.sin(time / 180);
      for (const t of view.targets) drawBrackets(c, t.x, t.y, view.targetColor || ('rgba(232,48,31,' + (0.65 + 0.35 * pulse) + ')'), 4, 3 + pulse * 2);
    }
    if (view.hoverUnit && view.hoverUnit.alive) {
      drawBrackets(c, view.hoverUnit.x, view.hoverUnit.y, '#ffffff', 4, 2);
    }
    if (view.hoverTile && !view.noHoverTile) {
      c.strokeStyle = 'rgba(255,255,255,0.95)';
      c.lineWidth = 3;
      c.strokeRect(L.BX + view.hoverTile.x * T + 2, L.BY + view.hoverTile.y * T + 2, T - 4, T - 4);
    }
    if (view.pending) {
      const pulse = 0.5 + 0.5 * Math.sin(time / 120);
      drawBrackets(c, view.pending.x, view.pending.y, '#f2b705', 5, 0 - pulse * 2);
      const ctr = tileCenter(view.pending.x, view.pending.y);
      c.strokeStyle = '#f2b705';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(ctr.x, ctr.y, 11 + pulse * 3, 0, Math.PI * 2);
      c.moveTo(ctr.x - 18, ctr.y); c.lineTo(ctr.x - 6, ctr.y);
      c.moveTo(ctr.x + 6, ctr.y); c.lineTo(ctr.x + 18, ctr.y);
      c.moveTo(ctr.x, ctr.y - 18); c.lineTo(ctr.x, ctr.y - 6);
      c.moveTo(ctr.x, ctr.y + 6); c.lineTo(ctr.x, ctr.y + 18);
      c.stroke();
    }
  }

  // ---------------------------------------------------------------- unit glyphs (distinct silhouettes)
  const O = '#1d2740';
  const SKIN = '#f1c9a0';

  function gKnight(c, r) {
    poly(c, [[r * 0.78, -r * 1.0], [r * 0.94, -r * 1.0], [r * 0.94, r * 0.3], [r * 0.78, r * 0.3]], '#e9eef7', O, 1.2);
    poly(c, [[r * 0.6, r * 0.3], [r * 1.12, r * 0.3], [r * 1.12, r * 0.46], [r * 0.6, r * 0.46]], '#f2b705', O, 1.2);
    poly(c, [[-r * 0.85, -r * 0.15], [r * 0.85, -r * 0.15], [r * 0.72, r * 0.55], [0, r * 1.08], [-r * 0.72, r * 0.55]], '#3b6fd6', O, 2);
    c.fillStyle = '#fff';
    c.fillRect(-r * 0.09, r * 0.02, r * 0.18, r * 0.66);
    c.fillRect(-r * 0.32, r * 0.24, r * 0.64, r * 0.16);
    circ(c, 0, -r * 0.55, r * 0.42, '#cfd8e6', O, 2);
    c.fillStyle = O;
    c.fillRect(-r * 0.3, -r * 0.62, r * 0.6, r * 0.1);
    poly(c, [[-r * 0.12, -r * 0.92], [r * 0.12, -r * 1.28], [r * 0.38, -r * 0.9]], '#d6342c', O, 1);
  }

  function gArcher(c, r) {
    poly(c, [[0, -r * 1.05], [-r * 0.66, r * 0.98], [r * 0.66, r * 0.98]], '#2e9e5b', O, 2);
    poly(c, [[0, -r * 1.05], [-r * 0.3, -r * 0.45], [r * 0.3, -r * 0.45]], '#237a46', null);
    circ(c, 0, -r * 0.3, r * 0.27, SKIN, O, 1.5);
    c.strokeStyle = '#7a4a1f';
    c.lineWidth = 3.5;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(r * 0.75, 0, r * 1.0, Math.PI - 1.15, Math.PI + 1.15);
    c.stroke();
    const ax = r * 0.75 + Math.cos(Math.PI - 1.15) * r;
    const ay = Math.sin(Math.PI - 1.15) * r;
    line(c, ax, ay, ax, -ay, '#f4f4f4', 1.4);
    line(c, -r * 0.15, 0, r * 1.05, 0, '#5a3a1a', 2);
    poly(c, [[r * 1.05, -r * 0.1], [r * 1.25, 0], [r * 1.05, r * 0.1]], '#cfd8e6', O, 1);
  }

  function gMage(c, r) {
    poly(c, [[-r * 0.5, -r * 0.1], [r * 0.5, -r * 0.1], [r * 0.88, r * 1.0], [-r * 0.88, r * 1.0]], '#8a4fd6', O, 2);
    line(c, -r * 0.4, r * 0.55, r * 0.4, r * 0.55, '#f2b705', 3);
    circ(c, 0, -r * 0.3, r * 0.28, SKIN, O, 1.5);
    ell(c, 0, -r * 0.5, r * 0.66, r * 0.16, '#5b2fa0', O, 1.5);
    poly(c, [[-r * 0.4, -r * 0.54], [r * 0.4, -r * 0.54], [r * 0.12, -r * 1.3]], '#6d3bbd', O, 1.5);
    circ(c, -r * 0.02, -r * 0.78, r * 0.09, '#f2b705');
    line(c, r * 0.9, -r * 0.7, r * 0.9, r * 1.0, '#7a4a1f', 3.5);
    circ(c, r * 0.9, -r * 0.85, r * 0.24, '#ffb347', '#e8452c', 2);
    circ(c, r * 0.84, -r * 0.92, r * 0.08, '#fff');
  }

  function gCleric(c, r) {
    poly(c, [[-r * 0.42, -r * 0.1], [r * 0.42, -r * 0.1], [r * 0.82, r * 1.0], [-r * 0.82, r * 1.0]], '#fffaf0', O, 2);
    line(c, -r * 0.7, r * 0.8, r * 0.7, r * 0.8, '#f2b705', 3);
    c.fillStyle = '#d6342c';
    c.fillRect(-r * 0.08, r * 0.08, r * 0.16, r * 0.5);
    c.fillRect(-r * 0.25, r * 0.24, r * 0.5, r * 0.15);
    circ(c, 0, -r * 0.42, r * 0.34, SKIN, O, 1.5);
    ell(c, 0, -r * 0.98, r * 0.44, r * 0.14, null, '#f2b705', 3.5);
    line(c, r * 0.92, -r * 0.5, r * 0.92, r * 1.0, '#7a4a1f', 3.5);
    circ(c, r * 0.92, -r * 0.62, r * 0.2, '#f2b705', O, 1.5);
  }

  function gRaider(c, r) {
    poly(c, [[-r * 0.6, -r * 0.1], [r * 0.6, -r * 0.1], [r * 0.8, r * 1.0], [-r * 0.8, r * 1.0]], '#b8452e', O, 2);
    line(c, -r * 0.6, r * 0.35, r * 0.6, r * 0.35, '#5a2a1a', 4);
    poly(c, [[-r * 0.36, -r * 0.7], [-r * 0.78, -r * 0.7], [-r * 0.72, -r * 1.2]], '#f3ead2', O, 1.2);
    poly(c, [[r * 0.36, -r * 0.7], [r * 0.78, -r * 0.7], [r * 0.72, -r * 1.2]], '#f3ead2', O, 1.2);
    circ(c, 0, -r * 0.5, r * 0.4, '#e0a07c', O, 2);
    c.beginPath(); c.arc(0, -r * 0.56, r * 0.42, Math.PI, Math.PI * 2); c.closePath(); c.fillStyle = '#9aa3b2'; c.fill(); c.strokeStyle = O; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = O; c.fillRect(-r * 0.2, -r * 0.5, r * 0.1, r * 0.1); c.fillRect(r * 0.1, -r * 0.5, r * 0.1, r * 0.1);
    line(c, r * 0.9, -r * 0.9, r * 0.9, r * 0.9, '#7a4a1f', 3.5);
    poly(c, [[r * 0.9, -r * 0.9], [r * 1.35, -r * 0.7], [r * 1.35, -r * 0.1], [r * 0.9, -r * 0.3]], '#cfd8e6', O, 1.5);
  }

  function gBrute(c, r) {
    ell(c, 0, r * 0.3, r * 1.08, r * 0.82, '#7a3b2b', O, 2.5);
    ell(c, 0, r * 0.45, r * 0.6, r * 0.45, '#a05a42');
    circ(c, 0, -r * 0.55, r * 0.34, '#d99a76', O, 2);
    c.fillStyle = O; c.fillRect(-r * 0.24, -r * 0.62, r * 0.48, r * 0.08);
    poly(c, [[-r * 0.2, -r * 0.35], [-r * 0.1, -r * 0.1], [-r * 0.02, -r * 0.35]], '#fff', O, 1);
    poly(c, [[r * 0.2, -r * 0.35], [r * 0.1, -r * 0.1], [r * 0.02, -r * 0.35]], '#fff', O, 1);
    poly(c, [[r * 0.9, -r * 1.0], [r * 1.3, -r * 0.85], [r * 1.05, r * 0.4], [r * 0.82, r * 0.4]], '#8a5a2b', O, 2);
    circ(c, r * 1.12, -r * 0.8, r * 0.07, '#cfd8e6');
    circ(c, r * 1.2, -r * 0.55, r * 0.07, '#cfd8e6');
  }

  function gHexer(c, r) {
    poly(c, [[0, -r * 1.15], [-r * 0.62, -r * 0.1], [-r * 0.9, r * 1.0], [r * 0.9, r * 1.0], [r * 0.62, -r * 0.1]], '#5d2a7a', O, 2);
    ell(c, 0, -r * 0.4, r * 0.3, r * 0.34, '#1d1030');
    circ(c, -r * 0.12, -r * 0.42, r * 0.07, '#ff5de0');
    circ(c, r * 0.12, -r * 0.42, r * 0.07, '#ff5de0');
    c.fillStyle = '#b86be0';
    for (let i = -2; i <= 2; i++) poly(c, [[i * r * 0.32 - r * 0.15, r * 1.0], [i * r * 0.32, r * 1.25], [i * r * 0.32 + r * 0.15, r * 1.0]], '#5d2a7a', O, 1);
    circ(c, -r * 0.95, r * 0.0, r * 0.3, 'rgba(255,93,224,0.35)');
    circ(c, -r * 0.95, r * 0.0, r * 0.2, '#ff5de0', '#fff', 1.5);
  }

  function gWolf(c, r) {
    line(c, -r * 0.85, r * 0.1, -r * 1.3, -r * 0.35, '#7c8190', 5);
    ell(c, -r * 0.05, r * 0.25, r * 0.95, r * 0.5, '#7c8190', O, 2);
    for (const lx of [-0.6, -0.2, 0.3, 0.65]) line(c, r * lx, r * 0.6, r * lx - 2, r * 1.0, '#5f6472', 4);
    circ(c, r * 0.8, -r * 0.1, r * 0.38, '#8d93a3', O, 2);
    poly(c, [[r * 1.05, -r * 0.2], [r * 1.55, 0.0], [r * 1.05, r * 0.12]], '#6a6f7d', O, 1.5);
    poly(c, [[r * 0.55, -r * 0.4], [r * 0.6, -r * 0.85], [r * 0.85, -r * 0.4]], '#6a6f7d', O, 1.5);
    poly(c, [[r * 0.85, -r * 0.4], [r * 1.0, -r * 0.8], [r * 1.1, -r * 0.3]], '#6a6f7d', O, 1.5);
    circ(c, r * 0.9, -r * 0.2, r * 0.06, '#ff4a3a');
    circ(c, r * 1.5, 0, r * 0.07, O);
  }

  function gCaptain(c, r) {
    line(c, -r * 1.0, -r * 1.2, -r * 1.0, r * 0.9, '#7a4a1f', 3);
    poly(c, [[-r * 1.0, -r * 1.2], [-r * 0.4, -r * 1.0], [-r * 1.0, -r * 0.6]], '#d6342c', O, 1.5);
    ell(c, 0, r * 0.3, r * 1.0, r * 0.82, '#8f2a22', O, 2.5);
    poly(c, [[-r * 0.9, -r * 0.1], [-r * 0.4, -r * 0.3], [-r * 0.5, r * 0.2], [-r * 1.0, r * 0.2]], '#f2b705', O, 1.5);
    poly(c, [[r * 0.9, -r * 0.1], [r * 0.4, -r * 0.3], [r * 0.5, r * 0.2], [r * 1.0, r * 0.2]], '#f2b705', O, 1.5);
    circ(c, 0, -r * 0.5, r * 0.36, '#d99a76', O, 2);
    poly(c, [[-r * 0.4, -r * 0.8], [-r * 0.42, -r * 1.2], [-r * 0.2, -r * 0.98], [0, -r * 1.3], [r * 0.2, -r * 0.98], [r * 0.42, -r * 1.2], [r * 0.4, -r * 0.8]], '#f2b705', O, 1.5);
    c.fillStyle = O; c.fillRect(-r * 0.2, -r * 0.5, r * 0.1, r * 0.08); c.fillRect(r * 0.1, -r * 0.5, r * 0.1, r * 0.08);
    poly(c, [[r * 0.92, -r * 1.1], [r * 1.08, -r * 1.1], [r * 1.08, r * 0.2], [r * 0.92, r * 0.2]], '#e9eef7', O, 1.2);
    poly(c, [[r * 0.7, r * 0.2], [r * 1.3, r * 0.2], [r * 1.3, r * 0.36], [r * 0.7, r * 0.36]], '#f2b705', O, 1.2);
  }

  const GLYPHS = { knight: gKnight, archer: gArcher, mage: gMage, cleric: gCleric, raider: gRaider, brute: gBrute, hexer: gHexer, wolf: gWolf, captain: gCaptain };

  // Draw a class silhouette centred on (cx,cy); r is its nominal radius in pixels.
  function drawGlyph(c, cls, cx, cy, r, facing) {
    c.save();
    c.translate(cx, cy);
    c.scale(facing || 1, 1);
    GLYPHS[cls](c, r);
    c.restore();
  }

  // ---------------------------------------------------------------- units
  function drawChip(c, kind, x, y) {
    if (kind === 'mark') {
      circ(c, x, y, 8, '#e8452c', '#fff', 1.5);
      c.strokeStyle = '#fff'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.moveTo(x - 6, y); c.lineTo(x + 6, y); c.moveTo(x, y - 6); c.lineTo(x, y + 6); c.stroke();
    } else if (kind === 'shield') {
      poly(c, [[x - 7, y - 7], [x + 7, y - 7], [x + 6, y + 2], [x, y + 8], [x - 6, y + 2]], '#2f7bff', '#fff', 1.5);
      c.fillStyle = '#fff'; c.fillRect(x - 1, y - 4, 2, 8); c.fillRect(x - 4, y - 1, 8, 2);
    } else if (kind === 'curse') {
      circ(c, x, y, 8, '#8b2fa8', '#fff', 1.5);
      circ(c, x - 3, y - 1, 1.6, '#fff'); circ(c, x + 3, y - 1, 1.6, '#fff');
      line(c, x - 3, y + 4, x + 3, y + 4, '#fff', 1.5);
    }
  }

  function drawUnit(c, u, view, time) {
    if (u.fade <= 0.01) return;
    const px = L.BX + (u.vx + 0.5) * T + u.ox;
    const py = L.BY + (u.vy + 0.5) * T + u.oy;
    const active = view.activeId === u.id;
    const bob = active ? Math.sin(time / 230) * 2.5 : 0;
    const player = u.team === 'p';
    const big = u.cls === 'brute' || u.cls === 'captain';
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, u.fade));
    c.translate(px, py + bob);
    c.scale(u.scale, u.scale);
    ell(c, 0, T * 0.3, T * 0.3, T * 0.09, 'rgba(20,30,10,0.28)');
    if (active) {
      circ(c, 0, 0, T * 0.47, 'rgba(242,183,5,0.35)', '#f2b705', 4);
    }
    circ(c, 0, 0, T * 0.4, player ? '#eaf3ff' : '#ffe4df', player ? '#2b66d9' : '#d6342c', 4);
    drawGlyph(c, u.cls, 0, 0, T * (big ? 0.27 : 0.285), u.facing);
    if (u.flash > 0) circ(c, 0, 0, T * 0.4, 'rgba(255,255,255,' + Math.min(1, u.flash) * 0.85 + ')');
    c.restore();

    if (u.fade > 0.3) {
      const bx = px - 26;
      const by = L.BY + (u.vy + 1) * T - 12 + u.oy;
      UI.bar(c, bx, by, 52, 9, u.hp / u.maxHp, UI.hpColor(u.hp / u.maxHp), '#1d2740');
      UI.text(c, String(u.hp), bx + 26, by + 4.5, { size: 9, bold: true, align: 'center', base: 'middle', color: '#fff' });
      let i = 0;
      for (const s of u.statuses) {
        drawChip(c, s.id, L.BX + u.vx * T + 12 + i * 18, L.BY + u.vy * T + 12);
        i++;
      }
      if (active) {
        poly(c, [[px - 8, py - T * 0.5 - 8 + bob], [px + 8, py - T * 0.5 - 8 + bob], [px, py - T * 0.5 + 4 + bob]], '#f2b705', O, 2);
      }
    }
  }

  function drawUnits(c, state, view, time) {
    const list = state.units.filter((u) => u.alive || u.fade > 0.01).sort((a, b) => a.vy - b.vy);
    for (const u of list) drawUnit(c, u, view, time);
    if (view.badges) {
      for (const b of view.badges) {
        const ctr = tileCenter(b.x, b.y);
        const label = b.pct + '%';
        c.font = UI.font(14, true);
        const w = c.measureText(label).width + 14;
        UI.rr(c, ctr.x - w / 2, ctr.y - T * 0.5 - 6, w, 20, 10);
        c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#d6342c'; c.stroke();
        UI.text(c, label, ctr.x, ctr.y - T * 0.5 + 4, { size: 14, bold: true, align: 'center', base: 'middle', color: '#d6342c' });
      }
    }
  }

  // ---------------------------------------------------------------- effects
  function drawFx(c, anim) {
    for (const r of anim.rings) {
      const k = r.t / r.life;
      c.strokeStyle = r.color;
      c.globalAlpha = Math.max(0, 1 - k);
      c.lineWidth = 5 * (1 - k) + 1;
      c.beginPath();
      c.arc(r.x, r.y, r.r1 * (1 - Math.pow(1 - k, 2)), 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    }
    for (const p of anim.parts) {
      c.globalAlpha = Math.max(0, 1 - p.t / p.life);
      c.fillStyle = p.color;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;
    for (const p of anim.projs) {
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.angle);
      if (p.kind === 'arrow') {
        line(c, -14, 0, 10, 0, '#5a3a1a', 3);
        poly(c, [[10, -5], [18, 0], [10, 5]], '#e9eef7', O, 1);
        poly(c, [[-14, 0], [-20, -5], [-17, 0], [-20, 5]], '#d6342c');
      } else if (p.kind === 'fire') {
        circ(c, 0, 0, 18, 'rgba(255,140,0,0.35)');
        circ(c, 0, 0, 11, '#ff8a00', '#e8301f', 2);
        circ(c, 2, -1, 5, '#ffe27a');
      } else {
        circ(c, 0, 0, 15, 'rgba(255,93,224,0.35)');
        circ(c, 0, 0, 9, '#ff5de0', '#fff', 2);
      }
      c.restore();
    }
    for (const f of anim.floats) {
      const k = f.hold ? 0 : f.t / f.life;
      const alpha = f.hold ? 1 : Math.max(0, Math.min(1, (1 - k) * 2.2));
      const y = f.y - (f.hold ? 18 : Math.min(f.t, 800) * 0.055);
      c.globalAlpha = alpha;
      UI.text(c, f.text, f.x, y, { size: f.big ? 30 : 24, bold: true, align: 'center', base: 'middle', color: f.color, outline: '#1d2740' });
      if (f.sub) UI.text(c, f.sub, f.x, y + (f.big ? 22 : 20), { size: 13, bold: true, align: 'center', base: 'middle', color: '#ffffff', outline: '#1d2740' });
      c.globalAlpha = 1;
    }
  }

  function draw(c, state, view, anim, time) {
    drawTerrain(c, state.map, time);
    drawOverlays(c, state, view, time);
    drawUnits(c, state, view, time);
    drawFx(c, anim);
  }

  AB.render = { tileCenter, tileAt, drawGlyph, draw, drawTerrain, drawUnits, drawOverlays, drawFx };
})(window.AB = window.AB || {});
