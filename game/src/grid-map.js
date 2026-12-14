// grid-map.js - the 11x8 board: terrain lookup, movement costs (Dijkstra), paths, range tiles and line of sight.
(function (AB) {
  'use strict';

  const D = AB.data;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function load(def) {
    return { name: def.name, blurb: def.blurb, cols: D.LAYOUT.COLS, rows: D.LAYOUT.ROWS, tiles: def.rows.map((r) => r.split('')) };
  }

  function inBounds(m, x, y) {
    return x >= 0 && y >= 0 && x < m.cols && y < m.rows;
  }

  function terrainAt(m, x, y) {
    return inBounds(m, x, y) ? D.TERRAIN[m.tiles[y][x]] : null;
  }

  function idx(m, x, y) {
    return y * m.cols + x;
  }

  function unitAt(units, x, y) {
    for (const u of units) if (u.alive && u.x === x && u.y === y) return u;
    return null;
  }

  function manhattan(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  }

  // Dijkstra over terrain costs up to maxCost. A unit may walk through allies but never through foes.
  function reachable(m, units, u, maxCost) {
    const n = m.cols * m.rows;
    const cost = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(-1);
    const done = new Array(n).fill(false);
    const start = idx(m, u.x, u.y);
    cost[start] = 0;
    for (;;) {
      let best = -1;
      let bc = Infinity;
      for (let i = 0; i < n; i++) {
        if (!done[i] && cost[i] < bc) { bc = cost[i]; best = i; }
      }
      if (best < 0) break;
      done[best] = true;
      const bx = best % m.cols;
      const by = Math.floor(best / m.cols);
      for (const d of DIRS) {
        const nx = bx + d[0];
        const ny = by + d[1];
        if (!inBounds(m, nx, ny)) continue;
        const t = terrainAt(m, nx, ny);
        if (!t.passable) continue;
        const occ = unitAt(units, nx, ny);
        if (occ && occ.team !== u.team) continue;
        const nc = bc + t.cost;
        const ni = idx(m, nx, ny);
        if (nc <= maxCost && nc < cost[ni]) { cost[ni] = nc; prev[ni] = best; }
      }
    }
    return { map: m, cost, prev, start };
  }

  // Tiles the unit may stop on (reachable, empty, not its own tile).
  function destinations(r, units) {
    const out = [];
    const m = r.map;
    for (let i = 0; i < r.cost.length; i++) {
      if (!isFinite(r.cost[i]) || i === r.start) continue;
      const x = i % m.cols;
      const y = Math.floor(i / m.cols);
      if (unitAt(units, x, y)) continue;
      out.push({ x, y, cost: r.cost[i] });
    }
    // Cheapest first, then row-major: stable order for the AI and for screenshots.
    out.sort((a, b) => (a.cost - b.cost) || (a.y - b.y) || (a.x - b.x));
    return out;
  }

  function pathTo(r, x, y) {
    const m = r.map;
    let i = idx(m, x, y);
    if (!isFinite(r.cost[i])) return null;
    const path = [];
    while (i !== r.start && i >= 0) {
      path.push({ x: i % m.cols, y: Math.floor(i / m.cols) });
      i = r.prev[i];
    }
    return path.reverse();
  }

  // Path-distance from every tile to (tx,ty), ignoring units. Used by the AI to approach.
  function costMapFrom(m, tx, ty) {
    const n = m.cols * m.rows;
    const cost = new Array(n).fill(Infinity);
    const done = new Array(n).fill(false);
    cost[idx(m, tx, ty)] = 0;
    for (;;) {
      let best = -1;
      let bc = Infinity;
      for (let i = 0; i < n; i++) {
        if (!done[i] && cost[i] < bc) { bc = cost[i]; best = i; }
      }
      if (best < 0) break;
      done[best] = true;
      const bx = best % m.cols;
      const by = Math.floor(best / m.cols);
      for (const d of DIRS) {
        const nx = bx + d[0];
        const ny = by + d[1];
        if (!inBounds(m, nx, ny)) continue;
        const t = terrainAt(m, nx, ny);
        if (!t.passable) continue;
        const nc = bc + t.cost;
        const ni = idx(m, nx, ny);
        if (nc < cost[ni]) cost[ni] = nc;
      }
    }
    return cost;
  }

  function tilesInRange(m, fx, fy, min, max) {
    const out = [];
    for (let y = 0; y < m.rows; y++) {
      for (let x = 0; x < m.cols; x++) {
        const d = manhattan(fx, fy, x, y);
        if (d >= min && d <= max) out.push({ x, y });
      }
    }
    return out;
  }

  // Tiles strictly between two tiles along the straight line.
  function lineBetween(ax, ay, bx, by) {
    const out = [];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    let last = '';
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = Math.round(ax + (bx - ax) * t);
      const y = Math.round(ay + (by - ay) * t);
      const k = x + ',' + y;
      if (k !== last) out.push({ x, y });
      last = k;
    }
    return out;
  }

  // How many view-blocking tiles (forest) lie between two tiles.
  function viewBlockers(m, ax, ay, bx, by) {
    let n = 0;
    for (const p of lineBetween(ax, ay, bx, by)) {
      const t = terrainAt(m, p.x, p.y);
      if (t && t.blocksView) n++;
    }
    return n;
  }

  function neighbors(m, x, y) {
    const out = [];
    for (const d of DIRS) if (inBounds(m, x + d[0], y + d[1])) out.push({ x: x + d[0], y: y + d[1] });
    return out;
  }

  AB.grid = { DIRS, load, inBounds, terrainAt, idx, unitAt, manhattan, reachable, destinations, pathTo, costMapFrom, tilesInRange, lineBetween, viewBlockers, neighbors };
})(window.AB = window.AB || {});
