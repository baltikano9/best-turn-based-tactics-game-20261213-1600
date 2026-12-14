// ui-kit.js - tiny canvas drawing helpers shared by the board, HUD and screens: text, panels, bars, buttons.
(function (AB) {
  'use strict';

  const FAMILY = '"Segoe UI","Hiragino Sans","Noto Sans JP","Helvetica Neue",Arial,sans-serif';

  function font(size, bold) {
    return (bold ? '700 ' : '500 ') + size + 'px ' + FAMILY;
  }

  // Rounded-rectangle path (does not fill or stroke).
  function rr(ctx, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.quadraticCurveTo(x, y, x + k, y);
    ctx.closePath();
  }

  function panel(ctx, x, y, w, h, o) {
    const opt = o || {};
    ctx.save();
    if (opt.shadow !== false) {
      ctx.fillStyle = 'rgba(29,39,64,0.18)';
      rr(ctx, x + 2, y + 4, w, h, opt.r || 12);
      ctx.fill();
    }
    ctx.fillStyle = opt.fill || '#fbf6e6';
    rr(ctx, x, y, w, h, opt.r || 12);
    ctx.fill();
    ctx.lineWidth = opt.lw || 2;
    ctx.strokeStyle = opt.stroke || '#3b4a6b';
    ctx.stroke();
    ctx.restore();
  }

  // Text with optional outline. opt: size, color, align, bold, base, outline (color), maxW (shrinks to fit).
  function text(ctx, str, x, y, o) {
    const opt = o || {};
    let size = opt.size || 14;
    ctx.save();
    ctx.font = font(size, opt.bold);
    if (opt.maxW) {
      const w = ctx.measureText(str).width;
      if (w > opt.maxW) { size = Math.max(9, Math.floor(size * opt.maxW / w)); ctx.font = font(size, opt.bold); }
    }
    ctx.textAlign = opt.align || 'left';
    ctx.textBaseline = opt.base || 'alphabetic';
    if (opt.outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, size / 4);
      ctx.strokeStyle = opt.outline;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = opt.color || '#1d2740';
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  // Greedy word wrap into lines no wider than maxW.
  function wrap(ctx, str, maxW, size, bold) {
    ctx.save();
    ctx.font = font(size, bold);
    const words = String(str).split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    ctx.restore();
    return lines;
  }

  function bar(ctx, x, y, w, h, ratio, color, bg) {
    ctx.save();
    ctx.fillStyle = bg || '#1d2740';
    rr(ctx, x, y, w, h, h / 2);
    ctx.fill();
    const fw = Math.max(0, Math.min(1, ratio)) * (w - 2);
    if (fw > 0) {
      ctx.fillStyle = color;
      rr(ctx, x + 1, y + 1, Math.max(h - 2, fw), h - 2, (h - 2) / 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function hpColor(ratio) {
    return ratio > 0.55 ? '#2fbf6b' : ratio > 0.28 ? '#f2b705' : '#e8452c';
  }

  // Button; r = {x,y,w,h}. opt: enabled, hover, primary, size.
  function button(ctx, r, label, o) {
    const opt = o || {};
    const enabled = opt.enabled !== false;
    ctx.save();
    ctx.fillStyle = 'rgba(29,39,64,0.2)';
    rr(ctx, r.x + 1, r.y + 3, r.w, r.h, 9);
    ctx.fill();
    let fill = opt.primary ? '#2f7bff' : '#ffffff';
    if (opt.hover && enabled) fill = opt.primary ? '#5b97ff' : '#fff3c4';
    if (!enabled) fill = '#e3e0d4';
    ctx.fillStyle = fill;
    rr(ctx, r.x, r.y, r.w, r.h, 9);
    ctx.fill();
    ctx.lineWidth = opt.hover && enabled ? 3 : 2;
    ctx.strokeStyle = enabled ? '#1d2740' : '#a9a595';
    ctx.stroke();
    ctx.restore();
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2, { size: opt.size || 14, bold: true, align: 'center', base: 'middle', color: !enabled ? '#8d897a' : opt.primary ? '#ffffff' : '#1d2740', maxW: r.w - 12 });
  }

  function inRect(r, x, y) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  AB.ui = { font, rr, panel, text, wrap, bar, hpColor, button, inRect, clamp };
})(window.AB = window.AB || {});
