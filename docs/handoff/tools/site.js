// 把成品拆成网页和单独的音乐、影片文件，放到网上时加载更快。用法：node docs/handoff/tools/site.js dist/SPICE-MVP.html <新的空文件夹>（文件夹里原有的内容会被删掉）
// site.js <SPICE-MVP.html> <out dir>: the page for the web link: music and films as files beside it (the single file has them inside)
const fs = require('fs'), path = require('path'); const [, , src, out] = process.argv;
let html = fs.readFileSync(src, 'utf8'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out + '/media', { recursive: true });
let n = 0;
html = html.replace(/<template id="spice-av-([a-z0-9-]+)" data-mime="([^"]+)">([^<]*)<\/template>/g, (_, id, mime, b64) => {
  const f = 'media/' + id + (mime === 'video/mp4' ? '.mp4' : '.mp3'); fs.writeFileSync(path.join(out, f), Buffer.from(b64, 'base64')); n++;
  return `<template id="spice-av-${id}" data-mime="${mime}" data-src="${f}"></template>`; });
const a = "    const encoded = node.content.textContent;\n";
if (n !== 9 || html.split(a).length !== 2) throw new Error('the page has changed: ' + n);
html = html.replace(a, () => "    if (node.dataset.src) return node.blob ? URL.createObjectURL(node.blob) : node.dataset.src;\n" + a);
// fetched one after the other once the page stands, songs first; a track asked for before that plays from its file
html = html.replace('</body>', () => `<script>
addEventListener('load', async () => { for (const n of document.querySelectorAll('template[data-src]')) try {
  const r = await fetch(n.dataset.src); if (r.ok) n.blob = new Blob([await r.arrayBuffer()], { type: n.dataset.mime }); } catch (_) {} });
</script></body>`);
fs.writeFileSync(out + '/index.html', html); console.log(n, 'media files', (html.length / 1048576).toFixed(1), 'MiB page');
