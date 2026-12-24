/* SPICE：静电纪元 — artpack.js (v1.2, built-in pictures; docs/CONTRACT.md §12)
 * SPICE.ArtPack: which picture each art slot shows: art/<slot>.<ext>, inlined by the build as SPICE.ART, else the
 * drawing of src/portraits.js (also when the browser cannot show the inlined picture). A slot named in
 * art/mirror.txt (inlined as SPICE.ART_FLIP) shows its picture mirrored. Nothing here can be changed
 * from inside the game: the pictures change only by replacing the files in art/ and building again.
 * The v1.1 game kept pictures a player imported in localStorage['spice.art.v1']: that record is no longer read; it
 * is removed when the game starts (dropStored, called by src/ui.js).
 * The pictures are only ever shown through <img> and CSS url(): never inlined, so an SVG file cannot run script or
 * load anything. Node-safe: the DOM and the storage are only touched from functions that the browser calls.
 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  const STORE_KEY = 'spice.art.v1';
  const SLOTS = ['delta', 'xiaofu', 'rewop', 'latot', 'title', 'order'];
  const SLOT_LABEL = { delta: 'Δ', xiaofu: '小伏', rewop: 'Rewop', latot: 'Latot', title: '标题画面的 Δ', order: '工单图标' };
  const EXT_MIME = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };
  const FX_SLOTS = { rewop: 1, latot: 1 }; // the game draws over these (broadcast frame, hologram)
  // Where a slot's picture shows. DIALOGUE_SLOTS: the characters who speak. TASK_SLOTS: the small face on the 「任务」
  // panel, which is the level's client: 小伏, 「Latot 档案」, or the work-order icon for a client who is no character.
  // Δ and Rewop are never a client (tests/artpack.test.js checks both lists against the levels and the story text).
  const DIALOGUE_SLOTS = { delta: 1, xiaofu: 1, rewop: 1, latot: 1 };
  const TASK_SLOTS = { xiaofu: 1, latot: 1, order: 1 };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

  // ---------------------------------------------------------------- names and bytes
  // 'Delta.PNG' → 'delta': the file's stem must be a slot name (any case), else null
  function slotOf(fileName) {
    let s = String(fileName == null ? '' : fileName).replace(/^.*[\\/]/, '').trim().toLowerCase();
    const dot = s.lastIndexOf('.');
    if (dot > 0) s = s.slice(0, dot);
    s = s.trim();
    if (SLOTS.indexOf(s) >= 0) return s;
    return null;
  }
  function extOf(fileName) {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(fileName || ''));
    return m ? m[1].toLowerCase() : '';
  }
  const ascii = (b, at, s) => { for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false; return true; };
  // the kind of file by its first bytes: 'png' | 'jpeg' | 'webp' | 'gif' | 'avif' | 'svg' | null
  function sniff(bytes) {
    const b = bytes;
    if (!b || !b.length) return null;
    if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 'PNG') && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
    if (b.length >= 12 && ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) return 'webp';
    if (b.length >= 6 && (ascii(b, 0, 'GIF87a') || ascii(b, 0, 'GIF89a'))) return 'gif';
    if (b.length >= 12 && ascii(b, 4, 'ftyp') && (ascii(b, 8, 'avif') || ascii(b, 8, 'avis'))) return 'avif';
    // SVG: text whose first element is <svg (after a BOM, an XML declaration, comments, a DOCTYPE)
    let s = '';
    const n = Math.min(b.length, 8192);
    for (let i = 0; i < n; i++) { if (b[i] === 0) return null; s += String.fromCharCode(b[i]); }
    return looksLikeSvg(s) ? 'svg' : null;
  }
  function looksLikeSvg(text) {
    let s = String(text || '').replace(/^(\uFEFF|\u00EF\u00BB\u00BF)/, '');
    for (let guard = 0; guard < 40; guard++) {
      s = s.replace(/^\s+/, '');
      if (s.slice(0, 2) === '<?') { const e = s.indexOf('?>'); if (e < 0) return false; s = s.slice(e + 2); continue; }
      if (s.slice(0, 4) === '<!--') { const e = s.indexOf('-->'); if (e < 0) return false; s = s.slice(e + 3); continue; }
      if (/^<!doctype/i.test(s)) {
        const sub = s.indexOf('['), gt = s.indexOf('>');
        if (gt < 0) return false;
        if (sub >= 0 && sub < gt) { const e = s.indexOf(']>'); if (e < 0) return false; s = s.slice(e + 2); } else s = s.slice(gt + 1);
        continue;
      }
      break;
    }
    return /^<svg[\s>/]/i.test(s);
  }
  // ---------------------------------------------------------------- data: URLs
  const RASTER_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
  const SVG_URL = /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+=*$/;
  const isArtUrl = v => typeof v === 'string' && (RASTER_URL.test(v) || SVG_URL.test(v));

  // ---------------------------------------------------------------- what a slot shows
  const isNode = typeof process !== 'undefined' && !!(process.versions && process.versions.node) && typeof root.document === 'undefined';
  // slots whose picture (art/<slot>.<ext> of the build) the browser could not show: the built-in drawing takes over
  let dead = {};
  // The v1.1 record of pictures imported in the game: not read any more, removed quietly. The save
  // (localStorage['spice.save.v1']) is another key and is not touched.
  function dropStored() {
    if (isNode) return false; // nothing is stored under Node
    try { const st = root.localStorage; if (!st) return false; st.removeItem(STORE_KEY); st.removeItem('spice.art.probe'); return true; } catch (e) { return false; }
  }
  function buildArt() { return isObj(SPICE.ART) ? SPICE.ART : {}; }

  // resolve(slot) → { slot, source: 'build' | 'builtin', url, flip }. flip: the build's art/mirror.txt names the
  // slot, so its picture is shown mirrored (never the built-in drawing, which already faces the right way).
  function resolve(slot) {
    const out = { slot: slot, source: 'builtin', url: '', flip: false };
    if (SLOTS.indexOf(slot) < 0) return out;
    const b = buildArt()[slot];
    if (isArtUrl(b) && !dead[slot]) { out.source = 'build'; out.url = b; out.flip = isObj(SPICE.ART_FLIP) && SPICE.ART_FLIP[slot] === true; }
    return out;
  }
  function deadSlots() { return SLOTS.filter(k => !!dead[k]); }
  // A picture failed to load in an <img>: the slot shows the built-in drawing, here and from now on. (The browser
  // calls this through one capturing 'error' listener, see watchPictures; ui.js also calls it for portraits it
  // keeps outside the document, where that listener hears nothing.) Every copy of the failed picture in the
  // document is replaced, and the listeners of onDead are told, so that whoever keeps portrait nodes of the slot
  // elsewhere can drop them.
  function pictureFailed(img) {
    const host = img && img.closest ? img.closest('[data-art]') : null;
    if (!host) return false;
    const slot = host.getAttribute('data-art');
    if (SLOTS.indexOf(slot) < 0 || host.getAttribute('data-art-src') !== 'build') return false;
    const r = resolve(slot);
    // the slot still shows this very picture: it is dead. (Otherwise the node is a leftover of a slot already
    // marked; it is only swept out below.)
    const current = r.source === 'build' && img.getAttribute('src') === r.url;
    if (current) dead[slot] = true;
    let swapped = 0;
    const doc = host.ownerDocument;
    if (doc && dead[slot]) {
      doc.querySelectorAll('[data-art="' + slot + '"][data-art-src="build"]').forEach((n) => {
        const t = doc.createElement('template');
        t.innerHTML = builtinHtml(slot); // markup that portraits.js builds
        n.replaceWith(t.content);
        swapped++;
      });
    }
    if (!current && !swapped) return false;
    deadFns.slice().forEach((fn) => { try { fn(slot); } catch (e) { /* a listener that is gone */ } });
    return true;
  }
  // onDead(fn): fn(slot) is called each time a slot's picture turned out to be unshowable (after resolve(slot) has
  // changed and the copies in the document were replaced) → a function that removes the listener
  const deadFns = [];
  function onDead(fn) {
    if (typeof fn !== 'function') return function () {};
    deadFns.push(fn);
    return function () { const i = deadFns.indexOf(fn); if (i >= 0) deadFns.splice(i, 1); };
  }
  let watching = false;
  function watchPictures(doc) {
    if (watching || !doc || typeof doc.addEventListener !== 'function') return;
    watching = true;
    // 'error' does not bubble, but it is seen on the way down
    doc.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.classList && t.classList.contains('ap-img')) pictureFailed(t); }, true);
  }

  // ---------------------------------------------------------------- markup
  // Rewop's broadcast frame: viewfinder corners and the live dot (drawn by the game over any Rewop picture)
  const HUD = '<span class="ap-hud" aria-hidden="true"><i class="ap-c ap-c1"></i><i class="ap-c ap-c2"></i><i class="ap-c ap-c3"></i><i class="ap-c ap-c4"></i><b class="ap-rec pt-rec"></b></span>';
  // a picture in a portrait box (dialogue, the 任务 face). r: { url, flip }; url must be a data: URL
  // that passed isArtUrl (base64 only, so it is safe inside the attribute and inside url('…')).
  function pictureHtml(slot, r) {
    if (!r || !isArtUrl(r.url) || SLOTS.indexOf(slot) < 0) return '';
    const fx = !!FX_SLOTS[slot];
    return '<span class="ap-art ap-' + slot + '" data-art="' + slot + '" data-art-src="build" aria-hidden="true" style="--ap-src:url(\'' + r.url + '\')">' +
      '<span class="ap-pic' + (r.flip ? ' ap-flip' : '') + (slot === 'latot' ? ' pt-holo' : '') + '">' +
      '<img class="ap-img" src="' + r.url + '" alt="" draggable="false">' + (fx ? '<span class="ap-lines"></span>' : '') + '</span>' +
      (slot === 'rewop' ? HUD : '') + '</span>';
  }
  // the title figure in front of the built-in backdrop (the Δ of traces and its arcs stay)
  function titleHtmlOf(r) {
    if (!r || !isArtUrl(r.url)) return '';
    const P = SPICE.Portraits;
    let back = '';
    try { back = P && typeof P.titleArt === 'function' ? P.titleArt({ figure: false }) || '' : ''; } catch (e) { back = ''; }
    return '<span class="ap-title" data-art="title" data-art-src="build" aria-hidden="true">' + back +
      '<span class="ap-title-fig delta-idle"><img class="ap-img' + (r.flip ? ' ap-flip' : '') + '" src="' + r.url + '" alt="" draggable="false"></span></span>';
  }
  // what ui.js asks: '' means "draw the built-in art"
  function portraitHtml(who) {
    if (who === 'title' || SLOTS.indexOf(who) < 0) return '';
    const r = resolve(who);
    return r.source === 'builtin' ? '' : pictureHtml(who, r);
  }
  function titleHtml() {
    const r = resolve('title');
    return r.source === 'builtin' ? '' : titleHtmlOf(r);
  }
  function builtinHtml(slot) {
    const P = SPICE.Portraits;
    try { return !P ? '' : slot === 'title' ? P.titleArt() || '' : P.portrait(slot) || ''; } catch (e) { return ''; }
  }

  // ---------------------------------------------------------------- exports
  SPICE.ArtPack = {
    STORE_KEY: STORE_KEY, SLOTS: SLOTS.slice(), SLOT_LABEL: SLOT_LABEL, EXT_MIME: EXT_MIME,
    slotOf: slotOf, extOf: extOf, sniff: sniff, looksLikeSvg: looksLikeSvg, isArtUrl: isArtUrl,
    resolve: resolve, deadSlots: deadSlots, onDead: onDead, pictureFailed: pictureFailed, watchPictures: watchPictures,
    reload: function () { dead = {}; },
    dropStored: dropStored,
    DIALOGUE_SLOTS: Object.keys(DIALOGUE_SLOTS), TASK_SLOTS: Object.keys(TASK_SLOTS),
    portraitHtml: portraitHtml, titleHtml: titleHtml, pictureHtml: pictureHtml,
  };

  if (!isNode && root.document) watchPictures(root.document);

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
