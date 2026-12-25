/* Pictures of the stage for the design document: node tools/design-v22/preview.js [folder]. A painter of look(…).items in a few lines:
 * the real view (src/stages/kernel-view.js) does the same with elements that stay, and adds the taps. */
'use strict';
const path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..', '..'), src = (f) => path.join(ROOT, 'src', f), OUT = process.argv[2] || path.join(ROOT, 'docs', 'img-v22');
const S = globalThis.SPICE = { Stage: { engine: () => 0 } }; require(src('i18n/zh-CN/mod.js')); S.I18N = { t: (k, v) => String(S.I18N_ZH[k]).replace(/\{([A-Za-z]+)\}/g, (m, n) => (v && v[n] != null ? v[n] : m)) };
const E = require(src('stages/kernel-engine.js')); S._levelDefs = []; require(src('levels/_lib.js')); for (let i = 1; i <= 5; i++) require(src('levels/mod-' + i + '.js'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const INK = { '#': '#6be38a', k: '#8fa7b8', o: '#24483a', x: '#e2574c', '.': '#0d1a1c', '-': '#13232a' };
function html(items, w, h) {
  let svg = '', out = '';
  for (const i of items) {
    if (i.k === 'line') { svg += `<line class="${i.c}" x1="${i.x1}" y1="${i.y1}" x2="${i.x2}" y2="${i.y2}"/>`; continue; }
    const at = `left:${i.x}px;top:${i.y}px;width:${i.w}px;height:${i.h}px;`;
    if (i.k === 'bits') { let r = ''; for (let y = 0; y < i.rows; y++) for (let x = 0; x < i.cols; x++) r += `<rect x="${x * i.p}" y="${y * i.p}" width="${i.p - 1}" height="${i.p - 1}" fill="${INK[i.d[y * i.cols + x]]}"/>`; out += `<svg class="bits" style="${at}">${r}</svg>`; continue; }
    if (i.k === 'mark') { out += `<i class="mark ${i.c}" style="${at}"><u>${esc(i.t)}</u></i>`; continue; }
    out += `<div class="${i.k} ${i.c}${i.id ? ' tap' : ''}" style="${at}font-size:${i.f}px">${i.n != null ? `<sup>${i.n}</sup>` : ''}<b>${esc(i.t)}</b>${i.s ? `<small>${esc(i.s)}</small>` : ''}</div>`;
  }
  return `<section style="width:${w}px;height:${h}px"><svg class="wires" width="${w}" height="${h}">${svg}</svg>${out}</section>`;
}
const CSS = `body{margin:0;padding:10px;background:#05090b;display:flex;flex-wrap:wrap;gap:12px;font:14px/1.25 "Noto Sans SC","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif;color:#dce9e4}
section{position:relative;background:#0b1518;overflow:hidden;flex:none}section>*{position:absolute;box-sizing:border-box}small{font-size:11px;opacity:.75;display:block}b{font-weight:500}
.box{display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid #2b4246;border-radius:6px;background:#122226;text-align:center;white-space:nowrap}.box sup{position:absolute;left:5px;top:2px;font-size:10px;opacity:.6}
.text{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;white-space:nowrap}.text.note{white-space:normal;color:#a9c6bd}.text.label,.text.title{align-items:flex-start;text-align:left;color:#8fb0a8}.text.name{align-items:flex-start}.note.bad{color:#ff9d8f}.note.good{color:#9fe6b4}.note.boss{color:#ffb36b}
.tap{background:#18313a;border-color:#3f6a72}.on{outline:2px solid #f2c14e;outline-offset:-2px}.good{border-color:#4fbf77;box-shadow:inset 0 0 0 1px #4fbf77}.bad{border-color:#e2574c;box-shadow:inset 0 0 0 1px #e2574c}.off{opacity:.38}.later,.dim{opacity:.4}
.slot{border-style:dashed;background:none;opacity:.5}.shut b{opacity:.45}.seat{border-bottom:3px solid #6aa9ff}.ad{border-bottom:3px solid #d08bff}.vent{border-bottom:3px solid #6be38a}.kernel{background:#2a2438}.device{background:#3a2a1c}.lamp.lit b{color:#f7d774}.lamp.dark b{opacity:.5}.lock.on{background:#3a2f18}.btn{background:#20404a}.danger{background:#40262a}
.row{background:#0f1d21;border-color:#1b2e33}.er{color:#ffb3a8}.head{color:#8fb0a8}.job{background:#1d4a35;border-radius:4px}.job.wiped{background:repeating-linear-gradient(45deg,#4a2426,#4a2426 5px,#2b1719 5px,#2b1719 10px)}.job.bad{background:#5a2a24}.lane{background:#0f1d21;opacity:.8}.vw{background:#5a3a1a}.vr{background:#24465a}.v0{background:#18252a}
.mark{border:2px solid #f2c14e;pointer-events:none}.mark.from{border-style:dashed}.mark.to{border-color:#6be38a}.mark u{position:absolute;right:0;top:0;padding:0 2px;background:#0b1518;font:11px sans-serif;color:#f2c14e;text-decoration:none}.job.old{opacity:.4}.caption b{color:#dce9e4;font-size:11px}.wires line{stroke:#f2c14e;stroke-width:2}.wires line.wipe{stroke:#e2574c;stroke-dasharray:3 3}.bits{background:#0a1214}`;
const by = (n) => S._levelDefs[n - 1], shots = [];
const add = (n, name, work, ui, run) => { const l = by(n); for (const [w, h] of [[376, 420], [758, 756]]) { const r = run ? E.judge(l, work) : null, u = Object.assign({ w, h }, E.ui0(l), ui, r ? { result: r } : {}); if (u.frame === 'last') u.frame = r.frames[r.frames.length - 1]; if (typeof u.frame === 'number') u.frame = r.frames[u.frame]; shots.push({ file: 'mod-' + n + '-' + name + '-' + (w < 720 ? 'phone' : 'desk'), w, h, body: html(E.look(l, work, u).items, w, h) }); } };
add(1, 'start', E.empty(by(1)), {}); add(1, 'fault', by(1).wrong[2].work, { frame: 'last' }, true); add(1, 'done', by(1).solution, { sel: 'vent:3' });
add(2, 'start', E.empty(by(2)), {}); add(2, 'reference', by(2).solution, { sel: 3 }); add(2, 'trick', by(2).wrong[6].work, { frame: 'last' }, true);
add(3, 'start', E.empty(by(3)), {}); add(3, 'copy', by(3).solution, { sel: 4, end: 'to' }); add(3, 'running', by(3).solution, { frame: 14 }, true); add(3, 'done', by(3).solution, { sel: 4 }, true);
add(4, 'start', E.empty(by(4)), {}); add(4, 'reference', by(4).solution, { tab: 3 }); add(4, 'hidden', by(4).wrong[5].work, { frame: 'last' }, true);
add(5, 'start', E.empty(by(5)), {}); add(5, 'edited', E.empty(by(5)), { old: E.judge(by(5), by(5).wrong[0].work) }); add(5, 'late', E.empty(by(5)), { frame: 'last' }, true); add(5, 'won', by(5).solution, {}, true); add(5, 'rights', E.empty(by(5)), { tab: 'right' });
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const { chromium } = require('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1900, height: 1000 } });
  for (const kind of ['phone', 'desk']) for (let n = 1; n <= 5; n++) { const s = shots.filter((x) => x.file.startsWith('mod-' + n) && x.file.endsWith(kind)); const W = 10 + s.reduce((a, x) => a + x.w + 12, 0) + 10; await p.setViewportSize({ width: Math.min(W, 1860), height: 600 }); await p.setContent('<style>' + CSS + '</style>' + s.map((x) => x.body).join('')); await p.screenshot({ path: path.join(OUT, 'mod-' + n + '-' + kind + '.png'), fullPage: true }); }
  await b.close(); console.log(shots.length + ' pictures in ' + OUT);
})();
