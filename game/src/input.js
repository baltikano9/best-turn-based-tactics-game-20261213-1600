// input.js - mouse and keyboard. Mouse is primary (hover previews, click to move / select / confirm);
// keys: Tab cycle targets, 1-2 abilities, Enter confirm or end turn, Esc cancel, Z undo move, M sound, H help.
(function (AB) {
  'use strict';

  const mouse = { x: -1, y: -1 };
  let seedParam;

  function game() {
    return AB.game;
  }

  function canvasPos(canvas, e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height };
  }

  function updateHover() {
    const st = game().state;
    if (AB.screens.overlayActive(st)) { st.hover = null; st.hoverUnit = null; return; }
    st.hover = AB.render.tileAt(mouse.x, mouse.y);
    st.hoverUnit = AB.hud.unitRowAt(mouse.x, mouse.y);
  }

  function startRun() {
    game().state.help = false;
    game().startCampaign(seedParam);
  }

  function handleButton(id) {
    const g = game();
    const st = g.state;
    AB.audio.resume();
    if (id === 'closehelp') { st.help = false; return; }
    if (st.help) return;
    if (id === 'start' || id === 'again') { AB.audio.play('click'); startRun(); return; }
    if (id === 'retry') { AB.audio.play('click'); g.retryMap(); return; }
    if (id === 'totitle') { AB.audio.play('click'); g.toTitle(); return; }
    if (id === 'mute') { AB.audio.toggleMute(); return; }
    if (id === 'help') { st.help = true; return; }
    if (id.indexOf('upgrade:') === 0) { g.chooseUpgrade(Number(id.split(':')[1])); return; }
    if (id.indexOf('ability:') === 0) { g.selectAbility(Number(id.split(':')[1])); return; }
    if (id === 'movemode') g.setMoveMode();
    else if (id === 'endturn') g.endTurn();
    else if (id === 'confirm') g.confirmAction();
    else if (id === 'cancel') g.cancel();
  }

  function onClick() {
    const st = game().state;
    AB.audio.resume();
    if (AB.screens.overlayActive(st)) {
      const id = AB.screens.buttonAt(mouse.x, mouse.y);
      if (id) handleButton(id);
      return;
    }
    const id = AB.hud.buttonAt(mouse.x, mouse.y);
    if (id) { handleButton(id); return; }
    const t = AB.render.tileAt(mouse.x, mouse.y);
    if (t) game().clickTile(t.x, t.y);
  }

  function onKey(e) {
    const g = game();
    const st = g.state;
    const k = e.key;
    AB.audio.resume();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Tab' || k === ' ' || k === 'Enter' || k === 'Escape' || k === 'Backspace') e.preventDefault();
    if (k === 'h' || k === 'H') { if (st.phase !== 'ending') st.help = !st.help; return; }
    if (st.help) { if (k === 'Escape' || k === 'Enter') st.help = false; return; }
    if (k === 'm' || k === 'M') { AB.audio.toggleMute(); return; }
    if (st.phase === 'title') { if (k === 'Enter' || k === ' ') startRun(); return; }
    if (st.phase === 'between') {
      if (k >= '1' && k <= '3') g.chooseUpgrade(Number(k) - 1);
      return;
    }
    if (st.phase === 'victory') { if (k === 'Enter') startRun(); else if (k === 'Escape') g.toTitle(); return; }
    if (st.phase === 'defeat') { if (k === 'Enter') g.retryMap(); else if (k === 'Escape') g.toTitle(); return; }
    if (st.phase !== 'player') return;
    if (k === 'Tab') g.cycleTarget(e.shiftKey ? -1 : 1);
    else if (k === 'Escape') g.cancel();
    else if (k === 'Enter' || k === ' ') { if (st.pending) g.confirmAction(); else g.endTurn(); }
    else if (k >= '1' && k <= '4') g.selectAbility(Number(k) - 1);
    else if (k === 'z' || k === 'Z' || k === 'Backspace') g.undoMove();
  }

  function bind(canvas, seed) {
    seedParam = seed;
    canvas.addEventListener('mousemove', (e) => {
      const p = canvasPos(canvas, e);
      mouse.x = p.x;
      mouse.y = p.y;
      updateHover();
    });
    canvas.addEventListener('mouseleave', () => {
      mouse.x = -1;
      mouse.y = -1;
      game().state.hover = null;
      game().state.hoverUnit = null;
    });
    canvas.addEventListener('click', (e) => {
      const p = canvasPos(canvas, e);
      mouse.x = p.x;
      mouse.y = p.y;
      updateHover();
      onClick();
    });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      game().cancel();
    });
    window.addEventListener('keydown', onKey);
  }

  // Pointer cursor over anything clickable.
  function wantsPointer() {
    const st = game().state;
    if (AB.screens.overlayActive(st)) return !!AB.screens.buttonAt(mouse.x, mouse.y);
    if (AB.hud.buttonAt(mouse.x, mouse.y)) return true;
    return st.phase === 'player' && !st.busy && !!st.hover;
  }

  AB.input = { mouse, bind, updateHover, wantsPointer };
})(window.AB = window.AB || {});
