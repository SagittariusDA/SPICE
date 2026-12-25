// TEST FIXTURE, not part of the game: one board alone on a page (tests/e2e-v16-board.js, and the pictures of the v1.6
// board). It is the built game without its UI, its pictures and its WebGL layer: the style sheet, the strings, the
// logic, the solver, every level and src/editor.js. The five waveform levels of v1.7 (tools/design-v16/levels-v16.js)
// are in it too, as window.WAVES.
//   const { build, levels, OUT } = require('./fixtures/v16-board.js');
//   build({ out, editor }) → the file (editor: another editor.js, to compare two versions of it)
//   levels() → { can: [6 levels], spice: [5 levels] } as plain data, with solution and wrong circuits
// In the page, window.B (nothing of the game reads it):
//   B.open(w, h, opt)            a new, empty board of w × h CSS px at (opt.x, opt.y); its events go to B.log
//   B.level(id)                  a level of the game, or a waveform level
//   B.sim(level, circuit, x)     what the UI hands to setSimResult() at line or moment x (default: where the bar opens)
//   B.show(id, circuit, x)       load the level with the circuit ('solution', a number = that wrong circuit, or an object)
//   B.scan(x)                    the same circuit at another place of the sheet
//   B.old(id, circuit, inputs)   the same for a level before v1.6: SPICE.simulate
//   B.draw(t)                    draw one frame now (t: ms, the clock of the animation)
//   B.px(x, y)                   [r, g, b] of the canvas at a point of the board (world units), of the frame drawn last
//   B.max(x, y, r)               the brightest pixel within r units of it
//   B.lum([r, g, b])             its relative luminance, 0 … 1
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'dist', 'SPICE-v16-board.html');
const LEFT_OUT = ['portraits.js', 'art/<slot>.<ext>', 'artpack.js', 'transition.js', 'ui.js', 'ui-analog.js', 'paper.js'];
const copy = (x) => JSON.parse(JSON.stringify(x));

function levels() {
  const game = require(path.join(ROOT, 'build.js')).assemble({ quiet: true });
  const waves = require(path.join(ROOT, 'tools', 'design-v16', 'levels-v16.js'))(game).MAIN.filter((l) => l.tier === 'spi');
  return { can: copy(game.LEVELS.filter((l) => l.mode === 'analog')), spice: copy(waves) };
}

const PAGE = `
(function () {
  const B = window.B = { log: [], ed: null, host: null, level0: null, circuit0: null };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  B.level = (id) => (id && typeof id === 'object' ? id : SPICE.LEVELS.concat(window.WAVES).find((l) => l.id === id));
  B.open = (w, h, opt) => {
    opt = opt || {};
    if (B.ed) { B.ed.destroy(); B.host.remove(); }
    const host = B.host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:' + (opt.x || 0) + 'px;top:' + (opt.y || 0) + 'px;width:' + w + 'px;height:' + h + 'px;';
    document.body.appendChild(host);
    B.log = [];
    B.ed = new SPICE.Editor(host, { onEvent: (type, p) => { B.log.push([type, p]); if (B.onEvent) B.onEvent(type, p); } });
    return true;
  };
  B.circuit = (level, c) => clone(c == null || c === 'solution' ? level.solution : typeof c === 'number' ? level.wrong[c].circuit : c);
  B.sim = (level, circuit, x) => {
    const A = SPICE.analog, r = A.run(level, circuit), place = A.at(level, r, x == null ? A.opening(level) : x), v = A.view(level, circuit, place);
    const rows = level.tests.filter((t) => !t.measure), outputs = {};
    level.outputs.forEach((o) => { outputs[o] = v.ok ? v.volts['OUT:' + o + '.P'] : null; });
    return Object.assign({ analog: true, outputs: outputs, expected: (rows[place.line] || {}).expected || {}, place: { x: place.x, line: place.line, inputs: place.inputs } }, v);
  };
  B.show = (id, c, x) => {
    const level = B.level0 = B.level(id), circuit = B.circuit0 = B.circuit(level, c);
    B.ed.load(level, circuit);
    const sim = B.sim(level, circuit, x);
    B.ed.setSimResult(sim);
    return sim;
  };
  B.scan = (x) => { const sim = B.sim(B.level0, B.circuit0 = B.ed.getCircuit(), x); B.ed.setSimResult(sim); return sim; };
  B.old = (id, c, inputs) => {
    const level = B.level0 = B.level(id), circuit = B.circuit0 = B.circuit(level, c);
    B.ed.load(level, circuit);
    const sim = SPICE.simulate(level, circuit, inputs || {});
    B.ed.setSimResult(sim);
    return { ok: sim.ok, status: sim.status };
  };
  B.draw = (t) => { B.ed._draw(t == null ? 1000 : t); return true; };
  const dev = (x, y) => { const s = B.ed.worldToScreen(x, y), d = B.ed.dpr; return [s[0] * d, s[1] * d]; };
  B.px = (x, y) => { const p = dev(x, y); return Array.from(B.ed.ctx.getImageData(Math.floor(p[0]), Math.floor(p[1]), 1, 1).data).slice(0, 3); };
  B.lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  B.max = (x, y, r) => {
    const p = dev(x, y), k = Math.max(1, Math.round(r * B.ed.scale * B.ed.dpr)), n = 2 * k + 1;
    const d = B.ed.ctx.getImageData(Math.floor(p[0]) - k, Math.floor(p[1]) - k, n, n).data;
    let best = null, bl = -1;
    for (let i = 0; i < d.length; i += 4) { const c = [d[i], d[i + 1], d[i + 2]], l = B.lum(c); if (l > bl) { bl = l; best = c; } }
    return best;
  };
})();
`;

function build(opts) {
  opts = opts || {};
  const out = opts.out || OUT;
  require(path.join(ROOT, 'build.js')).build({ quiet: true, out });
  let html = fs.readFileSync(out, 'utf8');
  const parts = html.split('<script>\n');
  const keep = parts.slice(1).filter((s) => {
    const m = /^\/\* ==== (.+?) ==== \*\//.exec(s);
    if (!m) throw new Error('a script of the built page has no name');
    return LEFT_OUT.indexOf(m[1]) < 0;
  }).map((s) => {
    const code = s.slice(0, s.lastIndexOf('</script>') + 9);
    if (!opts.editor || s.indexOf('/* ==== editor.js ==== */') !== 0) return '<script>\n' + code;
    return '<script>\n/* ==== editor.js ==== */\n' + fs.readFileSync(opts.editor, 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });
  const style = parts[0].slice(parts[0].indexOf('<style>'), parts[0].indexOf('</style>') + 8);
  const waves = JSON.stringify(levels().spice).replace(/</g, '\\u003c');
  html = '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>v1.6 board</title>\n' +
    style + '\n</head>\n<body>\n' + keep.join('\n') + '\n<script>\nwindow.WAVES = ' + waves + ';\n' + PAGE + '</script>\n</body>\n</html>\n';
  fs.writeFileSync(out, html);
  return out;
}

module.exports = { build, levels, OUT };
