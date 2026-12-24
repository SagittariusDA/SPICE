/* SPICE：静电纪元 — portraits.js (v1.1, portraits agent)
 * SPICE.Portraits.portrait(who) → an inline SVG string (viewBox 0 0 160 160) or '' when there is none;
 * keys: delta xiaofu rewop latot order. SPICE.Portraits.titleArt() → the title-screen SVG (viewBox 0 0 320 380);
 * titleArt({ figure: false }) → the same backdrop without Δ (for the title picture of art/, src/artpack.js).
 * Pure strings: no DOM access, safe under Node. Every call gets fresh gradient/clip/mask ids.
 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  let seq = 0;
  const nextId = () => 'pt' + (++seq) + '-';

  // ---------------------------------------------------------------- helpers
  function stops(list) {
    return list.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>').join('');
  }
  // linear gradient in user space
  function lg(id, x1, y1, x2, y2, list) {
    return '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops(list) + '</linearGradient>';
  }
  // radial gradient in user space
  function rg(id, cx, cy, r, list, fx, fy) {
    return '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + cx + '" cy="' + cy + '" r="' + r + '"' +
      (fx != null ? ' fx="' + fx + '" fy="' + fy + '"' : '') + '>' + stops(list) + '</radialGradient>';
  }
  const P = (d, fill, extra) => '<path d="' + d + '" fill="' + fill + '"' + (extra ? ' ' + extra : '') + '/>';
  const L = (d, stroke, w, extra) => '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (extra ? ' ' + extra : '') + '/>';
  const url = id => 'url(#' + id + ')';
  // a shape kept in <defs> (id), its clip path (id+'c'), and a rim-light mask (id+'r'): the shape minus itself
  // moved by (dx, dy), i.e. a crescent on the side opposite the move
  function shape(id, d, dx, dy) {
    return '<path id="' + id + '" d="' + d + '"/>' +
      '<clipPath id="' + id + 'c"><use href="#' + id + '"/></clipPath>' +
      (dx != null ? '<mask id="' + id + 'r" maskUnits="userSpaceOnUse" x="-20" y="-20" width="400" height="420"><use href="#' + id + '" fill="#fff"/><use href="#' + id + '" fill="#000" transform="translate(' + dx + ' ' + dy + ')"/></mask>' : '');
  }
  const use = (id, fill, extra) => '<use href="#' + id + '" fill="' + fill + '"' + (extra ? ' ' + extra : '') + '/>';
  const rim = (id, fill, extra) => '<rect x="-20" y="-20" width="400" height="420" fill="' + fill + '" mask="url(#' + id + 'r)"' + (extra ? ' ' + extra : '') + '/>';
  const clip = (id, body) => '<g clip-path="url(#' + id + 'c)">' + body + '</g>';
  // deterministic pseudo-random numbers (mulberry32), so the art is the same on every call
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f1 = v => (Math.round(v * 10) / 10).toString();
  // a bumpy cloud outline (an afro): n bumps around an ellipse, each bump a quadratic curve pushed outward
  function cloud(cx, cy, rx, ry, n, amp, seed, a0) {
    const r = rng(seed), pts = [];
    a0 = a0 || 0;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + (r() - 0.5) * 0.35) / n * Math.PI * 2, k = 1 + (r() - 0.5) * 0.06;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, a]);
    }
    let d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      let am = (p[2] + q[2]) / 2;
      if (q[2] < p[2]) am += Math.PI;
      const bump = 1 + amp * (0.7 + r() * 0.6);
      const mx = cx + Math.cos(am) * rx * bump, my = cy + Math.sin(am) * ry * bump;
      d += 'Q' + f1(mx) + ' ' + f1(my) + ' ' + f1(q[0]) + ' ' + f1(q[1]);
    }
    return d + 'Z';
  }
  // small curl strokes scattered over an ellipse (hair texture), lit side first
  function curls(cx, cy, rx, ry, n, seed, size) {
    const r = rng(seed);
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, t = Math.sqrt(r());
      const x = cx + Math.cos(a) * rx * t, y = cy + Math.sin(a) * ry * t, s = size * (0.7 + r() * 0.6), b = r() * Math.PI * 2;
      d += 'M' + f1(x + Math.cos(b) * s) + ' ' + f1(y + Math.sin(b) * s) + 'A' + f1(s) + ' ' + f1(s) + ' 0 0 1 ' + f1(x - Math.cos(b) * s) + ' ' + f1(y - Math.sin(b) * s);
    }
    return d;
  }
  // the root element; data-portrait names the drawing (a hook for tests and CSS)
  const svg = (vb, who, body) => '<svg viewBox="' + vb + '" aria-hidden="true" data-portrait="' + who + '">' + body + '</svg>';

  // ---------------------------------------------------------------- palette (tokens: --bg #070b18, --cyan #39e6ff,
  // --magenta #ff4fd8, --amber #ffb627, --good #3dff9a)
  const C = {
    cyan: '#39e6ff', rimHi: '#b8f6ff', amber: '#ffb627', magenta: '#ff4fd8', good: '#3dff9a',
    ink: '#1a0e08',
  };

  // ---------------------------------------------------------------- Δ: the head (slight 3/4, facing right), shared with the title art
  // a broad equilateral skull (apex up, the jaw as its base), bald, weathered; warm key light from the front-right,
  // cool shadows and a cyan rim light from the charged air behind him
  function deltaHead(I) {
    const head = 'M75.4 24C78 19.4 82 19.4 84.6 24C91 34 100 48 108 61C111 66 113.6 69 113.4 72C115 75.4 117 78 119 81C122 86 125 92 126 96C127 100 125 103 121 104.5C113 107 106 108 101 109C96 112 88 113 82 111.6C66 109.6 46 106.6 35 103C30 101 28.6 97 30.4 93C40 72 60 46 75.4 24Z';
    return {
      defs: lg(I + 'sk', 122, 40, 38, 104, [[0, '#f4c79c'], [0.4, '#cf9160'], [1, '#6c3b26']]) +
        lg(I + 'rm', 0, 14, 0, 110, [[0, '#e6fdff'], [0.45, C.cyan, 0.95], [1, C.cyan, 0.2]]) +
        '<filter id="' + I + 'sf" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".45"/></filter>' +
        shape(I + 'h', head, 2.2, 0.6),
      body:
        // shadow the head casts on the turtleneck
        P('M38 102C56 110 90 116 124 100L126 116C100 124 62 122 40 114Z', '#0c1124', 'opacity=".6"') +
        use(I + 'h', url(I + 'sk')) +
        clip(I + 'h',
          // cool side plane, away from the key light
          P('M80 10C70 32 60 54 58 72C56 88 62 100 58 116L20 116L20 10Z', '#2a3766', 'opacity=".34"') +
          P('M80 10C74 32 66 54 64 72C63 86 68 100 64 116L20 116L20 10Z', '#5a2c18', 'opacity=".22"') +
          // half-tone over the near cheek (Rembrandt light: a small lit triangle stays under the eye)
          P('M64 72C70 79 78 81 86 80C88 86 87 94 86 112L56 112C62 100 64 86 64 72Z', '#5a2c18', 'opacity=".26"') +
          P('M70 81L84 81L78 90Z', '#ffd9a8', 'opacity=".22"') +
          // crown highlight on the bald head
          P('M85.6 27C93 38 101 50 106 60C98 52 91 42 85.6 27Z', '#ffeccc', 'opacity=".6"') +
          '<ellipse cx="83.6" cy="28" rx="2.6" ry="1.4" fill="#fff4e0" opacity=".5"/>' +
          // brow ridge and eye sockets
          P('M60 72C66 66 80 65 88 70C88 76 84 80 76 80C68 80 62 77 60 72Z', '#5e2c12', 'opacity=".32"') +
          P('M95 70C101 66 112 66 116 70C114 76 109 78 103 78C99 77 96 74 95 70Z', '#5e2c12', 'opacity=".22"') +
          // under the cheekbones, stubble along the jaw
          P('M108 90C112 92 117 92 121 89L124 102L110 108Z', '#4e2410', 'opacity=".22"') +
          P('M36 97C50 103 70 106 82 105C86 108 94 108 100 105C108 103 116 100 126 93L128 116L30 116Z', '#3a2a28', 'opacity=".3"') +
          // nose: shadowed near side and its cast shadow, lit ridge and tip
          P('M88.5 72C87 79 85.6 85 86 89C88 91.6 92 92 95 91C92.6 86 90.6 79 88.5 72Z', '#4e2410', 'opacity=".38"') +
          P('M87 91.4C90 93.6 96 93.4 99 91.6C96 94.6 90 94.8 87 91.4Z', '#3a1a0a', 'opacity=".4"') +
          P('M90.6 73C93 78.6 96 84 97.8 88.6C95.4 84.4 92.6 79 90.6 73Z', '#ffeccc', 'opacity=".7"') +
          '<ellipse cx="96.6" cy="88.4" rx="1.6" ry="1" fill="#ffeccc" opacity=".6"/>' +
          // age spots
          '<ellipse cx="70" cy="46" rx="2.4" ry="1.6" fill="#8a4a24" opacity=".35"/><ellipse cx="96" cy="48" rx="1.6" ry="1.1" fill="#8a4a24" opacity=".3"/>' +
          // ruddy nose and cheeks, a cooler crown
          '<ellipse cx="93" cy="86" rx="6" ry="5" fill="#c4553a" opacity=".22"/><ellipse cx="110" cy="87" rx="6" ry="4" fill="#c4553a" opacity=".1"/><ellipse cx="72" cy="88" rx="8" ry="5" fill="#c4553a" opacity=".12"/>' +
          P('M60 50L100 50L80 18Z', '#c9b8a8', 'opacity=".12"')
        ) +
        rim(I + 'h', url(I + 'rm'), 'filter="' + url(I + 'sf') + '"') +
        // ear
        P('M40.5 76C35.5 74 31.6 77 32.4 83C33.4 89 36.6 93 41.6 94C43.6 94 44.6 92 44.2 90Z', '#94523a') +
        L('M39.6 79C37.2 78.6 36 80.6 36.6 83.6C37.2 86.6 38.6 89 40.6 89.6', '#40200e', 1.1) +
        L('M40.5 76C35.5 74 31.6 77 32.4 83', C.cyan, 1, 'opacity=".75"') +
        // scar on the near temple
        L('M62 50L68.5 62', '#f2c79a', 1.4, 'opacity=".75"') + L('M63 50.6L69.4 62.6', '#5a2c18', 0.6, 'opacity=".6"') +
        // forehead lines
        L('M78 57C86 55.5 96 55.5 106 57M80 62C87 61 95 61 103 62', '#7e431f', 0.8, 'opacity=".6"') +
        // brows: heavy and grey, level (stern, not angry)
        P('M60 70C66 65.6 78 65 87 68L86.8 70.4C78 68.2 68 68.8 60.6 72.4Z', '#d3cbbb') +
        L('M60.6 72.4C68 68.8 78 68.2 86.8 70.4', '#4e2f18', 0.7, 'opacity=".7"') +
        // (the far brow ends inside the far temple's edge, which is at x 111.2-112.8 for y 66-69)
        P('M95 68.2C101 65.6 107 65.1 110.4 65.9L110.9 67.9C107.2 67.5 101.6 68.4 95.6 70.6Z', '#d3cbbb', 'data-part="far-brow"') +
        // eyes: narrow, heavy-lidded, looking ahead
        P('M66.5 75.6C70 73 79 72.6 84 75C80.5 77.8 71 78.2 66.5 75.6Z', '#e9dcc6') +
        '<circle cx="78" cy="75.4" r="2.4" fill="#3b1e0a"/><circle cx="78.8" cy="74.6" r=".6" fill="#fff" opacity=".85"/>' +
        L('M66 75.6C70 72.4 79 71.8 84.6 74.8', C.ink, 1.6) + L('M68 77.6C72 78.8 78 78.8 82.5 77.2', '#5e2c12', 0.8) +
        P('M97.5 74.2C101 72.2 107 72 111 73.6C108 75.8 101 76.2 97.5 74.2Z', '#e9dcc6') +
        '<circle cx="105.8" cy="74.1" r="2.2" fill="#3b1e0a"/><circle cx="106.5" cy="73.4" r=".55" fill="#fff" opacity=".85"/>' +
        L('M97 74.2C101 71.6 107 71.2 111.6 73.2', C.ink, 1.5) +
        // idle blink (hidden unless the .pt-blink animation shows it)
        '<g class="pt-blink">' + P('M65.6 75.6C70 71.6 79 71 85 74.6C82 78.6 70 79 65.6 75.6Z', '#b77a4c') + P('M96.6 74.2C101 71 107 70.6 112 72.8C109 76.6 100 76.8 96.6 74.2Z', '#c98d5a') + L('M66 76.4C71 78.4 79 78.4 84.6 75.6M97 74.8C101 76.4 107 76.4 111.6 74', C.ink, 1.3) + '</g>' +
        // crow's feet, bags
        L('M65 76.4C63 75.6 61.4 75.4 60 75.6M65.4 78.2C63.6 79 62.2 80 61 81', '#40200e', 0.8, 'opacity=".8"') +
        L('M112.2 74.7C113 74.6 113.7 74.6 114.2 74.8', '#40200e', 0.7, 'opacity=".7" data-part="far-crowsfeet"') +
        // nostrils
        L('M86.4 89C88 91 90.6 91.6 93 90.8M97.4 89.6C98.8 90.2 100 90 101 89', '#40200e', 1.1) +
        // nasolabial folds
        L('M84.6 87.4C80.8 90.4 79.6 95 80.6 100M102.6 88.4C105.6 91 107.4 95 107.4 99', '#5e2c12', 0.9, 'opacity=".8"') +
        // mustache: thick, grey, clipped
        P('M80.5 96.4C84 92.6 90 92 94 93.2C98 92 104 92.6 107.5 96C108 97.6 107.4 98.8 106 99C101 98.2 97 97.8 94 98.4C90 97.8 86 98.2 81.6 99.2C80.4 98.8 80 97.6 80.5 96.4Z', '#ddd6c8') +
        P('M81.6 99.2C86 98.2 90 97.8 94 98.4C97 97.8 101 98.2 106 99C102 100.2 86 100.4 81.6 99.2Z', '#6f6456', 'opacity=".6"') +
        L('M84 96.4C87.4 95.2 91 95 93.6 95.6M95 95.6C98 95 101.4 95.2 104.6 96.2', '#9a8f7e', 0.6) +
        // mouth: a firm line, the corners slightly down
        L('M84 102C88 101.2 92 101 95 101C98 100.8 101 100.4 104 99.4', '#3a1a0a', 1.4) + L('M104.2 99.2C105.4 98.6 106 97.8 106.2 97', '#5e2c12', 0.8, 'opacity=".8"') +
        P('M87 103.4C91 105 97 105 101 103.4C99 106 89 106 87 103.4Z', '#6a3518', 'opacity=".45"'),
    };
  }

  // Δ's bust: an old greatcoat (no rank left on the shoulder boards, one ribbon bar) over a dark turtleneck
  function deltaBust(I) {
    return lg(I + 'ct', 150, 118, 10, 150, [[0, '#2f4278'], [0.45, '#1c2a50'], [1, '#0e1530']]) + '|' +
      // turtleneck
      P('M38 104C60 112 100 116 126 102L132 160L30 160Z', '#262c44') +
      L('M52 122L52 160M62 124L62 160M72 125L72 160M82 125L82 160M92 125L92 160M102 124L102 160M112 122L112 160', '#1a1f33', 1.2) +
      P('M38 108C60 118 100 120 126 106L127 118C102 130 60 128 40 120Z', '#2e3550') +
      L('M40 120C60 128 102 130 127 118', '#141829', 1.4) +
      // coat
      P('M7 160C4 152 4 144 9 138C17 129 27 122 38 117L56 132C62 142 66 152 67 160Z', url(I + 'ct')) +
      P('M153 160C156 152 156 144 152 137C145 128 136 121 126 116L108 130C104 140 102 152 102 160Z', url(I + 'ct')) +
      // lapels
      P('M38 117L56 132L66 160L58 160L48 138L32 124Z', '#24345f') + L('M38 117L56 132L66 160', '#0b1126', 1.2) +
      P('M126 116L108 130L102 160L110 160L116 138L134 122Z', '#34497f') + L('M126 116L108 130L102 160', '#0b1126', 1.2) +
      // folds
      L('M22 142C26 148 28 154 28 160M140 140C138 148 136 154 136 160', '#0a1024', 1.4, 'opacity=".7"') +
      // shoulder boards: the stars are gone, the holes stay
      P('M11 136L34 121L43 126L19 141Z', '#1b2850', 'stroke="#c9963a" stroke-width="1.3" stroke-linejoin="round"') +
      '<circle cx="24" cy="132" r=".9" fill="#070b18"/><circle cx="31" cy="128" r=".9" fill="#070b18"/>' +
      P('M128 119L149 127L147 133L125 125Z', '#2a3c70', 'stroke="#e0aa48" stroke-width="1.2" stroke-linejoin="round"') +
      // buttons
      '<circle cx="61" cy="146" r="2.1" fill="#8f6420"/><circle cx="108" cy="144" r="2.3" fill="#d9a441"/><circle cx="106" cy="156" r="2.3" fill="#d9a441"/>' +
      // ribbon bar (muted)
      '<g transform="translate(117 139) rotate(5)" opacity=".7"><rect width="4.6" height="3" fill="#b1408f"/><rect x="5" width="4.6" height="3" fill="#2aa3b5"/><rect x="10" width="4.6" height="3" fill="#33b070"/></g>' +
      // cyan rim along the near shoulder
      L('M7 158C4 150 4 144 9 138C17 129 27 122 38 117', C.cyan, 1.1, 'opacity=".75"');
  }

  function delta() {
    const I = nextId();
    const h = deltaHead(I);
    const b = deltaBust(I).split('|');
    return svg('0 0 160 160', 'delta', '<defs>' + h.defs + b[0] + '</defs>' + b[1] + h.body);
  }

  // ---------------------------------------------------------------- 小伏: lightning chaser (3/4, facing left)
  // a huge static afro with storm goggles pushed up, a cheeky grin, a windbreaker with reflective stripes
  function xiaofu() {
    const I = nextId();
    const hair = cloud(88, 50, 62, 50, 26, 0.09, 7, 0.2);
    // the face: the profile on the left; behind, one curve from the jaw angle (92.4,102.6) up the cheek to the temple,
    // which the side lock covers, so the face meets the hair in a hairline and not in a cut edge (it has no rim light)
    const face = 'M64 64C60 68 58 74 57.6 79C57.4 81 58.4 82.6 58 84.6C57.2 88 55 91.6 53.6 94.4C53 95.8 53.6 97.2 55.2 97.4C56.2 97.6 56.4 98.6 55.8 100C55.2 101.6 55.8 103 56.4 103.6C55.8 104.6 56 106 57 107C57.6 108.4 58 109.6 59 111.2C61 114 64.6 115.2 69 114.8C77 113.8 86 109 92.4 102.6C95 99.4 96.2 94 96.2 88C96.2 80 93 71 86 64.4C84 62.6 82 61.2 80 60Z';
    const fringe = cloud(80, 63, 22, 6.5, 10, 0.24, 3, 3.3);
    // the side lock: the afro comes down over the temple to the ear; its front edge is a curly hairline
    const lock = 'M87 67Q86.4 70.6 89.2 72.2Q88.6 76 91.4 77.6Q90.6 81.4 92.8 83.4Q91.8 87 93.6 89Q92.4 92.6 94 94.6Q93 97.6 95.4 98.6Q97.6 99.4 99.6 98.4C101 92 101 82 98.6 74C96.8 69 93 66 87 67Z';
    return svg('0 0 160 160', 'xiaofu',
      '<defs>' +
      rg(I + 'hg', 64, 40, 96, [[0, '#4d3a84'], [0.55, '#2c1f4c'], [1, '#140c27']]) +
      lg(I + 'sk', 52, 80, 100, 110, [[0, '#f8cfaa'], [0.5, '#e0a27c'], [1, '#9a5640']]) +
      lg(I + 'jk', 20, 130, 150, 160, [[0, '#24416e'], [0.5, '#182c52'], [1, '#0d1833']]) +
      lg(I + 'rm', 0, 0, 0, 110, [[0, '#e6fdff'], [0.6, C.cyan, 0.9], [1, C.cyan, 0.3]]) +
      lg(I + 'gl', 0, 48, 0, 66, [[0, '#e9fdff'], [0.45, '#5fe9ff'], [1, '#0f5f7a']]) +
      '<filter id="' + I + 'sf" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".5"/></filter>' +
      shape(I + 'a', hair, -3, 1) + shape(I + 'f', face) + shape(I + 'k', lock) + '<path id="' + I + 'g" d="' + fringe + '"/>' +
      '<g id="' + I + 'cu">' +
      L(curls(80, 44, 54, 42, 48, 11, 4.6), '#120a22', 1.3, 'opacity=".55"') +
      L(curls(64, 34, 36, 26, 28, 12, 3.8), '#8270c4', 1.1, 'opacity=".5"') +
      L(curls(114, 54, 28, 34, 18, 13, 4), '#4ad6f0', 1, 'opacity=".35"') + '</g>' +
      '</defs>' +
      // jacket
      P('M18 160C22 148 36 139 56 134L74 129L96 129C114 133 132 140 144 150C148 154 150 157 150 160Z', url(I + 'jk')) +
      P('M102 137C116 140 130 146 142 155L140 159C128 151 116 145 100 142Z', C.cyan, 'opacity=".85"') +
      P('M26 152C33 146 42 142 52 140L52 144C42 146 35 149 29 155Z', C.cyan, 'opacity=".5"') +
      // chest strap with a little storm meter
      P('M116 133L124 136L74 160L60 160Z', '#6a4524') + L('M120 134.6L67 160', '#a0703a', 0.8, 'stroke-dasharray="2 2"') +
      '<rect x="96" y="140" width="13" height="9" rx="2" fill="#0d1428" stroke="#3a4a72" stroke-width="1" transform="rotate(-24 102 144)"/>' +
      '<rect x="98.6" y="142" width="7.6" height="4.6" rx="1" fill="' + C.cyan + '" opacity=".85" transform="rotate(-24 102 144)"/>' +
      // neck (its top reaches up under the jaw angle and the ear, so no gap shows there)
      P('M73 110C74.6 118 74.6 126 73 134L95 134C93 126 92 116 93.4 100Z', '#b86e52') +
      P('M73 110C79 115 87 114 93.4 101L93.4 117C87 121 79 120 74 117Z', '#7a3a2c', 'opacity=".5"') +
      // collar (stand-up, unzipped)
      P('M69 119C77 125 89 125 97 120L104 135C92 141 76 141 63 135Z', '#1c335c') +
      P('M69 119L75 139L63 135Z', '#13254a') + L('M69 119C77 125 89 125 97 120', '#3a5f96', 1) +
      L('M75.4 139.6L80.6 160', '#0a1430', 1.6) + L('M75.4 139.6L80.6 160', '#5b7fb5', 0.5, 'stroke-dasharray="1 1.4"') + '<rect x="74" y="138" width="3.2" height="5" rx="1" fill="#9fb4d6" transform="rotate(-14 75.6 140.5)"/>' +
      // afro
      use(I + 'a', url(I + 'hg')) +
      clip(I + 'a', '<use href="#' + I + 'cu"/>') +
      rim(I + 'a', url(I + 'rm'), 'filter="' + url(I + 'sf') + '"') +
      // face
      use(I + 'f', url(I + 'sk')) +
      clip(I + 'f',
        P('M85 70C92.6 80 95.6 92 91.6 110L100 112L100 66Z', '#8a4535', 'opacity=".2"') + P('M89.6 70C95.6 80 98 92 94.6 108L100 112L100 66Z', '#8a4535', 'opacity=".22"') +
        P('M72 100C78 104 86 104 92 100L92 116L70 116Z', '#8a4535', 'opacity=".22"') +
        '<ellipse cx="80" cy="96" rx="7" ry="4.2" fill="#ff7a8a" opacity=".22"/><ellipse cx="57" cy="94" rx="3" ry="2.4" fill="#ff7a8a" opacity=".18"/>' +
        P('M62 72C66 74 70 74 74 73C70 76 65 76 62 72Z', '#fff1e0', 'opacity=".45"')
      ) +
      // ear lobe with a bolt earring; the side lock, drawn next, covers its top
      P('M92 96C95 95 97.6 97 97 100.6C96.6 103 94.6 104 92.6 103.4Z', '#b86e52', 'data-part="ear"') +
      P('M95.6 104L93 109.6L95.4 109.8L93.6 114.6L98.2 108L95.8 107.8L97.6 104Z', C.amber) +
      // side lock: the afro comes down over the temple to the ear (same fill and curls as the afro)
      use(I + 'k', url(I + 'hg')) + clip(I + 'k', '<use href="#' + I + 'cu"/>') +
      // fringe over the forehead
      use(I + 'g', url(I + 'hg')) + L(curls(80, 64, 18, 4, 7, 14, 3.4), '#8270c4', 1, 'opacity=".5"') +
      // brows
      P('M57.6 80.6C60 78.6 64 78.2 66.8 79L66.6 80.4C64 80 61 80.4 58.2 81.6Z', '#2a1630') +
      P('M72 80C75 76.6 82 75.6 87.6 77.8L87.2 79.4C82 77.8 76 78.4 72.6 81.4Z', '#2a1630') +
      // eyes (looking left, toward the speaker she answers)
      P('M59.6 86.8C61.4 85 65 84.8 67.2 86C65.6 88 61.6 88.4 59.6 86.8Z', '#fbf3ea') +
      '<circle cx="62.4" cy="86.6" r="1.9" fill="#3a1d14"/><circle cx="62" cy="86" r=".55" fill="#fff"/>' +
      L('M59.2 86.6C61.2 84.4 65.2 84 67.6 85.6', '#1d0d0a', 1.3) +
      P('M72.6 86.4C75.6 83.6 82.6 83.2 86.4 85.4C83.6 88.6 76 89 72.6 86.4Z', '#fbf3ea') +
      '<circle cx="76.8" cy="86.2" r="2.8" fill="#4a2618"/><circle cx="76.8" cy="86.2" r="1.3" fill="#140805"/><circle cx="76" cy="85.2" r=".8" fill="#fff"/>' +
      L('M72 86.4C75.4 82.8 83 82.2 87 84.8L89 83.4', '#1d0d0a', 1.5) +
      L('M74 88.4C77 89.4 82 89.2 85 87.6', '#a4604a', 0.7) +
      '<g class="pt-blink">' + P('M59.4 86.8C61.4 84.4 65.4 84 67.6 85.6C65.6 88.4 61.4 88.8 59.4 86.8Z', '#efbb95') + P('M72.4 86.4C75.6 82.8 83 82.2 87 84.8C83.6 88.8 75.8 89.2 72.4 86.4Z', '#e8ad86') + L('M59.4 87C61.6 88.4 65 88.2 67.4 86.4M72.4 86.8C76 88.8 82.6 88.6 87 85.6', '#1d0d0a', 1.2) + '</g>' +
      // nose
      L('M55.4 96.6C56.6 97.4 58 97.4 59 96.6', '#8a4535', 1) +
      P('M58.6 84C57.6 88 55.6 91.6 54 94.6C56 93.4 58 90 58.6 84Z', '#fff1e0', 'opacity=".5"') +
      // freckles
      '<g fill="#a5523c" opacity=".55"><circle cx="61.6" cy="91.4" r=".55"/><circle cx="64.6" cy="92.6" r=".5"/><circle cx="67.6" cy="91.6" r=".55"/><circle cx="73.6" cy="92.8" r=".55"/><circle cx="76.8" cy="91.8" r=".5"/><circle cx="79.8" cy="93.4" r=".55"/><circle cx="70.6" cy="93.6" r=".45"/></g>' +
      // grin
      P('M57 102.4C61 103 66 102.6 70.4 100.6C69.4 104.4 65.6 106.8 61.6 106.6C59.2 106.4 57.6 104.8 57 102.4Z', '#6e1f2a') +
      P('M57.6 102.8C61.4 103.3 65.8 103 69.4 101.4C68.8 102.7 67.8 103.5 66.4 103.9C63.4 104.4 60.2 104.3 58 103.8Z', '#f6efe6') +
      L('M56.6 102.4C61 103 66 102.6 70.8 100.2', '#5a1f22', 1.1) +
      P('M60.4 106.6C63 108.2 66.4 107.8 68 106C66.4 109.2 62.4 109.4 60.4 106.6Z', '#c0646a', 'opacity=".7"') +
      // goggles pushed up on the afro
      L('M40 64C46 58 52 56 56 56M96 54C110 52 126 54 140 60', '#141a2e', 3.4) +
      L('M96 54C110 52 126 54 140 60', '#2a3a62', 1, 'stroke-dasharray="2 2.4"') +
      '<ellipse cx="64" cy="58" rx="8" ry="7.2" fill="#1c2440"/><ellipse cx="85" cy="56.6" rx="10.4" ry="9.4" fill="#1c2440"/>' +
      L('M71.6 58C74 56.6 75 56.4 75.4 56.6', '#1c2440', 3) +
      '<ellipse cx="64" cy="58" rx="5.8" ry="5.2" fill="' + url(I + 'gl') + '"/><ellipse cx="85" cy="56.6" rx="7.8" ry="7" fill="' + url(I + 'gl') + '"/>' +
      P('M80 53C82 51 86 50.6 88 51.6C85 52 83 53 81 55.6Z', '#fff', 'opacity=".85"') +
      P('M61 55C62 54 64 53.8 65.4 54.2C63.6 54.6 62.6 55.4 61.8 56.6Z', '#fff', 'opacity=".8"') +
      // static sparks around the hair
      '<g fill="none" stroke="#d9fbff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline class="spark" points="30,22 36,28 32,30 39,37"/><polyline class="spark s2" points="134,8 128,16 133,18 126,26"/>' +
      '<polyline class="spark s3" points="152,56 145,60 149,64 142,68"/><polyline class="spark s2" points="22,64 29,66 25,70 31,74"/></g>'
    );
  }

  // ---------------------------------------------------------------- Rewop: the grid's master, on a broadcast (3/4, facing left)
  // a groomed, perfectly round afro, a wraparound surveillance visor with one scanning eye, a fixed PR smile, a tall
  // collar; cold studio key light, magenta rim from the screens, scanlines over him and viewfinder corners
  function rewop() {
    const I = nextId();
    // the face's top edge is his hairline: the face is drawn over the hair
    const face = 'M62 49C70 46 82 46 90 49.4C95 52 98.6 56 100 62L101 84C100 88 98 92 94 96C88 102.6 78 108.6 69 110C64.6 110.4 60.4 108.6 58.4 104.6C57 101.6 57 98.6 56.4 96C55.4 95 55.2 93.6 55.8 92.4C55 91.6 54.4 90.6 55 89.4C55.6 88 55 87.2 53.6 87C51.6 86.8 50.6 85.6 51 84C52.6 81 55 78 56 74L57.6 62C58 57 59.6 52 62 49Z';
    const hair = cloud(88, 37, 37, 35, 46, 0.035, 5, 0);
    const fig =
      // suit: square padded shoulders, a seam, the grid's pin (an eye)
      P('M8 160C5 152 6 144 12 138C22 130 34 126 46 122L70 116L100 116L118 120C132 123 144 128 150 136C154 142 155 150 153 160Z', url(I + 'su')) +
      L('M12 138C22 130 34 126 46 122', '#b9b2d6', 1, 'opacity=".4"') +
      L('M90 124V160', '#05060c', 1.2) +
      '<g transform="translate(120 142)"><circle r="5.4" fill="#120818" stroke="' + C.magenta + '" stroke-width="1.2"/>' + P('M-3.6 0C-1.6-2.4 1.6-2.4 3.6 0C1.6 2.4-1.6 2.4-3.6 0Z', C.magenta) + '<circle r="1.1" fill="#fff"/></g>' +
      L('M118 120C132 123 144 128 150 136C154 142 155 150 153 160', C.magenta, 1.2, 'opacity=".8"') +
      '<g transform="translate(-0.8 -4.6) scale(1.07)">' +
      // tall collar with a thin white shirt edge
      P('M62 96C74 104 92 104 104 94L108 124C92 132 74 132 60 126Z', '#10121f') +
      P('M62 96C74 104 92 104 104 94L104.6 98C92 107 74 107 62.6 100Z', '#d9d4e6') +
      L('M62.6 100C74 107 92 107 104.6 98', C.magenta, 0.8, 'opacity=".8"') +
      P('M58 104C64 112 68 120 70 132L54 136L48 110Z', '#0b0d19') + P('M110 100C106 110 102 120 101 132L118 134L120 106Z', '#1d2140') +
      L('M58 104C64 112 68 120 70 132M110 100C106 110 102 120 101 132', C.magenta, 0.8, 'opacity=".6"') +
      // hair: a groomed, perfectly round afro
      P('M96 54C108 58 112 68 110 82C106 84 102 82 101 76C100 66 98 60 92 56Z', '#140d1a') +
      use(I + 'a', url(I + 'hr')) +
      clip(I + 'a', L('M60 26C66 14 78 8 90 7', '#d9c6ec', 5, 'opacity=".2"') + L(curls(88, 37, 34, 32, 46, 21, 2.2), '#5a466c', 0.8, 'opacity=".8"') + L(curls(70, 24, 16, 12, 10, 22, 2), '#8e78a8', 0.7, 'opacity=".6"')) +
      rim(I + 'a', url(I + 'rm')) +
      // face
      use(I + 'f', url(I + 'sk')) +
      clip(I + 'f',
        P('M90 56C96 72 96 90 88 106L108 108L108 50Z', '#6e5068', 'opacity=".45"') +
        P('M60 98C66 106 76 108 86 104L84 112L58 112Z', '#6e5068', 'opacity=".3"') +
        P('M58 76C56 80 54 82 52.6 85C55 84 57 81 58 76Z', '#fff', 'opacity=".6"') +
        P('M60 50C70 47 82 47 90 50L90 54C80 51 70 51 61 54Z', '#6e5068', 'opacity=".35"')
      ) +
      rim(I + 'f', url(I + 'rm')) +
      // ear
      P('M96 72C101 70 104 74 103.4 80C102.8 86 100 89 96 88Z', '#b496a4') +
      // visor with one scanning eye and a camera at the temple
      P('M50 61C66 57.4 88 57.4 104 61L104 75C88 73.4 66 73.4 52 75.4C49 72 48.6 65 50 61Z', url(I + 'vz')) +
      L('M50 61C66 57.4 88 57.4 104 61', '#6a5a80', 0.8) +
      P('M54 62C62 60.6 70 60.2 76 60.4L66 74C60 74 56 74.2 53 74.8Z', '#fff', 'opacity=".07"') +
      L('M53 67.6C68 66.4 88 66.4 103 67.4', C.magenta, 0.7, 'opacity=".5"') +
      '<g class="pt-scanx"><ellipse cx="64" cy="67.2" rx="5" ry="2.4" fill="' + C.magenta + '" filter="' + url(I + 'gw') + '"/><ellipse cx="64" cy="67.2" rx="2.4" ry="1.1" fill="#ffe0f7"/></g>' +
      '<circle cx="101" cy="68" r="3.4" fill="#120818" stroke="#4a3a5e" stroke-width="1"/><circle cx="101" cy="68" r="1.3" fill="#ff4d6d"/>' +
      // the smile: too wide, too white
      P('M56.4 92.4C62 93.6 70 93 78 89.6C76.6 95.6 70 99 63 98.6C59.6 98.2 57.4 96 56.4 92.4Z', '#5a1830') +
      P('M57 92.8C62.4 93.8 70 93.2 76.6 90.4C75.6 92.8 73.6 94.4 70.6 95.2C66 96 61 95.8 57.8 95Z', '#fbf8ff') +
      L('M57.6 95C61 95.8 66 96 70.6 95.2M62.4 93.6V95.8M66.6 93.4V96M70.6 92.6V95.2', '#cbbfd8', 0.5) +
      L('M55.6 92.4C62 93.6 70 93 78.6 89.2', '#3e1428', 1.1) +
      L('M78.6 89.2C80 88 80.6 86.6 80.4 85M78.4 92C80.4 92.6 82 94 82.6 96', '#8f6f84', 0.8) +
      L('M53.6 86.4C55 87.4 56.4 87.4 57.6 86.6', '#8f6f84', 0.9) +
      '</g>';
    return svg('0 0 160 160', 'rewop',
      '<defs>' +
      lg(I + 'sk', 50, 70, 104, 96, [[0, '#fbf0ec'], [0.5, '#dcc3c2'], [1, '#8f6f84']]) +
      rg(I + 'hr', 70, 20, 62, [[0, '#56426a'], [0.5, '#251a32'], [1, '#0b0710']]) +
      lg(I + 'su', 10, 120, 150, 160, [[0, '#2a2e4a'], [0.4, '#151829'], [1, '#07080f']]) +
      lg(I + 'vz', 0, 58, 0, 78, [[0, '#2a1838'], [0.5, '#0a0610'], [1, '#1c0d24']]) +
      lg(I + 'rm', 0, 4, 0, 120, [[0, '#ffd0f4'], [0.5, C.magenta, 0.95], [1, C.magenta, 0.25]]) +
      '<filter id="' + I + 'gw" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>' +
      '<pattern id="' + I + 'sl" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#fff" opacity=".09"/></pattern>' +
      shape(I + 'f', face, -2, 0) + shape(I + 'a', hair, -2.6, 0.6) +
      '<g id="' + I + 'fg">' + fig + '</g>' +
      '<mask id="' + I + 'sm" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="160"><use href="#' + I + 'fg"/></mask>' +
      '</defs>' +
      // the grid behind him: rings and spokes around his head
      '<g fill="none" stroke="' + C.magenta + '" opacity=".18">' +
      '<circle cx="88" cy="60" r="56" stroke-width=".8"/><circle cx="88" cy="60" r="72" stroke-width=".6" stroke-dasharray="3 5"/>' +
      L('M88 0V160M0 60H160M28 0L148 120M148 0L28 120', C.magenta, 0.4) + '</g>' +
      '<use href="#' + I + 'fg"/>' +
      // broadcast: scanlines over him, viewfinder corners, a live dot
      '<rect width="160" height="160" fill="url(#' + I + 'sl)" mask="' + url(I + 'sm') + '"/>' +
      L('M6 18V6H18M142 6H154V18M154 142V154H142M18 154H6V142', C.magenta, 1.4, 'opacity=".7"') +
      '<circle class="pt-rec" cx="14" cy="26" r="2.4" fill="#ff4d6d"/>'
    );
  }

  // ---------------------------------------------------------------- Latot la Noitcif: an archive hologram (3/4, facing left)
  // the old inventor as a green, partly corrupted projection: wild white static hair, round spectacles, a drooping
  // moustache, wing collar and bow tie; slices of the image slip sideways and a block of noise hides his eyes
  function latot() {
    const I = nextId();
    const G = C.good, D = '#9dffc9', W = '#e6fff2';
    const hair = cloud(94, 50, 50, 38, 15, 0.2, 29, 0.4);
    const face = 'M68 46C61 50 58.6 60 58.4 70C58.2 74 59 77 58.4 79C57 83 53.6 86 51.8 89.4C51.2 90.8 52 92 53.8 92.2C55 92.4 55.4 93.2 55 94.4C57.4 99.4 60.2 104 62.8 107.4C64.8 110.4 67.4 111.8 70.6 111.8C78.2 111.2 86 107.6 92 101C97 95 100 89 100 82C101 70 99 58 93 50C87 44 76 42 68 46Z';
    // the shapes of the figure that reach the edge of the projection. Each is drawn in fig and again, in white, in sv
    // (the silhouette that masks the scanlines), so an edit to one reaches both. outline is the face's outline
    // stroke, which leaves out the back of the head.
    const outline = 'M93 50C87 44 76 42 68 46C61 50 58.6 60 58.4 70C58.2 74 59 77 58.4 79C57 83 53.6 86 51.8 89.4C51.2 90.8 52 92 53.8 92.2C55 92.4 55.4 93.2 55 94.4C57.4 99.4 60.2 104 62.8 107.4C64.8 110.4 67.4 111.8 70.6 111.8C78.2 111.2 86 107.6 92 101';
    const ear = 'M94 78C99 76 102 80 101.4 86C100.8 91 98 94 94 93Z';
    const coat = 'M30 160C34 150 46 142 62 137L76 132L98 132C112 136 124 142 130 150C133 154 134 157 134 160Z';
    const stray = 'M52 30C46 26 42 20 41 14M60 22C58 14 60 8 64 4M136 30C142 26 146 22 148 16M140 60C146 62 150 66 152 72M44 62C38 64 34 68 33 74';
    const moustache = 'M53 96C57 93.4 62 93 66 94.2C70 93 76 93.6 80 96.4C81.4 99 81 102 79.6 104C77.6 100.6 72 97.6 66 97.4C61 97.4 57 99.4 54.4 102C53 100.4 52.4 98 53 96Z';
    const beam = 'M44 160L70 96L100 96L126 160Z';
    const fig =
      // coat, wing collar, bow tie
      P(coat, G, 'fill-opacity=".08" stroke="' + G + '" stroke-width="1" stroke-opacity=".55"') +
      L('M76 132L83 160M98 132L94 160M62 137C66 144 68 152 69 160M112 138C108 146 106 152 105 160', G, 0.8, 'opacity=".45"') +
      P('M75 113L72 128L84 133L87 121ZM97 111L100 126L90 133L87 121Z', G, 'fill-opacity=".1" stroke="' + D + '" stroke-width=".9" stroke-opacity=".8"') +
      P('M80 129L87 125.6L94 129L94 134L87 131L80 134Z', G, 'fill-opacity=".3" stroke="' + D + '" stroke-width=".8"') +
      // neck
      P('M74 104C76 112 76 120 74 126L98 126C96 118 95 110 96 100Z', G, 'fill-opacity=".14"') +
      // hair: wild and white, the first static afro
      use(I + 'a', W, 'fill-opacity=".1" stroke="' + W + '" stroke-width="1.1" stroke-opacity=".7"') +
      clip(I + 'a', L(curls(96, 50, 46, 34, 26, 31, 5), W, 0.8, 'opacity=".35"')) +
      L(stray, W, 0.8, 'opacity=".5"') +
      // face
      use(I + 'f', '#06160f') + use(I + 'f', url(I + 'fg')) +
      L(outline, D, 1.1, 'opacity=".9"') +
      clip(I + 'f',
        '<rect x="50" y="92" width="56" height="24" fill="' + url(I + 'lf') + '"/>' +
        P('M86 62C94 74 96 92 88 110L104 110L104 58Z', '#000', 'opacity=".28"') +
        L('M84 86C87.6 90 89.4 95 89.6 100', G, 0.7, 'opacity=".45"') +
        L('M62 56C67 54.6 74 54.6 80 56M62 61C67 60 73 60 79 61', G, 0.6, 'opacity=".6"') + P('M66 46C72 42 80 42 86 46C80 45 72 46 66 50Z', D, 'opacity=".4"')
      ) +
      // ear
      P(ear, G, 'fill-opacity=".2" stroke="' + D + '" stroke-width=".9" stroke-opacity=".8"') +
      // bushy brows, round spectacles
      P('M58 71C60 68.6 63.6 68 66.6 69L66 70.8C63.6 70.4 61 70.8 58.6 72.4ZM71 70C75 66.6 82 66.4 87 68.6L86.4 70.6C81.6 69 76 69.4 71.6 72Z', W, 'opacity=".85"') +
      '<g fill="none" stroke="' + D + '" stroke-width="1.1"><ellipse cx="61.6" cy="77" rx="4.4" ry="4.8"/><circle cx="79" cy="77" r="6.2"/></g>' +
      L('M66 76.6C68 75.6 70.6 75.6 72.8 76.4M85.2 76.2L94 78', D, 0.9) +
      '<circle cx="61.4" cy="77.4" r="1.2" fill="' + D + '"/><circle cx="77.6" cy="77.6" r="1.5" fill="' + D + '"/>' +
      // long nose
      L('M58.4 79C57 83 53.6 86 51.8 89.4M54.6 92.4C56 93 57.4 92.8 58.4 91.8', D, 0.9) +
      // drooping moustache: two thin wings that hang past the corners of the mouth
      P(moustache, D, 'opacity=".4" data-part="moustache"') +
      L('M60 100.6C63 101.4 67 101.4 70.6 100.4', D, 0.7, 'opacity=".45"');
    // the figure's silhouette: the shapes of fig that reach its edge, white and opaque, each with the stroke it has in
    // fig (the rest of fig lies inside them)
    const sil =
      use(I + 'a', '#fff', 'stroke="#fff" stroke-width="1.1"') + use(I + 'f', '#fff') + L(outline, '#fff', 1.1) +
      P(ear, '#fff', 'stroke="#fff" stroke-width=".9"') + P(coat, '#fff', 'stroke="#fff" stroke-width="1"') +
      P(moustache, '#fff') + L(stray, '#fff', 0.8);
    return svg('0 0 160 160', 'latot',
      '<defs>' +
      rg(I + 'bm', 84, 160, 110, [[0, G, 0.28], [0.6, G, 0.06], [1, G, 0]]) +
      lg(I + 'fg', 56, 60, 100, 90, [[0, G, 0.5], [0.55, G, 0.26], [1, G, 0.08]]) +
      lg(I + 'lf', 0, 116, 0, 94, [[0, G, 0.32], [1, G, 0]]) +
      '<pattern id="' + I + 'sl" width="4" height="2.4" patternUnits="userSpaceOnUse"><rect width="4" height=".8" fill="#04140c" opacity=".55"/></pattern>' +
      '<filter id="' + I + 'gw" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      shape(I + 'a', hair) + shape(I + 'f', face) +
      '<g id="' + I + 'fig">' + fig + '</g>' +
      // the image minus the slices that slipped
      '<mask id="' + I + 'mk" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="160"><rect width="160" height="160" fill="#fff"/><rect y="70" width="160" height="12" fill="#000"/><rect y="118" width="160" height="5" fill="#000"/><rect y="30" width="160" height="3" fill="#000"/></mask>' +
      '<clipPath id="' + I + 'b1"><rect y="70" width="160" height="12"/></clipPath><clipPath id="' + I + 'b2"><rect y="118" width="160" height="5"/></clipPath><clipPath id="' + I + 'b3"><rect y="30" width="160" height="3"/></clipPath>' +
      // the scanlines lie on the projection, all of it and nothing else: their mask (sm) is what the beam and the figure
      // paint. Like the image, the figure's silhouette (sv) is whole outside the slipped slices (nb is the frame minus
      // the slices) and moved with each slice inside them.
      '<g id="' + I + 'sv">' + sil + '</g>' +
      '<clipPath id="' + I + 'nb"><rect width="160" height="30"/><rect y="33" width="160" height="37"/><rect y="82" width="160" height="36"/><rect y="123" width="160" height="37"/></clipPath>' +
      '<mask id="' + I + 'sm" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="160"><path d="' + beam + '" fill="#fff"/>' +
      '<g clip-path="' + url(I + 'nb') + '"><use href="#' + I + 'sv"/></g>' +
      '<g clip-path="' + url(I + 'b1') + '"><use href="#' + I + 'sv" x="-6"/></g>' +
      '<g clip-path="' + url(I + 'b2') + '"><use href="#' + I + 'sv" x="5"/></g>' +
      '<g clip-path="' + url(I + 'b3') + '"><use href="#' + I + 'sv" x="-3"/></g></mask>' +
      '</defs>' +
      // projector beam and base
      P(beam, url(I + 'bm')) +
      '<g class="pt-holo" filter="' + url(I + 'gw') + '">' +
      '<use href="#' + I + 'fig" mask="' + url(I + 'mk') + '"/>' +
      '<g clip-path="' + url(I + 'b1') + '"><use href="#' + I + 'fig" transform="translate(-6 0)" opacity=".75"/></g>' +
      '<g clip-path="' + url(I + 'b2') + '"><use href="#' + I + 'fig" transform="translate(5 0)" opacity=".8"/></g>' +
      '<g clip-path="' + url(I + 'b3') + '"><use href="#' + I + 'fig" transform="translate(-3 0)"/></g>' +
      '</g>' +
      // lost data: a block of noise over his eyes
      '<g fill="' + G + '">' +
      '<rect x="54" y="72" width="8" height="4" opacity=".55"/><rect x="62" y="74" width="12" height="4" opacity=".3"/><rect x="74" y="71" width="6" height="5" opacity=".6"/><rect x="80" y="75" width="10" height="3" opacity=".4"/>' +
      '<rect x="70" y="78" width="6" height="3" opacity=".5"/><rect x="58" y="79" width="5" height="2" opacity=".35"/><rect x="86" y="71" width="4" height="3" opacity=".5"/></g>' +
      '<rect width="160" height="160" fill="' + url(I + 'sl') + '" mask="' + url(I + 'sm') + '" data-part="scanlines"/>' +
      // archive marks
      '<g fill="none" stroke="' + G + '" opacity=".6">' + L('M8 26V8H26M134 8H152V26', G, 1.2) + '</g>' +
      '<g fill="' + G + '" opacity=".5"><rect x="140" y="140" width="1.5" height="10"/><rect x="143" y="140" width="3" height="10"/><rect x="147.5" y="140" width="1" height="10"/><rect x="150" y="140" width="2.4" height="10"/></g>'
    );
  }

  // ---------------------------------------------------------------- 'order': not a person, a work order on a clipboard
  // (clients such as 地下室安保 or 抵抗小组), lit like the cast: warm key from the upper left, cyan rim on the right
  function order() {
    const I = nextId();
    return svg('0 0 160 160', 'order',
      '<defs>' +
      lg(I + 'bd', 40, 30, 124, 146, [[0, '#3b4a78'], [0.5, '#24305a'], [1, '#141b36']]) +
      lg(I + 'pp', 50, 40, 112, 136, [[0, '#f4f1e8'], [0.6, '#dcd9cf'], [1, '#b8b6ad']]) +
      lg(I + 'cl', 60, 14, 100, 40, [[0, '#f2f6ff'], [0.4, '#a9b4cc'], [1, '#56617c']]) +
      '</defs>' +
      '<g transform="rotate(-7 80 84)">' +
      // board with a cyan rim on its right edge
      '<rect x="34" y="26" width="92" height="122" rx="9" fill="#0a0f22"/>' +
      '<rect x="36" y="27" width="88" height="119" rx="8" fill="' + url(I + 'bd') + '"/>' +
      L('M124 38V136C124 141 121 145 116 145.6', C.cyan, 1.6, 'opacity=".9"') +
      // paper
      '<rect x="46" y="38" width="68" height="98" rx="2" fill="' + url(I + 'pp') + '"/>' +
      P('M46 128L114 124L114 136L46 136Z', '#000', 'opacity=".08"') +
      '<rect x="54" y="50" width="34" height="5" rx="1" fill="#24305a"/>' +
      L('M54 64H104M54 72H104M54 80H98M54 88H104M54 96H90', '#8a93ad', 2.2) +
      // the stamp: a bolt in a ring
      '<g transform="rotate(10 94 114)" opacity=".92"><circle cx="94" cy="114" r="12" fill="none" stroke="' + C.amber + '" stroke-width="2"/>' +
      P('M96.4 104L88 116H93.6L91.2 124.6L100 112.4H94.6Z', C.amber) + '</g>' +
      // the clip
      P('M62 30C62 22 68 18 80 18C92 18 98 22 98 30L104 34V44H56V34Z', url(I + 'cl')) +
      '<circle cx="80" cy="26" r="3.4" fill="#1a2140"/>' +
      L('M56 44H104', '#2b3350', 1.4) +
      '</g>'
    );
  }

  // ---------------------------------------------------------------- the title screen: Δ in his greatcoat (viewBox 0 0 320 380)
  // facing left toward the logo, hands behind his back, a Δ drawn as circuit traces behind him; .bolt arcs flash on cue
  // (ui.js startLogoFx) and .delta-idle breathes
  // titleArt({ figure: false }) draws the backdrop alone (glow, the Δ of traces, the charges, the .bolt arcs): the
  // title picture of art/ stands in front of it as an <img> (src/artpack.js)
  function titleArt(opts) {
    const I = nextId();
    const figure = !(opts && opts.figure === false);
    const h = deltaHead(I);
    return svg('0 0 320 380', figure ? 'title' : 'title-backdrop',
      '<defs>' + h.defs +
      rg(I + 'gl', 160, 140, 170, [[0, C.cyan, 0.26], [0.5, C.cyan, 0.08], [1, C.cyan, 0]]) +
      lg(I + 'ct', 60, 170, 280, 300, [[0, '#33477f'], [0.45, '#1d2a52'], [1, '#0c1330']]) +
      lg(I + 'fd', 0, 296, 0, 374, [[0, '#fff'], [1, '#fff', 0]]) +
      '<mask id="' + I + 'fm" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="380"><rect width="320" height="380" fill="url(#' + I + 'fd)"/></mask>' +
      '<filter id="' + I + 'f" filterUnits="userSpaceOnUse" x="0" y="0" width="320" height="380"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      shape(I + 'na', 'M252 176C268 196 272 236 262 274C256 282 248 286 242 284C244 250 244 216 240 190Z') +
      '</defs>' +
      '<circle cx="160" cy="160" r="170" fill="' + url(I + 'gl') + '"/>' +
      // a Δ of circuit traces behind him
      '<g fill="none" stroke="' + C.cyan + '" stroke-linejoin="round" opacity=".55">' +
      '<path d="M160 10L300 256H20Z" stroke-width="2.4" filter="' + url(I + 'f') + '"/>' +
      '<path d="M160 32L281 244H39Z" stroke-width="1" opacity=".5" stroke-dasharray="6 6"/></g>' +
      '<g fill="#070b18" stroke="' + C.cyan + '" stroke-width="2.4"><circle cx="160" cy="10" r="5.4"/><circle cx="300" cy="256" r="6"/><circle cx="20" cy="256" r="6"/></g>' +
      '<g fill="' + C.amber + '"><circle cx="160" cy="10" r="1.8"/><circle cx="300" cy="256" r="2"/><circle cx="20" cy="256" r="2"/></g>' +
      // static charges drifting in the air
      '<g fill="' + C.cyan + '"><circle cx="52" cy="96" r="1.6" opacity=".7"/><circle cx="276" cy="84" r="1.2" opacity=".6"/><circle cx="30" cy="190" r="1.1" opacity=".5"/><circle cx="292" cy="212" r="1.6" opacity=".6"/><circle cx="240" cy="34" r="1" opacity=".5"/><circle cx="86" cy="44" r="1.2" opacity=".5"/></g>' +
      '<polyline class="bolt b1" points="272,0 244,58 264,60 226,132 246,134 220,190" fill="none" stroke="#c9fbff" stroke-width="3" stroke-linejoin="round" filter="' + url(I + 'f') + '"/>' +
      '<polyline class="bolt b2" points="40,20 60,66 44,70 70,120" fill="none" stroke="#ffc8f3" stroke-width="2.4" stroke-linejoin="round" filter="' + url(I + 'f') + '"/>' +
      (!figure ? '' : '<g class="delta-idle"><g mask="' + url(I + 'fm') + '">' +
      // coat: shoulders, a belted waist, the skirt flaring below (the far arm is hidden behind his body)
      P('M62 186C70 170 94 160 122 154L204 152C232 158 254 168 262 182C270 214 266 252 244 296C252 324 258 352 262 380H62C66 352 72 324 80 296C60 256 56 218 62 186Z', url(I + 'ct'), 'data-part="coat"') +
      // near arm: the hands are clasped behind his back, so the sleeve turns in behind him at the waist; its rim is
      // the outer edge stroked and clipped to the sleeve
      use(I + 'na', '#2a3c70') + clip(I + 'na', L('M256.4 182.6C267.3 201.6 270.4 232 264.6 262.6', C.cyan, 3.2, 'opacity=".8"')) +
      // turtleneck
      P('M116 140C136 150 186 152 208 138L212 166C186 176 136 176 114 164Z', '#262c44') +
      L('M128 156V172M139 158V174M150 159V175M161 159V175M172 159V175M183 158V174M194 156V172', '#1a1f33', 1.5) +
      // lapels, buttons, belt
      P('M122 154L140 176L152 232L136 296L127 296L140 228L110 170Z', '#2e4176') +
      P('M204 152L186 176L176 232L190 296L199 296L186 228L216 170Z', '#1a2650') +
      L('M122 154L140 176L152 232L136 296M204 152L186 176L176 232L190 296', '#0b1126', 1.5) +
      '<g fill="#d9a441"><circle cx="141" cy="246" r="3.2"/><circle cx="139" cy="270" r="3.2"/><circle cx="184" cy="246" r="2.9"/><circle cx="186" cy="270" r="2.9"/></g>' +
      P('M78 290C120 298 200 298 246 290L248 310C200 318 120 318 76 310Z', '#141c38', 'data-part="belt"') +
      '<rect x="150" y="292" width="24" height="18" rx="3" fill="none" stroke="#d9a441" stroke-width="2.6"/>' +
      L('M84 312C80 336 76 358 74 380M240 312C244 336 248 358 250 380M162 316V380', '#0a1024', 1.8, 'opacity=".6"') +
      // shoulder boards (no stars left), ribbon bar
      P('M64 186L110 162L124 170L78 196Z', '#1b2850', 'stroke="#c9963a" stroke-width="1.8" stroke-linejoin="round"') +
      '<circle cx="86" cy="182" r="1.3" fill="#070b18"/><circle cx="98" cy="176" r="1.3" fill="#070b18"/>' +
      P('M206 160L258 178L255 189L203 171Z', '#2c3f74', 'stroke="#e0aa48" stroke-width="1.8" stroke-linejoin="round"') +
      '<g transform="translate(196 194) rotate(-4)" opacity=".8"><rect width="7" height="4.4" fill="#b1408f"/><rect x="8" width="7" height="4.4" fill="#2aa3b5"/><rect x="16" width="7" height="4.4" fill="#33b070"/></g>' +
      // folds
      L('M92 206C88 236 88 262 92 288M232 206C238 236 238 262 232 288', '#0a1024', 1.8, 'opacity=".55"') +
      // the cyan rim down his back, below the sleeve: the belt's end and the skirt
      L('M246 292C252 324 258 352 262 380', C.cyan, 1.8, 'opacity=".75" data-part="back-rim"') +
      '</g>' +
      // the head, mirrored to face left
      '<g transform="translate(240 35) scale(-1 1)">' + h.body + '</g>' +
      '</g>')
    );
  }

  function portrait(who) {
    switch (who) {
      case 'delta': return delta();
      case 'xiaofu': return xiaofu();
      case 'rewop': return rewop();
      case 'latot': return latot();
      case 'order': return order(); // not a person: a work order on a clipboard (地下室安保, 抵抗小组 …)
      default: return '';
    }
  }

  SPICE.Portraits = { portrait, titleArt };
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
