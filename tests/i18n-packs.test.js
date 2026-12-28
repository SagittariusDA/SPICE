// Exercise the language files that actually ship, including side exercises and cinematic subtitles.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../build.js');
const I = require('../tools/i18n.js');
const { packs, reports } = I.loadPacks(B.assemble());
const game = B.assemble({ i18n: packs });
const locales = ['en', 'es', 'fr', 'ja', 'ko', 'zh-TW', 'de', 'pt-BR', 'ru', 'it', 'vi', 'id', 'tr', 'th', 'hi'];
const entries = game.I18N.entries();

test('the shipped packs load and cover complete scenes and task instructions', () => {
  for (const id of locales) {
    const report = reports.find(r => r.lang === id);
    assert.ok(report, id);
    assert.deepEqual(report.errors, [], id);
    assert.equal(report.unmarked, 0, id);
    const strings = packs[id].strings;
    assert.equal(report.stale, 0, id);
    assert.ok(report.used >= 4775, id + ' loses translated content');
    const chapters = [
      'story.prologue.1', 'level.mos-1.title', 'level.mos-1.goal', 'level.mos-1.tutorial.1',
      'level.cpu-7.title', 'level.fpga-2.hints.6', 'level.mc-2.tutorial.4', 'level.mod-5.goal', 'story.epilogue.1'
    ];
    for (const key of ['ui.title.start', 'ui.title.footSide', 'ui.settings.lang', 'ui.dlg.skip', 'ui.end.kicker',
      'ui.title.resumeSide', 'ui.reset.detail', 'ui.result.comparison', 'ui.settings.langDesc',
      'level.gate-6s1.title', 'level.gate-6s1.tutorial.1', 'story.tier.adder.intro.1', 'level.add-1.goal', ...chapters]) {
      assert.ok(strings[key], id + ' missing ' + key);
    }
    const translated = game.LEVELS.filter(l => strings['level.' + l.id + '.goal']);
    assert.equal(translated.filter(l => l.side == null).length, 65, id);
    assert.ok(translated.filter(l => l.side != null).length >= 132, id);
    for (const e of entries) {
      if (e.kind === 'story' || /^ui\.(film|save)\./.test(e.key) || e.key === 'ui.net.copyInvalid') {
        assert.ok(strings[e.key], id + ' missing ' + e.key);
      }
      if (e.kind === 'level' && strings['level.' + e.level + '.goal']) {
        assert.ok(strings[e.key], id + ' missing ' + e.key);
      }
    }
  }
});

test('translated subtitles have valid cue numbers and only extend the original display windows', () => {
  let count = 0;
  for (const cut of game.CUTS) {
    for (const [lang, times] of Object.entries(cut.timings || {})) {
      const tag = lang + ' ' + cut.id;
      for (const key of Object.keys(times)) {
        assert.ok(packs[lang]?.strings['ui.film.' + cut.id + '.' + key + '.text'], tag + ' cue ' + key);
      }
      let last = 0;
      cut.cues.forEach(([from, to], i) => {
        const range = times[i + 1];
        const [start, end] = range || [from, to];
        assert.ok(last <= start && start < end && end <= cut.duration, tag + ' order ' + (i + 1));
        if (range) {
          assert.ok(start <= from && end >= to && (start < from || end > to), tag + ' extension ' + (i + 1));
          count++;
        }
        last = end;
      });
    }
  }
  assert.equal(count, 39);
});

test('switching languages updates main and side levels and restores the Chinese source', () => {
  const get = id => game.LEVELS.find(l => l.id === id);
  for (const id of [...locales, 'zh-CN']) {
    assert.equal(game.I18N.setLang(id), id);
    const translated = packs[id]?.strings || {};
    const want = key => translated[key] || game.I18N.zh(key);
    assert.equal(game.STORY.prologue[0].text, want('story.prologue.1'));
    for (const level of ['mos-1', 'mos-1s1', 'gate-6s1', 'add-1', 'add-3s1', 'alu-1', 'cpu-5', 'fpga-2', 'mod-5', 'mod-5s2']) {
      for (const field of ['title', 'brief', 'goal']) {
        assert.equal(get(level)[field], want('level.' + level + '.' + field), [id, level, field].join(' '));
      }
    }
  }
});

test('the two FPGA sections accept translated names with spaces, but reject unknown headers', () => {
  game.I18N.setLang('vi');
  const level = game.LEVELS.find(l => l.id === 'fpga-2');
  const board = game.Stage.circuitOf(level.solution);
  const body = game.toNetlist(level, board).body;
  const header = '[' + game.I18N.t('fpga.pic.night') + ']';
  assert.ok(body.includes(header));
  for (const name of ['[ ' + game.I18N.t('fpga.pic.night') + ' ]', '[NIGHT]']) {
    const r = game.parseNetlist(level, body.replace(header, name), board);
    assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
    assert.equal(game.runLevel(level, r.circuit).stars, 3);
  }
  for (const name of ['[Ban đêm extra]', '[day][night]', '[ ]']) {
    assert.ok(game.parseNetlist(level, body.replace(header, name), board).errors.length, name);
  }
  game.I18N.setLang('zh-CN');
});

test('in every language each printed reference circuit or program can be read back and still earns three stars', () => {
  for (const id of ['zh-CN', ...locales]) {
    game.I18N.setLang(id);
    for (const level of game.LEVELS) {
      const label = id + ' ' + level.id;
      const circuit = level.mode === 'stage' ? game.Stage.circuitOf(level.solution) : level.solution;
      const printed = game.toNetlist(level, circuit);
      const parsed = game.parseNetlist(level, printed.body, circuit);
      assert.equal(parsed.errors.length, 0, label + ' ' + JSON.stringify(parsed.errors));
      assert.equal(game.runLevel(level, parsed.circuit).stars, 3, label);
    }
  }
});
