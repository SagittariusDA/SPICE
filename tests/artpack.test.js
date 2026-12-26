// Unit tests for the built-in pictures (docs/CONTRACT.md §12): src/artpack.js (slot names, file kinds, what a slot
// shows, markup, the fallback when a picture fails, the v1.1 record that is dropped) and the art inlining of build.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src', 'artpack.js'), 'utf8');
const PORTRAITS = fs.readFileSync(path.join(ROOT, 'src', 'portraits.js'), 'utf8');
require('../src/portraits.js');
const A = require('../src/artpack.js').ArtPack;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const PNG_URL = 'data:image/png;base64,' + PNG.toString('base64');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([20, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(8)]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

const SVG_URL = 'data:image/svg+xml;base64,' + Buffer.from(SVG).toString('base64');
const BAD_URL = 'data:image/png;base64,AAAA';

// values made inside the sandbox belong to another realm: compare their JSON
const same = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
// the file in a browser-like sandbox: a fake localStorage, no process. opts.art → SPICE.ART, opts.flip → SPICE.ART_FLIP
function sandbox(items, opts) {
  opts = opts || {};
  const data = new Map(Object.entries(items || {}));
  const calls = [];
  const localStorage = {
    getItem: (k) => { calls.push('get ' + k); return data.has(k) ? data.get(k) : null; },
    setItem: (k, v) => { calls.push('set ' + k); data.set(k, String(v)); },
    removeItem: (k) => { calls.push('remove ' + k); if (opts.denyWrite) throw new Error('denied'); data.delete(k); },
  };
  const ctx = { console, Map, JSON, Math, Number, Object, String, Array, Error, RegExp };
  ctx.globalThis = ctx;
  if (!opts.noStorage) ctx.localStorage = localStorage;
  vm.createContext(ctx);
  vm.runInContext(PORTRAITS, ctx);
  if (opts.art) ctx.SPICE.ART = opts.art;
  if (opts.flip) ctx.SPICE.ART_FLIP = opts.flip;
  vm.runInContext(SRC, ctx);
  return { A: ctx.SPICE.ArtPack, data, calls, SPICE: ctx.SPICE };
}

// ------------------------------------------------------------------ names
test('slotOf: a file is a slot file only when its stem is a slot name, whatever the case', () => {
  assert.equal(A.slotOf('delta.png'), 'delta');
  assert.equal(A.slotOf('Delta.PNG'), 'delta');
  assert.equal(A.slotOf('XIAOFU.WebP'), 'xiaofu');
  assert.equal(A.slotOf('title.webp'), 'title');
  assert.equal(A.slotOf('rewop.jpeg'), 'rewop');
  assert.equal(A.slotOf('latot.svg'), 'latot');
  assert.equal(A.slotOf('order.jpg'), 'order');
  assert.equal(A.slotOf('C:\\art\\Rewop.jpg'), 'rewop');
  assert.equal(A.slotOf('/home/me/art/latot.svg'), 'latot');
  assert.equal(A.slotOf(' delta .png'), 'delta');
  // v1.2: the looser names the in-game import took (copies, versions, Chinese names) are no slot files
  for (const n of ['delta (1).png', 'xiaofu-v2.webp', 'title_final.png', 'rewop2.png', '小伏.png', 'Δ.png', '标题.webp', 'deltas.png', 'portrait.png',
    'IMG_2041.png', '', '.png', 'README.md', 'PROMPT-portraits.md', 'mirror.txt', 'my-delta.png']) assert.equal(A.slotOf(n), null, n);
  assert.equal(A.slotOf(null), null);
});
test('six slots; the v1.1 storage key is known only so that it can be removed', () => {
  assert.deepEqual(A.SLOTS, ['delta', 'xiaofu', 'rewop', 'latot', 'title', 'order']);
  assert.equal(A.STORE_KEY, 'spice.art.v1');
  assert.deepEqual(Object.keys(A.EXT_MIME).sort(), ['jpeg', 'jpg', 'png', 'svg', 'webp']);
});

// ------------------------------------------------------------------ bytes
test('sniff: the kind of a file by its bytes, not its name', () => {
  assert.equal(A.sniff(PNG), 'png');
  assert.equal(A.sniff(JPEG), 'jpeg');
  assert.equal(A.sniff(WEBP), 'webp');
  assert.equal(A.sniff(Buffer.from('GIF89a....')), 'gif');
  assert.equal(A.sniff(Buffer.from(SVG)), 'svg');
  assert.equal(A.sniff(Buffer.from('\uFEFF<?xml version="1.0"?>\n<!-- c -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd">\n<svg xmlns="http://www.w3.org/2000/svg"/>')), 'svg');
  assert.equal(A.sniff(Buffer.from('<!DOCTYPE svg [ <!ENTITY a "b"> ]>\n<SVG>')), 'svg');
  for (const bad of ['', 'hello', '<html><svg></svg></html>', '<svgx>', '{"a":1}', '%PDF-1.4', '<?xml version="1.0"?><html/>', '<!-- never closed <svg>', 'RIFF1234WAVE', '这不是图片'])
    assert.equal(A.sniff(Buffer.from(bad)), null, JSON.stringify(bad));
  assert.equal(A.sniff(Buffer.concat([Buffer.from('<svg>'), Buffer.from([0])])), null, 'binary data is not SVG');
  assert.equal(A.sniff(null), null);
  assert.equal(A.sniff(PNG.subarray(0, 7)), null, 'a cut PNG signature');
});
test('isArtUrl: only base64 data: URLs of pictures', () => {
  assert.ok(A.isArtUrl(PNG_URL));
  assert.ok(A.isArtUrl('data:image/webp;base64,AAAA'));
  assert.ok(A.isArtUrl('data:image/jpeg;base64,/9j/4A=='));
  assert.ok(A.isArtUrl(SVG_URL));
  for (const bad of ['', null, 5, 'javascript:alert(1)', 'https://x.invalid/a.png', 'data:text/html;base64,AAAA', 'data:image/png;base64,AA"A', 'data:image/png;base64,AAAA\' onerror=\'x', 'data:image/png,AAAA', 'data:image/svg+xml;utf8,<svg/>', 'data:image/gif;base64,AAAA'])
    assert.equal(A.isArtUrl(bad), false, String(bad));
});

// ------------------------------------------------------------------ what a slot shows
test('v1.2: a slot shows the build\'s picture, else the built-in drawing; nothing stored can change that', () => {
  const BUILD = 'data:image/webp;base64,BBBB';
  // what v1.1 could leave in localStorage['spice.art.v1']: imported pictures, a mirror flag, a broken record
  const v11 = JSON.stringify({ version: 1, slots: { delta: { url: PNG_URL, flip: true, name: 'mine.png', w: 1, h: 1, importedAt: '2026-12-23T08:00:00.000Z' }, xiaofu: { svg: SVG, name: 'x.svg' }, title: { flip: true }, order: { url: PNG_URL } } });
  for (const [label, raw] of [['nothing stored', null], ['a v1.1 record', v11], ['a broken record', '{ "slots": '], ['a string', '"x"']]) {
    const s = sandbox(raw == null ? {} : { 'spice.art.v1': raw }, { art: { delta: BUILD, title: SVG_URL, rewop: 'https://x.invalid/a.png', nobody: BUILD } });
    same(s.A.SLOTS.map(k => s.A.resolve(k).source), ['build', 'builtin', 'builtin', 'builtin', 'build', 'builtin'], label);
    same(s.A.resolve('delta'), { slot: 'delta', source: 'build', url: BUILD, flip: false }, label);
    same(s.A.resolve('xiaofu'), { slot: 'xiaofu', source: 'builtin', url: '', flip: false }, label);
    assert.equal(s.A.resolve('rewop').source, 'builtin', 'a build entry that is not a data: picture is ignored');
    assert.equal(s.A.resolve('nobody').source, 'builtin');
    assert.ok(!/ap-flip/.test(s.A.portraitHtml('delta') + s.A.titleHtml()), label + ': the stored mirror flag is not applied');
    assert.equal(s.A.portraitHtml('xiaofu'), '', label + ': the stored picture is not shown');
    same(s.calls, [], label + ': loading and resolving read and write nothing');
  }
  // without art from the build every slot is the built-in drawing
  const bare = sandbox({ 'spice.art.v1': v11 });
  same(bare.A.SLOTS.map(k => bare.A.resolve(k).source), ['builtin', 'builtin', 'builtin', 'builtin', 'builtin', 'builtin']);
});
test('v1.2: dropStored removes the v1.1 pictures and nothing else', () => {
  const save = '{"version":1,"levels":{"mos-1":{"stars":3}}}';
  const s = sandbox({ 'spice.art.v1': '{"version":1,"slots":{}}', 'spice.art.probe': '....', 'spice.save.v1': save, other: 'x' });
  assert.equal(s.A.dropStored(), true);
  same([...s.data.keys()].sort(), ['other', 'spice.save.v1']);
  assert.equal(s.data.get('spice.save.v1'), save, 'the save is not touched');
  assert.ok(s.calls.every(c => /^remove spice\.art\./.test(c)), 'only removeItem on its own keys: ' + s.calls.join(', '));
  assert.equal(s.A.dropStored(), true, 'again, with nothing stored: no error');
  // no storage, a storage that refuses, Node
  assert.equal(sandbox({}, { noStorage: true }).A.dropStored(), false);
  assert.equal(sandbox({ 'spice.art.v1': 'x' }, { denyWrite: true }).A.dropStored(), false);
  assert.equal(A.dropStored(), false);
});
test('v1.2: nothing in the game can change a picture: the import, mirror, export and storage API is gone', () => {
  for (const k of ['set', 'setMany', 'setFlip', 'clear', 'clearAll', 'importedSlots', 'persisted', 'broken', 'canStore', 'normalize', 'fileArt', 'budgetOf', 'stepSizes', 'limitOf', 'fitInside', 'refusal',
    'promptText', 'standaloneSvg', 'crc32', 'zip', 'referenceZip', 'mountSettings', 'README_TEXT', 'README_NAME', 'PROMPT_FILE_NAME', 'ZIP_FILE_NAME', 'OPAQUE_NOTE', 'NEEDS_ALPHA', 'MAX_FILE_BYTES', 'svgUrl', 'currentHtml']) {
    assert.equal(A[k], undefined, 'SPICE.ArtPack.' + k);
  }
  assert.doesNotMatch(SRC, /setItem|getItem|createElement\('(?:canvas|input|a)'\)|toDataURL|FileReader|type: 'file'|导入|导出|镜像|恢复内置/);
  const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'artpack.css'), 'utf8');
  assert.doesNotMatch(css, /\.ap-(grid|slot|thumb|files|file|select|prevs|prev)\b/, 'the section\'s styles are gone');
});
test('a slot named in art/mirror.txt (SPICE.ART_FLIP) shows its picture mirrored; the built-in drawing never is', () => {
  const s = sandbox({}, { art: { delta: PNG_URL, title: PNG_URL, rewop: PNG_URL }, flip: { delta: true, title: true, xiaofu: true, rewop: 'yes' } });
  assert.equal(s.A.resolve('delta').flip, true);
  assert.equal(s.A.resolve('title').flip, true);
  assert.equal(s.A.resolve('xiaofu').flip, false, 'no picture: nothing to mirror');
  assert.equal(s.A.resolve('rewop').flip, false, 'only true counts');
  assert.match(s.A.portraitHtml('delta'), /<span class="ap-pic ap-flip"><img class="ap-img" /);
  assert.match(s.A.titleHtml(), /<img class="ap-img ap-flip" /);
  assert.ok(!/ap-flip/.test(s.A.portraitHtml('rewop')));
  // a mirrored picture that fails gives way to the drawing, which is not mirrored
  assert.equal(s.A.pictureFailed(deadImg('delta', 'build', PNG_URL)), true);
  same(s.A.resolve('delta'), { slot: 'delta', source: 'builtin', url: '', flip: false });
  const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'artpack.css'), 'utf8');
  assert.match(css, /\.ap-flip \{ transform:scaleX\(-1\); \}/);
});

