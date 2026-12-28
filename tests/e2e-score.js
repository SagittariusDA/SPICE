// Exercise the offline file, not a dev server. --full watches all 51.5 seconds.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const Score = require('../src/score.js');
const cuts = require('../cinematics/cuts.js');
const root = path.resolve(__dirname, '..');
const href = pathToFileURL(process.env.SPICE_DIST || path.join(root, 'dist/index.html')).href;
const full = process.argv.includes('--full');
const problems = [];

function listen() {
  // Check the actual audio graph, not the name of the song the UI *wanted* to play.
  const streams = new Set(), blobs = new Map(), buses = [], attempts = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (this instanceof HTMLAudioElement) attempts.push(navigator.userActivation.hasBeenActive);
    return play.apply(this, args);
  };
  const make = URL.createObjectURL, remove = URL.revokeObjectURL, connect = AudioNode.prototype.connect;
  URL.createObjectURL = function (blob) { const url = make.call(this, blob); blobs.set(url, blob.size); return url; };
  URL.revokeObjectURL = function (url) { blobs.delete(url); remove.call(this, url); };
  AudioNode.prototype.connect = function (to, ...args) {
    if (this instanceof GainNode && to instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      connect.call(this, meter);
      buses.push({ gain: this.gain, meter });
    }
    if (this instanceof MediaElementAudioSourceNode) streams.add(this.mediaElement);
    return connect.call(this, to, ...args);
  };
  window.soundTest = {
    attempts,
    get streams() { return [...streams].filter(e => !e.paused && !e.muted && e.currentTime > 0); },
    get gain() { return buses[1]?.gain.value; },
    get live() { return blobs.size; },
    get playing() { return this.streams.map(e => blobs.get(e.src)); },
    peak() {
      if (!buses[1]) return 0;
      const data = new Float32Array(2048);
      buses[1].meter.getFloatTimeDomainData(data);
      return data.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    },
  };
}
async function page(browser, w = 1366, h = 768, settings = null, fast = true) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, locale: 'zh-CN' });
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => problems.push(e.message.slice(0, 190)));
  p.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) problems.push(r.url().slice(0, 110)); });
  await p.addInitScript(listen);
  if (settings) await p.addInitScript(s => localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, settings: s })), settings);
  await p.goto(href + '?unlockall=1' + (fast ? '&fast=1' : ''));
  return p;
}
async function hear(p, key, video = false) {
  const file = video ? 'cinematics/ingame/' + key + '.mp4' : 'music/Masters/' + Score.tracks[key].file + '.mp3';
  const size = fs.statSync(path.join(root, file)).size;
  await p.waitForFunction(bytes => {
    const a = soundTest.playing;
    return a.length === 1 && a[0] === bytes && soundTest.peak() > .0005;
  }, size);
}
async function startup() {
  // Test both browser permissions in fresh profiles. Changing autoplay policy
  // only in this test keeps the game subject to the player's normal settings.
  const allowed = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const p = await page(allowed);
    await hear(p, 'opening');
    assert.deepEqual(await p.evaluate(() => soundTest.attempts), [false], 'opening should start without a gesture');
    assert.ok(await p.getByTestId('music-enable').isHidden());
    const first = await p.evaluate(() => soundTest.streams[0].currentTime);
    await p.mouse.click(980, 375);
    await p.waitForFunction(t => soundTest.streams[0]?.currentTime > t + .1, first);
    assert.deepEqual(await p.evaluate(() => soundTest.attempts), [false], 'first input must not restart the track');
    await p.close();

    for (const settings of [{ sound: false }, { master: 0 }, { music: 0 }]) {
      const q = await page(allowed, 1366, 768, settings);
      await q.waitForTimeout(400);
      await q.mouse.click(980, 375);
      assert.deepEqual(await q.evaluate(() => [soundTest.attempts.length, soundTest.live, soundTest.peak()]), [0, 0, 0]);
      assert.ok(await q.getByTestId('music-enable').isHidden());
      if (settings.sound === false) await q.getByTestId('mute').click();
      else {
        await q.getByTestId('title-settings').click();
        await q.getByTestId('volume-' + Object.keys(settings)[0]).fill('60');
      }
      await hear(q, 'opening');
      await q.close();
    }
  } finally { await allowed.close(); }

  const blocked = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  try {
    for (const [w, h, input] of [[1366, 768, 'background'], [390, 844, 'touch'], [568, 320, 'button'], [1024, 768, 'key'], [320, 568, 'start']]) {
      const p = await page(blocked, w, h), button = p.getByTestId('music-enable');
      await button.waitFor();
      assert.deepEqual(await p.evaluate(() => soundTest.attempts), [false]);
      const area = await button.boundingBox(), hud = await p.locator('.hud').boundingBox();
      assert.ok(area.x >= 0 && area.x + area.width <= hud.x && area.height >= 40, input + ' activation control fits');
      if (input === 'button') await button.tap();
      if (input === 'background') await p.mouse.click(980, 375);
      if (input === 'touch') await p.touchscreen.tap(180, 185);
      if (input === 'key') await p.keyboard.press('a');
      if (input === 'start') {
        await p.getByTestId('start').tap();
        await p.getByTestId('dialogue').waitFor();
      }
      await hear(p, 'opening');
      assert.ok(await button.isHidden());
      assert.equal(await p.evaluate(() => soundTest.live), 1, input + ' reuses a single title track');
      assert.ok(await p.evaluate(() => SPICE.UI.debug.state().save.settings.sound), input + ' did not toggle mute');
      await p.close();
    }
  } finally { await blocked.close(); }
  console.log('Title starts automatically where allowed. When restricted, first mouse, touch, keyboard, Play Music or Start input works. Quiet saves stay quiet.');
}

