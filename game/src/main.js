// main.js - boot: canvas sizing, the frame loop, and the ?shot= staging hook used for screenshots.
(function (AB) {
  'use strict';

  const D = AB.data;
  const L = D.LAYOUT;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = L.W;
  canvas.height = L.H;

  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedRaw = params.get('seed');
  const seed = seedRaw !== null && seedRaw !== '' && !isNaN(Number(seedRaw)) ? Number(seedRaw) : undefined;

  function resize() {
    const s = Math.min(window.innerWidth / L.W, window.innerHeight / L.H);
    canvas.style.width = Math.floor(L.W * s) + 'px';
    canvas.style.height = Math.floor(L.H * s) + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  AB.input.bind(canvas, seed);

  // Title screen sits over the first map. A fresh seed per page load unless ?seed= is given.
  AB.game.newCampaign(seed === undefined ? ((Date.now() ^ 0x5bd1e995) >>> 0) : seed);
  AB.game.state.phase = 'title';

  let framesAfterStage = -1;
  if (shot) {
    AB.staging.stage(shot, seed === undefined ? 1 : seed);
    framesAfterStage = 0;
  }

  function background() {
    const g = ctx.createLinearGradient(0, 0, 0, L.H);
    g.addColorStop(0, D.PAL.skyTop);
    g.addColorStop(1, D.PAL.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, L.W, L.H);
  }

  function frame(time) {
    const dt = last === null ? 16 : time - last;
    last = time;
    AB.anim.update(dt);
    const st = AB.game.state;
    background();
    const view = AB.game.makeView();
    AB.render.draw(ctx, st, view, AB.anim, time);
    AB.hud.draw(ctx, st, view, AB.input.mouse);
    AB.screens.draw(ctx, st, AB.input.mouse, time);
    canvas.style.cursor = AB.input.wantsPointer() ? 'pointer' : 'default';
    if (framesAfterStage >= 0) {
      framesAfterStage++;
      if (framesAfterStage === 4) window.__shotReady = true;
    }
    window.requestAnimationFrame(frame);
  }

  let last = null;
  window.requestAnimationFrame(frame);
})(window.AB = window.AB || {});
