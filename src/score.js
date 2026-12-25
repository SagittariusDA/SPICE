/* SPICE — music direction. Cues follow the story's stable keys, never the displayed language. */
(function (root) {
  'use strict';
  // Full-length Masters MP3s. Static trims bring their measured integrated loudness to ~−20 LUFS
  // before the player's volume settings. Dynamic range within each piece is left intact.
  const tracks = {
    opening: { file: '01-Chasing-Lightning', db: -2.5 },
    theme:   { file: '02-The-Unseen-Machine', db: -1.5 },
    ending:  { file: '03-Six-Batteries', db: -0.5 },
    tense:   { file: '04-Blind-Spot', db: 1 },
    light:   { file: '05-Two-Rice-Balls', db: -1 },
    boss:    { file: '06-Gridlock-March', db: -3.5 },
  };
  const filmDb = { '01-second-clock': -3.7, '02-tape-04': -1.5, '03-one-machine': -3.8 };

  // These colours carry across the workbench and the conversation on either side of it.
  // The last puzzle of a tier only switches to the march once the player has the controls.
  const light = new Set([
    'mos-2', 'mos-3', 'mos-4', 'gate-1', 'gate-3', 'gate-4', 'gate-5', 'gate-7',
    'add-1', 'alu-1', 'alu-2', 'alu-4', 'seq-2', 'seq-4', 'seq-6',
    'can-3', 'cpu-6', 'cpu-7', 'vhdl-2', 'fpga-1', 'mc-1', 'mc-2', 'mc-3',
  ]);
  const tense = new Set([
    'gate-2', 'gate-6', 'gate-8', 'add-2', 'alu-3', 'alu-5', 'seq-3', 'seq-5',
    'can-5', 'can-6', 'spi-3', 'spi-4', 'spi-5', 'cpu-4', 'cpu-5', 'vhdl-4',
    'fpga-2', 'fpga-3', 'fpga-4', 'mod-1', 'mod-2', 'mod-4', 'mod-5',
  ]);
  function mood(id) {
    if (id === 'mos-1') return 'opening';
    return light.has(id) ? 'light' : tense.has(id) ? 'tense' : 'theme';
  }
  function board(level, next) {
    if (level.parent) return 'light';
    return !next || next.tier !== level.tier ? 'boss' : mood(level.id);
  }

  const scenes = {
    prologue: 'opening', 'tier:mos:intro': 'opening',
    'tier:gate:intro': 'tense', 'tier:gate:outro': 'tense',
    'tier:adder:intro': 'light', 'tier:alu:intro': 'light',
    'tier:seq:intro': 'theme', 'tier:can:outro': 'tense', 'tier:spi:intro': 'tense',
    'tier:cpu:intro': 'theme', 'tier:cpu:outro': 'light',
    'tier:vhdl:intro': 'tense', 'tier:fpga:intro': 'opening',
    'tier:mc:outro': 'tense', 'tier:mod:intro': 'tense',
    'lvl:mos-5:after': 'theme', 'lvl:add-3:after': 'light', 'lvl:alu-7:after': 'theme',
    'lvl:seq-7:after': 'theme', 'lvl:can-4:after': 'tense', 'lvl:cpu-3:after': 'tense',
    'lvl:cpu-5:after': 'light', 'lvl:cpu-7:after': 'theme', 'lvl:fpga-4:after': 'theme',
    'lvl:mod-5:after': 'ending', 'tier:mod:outro': 'ending', epilogue: 'ending',
  };
  function scene(key, index, length) {
    // Radio interrupts the battery count. On sync day let the power cut land in silence.
    if (key === 'tier:adder:outro') return index < 4 ? 'light' : index < 10 ? 'tense' : 'theme';
    if (key === 'lvl:spi-5:after' && length >= 22 && index >= length - 4) return null;
    if (key === 'lvl:mc-4:after') return index < 4 ? 'theme' : 'tense';
    if (scenes[key]) return scenes[key];
    const level = /^lvl:([^:]+):/.exec(key);
    return level ? mood(level[1]) : 'theme';
  }
  function cutAfter(cuts, level, next) {
    if (!level || level.parent || !next || level.tier === next.tier) return null;
    return cuts.find(c => (c.after === level.id || c.after === level.tier + '.outro') && c.before === next.tier + '.intro') || null;
  }
  const score = { tracks, filmDb, board, scene, cutAfter };
  if (typeof module !== 'undefined' && module.exports) module.exports = score;
  else (root.SPICE = root.SPICE || {}).Score = score;
})(globalThis);