async function music(browser) {
  const p = await page(browser), get = id => p.getByTestId(id);
  const board = id => p.evaluate(id => SPICE.UI.debug.gotoLevel(id), id);
  await get('title-settings').click();
  await hear(p, 'opening');
  await get('volume-effects').fill('0');
  await get('volume-master').fill('65');
  await get('volume-music').fill('70');
  await p.waitForFunction(() => Math.abs(soundTest.gain - .455) < .001 && soundTest.peak() > .001);
  await get('volume-music').fill('0');
  await p.waitForFunction(() => !soundTest.playing.length && soundTest.peak() === 0);
  await get('volume-music').fill('55');
  await hear(p, 'opening');
  await get('settings-close').click();
  await get('start').click();
  await get('dialogue').waitFor();
  await hear(p, 'opening');
  await get('dialogue-skip').click();
  await board('cpu-6');
  await hear(p, 'light');
  const first = await p.evaluate(() => soundTest.streams[0].currentTime);
  await board('mos-2s1');
  await p.waitForTimeout(250);
  assert.ok(await p.evaluate(t => soundTest.streams[0].currentTime > t, first));
  await board('cpu-4');
  await hear(p, 'tense');
  await board('mc-4');
  await hear(p, 'boss');
  await board('cpu-7');
  await hear(p, 'boss');
  await board('cpu-2');
  await hear(p, 'theme');
  await get('mute').click();
  await p.waitForFunction(() => !soundTest.playing.length);
  await get('mute').click();
  await hear(p, 'theme');
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await p.evaluate(() => soundTest.playing.length), 0);
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await hear(p, 'theme');
  await board('mod-5');
  await hear(p, 'boss');
  await p.evaluate(() => {
    const D = SPICE.UI.debug, last = SPICE.MAIN_LEVELS.at(-1);
    D.setCircuit(SPICE.Stage.circuitOf(last.solution));
    return D.run();
  });
  await get('next').click();
  await get('dialogue').waitFor();
  await hear(p, 'ending');
  const at = await p.evaluate(() => soundTest.streams[0].currentTime);
  await get('dialogue-skip').click();
  await p.waitForFunction(() => SPICE.UI.debug.state().dialogue?.total === SPICE.STORY.epilogue.length);
  await hear(p, 'ending');
  assert.ok(await p.evaluate(t => soundTest.streams[0].currentTime >= t, at));
  await get('dialogue-skip').click();
  await get('end-card').waitFor();
  await hear(p, 'ending');
  assert.ok(await p.evaluate(t => soundTest.streams[0].currentTime >= t, at));
  await get('end-levels').click();
  await hear(p, 'theme');
  await p.waitForTimeout(550);
  assert.equal(await p.evaluate(() => soundTest.live), 1);
  await p.close();
  console.log('Six masters audible, independent sliders, continuity, visibility, finale and resource cleanup passed.');
}

