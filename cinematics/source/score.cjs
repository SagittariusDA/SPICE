// Mux the 48 kHz masters with the silent renders without re-encoding the picture.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const cuts = require('../cuts.js');
const root = path.join(__dirname, '..');
const rate = 48000;

function ffmpeg(...args) {
  const result = spawnSync(process.env.FFMPEG || 'ffmpeg',
    ['-hide_banner', '-nostdin', '-v', 'error', '-y', ...args],
    { windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr.toString().trim() || 'FFmpeg failed');
  return result.stdout;
}

function score(cut) {
  const picture = path.join(root, 'silent', cut.id + '.mp4');
  const music = path.join(root, 'score', cut.id);
  const output = path.join(root, cut.id);
  const master = music + '.wav';
  // Check actual samples before touching a finished film. Never pad or truncate a cue.
  const samples = ffmpeg('-i', master, '-ar', String(rate), '-ac', '2', '-f', 's16le', '-').length / 4;
  if (samples !== cut.duration * rate) {
    throw Error(cut.id + ': expected ' + cut.duration * rate + ' audio frames, got ' + samples);
  }

  const video = output + '.mixing.mp4';
  const mp3 = music + '.mixing.mp3';
  const tags = ['-metadata', 'album=SPICE', '-metadata', 'title=' + cut.title,
    '-metadata', 'track=' + (cuts.indexOf(cut) + 1) + '/' + cuts.length];
  try {
    ffmpeg('-i', picture, '-i', master, '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', String(rate), '-ac', '2',
      '-metadata:s:a:0', 'language=zxx', '-metadata:s:a:0', 'handler_name=SPICE / BGM',
      '-movflags', '+faststart', video);
    ffmpeg('-i', master, '-c:a', 'libmp3lame', '-q:a', '2', ...tags, mp3);
    fs.renameSync(mp3, music + '.mp3');
    fs.renameSync(video, output + '.mp4');
  } finally {
    for (const file of [video, mp3]) fs.rmSync(file, { force: true });
  }
  console.log(cut.id, cut.duration + ' s', samples, 'audio frames');
}

if (require.main === module) {
  const ids = process.argv.length > 2 ? process.argv.slice(2).map(Number) : cuts.map((_, i) => i + 1);
  for (const id of ids) {
    if (!cuts[id - 1]) throw Error('Expected a cut number from 1 to ' + cuts.length + '.');
    score(cuts[id - 1]);
  }
}
module.exports = { score };
