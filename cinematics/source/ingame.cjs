// Make the offline copies from the current paintings and animation, leaving
// the archived 1080p movies alone. Copy their timed AAC scores bit-for-bit.
// Same dependencies as render.cjs; no encoder is needed to play or build the game.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setup } = require('./render.cjs');
const cuts = require('../cuts.js');
const dir = path.join(__dirname, '..');
const out = path.join(dir, 'ingame');

async function encode(cut, i) {
  const frame = await setup(i);
  const file = cut.id + '.mp4', temp = path.join(out, cut.id + '.rendering.mp4');
  const proc = spawn(process.env.FFMPEG || 'ffmpeg', [
    '-nostdin', '-y', '-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', '1920x1080',
    '-framerate', '24', '-i', 'pipe:0', '-i', path.join(dir, file),
    '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'copy',
    '-vf', 'scale=1280:720:flags=lanczos:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-threads', '4', '-g', '48',
    '-movflags', '+faststart', '-map_metadata', '-1', temp,
  ], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true });
  const ended = once(proc, 'close');
  proc.stdin.on('error', err => console.error(err.message));
  try {
    for (let f = 0; f < Math.round(24 * cut.duration); f++) {
      if (!proc.stdin.write(frame(f / 24).data())) await once(proc.stdin, 'drain');
    }
  } finally { proc.stdin.end(); }
  const [status] = await ended;
  if (status !== 0) throw Error('ffmpeg exit ' + status);
  fs.renameSync(temp, path.join(out, file));
  console.log(file, fs.statSync(path.join(out, file)).size, 'bytes');
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const [i, cut] of cuts.entries()) await encode(cut, i);
})().catch(e => { console.error(e); process.exitCode = 1; });