// FAST bypasses the actual part hand-off. Check the stream across that gap,
// including the replay path where both surrounding scenes have been seen.
async function handoff(browser) {
  const p = await page(browser, 1366, 768, null, false), get = id => p.getByTestId(id);
  const advance = async () => {
    await p.evaluate(async () => {
      const d = SPICE.UI.debug, level = SPICE.LEVELS.find(l => l.id === 'spi-4');
      await d.gotoLevel(level.id);
      d.setCircuit(structuredClone(level.solution));
    });
    await get('run').click();
    await get('result-pass').waitFor({ timeout: 15000 });
    await hear(p, 'tense');
    await get('next').click();
  };
  await advance();
  await get('dialogue').waitFor();
  await hear(p, 'tense');
  const before = await p.evaluate(() => [soundTest.attempts.length, soundTest.streams[0].currentTime]);
  await get('dialogue-skip').click();
  await get('transition').waitFor({ state: 'attached' });
  await p.waitForFunction(() => {
    const s = SPICE.UI.debug.state();
    return s.level === 'spi-5' && s.dialogue;
  });
  await hear(p, 'tense');
  assert.equal(await p.evaluate(() => soundTest.attempts.length), before[0], 'no boss music between dialogue segments');
  assert.ok(await p.evaluate(t => soundTest.streams[0].currentTime > t, before[1]), 'the scene music kept playing');
  await get('dialogue-skip').click();
  await hear(p, 'boss');

  await advance();
  await get('transition').waitFor({ state: 'attached' });
  await p.keyboard.press('Escape');
  await get('transition').waitFor({ state: 'detached' });
  assert.ok(await get('dialogue').isHidden());
  await hear(p, 'boss');
  await p.close();
  console.log('Part hand-off keeps the scene music until the boss board is playable, including replay.');
}

// Scrub paused replays across both edges of the extended French cues. Switching
// back to Chinese in the same page must restore the gaps in the source timeline.
async function localizedCaptions(p) {
  const get = id => p.getByTestId(id);
  const id = 'film:' + cuts[0].id;
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.reload();
  await get('open-levels').click();
  for (const lang of ['fr', 'zh-CN']) {
    await p.evaluate(id => SPICE.UI.debug.setLanguage(id), lang);
    await get('open-story-log').click();
    await get('story-scene-' + id).locator('.slog-head').click();
    await get('story-replay-' + id).click();
    await p.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
    const result = await get('film-video').evaluate(async video => {
      const caption = document.querySelector('.film-caption span');
      const cut = SPICE.CUTS[0];
      const lines = cut.cues.map((_, i) => SPICE.I18N.t('ui.film.' + cut.id + '.' + (i + 1) + '.text'));
      const samples = [];
      for (const time of [0.50, 3.60, 3.80, 3.92, 6.96, 7.05, 7.50]) {
        const seeked = new Promise(resolve => video.addEventListener('seeked', resolve, { once: true }));
        video.currentTime = time;
        await seeked;
        samples.push(caption.textContent ? lines.indexOf(caption.textContent) + 1 : null);
      }
      return samples;
    });
    assert.deepEqual(result, lang === 'fr' ? [1, 1, null, 2, 2, null, 3] : [null, null, null, null, null, null, 3], lang);
    if (lang === 'fr') {
      // The second cue wraps to three lines on short portrait phones.
      await get('film-video').evaluate(async video => {
        const seeked = new Promise(resolve => video.addEventListener('seeked', resolve, { once: true }));
        video.currentTime = 5;
        await seeked;
      });
      for (const [width, height] of [[375, 500], [360, 490], [390, 844]]) {
        await p.setViewportSize({ width, height });
        const gap = await get('film-caption').evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el.querySelector('span'));
          const text = range.getBoundingClientRect();
          const skip = document.querySelector('[data-testid=film-skip]').getBoundingClientRect();
          return text.height && skip.top - text.bottom;
        });
        assert.ok(gap >= 6, width + '×' + height + ' caption clears the controls');
      }
    }
    await get('film-skip').click();
    await get('story-log-close').click();
  }
  console.log('Localized subtitle extensions, gaps, seeking and language switch passed.');
}

