// Exercise the language files that actually ship, including partially translated stories.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../build.js');
const I = require('../tools/i18n.js');
const { packs, reports } = I.loadPacks(B.assemble());
const game = B.assemble({ i18n: packs });
const locales = ['en', 'es', 'fr', 'ja', 'ko', 'zh-TW', 'de', 'pt-BR', 'ru'];
const entries = game.I18N.entries();

test('the shipped packs load and cover complete scenes and task instructions', () => {
  for (const id of locales) {
    const report = reports.find(r => r.lang === id);
    assert.ok(report, id);
    assert.deepEqual(report.errors, [], id);
    assert.equal(report.unmarked, 0, id);
    const strings = packs[id].strings;
    for (const key of ['ui.title.start', 'ui.title.footSide', 'ui.settings.lang', 'ui.dlg.skip', 'ui.end.kicker',
      'story.prologue.1', 'level.mos-1.title', 'level.mos-1.goal', 'level.mos-1.tutorial.1']) {
      assert.ok(strings[key], id + ' missing ' + key);
    }
    const first = key => key.replace(/\.\d+$/, '.1');
    for (const e of entries) {
      if (e.kind === 'story' && (strings[first(e.key)] || strings[e.key])) {
        assert.ok(strings[e.key] && strings[first(e.key)], id + ' partial scene ' + e.scene);
      }
      if (e.kind === 'level' && strings['level.' + e.level + '.goal'] &&
          ['title', 'client', 'brief', 'tutorial', 'hints'].includes(e.field)) {
        assert.ok(strings[e.key], id + ' missing ' + e.key);
      }
    }
  }
});

test('switching between full, partial, and Chinese packs never leaks the previous language', () => {
  const get = id => game.LEVELS.find(l => l.id === id);
  for (const id of [...locales, 'zh-CN']) {
    assert.equal(game.I18N.setLang(id), id);
    const translated = packs[id]?.strings || {};
    const want = key => translated[key] || game.I18N.zh(key);
    assert.equal(game.STORY.prologue[0].text, want('story.prologue.1'));
    for (const level of ['mos-1', 'mos-1s1', 'alu-1', 'cpu-5', 'fpga-2', 'mod-5']) {
      for (const field of ['title', 'brief', 'goal']) {
        assert.equal(get(level)[field], want('level.' + level + '.' + field), [id, level, field].join(' '));
      }
    }
  }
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