// ------------------------------------------------------------------ markup
test('portraitHtml / titleHtml: empty for built-in art (ui.js then draws the SVG)', () => {
  const s = sandbox();
  for (const k of ['delta', 'xiaofu', 'rewop', 'latot', 'order', 'title', 'narrator', '', null]) assert.equal(s.A.portraitHtml(k), '');
  assert.equal(s.A.titleHtml(), '');
});
test('portraitHtml: an <img> with the data: URL; overlays only for rewop and latot; nothing inline', () => {
  const hostile = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script>"\'></svg>').toString('base64');
  const s = sandbox({}, { art: { delta: PNG_URL, xiaofu: hostile, rewop: PNG_URL, latot: PNG_URL, order: PNG_URL } });
  const d = s.A.portraitHtml('delta');
  assert.match(d, /^<span class="ap-art ap-delta" data-art="delta" data-art-src="build" aria-hidden="true" style="--ap-src:url\('data:image\/png;base64,[A-Za-z0-9+/=]+'\)">/);
  assert.match(d, /<span class="ap-pic"><img class="ap-img" src="data:image\/png;base64,[A-Za-z0-9+/=]+" alt="" draggable="false"><\/span><\/span>$/);
  assert.ok(!/ap-lines|ap-hud/.test(d));
  const x = s.A.portraitHtml('xiaofu');
  assert.ok(!/onload|<script|alert|<svg/.test(x), 'the SVG text is only inside the base64 URL');
  assert.match(x, /src="data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+"/);
  const r = s.A.portraitHtml('rewop'), l = s.A.portraitHtml('latot');
  assert.ok(/ap-lines/.test(r) && /ap-hud/.test(r) && /ap-rec pt-rec/.test(r) && (r.match(/class="ap-c /g) || []).length === 4, 'rewop: scanlines, four corners, the REC dot');
  assert.ok(/ap-lines/.test(l) && /ap-pic pt-holo/.test(l) && !/ap-hud/.test(l), 'latot: scanlines and the hologram flicker');
  assert.ok(!/ap-lines|ap-hud/.test(s.A.portraitHtml('order')));
  for (const k of ['delta', 'xiaofu', 'rewop', 'latot', 'order']) assert.equal((s.A.portraitHtml(k).match(/<img /g) || []).length, 1);
  assert.equal(s.A.pictureHtml('delta', { url: 'javascript:alert(1)' }), '');
  assert.equal(s.A.pictureHtml('nobody', { url: PNG_URL }), '');
});
test('titleHtml: the picture in front of the built-in backdrop, which keeps its arcs and loses its figure', () => {
  const s = sandbox({}, { art: { title: PNG_URL } });
  const t = s.A.titleHtml();
  assert.match(t, /^<span class="ap-title" data-art="title" data-art-src="build" aria-hidden="true"><svg viewBox="0 0 320 380"[^>]*data-portrait="title-backdrop">/);
  assert.equal((t.match(/class="bolt /g) || []).length, 2);
  assert.ok(/M160 10L300 256H20Z/.test(t), 'the Δ of traces');
  assert.equal((t.match(/delta-idle/g) || []).length, 1, 'only the picture breathes: the built-in figure is not drawn');
  assert.match(t, /<span class="ap-title-fig delta-idle"><img class="ap-img" src="data:image\/png;base64,[^"]+" alt="" draggable="false"><\/span><\/span>$/);
  assert.equal(s.A.portraitHtml('title'), '', 'the title is not a portrait');
});
test('Portraits.titleArt(): unchanged by default; { figure: false } is the backdrop alone', () => {
  const P = require('../src/portraits.js').Portraits;
  const strip = v => v.replace(/pt\d+-/g, 'pt-');
  const full = P.titleArt(), back = P.titleArt({ figure: false });
  assert.equal(strip(P.titleArt({})), strip(full));
  assert.match(full, /data-portrait="title"/);
  assert.ok(/class="delta-idle"/.test(full) && /data-part="coat"/.test(full));
  assert.ok(!/delta-idle|data-part="coat"/.test(back));
  const head = strip(full).split('<g class="delta-idle">')[0].replace('data-portrait="title"', 'data-portrait="title-backdrop"');
  assert.equal(strip(back), head + '</svg>', 'the backdrop is the full drawing up to the figure');
  // v1.2: the figure alone ({ backdrop: false }) was the reference picture of the in-game export, which is gone
  assert.equal(strip(P.titleArt({ backdrop: false })), strip(full));
  assert.doesNotMatch(PORTRAITS, /title-figure|backdrop === false/);
});

// ------------------------------------------------------------------ a picture that cannot be shown
// a stand-in for an <img class="ap-img"> inside the markup of a slot; nodes: what the document finds for the slot
function deadImg(slot, source, url, nodes) {
  const host = { getAttribute: k => (k === 'data-art' ? slot : k === 'data-art-src' ? source : null), closest: () => null,
    ownerDocument: { querySelectorAll: () => nodes || [], createElement: () => ({ content: {}, set innerHTML(v) { this.html = v; } }) } };
  return { closest: sel => (sel === '[data-art]' ? host : null), getAttribute: k => (k === 'src' ? url : null) };
}
test('R1 a built-in picture that cannot be shown gives way to the drawing; onDead tells the listeners each time', () => {
  const s = sandbox({}, { art: { delta: BAD_URL, xiaofu: PNG_URL, rewop: BAD_URL } });
  const heard = [];
  const off = s.A.onDead(slot => heard.push(slot));
  s.A.onDead(() => { throw new Error('a listener that fails does not stop the others'); });
  s.A.onDead(slot => heard.push(slot + '!'));
  assert.equal(typeof s.A.onDead(null), 'function', 'a listener that is no function is ignored');
  same(s.A.deadSlots(), []);
  assert.equal(s.A.pictureFailed(null), false);
  assert.equal(s.A.pictureFailed({ closest: () => null }), false);
  // a node whose picture is not the one the slot shows (another URL) does not kill the slot's picture
  assert.equal(s.A.pictureFailed(deadImg('xiaofu', 'build', BAD_URL)), false);
  same(s.A.deadSlots(), []);
  same(heard, []);
  assert.equal(s.A.resolve('delta').source, 'build');
  assert.equal(s.A.pictureFailed(deadImg('delta', 'build', BAD_URL)), true);
  assert.equal(s.A.resolve('delta').source, 'builtin');
  assert.equal(s.A.portraitHtml('delta'), '', 'ui.js draws the built-in SVG');
  same(s.A.deadSlots(), ['delta']);
  same(heard, ['delta', 'delta!']);
  assert.equal(s.A.resolve('xiaofu').source, 'build', 'the other slots keep their pictures');
  // the same picture reported again (a second <img>, a node kept outside the document): nothing new, nobody is told
  assert.equal(s.A.pictureFailed(deadImg('delta', 'build', BAD_URL)), false);
  same(heard, ['delta', 'delta!']);
  // … unless a copy is still in the document: it is replaced by the built-in drawing, and the listeners hear it
  let put = null, html = null;
  const left = { closest: () => null, replaceWith: (c) => { put = c; } };
  const img = deadImg('delta', 'build', BAD_URL, [left]);
  img.closest('[data-art]').ownerDocument.createElement = () => ({ content: {}, set innerHTML(v) { html = v; } });
  assert.equal(s.A.pictureFailed(img), true);
  assert.ok(put, 'the copy in the document was replaced');
  assert.match(html, /^<svg viewBox="0 0 160 160"[^>]*data-portrait="delta"/, 'by the drawing of portraits.js');
  same(heard, ['delta', 'delta!', 'delta', 'delta!']);
  off();
  s.A.pictureFailed(deadImg('rewop', 'build', BAD_URL));
  same(heard, ['delta', 'delta!', 'delta', 'delta!', 'rewop!'], 'a removed listener hears nothing');
  // hosts that are no slot pictures
  assert.equal(s.A.pictureFailed(deadImg('nobody', 'build', BAD_URL)), false);
  assert.equal(s.A.pictureFailed(deadImg('latot', 'builtin', BAD_URL)), false);
  assert.equal(s.A.pictureFailed(deadImg('xiaofu', 'import', PNG_URL)), false, 'v1.1 markup of an imported picture does not exist any more');
  s.A.reload();
  assert.equal(s.A.resolve('delta').source, 'build', 'reload forgets what failed');
});
test('the title picture that cannot be shown gives way to the whole built-in title drawing', () => {
  const s = sandbox({}, { art: { title: BAD_URL } });
  let html = null;
  const img = deadImg('title', 'build', BAD_URL, [{ closest: () => null, replaceWith() {} }]);
  img.closest('[data-art]').ownerDocument.createElement = () => ({ content: {}, set innerHTML(v) { html = v; } });
  assert.equal(s.A.pictureFailed(img), true);
  assert.equal(s.A.titleHtml(), '');
  assert.match(html, /data-portrait="title"/);
  assert.ok(/class="bolt b1"/.test(html) && /class="delta-idle"/.test(html), 'backdrop and figure');
});

// ------------------------------------------------------------------ build.js
const B = require('../build.js');
function artDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-art-'));
  Object.keys(files || {}).forEach((n) => { const f = path.join(dir, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, files[n]); });
  return dir;
}
test('build: artpack.js loads after portraits.js and the art data, before ui.js', () => {
  const src = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
  const order = src.split('\n').find(line => line.startsWith('const scripts = '));
  assert.match(order, /'portraits\.js', '@art', 'artpack\.js', 'transition\.js',.* 'ui\.js'\]/);
});
test('build: no art folder, or an empty one → no art, nothing mirrored, no note', () => {
  for (const dir of [path.join(os.tmpdir(), 'spice-no-such-folder-' + process.pid), artDir({})]) {
    const d = B.artData(dir);
    assert.deepEqual(d, { art: {}, flip: {}, notes: [] });
  }
});
test('build: slot files become data: URLs; README, the prompt, mirror.txt and folders are not slot files', () => {
  const dir = artDir({ 'delta.png': PNG, 'Xiaofu.WEBP': WEBP, 'rewop.jpg': JPEG, 'latot.svg': SVG, 'title.jpeg': JPEG, 'README.md': '# art', 'PROMPT-portraits.md': '# 提示词 Δ\n', 'mirror.txt': '', 'reference/delta.png': PNG, 'reference/delta.svg': SVG, 'reference/order.webp': WEBP, '.DS_Store': 'x' });
  const d = B.artData(dir);
  assert.deepEqual(Object.keys(d.art).sort(), ['delta', 'latot', 'rewop', 'title', 'xiaofu']);
  assert.equal(d.art.delta, PNG_URL);
  assert.equal(d.art.xiaofu, 'data:image/webp;base64,' + WEBP.toString('base64'));
  assert.equal(d.art.rewop, 'data:image/jpeg;base64,' + JPEG.toString('base64'));
  assert.equal(d.art.title, 'data:image/jpeg;base64,' + JPEG.toString('base64'));
  assert.equal(d.art.latot, SVG_URL);
  Object.values(d.art).forEach(u => assert.ok(A.isArtUrl(u)));
  assert.equal(d.prompt, undefined, 'v1.2: the prompt is not read by the build');
  assert.deepEqual(d.flip, {});
  assert.deepEqual(d.notes, []);
});
test('build: two files for one slot stop the build with a clear message', () => {
  assert.throws(() => B.artData(artDir({ 'delta.png': PNG, 'delta.webp': WEBP })), /two files for the slot "delta": delta\.png and delta\.webp/);
  assert.throws(() => B.artData(artDir({ 'title.jpg': JPEG, 'Title.JPEG': JPEG })), /two files for the slot "title"/);
  assert.throws(() => B.build({ artDir: artDir({ 'order.png': PNG, 'order.svg': SVG }), out: path.join(os.tmpdir(), 'spice-never-' + process.pid + '.html'), quiet: true }), /two files for the slot "order"/);
  assert.equal(fs.existsSync(path.join(os.tmpdir(), 'spice-never-' + process.pid + '.html')), false);
});
test('build: an unknown file name is noted and left out', () => {
  const d = B.artData(artDir({ 'delta.png': PNG, 'hero.png': PNG, 'delta (1).png': PNG, 'xiaofu.gif': 'GIF89a', 'notes.txt': 'x', 'PROMPT-portraits.md': 'p' }));
  assert.deepEqual(Object.keys(d.art), ['delta']);
  assert.equal(d.notes.length, 4);
  for (const n of ['hero.png', 'delta (1).png', 'xiaofu.gif', 'notes.txt']) assert.ok(d.notes.some(t => t.includes('art/' + n + ' is not a slot file')), n);
});
test('build: a file that is not what its name says stops the build', () => {
  assert.throws(() => B.artData(artDir({ 'delta.png': JPEG })), /art\/delta\.png is not a PNG file \(it looks like JPEG\)/);
  assert.throws(() => B.artData(artDir({ 'latot.svg': '<html></html>' })), /art\/latot\.svg is not a SVG file/);
  assert.throws(() => B.artData(artDir({ 'title.webp': 'hello' })), /art\/title\.webp is not a WEBP file/);
});
test('build: art/mirror.txt names the slots to mirror; a name that is no slot stops the build', () => {
  const d = B.artData(artDir({ 'delta.png': PNG, 'title.webp': WEBP, 'xiaofu.png': PNG, 'mirror.txt': '\uFEFF# 朝反了的写在这里\r\nDelta   # Δ 要朝右\r\n\r\ntitle, latot\n' }));
  assert.deepEqual(d.flip, { delta: true, title: true });
  assert.equal(d.notes.length, 1);
  assert.match(d.notes[0], /art\/mirror\.txt names "latot", but art\/ has no picture for it/);
  assert.deepEqual(B.artData(artDir({ 'delta.png': PNG, 'mirror.txt': '# 只有注释\n\n' })).flip, {});
  assert.throws(() => B.artData(artDir({ 'delta.png': PNG, 'mirror.txt': 'delta\n小伏\n' })), /art\/mirror\.txt line 2: "小伏" is not a slot \(slots: delta, xiaofu, rewop, latot, title, order\)/);
  assert.throws(() => B.artData(artDir({ 'mirror.txt': Buffer.from([0xc4, 0xe3, 0xba, 0xc3]) })), /art\/mirror\.txt is not UTF-8/);
  // the shipped folder: six pictures, Δ's portrait mirrored (the new picture faces away from the dialogue text)
  const real = B.artData(path.join(ROOT, 'art'));
  assert.deepEqual(Object.keys(real.art).sort(), ['delta', 'latot', 'order', 'rewop', 'title', 'xiaofu']);
  Object.values(real.art).forEach(u => assert.match(u, /^data:image\/webp;base64,/));
  assert.deepEqual(real.flip, { delta: true });
  assert.deepEqual(real.notes, []);
});
test('build: the art is inlined as safe literals, the prompt is not inlined; without art the page still builds', () => {
  const prompt = '# 改绘提示词 UNIQUE-PROMPT-MARK\n</script><script>alert(1)</script>\n';
  const out = path.join(os.tmpdir(), 'spice-artbuild-' + process.pid + '.html');
  B.build({ artDir: artDir({ 'delta.png': PNG, 'latot.svg': '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'PROMPT-portraits.md': prompt, 'mirror.txt': 'delta\n' }), out: out, quiet: true });
  const html = fs.readFileSync(out, 'utf8');
  const scripts = html.split('<script>').slice(1).map(s => s.split('</script>')[0]);
  const art = scripts.find(s => s.includes('/* ==== art/<slot>.<ext> ==== */'));
  assert.ok(art, 'the art data is there, in a script element of its own');
  const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(art, ctx);
  same(Object.keys(ctx.SPICE.ART), ['delta', 'latot']);
  assert.equal(ctx.SPICE.ART.delta, PNG_URL);
  same(ctx.SPICE.ART_FLIP, { delta: true });
  assert.ok(!/alert\(1\)/.test(html), 'the SVG is base64 in the page, not markup; the prompt is not in the page');
  assert.ok(!/UNIQUE-PROMPT-MARK|ART_PROMPT|art\/PROMPT-portraits\.md ====/.test(html));
  const order = ['==== portraits.js ====', '==== art/<slot>.<ext> ====', '==== artpack.js ====', '==== transition.js ====', '==== ui.js ===='].map(m => html.indexOf(m));
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), 'load order');
  assert.ok(html.includes('/* ==== styles/artpack.css ==== */'));
  assert.ok(!html.includes('styles/textpack.css'));
  // no art folder at all
  B.build({ artDir: path.join(os.tmpdir(), 'spice-no-such-folder-' + process.pid), out: out, quiet: true });
  const bare = fs.readFileSync(out, 'utf8');
  const s2 = bare.split('<script>').slice(1).map(s => s.split('</script>')[0]);
  const ctx2 = {}; ctx2.globalThis = ctx2; vm.createContext(ctx2);
  vm.runInContext(s2.find(s => s.includes('/* ==== art/<slot>.<ext> ==== */')), ctx2);
  same(ctx2.SPICE.ART, {});
  same(ctx2.SPICE.ART_FLIP, {});
  fs.unlinkSync(out);
});
test('build: only slot files at the top of art/ are taken; a folder (art/reference/) changes nothing in the game', () => {
  const ref = fs.readFileSync(path.join(ROOT, 'art', 'reference', 'delta.svg'));
  const dir = artDir({ 'reference/delta.svg': ref, 'reference/xiaofu.png': PNG, 'old/rewop.svg': SVG, 'latot.svg': SVG, 'PROMPT-portraits.md': 'p' });
  const d = B.artData(dir);
  assert.deepEqual(Object.keys(d.art), ['latot']);
  assert.deepEqual(d.notes, []);
  const out = path.join(os.tmpdir(), 'spice-folders-' + process.pid + '.html');
  B.build({ artDir: dir, out: out, quiet: true });
  const html = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  assert.ok(!html.includes(ref.toString('base64').slice(0, 200)), 'the reference drawing is not in the built file');
  assert.ok(!fs.existsSync(path.join(ROOT, 'art', 'samples')), 'v1.2: art/samples/ is gone (the new pictures are built in)');
});
// The builder follows each link with statSync. A dangling junction exercises the same
// missing-target path on Windows accounts without the privilege to create file symlinks.
function danglingLink(target, link) {
  try { fs.symlinkSync(target, link); }
  catch (e) {
    if (process.platform !== 'win32' || e.code !== 'EPERM') throw e;
    fs.symlinkSync(target, link, 'junction');
  }
}
test('build: a file in art/ that cannot be read stops the build with a clear message', (t) => {
  const dir = artDir({ 'delta.png': PNG });
  try { danglingLink(path.join(dir, 'gone.png'), path.join(dir, 'xiaofu.png')); } catch (e) { t.skip('no symlinks here'); return; }
  assert.throws(() => B.artData(dir), /art\/xiaofu\.png cannot be read/);
});
test('R4 build: only a slot file can stop the build; a dangling link under another name is noted like any other file', (t) => {
  const dir = artDir({ 'delta.png': PNG, 'notes.txt': 'readable' });
  try {
    danglingLink(path.join(dir, 'gone.txt'), path.join(dir, 'todo.txt'));
    danglingLink(path.join(dir, 'gone.png'), path.join(dir, 'sketch.png'));
    danglingLink(path.join(dir, 'gone.md'), path.join(dir, 'delta.txt'));
  } catch (e) { t.skip('no symlinks here'); return; }
  const out = B.artData(dir);
  same(Object.keys(out.art), ['delta']);
  for (const n of ['notes.txt', 'todo.txt', 'sketch.png', 'delta.txt']) assert.ok(out.notes.some(x => x.startsWith('art/' + n + ' is not a slot file')), n + ': ' + out.notes.join(' | '));
  // a dangling link that carries a slot file's name still stops it
  danglingLink(path.join(dir, 'gone.webp'), path.join(dir, 'Latot.WEBP'));
  assert.throws(() => B.artData(dir), /art\/Latot\.WEBP cannot be read/);
});
test('build: `node build.js` reports a problem in art/ as one line, without a stack trace', () => {
  const { spawnSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-cli-'));
  for (const n of ['build.js', 'src', 'text', 'tools']) fs.cpSync(path.join(ROOT, n), path.join(dir, n), { recursive: true });
  require('./fixtures/build-media.js')(ROOT, dir);
  fs.mkdirSync(path.join(dir, 'art'));
  fs.writeFileSync(path.join(dir, 'art', 'delta.png'), PNG);
  fs.writeFileSync(path.join(dir, 'art', 'Delta.webp'), WEBP);
  const env = Object.assign({}, process.env, { NODE_OPTIONS: '' }); // no test preload in the copy
  const bad = spawnSync(process.execPath, ['build.js'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr.trim(), /^build stopped: art\/ has two files for the slot "delta": Delta\.webp and delta\.png\. Keep one\.$/);
  assert.equal(fs.existsSync(path.join(dir, 'dist', 'SPICE-MVP.html')), false);
  fs.unlinkSync(path.join(dir, 'art', 'Delta.webp'));
  const ok = spawnSync(process.execPath, ['build.js'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /art: delta from art\//);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ the game side
test('ui.js asks the art pack first; v1.2: 设置 has no 立绘 or 剧情文本 section and the 说明 points at none', () => {
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.match(ui, /packArt\('portraitHtml', who\)/);
  assert.match(ui, /packArt\('titleHtml'\)/);
  assert.match(ui, /SPICE\.ArtPack\.onDead\(artDied\)/);
  assert.doesNotMatch(ui, /settings-art|settings-text|mountSettings|refreshArt|setArt|立绘|剧情文本/);
  const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'artpack.css'), 'utf8');
  const rule = /\.ap-title-fig \{[^}]*\}/.exec(css)[0];
  assert.ok(!/mask/.test(rule), 'N2: no fade on the title figure: ' + rule);
});

// Where each slot shows: art/README.md's table and TASK_SLOTS / DIALOGUE_SLOTS must agree with the game: the 「任务」
// face is the level's client, the dialogue portrait a speaker.
test('f6 G4: art/README.md and the slot lists agree with the levels\' clients and the speakers', () => {
  require('../src/logic.js');
  require('../src/levels.js');
  const SPICE = globalThis.SPICE;
  const C = SPICE.CHARACTERS;
  // the face ui.js shows for a client (clientFace): the character of that name, or whose first name starts it, else the work order
  // (v1.5: a level whose client is not written yet, an empty story slot, shows the work order too)
  const faceOf = (client) => {
    if (!client) return 'order';
    for (const k in C) if (k === client || (C[k] && C[k].name === client)) return k;
    for (const k in C) if (client && C[k] && C[k].name && k !== 'narrator' && String(client).indexOf(C[k].name.split(' ')[0] + ' ') === 0) return k;
    return 'order';
  };
  assert.equal(SPICE.MAIN_LEVELS.length, 65, '65 main levels in twelve tiers');
  assert.deepEqual(SPICE.LEVELS.filter(lv => !lv.client).map(lv => lv.id), [], 'all clients have been written');
  // every level, side levels too (v1.2): a side level whose client is another character changes this list, and
  // with it TASK_SLOTS and the two READMEs
  const task = Array.from(new Set(SPICE.LEVELS.map(lv => faceOf(lv.client)))).sort();
  assert.deepEqual(task, ['latot', 'order', 'xiaofu'], 'the faces the levels show on the 任务 panel');
  assert.deepEqual(A.TASK_SLOTS.slice().sort(), task, 'TASK_SLOTS');
  // v1.2: a side level's client is 小伏 or a place or group of the world (LEG 电池铺老板, 街角修理铺, 接地会 …): never a
  // new face. Whoever is not a character shows the work order, as on the main path.
  const sideClients = Array.from(new Set(SPICE.LEVELS.filter(lv => lv.parent).map(lv => lv.client)));
  assert.ok(sideClients.length >= 2 && sideClients.includes('小伏'));
  for (const c of sideClients) assert.equal(faceOf(c), c === '小伏' ? 'xiaofu' : 'order', 'the 任务 face of the side client ' + c);
  const story = fs.readFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), 'utf8');
  const speakers = Array.from(new Set(Array.from(story.matchAll(/"who":\s*"(\w+)"/g), m => m[1]))).filter(w => w !== 'narrator').sort();
  assert.deepEqual(speakers, ['delta', 'latot', 'rewop', 'xiaofu'], 'the characters who speak');
  assert.deepEqual(A.DIALOGUE_SLOTS.slice().sort(), speakers, 'DIALOGUE_SLOTS');

  const tableCell = {};
  const readme = fs.readFileSync(path.join(ROOT, 'art', 'README.md'), 'utf8');
  for (const line of readme.split('\n')) { const m = /^\| `(\w+)` \|([^|]*)\|([^|]*)\|/.exec(line); if (m && A.SLOTS.includes(m[1])) tableCell[m[1]] = m[3]; }
  assert.deepEqual(Object.keys(tableCell), A.SLOTS, 'art/README.md has one table row per slot, in order');
  for (const slot of A.SLOTS) {
    const s = tableCell[slot];
    assert.equal(/任务/.test(s), task.includes(slot), `art/README.md, ${slot}: says 「任务」 only if a level shows it there: ${s}`);
    assert.equal(/对话/.test(s), speakers.includes(slot), `art/README.md, ${slot}: says 对话 only if the character speaks: ${s}`);
    assert.equal(/标题画面/.test(s), slot === 'title', `art/README.md, ${slot}: 标题画面 only for title: ${s}`);
    assert.ok(!/左边|右边|上面|下面|顶部|底部|旁边/.test(s), `art/README.md, ${slot}: no screen-position word: ${s}`);
  }
  assert.ok(tableCell.order.includes('还没写委托人的关卡'), 'art/README.md, order: a level without a client shows it too');
  assert.ok(SPICE.LEVELS.some(lv => lv.client === 'Latot 档案') && SPICE.LEVELS.some(lv => lv.client === '小伏'), 'those clients exist');
});

test('v1.2: art/README.md and text/README.md describe the file route only', () => {
  for (const f of ['art/README.md', 'text/README.md']) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.doesNotMatch(t, /设置 →|导入图片|导入文件|粘贴文本|导出改绘提示词|导出改写提示词|导出参考图|导出文本|恢复内置|「镜像」|samples\//, f + ' names nothing that was removed from the game');
    assert.match(t, /node build\.js/, f);
  }
  const art = fs.readFileSync(path.join(ROOT, 'art', 'README.md'), 'utf8');
  assert.match(art, /`mirror\.txt`/);
  assert.match(art, /`art\/<位置>\.<扩展名>`|art\/delta\.webp/);
  const text = fs.readFileSync(path.join(ROOT, 'text', 'README.md'), 'utf8');
  assert.match(text, /node tools\/check-text\.js/);
  assert.match(text, /--merge/);
});
