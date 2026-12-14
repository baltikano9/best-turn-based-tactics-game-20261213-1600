// rng.js - small seeded random generator (mulberry32) so ?seed=N replays identically.
(function (AB) {
  'use strict';

  let s = 1;

  function seed(n) {
    s = (Number(n) >>> 0) || 1;
  }

  function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Inclusive integer in [a, b].
  function int(a, b) {
    return a + Math.floor(next() * (b - a + 1));
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  AB.rng = { seed, next, int, pick, shuffle };
})(window.AB = window.AB || {});
