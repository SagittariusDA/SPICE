/* The preview, game subtitles, transcripts and VTT all use cinematics/cuts.js. */
(function (root) {
  'use strict';
  const S = root.SPICE = root.SPICE || {};
  if (!S.I18N_ZH && typeof require === 'function') require('../zh-CN.js');
  S.CUTS = root.SPICEInterludes || (typeof require === 'function' ? require('../../../cinematics/cuts.js') : []);
  const table = S.I18N_ZH;
  Object.assign(table, {
    'ui.film.label': '幕间 {acts} · {name}',
    'ui.film.play': '播放',
    'ui.film.pause': '暂停',
    'ui.film.resume': '继续播放',
    'ui.film.skip': '跳过',
    'ui.film.back': '返回回顾',
    'ui.film.show': '显示字幕',
    'ui.film.hide': '隐藏字幕',
    'ui.film.watch': '观看动画',
    'ui.film.unavailable': '这段动画暂时无法播放，先看字幕吧。',
  });
  S.CUTS.forEach(cut => {
    const base = 'ui.film.' + cut.id + '.';
    table[base + 'title'] = cut.title;
    cut.cues.forEach((cue, i) => {
      if (cue[2]) table[base + (i + 1) + '.who'] = cue[2];
      table[base + (i + 1) + '.text'] = cue[3];
    });
  });
})(globalThis);
