/* SPICE — transition.js (v1.1)
 * SPICE.Transition: the little scene between two levels. The solved board (a canvas copy from
 * ed.snapshot()) shrinks into a chip, turns into the part the player has just built and lands on that
 * part's button in the next level's 零件栏.
 *
 *   const snap = SPICE.Transition.capture(ed)        // when 「下一关」 is pressed; null = no transition
 *   await SPICE.Transition.play(snap, {              // when the next level's screen is mounted
 *     target,    // the palette button of prev.unlocks, or null
 *     palette,   // the 零件栏 element (fallback destination), or null
 *     board,     // the next level's canvas host (start rect after a resize; last fallback destination)
 *     icon,      // SVG string of the part (gate-mode parts), or null = a plain chip
 *     alive(),   // false = the player left the level: remove the overlay at once, no landing
 *     onLand(),  // called when the part reaches its button (not for the fade-out variants)
 *     avoid,     // elements the badge keeps clear of when it lands at the top of the board (the 目标 chip)
 *     badge,     // text such as 'OR 已入库', used when there is no target: the next level's 零件栏 does not
 *                // offer the new part, so it lands on a small badge with this text instead (see below)
 *   })
 *   SPICE.Transition.cancel()   SPICE.Transition.active()
 *
 * One fixed overlay (data-testid="transition") with one canvas; every frame is drawn from the snapshot
 * (it only ever shrinks, through a small mip chain, so nothing is upscaled or shimmers). A click / tap /
 * Esc skips to the end (that key press is consumed: no other key handler sees it, so it cannot also close
 * the dialogue that opens next); a 1.5 s timer ends it whatever happens; ?fast=1 never shows it; with
 * prefers-reduced-motion it is a 250 ms fade of the old board and nothing else.
 *
 * No button for the new part (gate-3 unlocks OR, gate-4 forbids it): flying the part into that 零件栏 and
 * fading it there reads as "OR was given". With opts.badge the part lands on a badge (data-testid=
 * "transition-badge", inside the overlay, beside the last 零件栏 button or at the top of the board) that says
 * it is stored; badge and part go with the overlay. Same length, same skip, same 1.5 s limit; with
 * prefers-reduced-motion there is no badge, only the fade.
 *
 * Cost per frame (slow phones): the canvas backing store is at most about 2 MP (MAX_PIXELS), and no frame
 * uses canvas shadowBlur. The glows are sprites blurred once when the scene starts (the part glyph's: once,
 * when its image has loaded) and then only copied: a 9-slice for the chip body and for its outline.
 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || typeof window === 'undefined') return; // Node: nothing to do

  const DURATION = 1200, REDUCED_DURATION = 250, HARD_LIMIT = 1500;
  const MAX_PIXELS = 2e6;  // backing store of the overlay canvas, in device pixels
  const CYAN = '#39e6ff', GLOW_RGB = '57,230,255';
  const BODY_BLUR = 30;    // the widest glow of the chip body (CSS px); narrower ones are this sprite scaled down
  const BODY_RAD = 0.55;   // its corner radius as a share of the blur (the chip's own ratio stays near this)
  const LINE_BLUR = 8, LINE_W = 2.6, LINE_RADII = [4, 8, 12, 16, 20]; // outline glow: one sprite per corner radius
  const ICON_BLUR = 16, ICON_BLUR_END = 6; // the glyph's glow in the chip pose and when it lands
  const FAR = 8192;        // a shadow caster is drawn this far left of its sprite, so only the shadow lands on it
  let FAST = false;
  try { FAST = new URLSearchParams(location.search).get('fast') === '1'; } catch (e) { FAST = false; }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  // cubic-bezier(x1, y1, x2, y2) as a function of time, like the CSS timing function
  function bezier(x1, y1, x2, y2) {
    const fx = t => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
    const fy = t => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
    return x => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let lo = 0, hi = 1, t = x;
      for (let i = 0; i < 24; i++) { const v = fx(t); if (Math.abs(v - x) < 1e-4) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      return fy(t);
    };
  }
  const EASE = bezier(0.2, 0.8, 0.2, 1);
  const lerpRect = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
  const centered = (cx, cy, w, h) => ({ x: cx - w / 2, y: cy - h / 2, w, h });

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  // client rect of an element that the player can really see (inside the viewport, not display:none)
  function visibleRect(el) {
    if (!el || !el.isConnected || typeof el.getBoundingClientRect !== 'function') return null;
    const r = el.getBoundingClientRect();
    if (!(r.width > 2 && r.height > 2)) return null;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) return null;
    try { const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') return null; } catch (e) { /* ignore */ }
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }
  // half-size copies of the snapshot: every draw picks the smallest one that is still at least as large
  // as its destination, so a frame never scales by more than 2× down and never up
  function buildMips(src) {
    const mips = [src];
    let cur = src;
    while (cur.width > 96 && cur.height > 64 && mips.length < 6) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(cur.width / 2)); c.height = Math.max(1, Math.round(cur.height / 2));
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(cur, 0, 0, c.width, c.height);
      mips.push(c); cur = c;
    }
    return mips;
  }
  // the part's SVG glyph (ui.js partIcon, stroke = currentColor) as an image the canvas can draw at any size
  function iconImage(svg) {
    if (!svg || typeof svg !== 'string' || svg.indexOf('<svg') < 0) return null;
    let s = svg.replace(/currentColor/g, CYAN);
    if (s.indexOf('xmlns=') < 0) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    if (!/<svg[^>]*\swidth=/.test(s)) s = s.replace('<svg', '<svg width="320" height="208"');
    const img = new Image();
    img.decoding = 'sync';
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
    return img;
  }

  // ---- glow sprites. All sizes here are device pixels.
  // 9-slice sprite of the shadow that paint(ctx, x, y, size, rad) casts: paint draws a rounded square of
  // `size` at (x, y). m = how far the shadow reaches outside the shape, inner = how far inside the shape the
  // corner tiles reach (from there on the picture is uniform along an edge).
  function nineSprite(blur, rad, m, inner, alpha, paint) {
    const C = m + inner, size = 2 * C + 2;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.shadowColor = 'rgba(' + GLOW_RGB + ',' + alpha + ')';
    x.shadowBlur = blur;
    x.shadowOffsetX = FAR;
    paint(x, m - FAR, m, size - 2 * m, rad);
    return { c, C, m, size };
  }
  function bodyGlowSprite(k) {
    const blur = Math.max(2, Math.round(BODY_BLUR * k)), reach = Math.ceil(blur * 1.5);
    return nineSprite(blur, blur * BODY_RAD, reach, reach, 1, (x, px, py, s, rad) => {
      x.fillStyle = '#000';
      roundRect(x, px, py, s, s, rad);
      x.fill();
    });
  }
  function lineGlowSprites(k) {
    const blur = LINE_BLUR * k, reach = Math.ceil(blur * 1.5 + LINE_W * k);
    return LINE_RADII.map(rad => {
      const sp = nineSprite(blur, rad * k, reach, Math.ceil(rad * k) + reach, 0.9, (x, px, py, s, r) => {
        x.strokeStyle = '#000';
        x.lineWidth = LINE_W * k;
        roundRect(x, px, py, s, s, r);
        x.stroke();
      });
      sp.rad = rad;
      return sp;
    });
  }
  // the glow of the part glyph drawn w × h (CSS px): { c, pad (CSS px around the glyph), w, h }
  function iconGlowSprite(img, w, h, k, blur) {
    const pad = Math.ceil(blur * 1.5);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil((w + 2 * pad) * k)); c.height = Math.max(1, Math.ceil((h + 2 * pad) * k));
    const x = c.getContext('2d');
    x.shadowColor = 'rgba(' + GLOW_RGB + ',.95)';
    x.shadowBlur = blur * k;
    x.shadowOffsetX = FAR;
    x.drawImage(img, pad * k - FAR, pad * k, w * k, h * k);
    return { c, pad, w, h };
  }
  // Draw a 9-slice sprite around the rect (x, y, w, h), with the sprite scaled by s. The context must be in
  // device pixels (identity transform); tile edges are whole pixels, so no seams. A rect too small for the
  // corner tiles gets only their outer part (the shadow keeps its reach; the two halves meet in the middle).
  function drawNine(ctx, sp, x, y, w, h, s, alpha) {
    if (!(alpha > 0.004) || !(w > 0 && h > 0) || !(s > 0)) return;
    const x0 = Math.round(x - sp.m * s), y0 = Math.round(y - sp.m * s), x3 = Math.round(x + w + sp.m * s), y3 = Math.round(y + h + sp.m * s);
    const cw = Math.max(1, Math.min(Math.round(sp.C * s), (x3 - x0) >> 1)), ch = Math.max(1, Math.min(Math.round(sp.C * s), (y3 - y0) >> 1));
    const sw = Math.min(sp.C, cw / s), sh = Math.min(sp.C, ch / s); // the part of a corner tile that is used
    const dx = [x0, x0 + cw, x3 - cw, x3], dy = [y0, y0 + ch, y3 - ch, y3];
    const sx = [0, sw - 1, sp.size - sw, sp.size], sy = [0, sh - 1, sp.size - sh, sp.size];
    const sws = [sw, 1, sw], shs = [sh, 1, sh];
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) {
        const dw = dx[i + 1] - dx[i], dh = dy[j + 1] - dy[j];
        if (dw > 0 && dh > 0) ctx.drawImage(sp.c, sx[i], sy[j], sws[i], shs[j], dx[i], dy[j], dw, dh);
      }
    }
    ctx.globalAlpha = 1;
  }

  let cur = null; // the running transition: { end(land) }

  function capture(ed) {
    if (FAST || !ed || typeof ed.snapshot !== 'function') return null;
    try {
      if (typeof ed.fit === 'function') ed.fit(); // the whole board in view: that is the picture that shrinks
      const s = ed.snapshot();
      if (!s || !s.canvas || !s.rect || !(s.rect.w > 8 && s.rect.h > 8) || !s.canvas.width || !s.canvas.height) return null;
      return { canvas: s.canvas, rect: { x: s.rect.x, y: s.rect.y, w: s.rect.w, h: s.rect.h }, vw: window.innerWidth, vh: window.innerHeight };
    } catch (e) { return null; }
  }

  function play(snap, opts) {
    opts = opts || {};
    cancel();
    if (FAST || !snap || !snap.canvas || !snap.rect) return Promise.resolve();
    return new Promise(resolve => {
      // N5: the overlay is in the page before end() exists; whatever throws while the scene is set up
      // must not leave it there with nothing to end it
      let layerEl = null;
      try {
      const reduced = reducedMotion();
      const vw = window.innerWidth, vh = window.innerHeight;
      const boardR = visibleRect(opts.board);
      // where the old board was; after a resize / rotation: the same picture fitted into the new canvas
      let R0 = { x: snap.rect.x, y: snap.rect.y, w: snap.rect.w, h: snap.rect.h };
      if (snap.vw !== vw || snap.vh !== vh) {
        const b = boardR || { x: 0, y: 0, w: vw, h: vh };
        const k = Math.min(b.w / R0.w, b.h / R0.h, 1);
        R0 = centered(b.x + b.w / 2, b.y + b.h / 2, R0.w * k, R0.h * k);
      }
      const aspect = R0.w / R0.h;

      // destination: the new part's button > the middle of the 零件栏 > the middle of the board
      const targetEl = visibleRect(opts.target) ? opts.target : null;
      const badgeText = !targetEl && !reduced && opts.badge ? String(opts.badge) : '';
      const iconImg = targetEl || badgeText ? iconImage(opts.icon) : null;
      const mode = !targetEl && !badgeText ? 'fade' : iconImg ? 'icon' : 'chip';
      // overlay (in the page from here on, so the badge can be measured)
      const layer = document.createElement('div');
      layer.className = 'tr-layer' + (reduced ? ' reduced' : '');
      layer.setAttribute('data-testid', 'transition');
      layer.setAttribute('aria-hidden', 'true');
      layerEl = layer;
      document.body.appendChild(layer);
      let badge = null;
      let dest; // rect of the glyph at the end
      if (badgeText) {
        badge = document.createElement('div');
        badge.className = 'tr-badge';
        badge.setAttribute('data-testid', 'transition-badge');
        const slot = document.createElement('span');
        slot.className = 'tr-badge-slot';
        const txt = document.createElement('span');
        txt.textContent = badgeText;
        badge.appendChild(slot); badge.appendChild(txt);
        layer.appendChild(badge);
        const bw = badge.offsetWidth, bh = badge.offsetHeight;
        const pal = visibleRect(opts.palette);
        let last = null;
        if (pal && opts.palette.querySelectorAll) opts.palette.querySelectorAll('.pal-btn').forEach(b => { const r = visibleRect(b); if (r && (!last || r.x + r.w > last.x + last.w)) last = r; });
        let bx, by;
        if (pal && last && last.x + last.w + 10 + bw <= Math.min(pal.x + pal.w, vw) - 6) {   // after the last button
          bx = last.x + last.w + 10; by = last.y + last.h / 2 - bh / 2;
        } else if (pal && !last && bw + 12 <= pal.w && bh + 4 <= pal.h) {                     // a 零件栏 without buttons
          bx = pal.x + pal.w / 2 - bw / 2; by = pal.y + pal.h / 2 - bh / 2;
        } else {                                                                              // the top of the board
          const b = boardR || { x: 0, y: 0, w: vw, h: vh };
          bx = b.x + b.w / 2 - bw / 2; by = b.y + 10;
          // v1.4 (review P3-10): … below what the UI shows there (opts.avoid: the 目标 chip, which lies across the
          // top of the board on a phone; the badge used to cover half of the next level's goal)
          bx = clamp(bx, 6, Math.max(6, vw - bw - 6));
          const lim = b.y + b.h - bh - 6;
          (Array.isArray(opts.avoid) ? opts.avoid : []).map(visibleRect).filter(Boolean).sort((p, q) => p.y - q.y).forEach(a => {
            const hit = bx < a.x + a.w + 6 && bx + bw > a.x - 6 && by < a.y + a.h + 6 && by + bh > a.y - 6;
            if (hit && a.y + a.h + 8 <= lim) by = a.y + a.h + 8;
          });
        }
        bx = clamp(bx, 6, Math.max(6, vw - bw - 6)); by = clamp(by, 6, Math.max(6, vh - bh - 6));
        badge.style.left = Math.round(bx) + 'px'; badge.style.top = Math.round(by) + 'px';
        badge.style.opacity = '0';
        const sr = slot.getBoundingClientRect();
        dest = { x: sr.left, y: sr.top, w: sr.width, h: sr.height };
      } else if (targetEl) {
        const g = targetEl.querySelector('svg');
        dest = visibleRect(g) || (() => { const b = visibleRect(targetEl); return centered(b.x + b.w / 2, b.y + b.h * 0.42, Math.min(40, b.w * 0.6), Math.min(26, b.h * 0.5)); })();
      } else {
        const p = visibleRect(opts.palette) || boardR || { x: 0, y: 0, w: vw, h: vh };
        dest = centered(p.x + p.w / 2, p.y + p.h / 2, 30, 30 / aspect);
      }
      const dcx = dest.x + dest.w / 2, dcy = dest.y + dest.h / 2;

      // the chip pose in the middle of the scene: the board, small, with a body and pins around it
      const cw = clamp(Math.min(vw, vh) * 0.24, 104, 190);
      const c0x = R0.x + R0.w / 2, c0y = R0.y + R0.h / 2;
      const P = centered(lerp(c0x, dcx, 0.12), lerp(c0y, dcy, 0.2), cw, cw / aspect);
      const chipH = mode === 'icon' ? dest.h * 1.25 : dest.h * 0.9;
      const Dchip = centered(dcx, dcy, chipH * aspect, chipH);
      const iconAspect = dest.w / dest.h;
      const iconH = Math.min(P.h * 0.62, (P.w * 0.74) / iconAspect);
      const Picon = centered(P.x + P.w / 2, P.y + P.h / 2, iconH * iconAspect, iconH);
      const dist = Math.hypot(dcx - (P.x + P.w / 2), dcy - (P.y + P.h / 2));
      const arc = Math.min(46, dist * 0.12);

      const cv = document.createElement('canvas');
      let k = SPICE.Display ? SPICE.Display.scale() : clamp(window.devicePixelRatio || 1, 1, 3);
      if (vw * vh * k * k > MAX_PIXELS) k = Math.max(1, Math.sqrt(MAX_PIXELS / (vw * vh)));
      cv.width = Math.max(1, Math.round(vw * k)); cv.height = Math.max(1, Math.round(vh * k));
      layer.appendChild(cv);
      const ctx = cv.getContext('2d');
      const mips = buildMips(snap.canvas);
      const pickMip = wDev => { let m = mips[0]; for (let i = 1; i < mips.length; i++) { if (mips[i].width >= wDev) m = mips[i]; else break; } return m; };

      // the glows, blurred once here; no frame sets shadowBlur
      let bodyGlow = null, lineGlows = null, iconGlow = null;
      if (!reduced) {
        try { bodyGlow = bodyGlowSprite(k); lineGlows = lineGlowSprites(k); } catch (e) { bodyGlow = lineGlows = null; }
      }
      const iconReady = () => !!(iconImg && iconImg.complete && iconImg.naturalWidth > 0);
      function buildIconGlow() {
        if (iconGlow !== null || reduced || !iconReady()) return;
        try {
          iconGlow = [iconGlowSprite(iconImg, Picon.w, Picon.h, k, ICON_BLUR), iconGlowSprite(iconImg, dest.w, dest.h, k, ICON_BLUR_END)];
        } catch (e) { iconGlow = false; }
      }
      if (iconImg && !reduced) { if (iconReady()) buildIconGlow(); else iconImg.addEventListener('load', buildIconGlow); }
      // sprite around the rect r (CSS px); s = sprite scale
      function glow(sp, r, s, alpha) {
        if (!sp) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        drawNine(ctx, sp, r.x * k, r.y * k, r.w * k, r.h * k, s, alpha);
        ctx.restore();
      }
      const lineGlowFor = rad => { let best = lineGlows[0]; for (const sp of lineGlows) if (Math.abs(sp.rad - rad) < Math.abs(best.rad - rad)) best = sp; return best; };

      function drawBoard(r, alpha) {
        if (alpha <= 0.004) return;
        ctx.globalAlpha = alpha;
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(pickMip(r.w * k), r.x, r.y, r.w, r.h);
        ctx.globalAlpha = 1;
      }
      function draw(p) {
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ctx.clearRect(0, 0, vw, vh);
        if (reduced) { drawBoard(R0, 1 - p); return; }
        const m1 = EASE(clamp(p / 0.5, 0, 1));
        // onto a badge: the flight is over a little earlier, so part and badge rest together before the end
        const f = badge ? clamp((p - 0.5) / 0.3, 0, 1) : clamp((p - 0.58) / 0.42, 0, 1), m2 = easeInOut(f);
        const out = badge ? 1 - smooth(0.93, 1, p) : 1;            // badge and part leave together
        if (badge) {
          badge.style.opacity = (smooth(0.36, 0.56, p) * out).toFixed(3);
          if (f >= 1 && !badge.classList.contains('landed')) badge.classList.add('landed');
        }
        let r = lerpRect(R0, P, m1), ir = Picon;
        if (f > 0) {
          const lift = Math.sin(Math.PI * m2) * arc;
          r = lerpRect(P, Dchip, m2); r.y -= lift;
          ir = lerpRect(Picon, dest, m2); ir.y -= lift;
        }
        const chipA = smooth(0.05, 0.36, p);                       // the chip body and outline form
        const morph = smooth(0.38, 0.6, p);                        // board picture -> part glyph
        const gA = badge ? out : mode === 'fade' ? 1 - smooth(0.66, 0.98, p) : mode === 'chip' ? 1 - smooth(0.9, 1, p) : 1;
        const shellA = (mode === 'icon' ? 1 - smooth(badge ? 0.58 : 0.66, badge ? 0.78 : 0.92, p) : 1) * gA; // the glyph lands alone
        const rad = Math.min(r.w, r.h) * lerp(0.035, 0.16, m1);
        const lw = clamp(r.w * 0.022, 1.2, 2.6);

        // glow + body
        if (chipA * shellA > 0.004) {
          const a = chipA * shellA;
          glow(bodyGlow, r, lerp(10, BODY_BLUR, 1 - m2) / BODY_BLUR, 0.85 * a * 0.96 * a); // as a shadow: its colour's alpha × the body's
          ctx.fillStyle = 'rgba(8,14,32,' + (0.96 * a).toFixed(3) + ')';
          roundRect(ctx, r.x, r.y, r.w, r.h, rad);
          ctx.fill();
        }
        // the board picture, clipped to the chip body
        const boardA = (mode === 'icon' ? 1 - morph : lerp(1, 0.5, morph)) * (chipA < 1 ? 1 : shellA) * gA;
        if (boardA > 0.004) {
          ctx.save();
          roundRect(ctx, r.x, r.y, r.w, r.h, rad);
          ctx.clip();
          drawBoard(r, boardA);
          ctx.restore();
        }
        if (chipA * shellA > 0.004) {
          // pin stubs on both sides, growing out of the body
          const n = 5, grow = smooth(0.16, 0.44, p), len = Math.max(1.5, r.w * 0.075) * grow;
          ctx.save();
          ctx.globalAlpha = chipA * shellA;
          ctx.lineCap = 'round';
          if (grow > 0.01) {
            ctx.strokeStyle = '#9df3ff';
            ctx.lineWidth = clamp(r.h * 0.045, 1.1, 4);
            ctx.beginPath();
            for (let i = 0; i < n; i++) {
              const y = r.y + r.h * (i + 0.5) / n;
              ctx.moveTo(r.x - lw / 2, y); ctx.lineTo(r.x - lw / 2 - len, y);
              ctx.moveTo(r.x + r.w + lw / 2, y); ctx.lineTo(r.x + r.w + lw / 2 + len, y);
            }
            ctx.stroke();
          }
          // a soft inner tint, then the glowing outline
          roundRect(ctx, r.x, r.y, r.w, r.h, rad);
          ctx.fillStyle = 'rgba(57,230,255,' + (0.05 + 0.05 * morph).toFixed(3) + ')';
          ctx.fill();
          if (lineGlows) glow(lineGlowFor(rad), r, 1, chipA * shellA * Math.min(1, lw / LINE_W));
          ctx.strokeStyle = CYAN;
          ctx.lineWidth = lw;
          ctx.stroke();
          // a plain chip: the orientation notch of a DIP package
          if (mode !== 'icon' && morph > 0.01) {
            ctx.globalAlpha = chipA * shellA * morph;
            ctx.beginPath();
            ctx.arc(r.x + r.w / 2, r.y, Math.max(1.5, r.h * 0.1), 0, Math.PI);
            ctx.fillStyle = 'rgba(8,14,32,.95)';
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
        // the part glyph
        if (mode === 'icon' && morph > 0.004 && iconReady()) {
          ctx.save();
          if (iconGlow === null) buildIconGlow();
          if (iconGlow) { // the glow shrinks with the glyph: the wide one fades into the tight one on the way
            ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
            iconGlow.forEach((g, i) => {
              const ga = morph * gA * (i ? m2 : 1 - m2), sx = ir.w / g.w, sy = ir.h / g.h;
              if (ga <= 0.004) return;
              ctx.globalAlpha = ga;
              ctx.drawImage(g.c, ir.x - g.pad * sx, ir.y - g.pad * sy, ir.w + 2 * g.pad * sx, ir.h + 2 * g.pad * sy);
            });
          }
          ctx.globalAlpha = morph * gA;
          ctx.drawImage(iconImg, ir.x, ir.y, ir.w, ir.h);
          ctx.restore();
        }
      }

      // lifecycle
      let done = false, raf = 0, timer = 0, t0 = 0;
      const dur = reduced ? REDUCED_DURATION : DURATION;
      function end(land) {
        if (done) return;
        done = true;
        if (raf) cancelAnimationFrame(raf);
        clearTimeout(timer);
        document.removeEventListener('keydown', onKey, true);
        if (layer.parentNode) layer.parentNode.removeChild(layer);
        if (targetEl) targetEl.classList.remove('tr-await');
        if (iconImg) iconImg.removeEventListener('load', buildIconGlow);
        if (cur && cur.end === end) cur = null;
        if (land && targetEl && targetEl.isConnected) {
          targetEl.classList.remove('tr-pop');
          void targetEl.offsetWidth; // restart the pulse if it is still running
          targetEl.classList.add('tr-pop');
          const off = () => { targetEl.classList.remove('tr-pop'); targetEl.removeEventListener('animationend', off); };
          targetEl.addEventListener('animationend', off);
          setTimeout(off, 900);
          try { if (SPICE.FX && typeof SPICE.FX.burst === 'function') SPICE.FX.burst(dcx, dcy, CYAN); } catch (e) { /* ignore */ }
          try { if (typeof opts.onLand === 'function') opts.onLand(); } catch (e) { /* ignore */ }
        }
        resolve();
      }
      function alive() { try { return typeof opts.alive !== 'function' || !!opts.alive(); } catch (e) { return false; } }
      function frame(now) {
        raf = 0;
        if (done) return;
        if (!alive()) { end(false); return; }
        if (!t0) t0 = now;
        const p = clamp((now - t0) / dur, 0, 1);
        try { draw(p); } catch (e) { end(true); return; }
        if (p >= 1) { end(true); return; }
        raf = requestAnimationFrame(frame);
      }
      // Esc ends the scene and is used up: ending it lets the caller open the next level's dialogue at once
      // (in a microtask, before the next key listener runs), and the same key press must not close that too
      function onKey(e) {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        end(alive());
      }
      // a click / tap anywhere skips to the end; on the back button it also goes back
      layer.addEventListener('click', e => {
        const x = e.clientX, y = e.clientY;
        end(alive());
        try {
          const under = document.elementFromPoint(x, y);
          const back = under && under.closest && under.closest('[data-testid="back"]');
          if (back) back.click();
        } catch (err) { /* ignore */ }
      });
      document.addEventListener('keydown', onKey, true);

      cur = { end, layer };
      if (targetEl) targetEl.classList.add('tr-await');
      try { draw(0); } catch (e) { end(false); return; }
      raf = requestAnimationFrame(frame);
      timer = setTimeout(() => end(alive()), HARD_LIMIT); // never in the way for longer than this
      } catch (err) {
        if (cur && cur.layer === layerEl) { const c = cur; cur = null; try { c.end(false); } catch (e) { /* ignore */ } }
        if (layerEl && layerEl.parentNode) layerEl.parentNode.removeChild(layerEl);
        try { if (opts.target && opts.target.classList) opts.target.classList.remove('tr-await'); } catch (e) { /* ignore */ }
        resolve();
      }
    });
  }

  function cancel() { if (cur) cur.end(false); }
  function active() { return !!cur; }

  SPICE.Transition = { capture, play, cancel, active, DURATION, HARD_LIMIT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