async function films(browser) {
  const p = await page(browser, 390, 844), get = id => p.getByTestId(id);
  // A pre-film save that has finished the game. Movies are unlocked right away.
  await p.evaluate(() => {
    const s = SPICE.UI.debug.state().save;
    for (const l of SPICE.MAIN_LEVELS) s.done[l.id] = { stars: 3, metrics: {} };
    s.seen.epilogue = true;
    localStorage.setItem('spice.save.v1', JSON.stringify(s));
  });
  await p.reload();
  await get('open-levels').click();
  await get('open-story-log').click();
  const unchanged = await p.evaluate(() => JSON.stringify(SPICE.UI.debug.state().save));
  for (const [i, cut] of cuts.entries()) {
    const id = 'film:' + cut.id, watch = get('story-replay-' + id);
    await get('story-scene-' + id).locator('.slog-head').click();
    await watch.click();
    await get('interlude').waitFor();
    await hear(p, cut.id, true);
    assert.equal(await get('film-video').evaluate(v => v.videoWidth), 1280);
    assert.equal(await get('film-video').evaluate(v => Math.round(v.duration * 24)), cut.duration * 24);
    await get('film-caption').getByText(cut.cues[0][3], { exact: true }).waitFor();
    if (i === 0) {
      await get('film-play').click();
      const at = await get('film-video').evaluate(v => v.currentTime);
      await get('film-cc').click();
      assert.ok(await get('film-caption').isHidden());
      await get('film-cc').click();
      await get('film-mute').click();
      assert.equal(await get('film-video').evaluate(v => v.currentTime), at);
      await get('film-play').click();
      await p.waitForFunction(t => document.querySelector('video').currentTime > t + .12, at);
      assert.equal(await p.evaluate(() => soundTest.playing.length), 0);
      await get('film-mute').click();
      await hear(p, cut.id, true);
    }
    await p.setViewportSize(i === 1 ? { width: 568, height: 320 } : { width: 390, height: 844 });
    if (full) {
      for (const q of cut.cues.slice(1)) await get('film-caption').getByText(q[3], { exact: true }).waitFor({ timeout: 11000 });
    } else await get('film-video').evaluate(v => { v.currentTime = v.duration - .24; });
    await get('story-log').waitFor({ timeout: 10000 });
    assert.ok(await watch.evaluate(b => document.activeElement === b));
    assert.equal(await get('film-video').count(), 0);
    assert.equal(await p.evaluate(() => JSON.stringify(SPICE.UI.debug.state().save)), unchanged);
    await hear(p, 'theme');
    console.log(cut.id, 'audio, captions, natural end and replay passed.');
  }
  const watch = get('story-replay-film:' + cuts[0].id);
  await watch.click();
  await get('interlude').waitFor();
  await p.keyboard.press('Escape');
  await get('story-log').waitFor();
  await p.evaluate(() => { document.getElementById('spice-av-01-second-clock').remove(); });
  await watch.click();
  await get('interlude').waitFor();
  await get('story-log').waitFor();
  await hear(p, 'theme');
  assert.equal(await p.evaluate(() => soundTest.live), 1);
  console.log('Esc and missing movie returned to the log without a stalled screen.');
  await localizedCaptions(p);
  await p.close();
}
(async () => {
  await startup();
  assert.deepEqual(problems, []);
  if (process.argv.includes('--startup')) return;
  const browser = await chromium.launch();
  try {
    await music(browser);
    await handoff(browser);
    await films(browser);
    assert.deepEqual(problems, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e.stack.slice(0, 1300)); process.exitCode = 1; });
