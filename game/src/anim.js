// anim.js - tweens (awaitable), floating combat text, particles, rings and projectiles. Pure data; render-board.js draws it.
(function (AB) {
  'use strict';

  let tweens = [];
  const floats = [];
  const parts = [];
  const rings = [];
  const projs = [];

  function ease(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  // Run fn(progress 0..1) over ms milliseconds; the promise resolves when finished.
  function tween(ms, fn, smooth) {
    return new Promise((resolve) => {
      tweens.push({ t: 0, ms: Math.max(1, ms), fn, resolve, smooth: smooth !== false });
    });
  }

  function sleep(ms) {
    return tween(ms, () => {}, false);
  }

  // Floating text anchored at pixel (x,y). hold:true keeps it still and opaque (used for staged screenshots).
  function float(x, y, text, color, sub, opts) {
    const o = opts || {};
    floats.push({ x, y, text, color: color || '#fff', sub: sub || '', t: 0, life: o.life || 1500, hold: !!o.hold, big: !!o.big });
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const v = (speed || 140) * (0.4 + Math.random() * 0.8);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 450 + Math.random() * 300, color, size: 3 + Math.random() * 3 });
    }
  }

  function ring(x, y, color, r1, life) {
    rings.push({ x, y, color, r1: r1 || 60, t: 0, life: life || 450 });
  }

  // A projectile flying from (x0,y0) to (x1,y1); resolves on arrival.
  function projectile(x0, y0, x1, y1, ms, kind, color) {
    const p = { x: x0, y: y0, x0, y0, kind, color: color || '#fff', angle: Math.atan2(y1 - y0, x1 - x0) };
    projs.push(p);
    return tween(ms, (k) => {
      p.x = x0 + (x1 - x0) * k;
      p.y = y0 + (y1 - y0) * k - (kind === 'arrow' ? Math.sin(k * Math.PI) * 18 : 0);
    }, false).then(() => {
      const i = projs.indexOf(p);
      if (i >= 0) projs.splice(i, 1);
    });
  }

  function update(dt) {
    const d = Math.min(dt, 60);
    const running = tweens;
    tweens = [];
    for (const tw of running) {
      tw.t += d;
      const k = Math.min(1, tw.t / tw.ms);
      tw.fn(tw.smooth ? ease(k) : k);
      if (k >= 1) tw.resolve();
      else tweens.push(tw);
    }
    // Tweens added during the loop above (by resolved continuations run later) are merged in naturally.
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      if (f.hold) continue;
      f.t += d;
      if (f.t > f.life) floats.splice(i, 1);
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += d;
      p.x += (p.vx * d) / 1000;
      p.y += (p.vy * d) / 1000;
      p.vy += (380 * d) / 1000;
      if (p.t > p.life) parts.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].t += d;
      if (rings[i].t > rings[i].life) rings.splice(i, 1);
    }
  }

  // Resolve every pending tween right away and drop all effects (used when a map restarts).
  function clear() {
    const running = tweens;
    tweens = [];
    for (const tw of running) tw.resolve();
    floats.length = 0;
    parts.length = 0;
    rings.length = 0;
    projs.length = 0;
  }

  AB.anim = { floats, parts, rings, projs, tween, sleep, float, burst, ring, projectile, update, clear };
})(window.AB = window.AB || {});
