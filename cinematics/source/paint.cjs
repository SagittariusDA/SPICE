// Cinematic drawing coordinates match the 1672 px wide background paintings.
'use strict';
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const path = require('node:path');
const W = 1672, H = W * 9 / 16, TAU = 2 * Math.PI;
const media = Object.create(null);
const clamp = t => Math.max(0, Math.min(1, t));
const phase = (t, a = 0, b = 1) => clamp((t - a) / (b - a));
const ease = (t, a = 0, b = 1) => { const u = phase(t, a, b); return u * u * (3 - 2 * u); };
const mix = (a, b, t) => a + (b - a) * t;
const mod = (x, n = 1) => x - Math.floor(x / n) * n;
function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
async function load(names) {
  for (const name of names) {
    const file = name === 'skyline' ? '../../art/scenes/skyline.webp' : name + '.webp';
    media[name] = await loadImage(path.join(__dirname, file));
  }
}
function cache(id, draw, w = W, h = Math.ceil(H)) {
  if (!media[id]) {
    const canvas = createCanvas(w, h);
    draw(canvas.getContext('2d'));
    media[id] = canvas;
  }
  return media[id];
}
function box(c, x, y, w, h, color, r = 0, edge, width = 1) {
  c.beginPath();
  if (r) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
  finish(c, color, edge, width);
}
function finish(c, color, edge, width = 1) {
  if (color) { c.fillStyle = color; c.fill(); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(); }
}
function oval(c, x, y, rx, ry, color, edge, width) {
  c.beginPath();
  c.ellipse(x, y, Math.max(rx, .01), Math.max(ry, .01), 0, 0, TAU);
  finish(c, color, edge, width);
}
function circle(c, x, y, r, color, edge, width) { oval(c, x, y, r, r, color, edge, width); }
function pathD(c, d, color, edge, width = 1) {
  const p = new Path2D(d);
  if (color) { c.fillStyle = color; c.fill(p); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(p); }
  return p;
}
function line(c, points, color, width, end = 1, start = 0) {
  const lens = [], pts = points;
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(d); len += d;
  }
  let at = 0, last = pts[0], started = false;
  const hi = end * len, lo = start * len;
  c.beginPath();
  for (let i = 0; i < lens.length; i++) {
    const d = lens[i], a = pts[i], b = pts[i + 1];
    if (at + d > lo && hi > at && d > 0) {
      const f = clamp((lo - at) / d), g = clamp((hi - at) / d);
      if (!started) { c.moveTo(mix(a[0], b[0], f), mix(a[1], b[1], f)); started = true; }
      last = [mix(a[0], b[0], g), mix(a[1], b[1], g)];
      c.lineTo(...last);
    }
    at += d;
  }
  if (started && color) { c.strokeStyle = color; c.lineWidth = width; c.stroke(); }
  return last;
}
function text(c, s, x, y, size, color, align = 'center', family = 'Consolas', weight = 700) {
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.font = weight + ' ' + size + 'px "' + family + '", monospace';
  c.fillText(s, x, y);
}
function gradient(c, x1, y1, x2, y2, ...colors) {
  const g = c.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function glow(c, x, y, r, color, power = 1, h = r) {
  if (power <= 0 || r < .01 || h < .01) return;
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha *= clamp(power);
  c.translate(x, y); c.scale(1, h / r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color); g.addColorStop(.36, color + '6b'); g.addColorStop(1, color + '00');
  c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}
function cover(c, color, power) {
  if (power <= 0) return;
  c.save(); c.globalAlpha *= clamp(power);
  box(c, -W, -H, W * 3, H * 3, color);
  c.restore();
}
function shot(c, name, zoom = 1, x = W / 2, y = H / 2) {
  c.translate(W / 2, H / 2); c.scale(zoom, zoom); c.translate(-x, -y);
  if (name) c.drawImage(media[name], 0, 0);
}
function dust(c, t, count = 110, color = '#ffda98', seed = 831) {
  const r = rand(seed);
  c.save(); c.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const z = r(), o = r() * TAU;
    const x = mod(r() * W + Math.sin(o + t * .62) * (8 + z * 25) + t * z * 11, W);
    const y = mod(r() * H - t * (7 + z * 17) + 12 * Math.cos(o + t), H);
    c.globalAlpha = (.16 + .18 * z) * (.62 + .38 * Math.sin(t * 1.6 + o));
    circle(c, x, y, .55 + 1.7 * z, color);
  }
  c.restore();
}
// Wind and depth affect drift, length and exposure independently.
function rain(c, t, count = 750, wind = -.36, opacity = 1) {
  const r = rand(719);
  c.save(); c.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const z = r() ** 2, vel = 470 + 1400 * z, dy = vel * (.022 + r() * .024);
    const vx = wind + r() * .04 - .02, x = mod(r() * (W + 120) + t * vel * vx, W + 120) - 60;
    const y = mod(r() * (H + 140) + t * vel, H + 140) - 70;
    c.globalAlpha = opacity * (.075 + .23 * r()); c.strokeStyle = '#c8edff'; c.lineWidth = .65 + 1.85 * z;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + dy * vx, y + dy); c.stroke();
  }
  c.restore();
}
function petals(c, t, n, wind) {
  const r = rand(39);
  for (let i = 0; i < n; i++) {
    const z = r() ** 1.8, phi = r() * TAU;
    const x = mod(r() * 1900 + wind * (.22 + z) * t + 28 * Math.cos(t * 2 + phi), 1900) - 110;
    const y = mod(r() * 1100 + (25 + z * 60) * t + 44 * Math.sin(t * 2.7 + phi), 1100) - 80;
    const scale = .17 + z * 1.25;
    c.save(); c.translate(x, y); c.rotate(phi + Math.sin(t * 4 + phi) * .95 + t * .92);
    c.scale(scale, scale * (.1 + .9 * Math.abs(Math.sin(t * 3.1 + phi))));
    c.globalAlpha = .45 + .52 * z;
    pathD(c, 'M-15 -1 Q-9 -12 6 -7 Q13 -5 16 0 Q0 11 -15 -1Z', '#f795bc', '#ffd2e5', .8);
    pathD(c, 'M-11 -1 Q-6 -4 14 0 Q2 10 -11 -1Z', '#a53d84');
    c.restore();
  }
}
// Light moving along a physical path, with a finite trail.
function pulse(c, pts, k, color, radius = 12, trail = .16) {
  if (k <= 0 || k > 1 + trail) return;
  c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha *= clamp((1 + trail - k) / trail);
  for (const [mult, tint] of [[1.2, color + '33'], [.6, color + 'a0'], [.17, '#faffff']]) {
    const p = line(c, pts, tint, radius * mult, clamp(k), Math.max(0, k - trail));
    if (mult < .2) glow(c, ...p, 4 * radius, color, .9);
  }
  c.restore();
}
module.exports = {W,H,TAU,clamp,phase,ease,mod,mix,rand,load,media,cache,box,oval,circle,pathD,line,text,gradient,glow,cover,shot,dust,rain,petals,pulse};
