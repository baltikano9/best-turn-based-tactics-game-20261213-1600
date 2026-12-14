// audio.js - all sound is synthesised live with WebAudio oscillators. No audio files.
(function (AB) {
  'use strict';

  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function resume() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  // One oscillator note: frequency f0 (sliding to f1), length dur seconds, starting `delay` seconds from now.
  function tone(f0, f1, dur, type, vol, delay) {
    const c = ensure();
    if (!c || muted || !isFinite(f0) || f0 <= 0) return;
    try {
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) {
      // A failed note must never break the game loop.
    }
  }

  const SFX = {
    click: () => tone(660, 880, 0.07, 'triangle', 0.25),
    select: () => { tone(520, 0, 0.06, 'triangle', 0.25); tone(780, 0, 0.08, 'triangle', 0.25, 0.05); },
    cancel: () => tone(420, 260, 0.1, 'triangle', 0.25),
    step: () => tone(180 + Math.random() * 40, 120, 0.06, 'square', 0.12),
    swing: () => tone(500, 140, 0.14, 'sawtooth', 0.14),
    hit: () => { tone(220, 60, 0.18, 'sawtooth', 0.4); tone(90, 50, 0.16, 'square', 0.3); },
    miss: () => tone(700, 260, 0.2, 'sine', 0.22),
    arrow: () => tone(1200, 400, 0.22, 'triangle', 0.18),
    fire: () => { tone(300, 40, 0.5, 'sawtooth', 0.35); tone(140, 40, 0.45, 'square', 0.3, 0.05); },
    hex: () => { tone(260, 520, 0.25, 'sine', 0.25); tone(270, 540, 0.25, 'sine', 0.2, 0.04); },
    mark: () => { tone(880, 880, 0.08, 'square', 0.18); tone(1320, 1320, 0.12, 'square', 0.18, 0.09); },
    shield: () => { tone(330, 660, 0.18, 'triangle', 0.3); tone(495, 990, 0.2, 'triangle', 0.2, 0.06); },
    heal: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.16, 'sine', 0.28, i * 0.07)); },
    push: () => tone(150, 300, 0.15, 'square', 0.3),
    splash: () => { tone(900, 120, 0.35, 'sine', 0.3); tone(500, 90, 0.4, 'triangle', 0.25, 0.05); },
    die: () => tone(260, 40, 0.45, 'sawtooth', 0.3),
    turn: () => tone(740, 740, 0.09, 'triangle', 0.2),
    enemyTurn: () => tone(180, 140, 0.15, 'square', 0.18),
    victory: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.2, 'square', 0.22, i * 0.13)); },
    defeat: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.3, 'sawtooth', 0.25, i * 0.2)); },
    upgrade: () => { [440, 660, 880].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.3, i * 0.08)); }
  };

  function play(name) {
    const fn = SFX[name];
    if (fn) fn();
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  AB.audio = { play, resume, toggleMute, isMuted: () => muted };
})(window.AB = window.AB || {});
