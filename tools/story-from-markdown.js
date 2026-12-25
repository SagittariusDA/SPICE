#!/usr/bin/env node
// Convert the three SPICE manuscripts without writing to the playable demo's text files.
// node tools/story-from-markdown.js [--check]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { TextPack: TP } = require('../src/textpack.js');
const ROOT = path.join(__dirname, '..');
const TEXT = path.join(ROOT, 'text');
const OUTPUT = 'story.t5-t12.zh-CN.json';
const FULL = 'story.full.zh-CN.json';
const ACTS = [
  ['story-act2-t5-to-t7.md', ['seq', 'can', 'spi']],
  ['story-act3-t8-to-t10.md', ['cpu', 'vhdl', 'fpga']],
  ['story-act4-t11-to-t12.md', ['mc', 'mod']],
];
const COUNTS = { seq: 5, can: 4, spi: 5, cpu: 5, vhdl: 4, fpga: 4, mc: 4, mod: 5 };
const IDS = Object.entries(COUNTS).flatMap(([tier, n]) => Array.from({ length: n }, (_, i) => tier + '-' + (i + 1)));
const SPEAKERS = new Map([
  ['旁白', 'narrator'], ['小伏', 'xiaofu'], ['Δ', 'delta'], ['Rewop', 'rewop'], ['Latot（磁带）', 'latot'],
]);
const META = { '时代': 'era', '游戏内时间': '_time', '简介': 'blurb' };
const FIELDS = { '委托人': 'client', '题面概要': 'brief', '历史档案': 'fact' };
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// Only formatting is stripped. The old subtitle on the final title card was retired.
function plain(s) {
  return s.trim().replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^全剧终 · 静电纪元（完）$/, '全剧终 · SPICE（完）');
}

// Parse in reading order. An unrecognised bullet, repeated heading or orphaned
// speech must stop the conversion rather than silently shorten a scene.
function readAct(pack, raw, index) {
  const [file, expected] = ACTS[index];
  let tier, key, level, scene, count = 0, row = 0;
  function fail(reason) { throw new Error(file + ':' + row + ' ' + reason); }
  function put(obj, field, value) {
    if (has(obj, field)) fail('重复字段 ' + field);
    if (value === '') fail('字段缺少内容 ' + field);
    obj[field] = value;
    return value;
  }
  function finishLevel() {
    if (!level) return;
    if (!level.before?.length || !level.after?.length || !level.client || !level.brief) fail('关卡缺少题面或对话 ' + level._title);
    if (!level.fact) fail('关卡缺少历史档案 ' + level._title);
    level = null;
  }
  for (const line of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    row++;
    if (!line.trim() || line.trim() === '---' || (!tier && /^(# |>)/.test(line))) continue;
    const heading = plain(line);
    let match = /^## 第[一二三四五六七八九十]+层级 · (.+)（([a-z]+)）$/.exec(heading);
    if (match) {
      finishLevel();
      key = match[2];
      if (key !== expected[count++]) fail('层级顺序不符 ' + key);
      tier = put(pack.tiers, key, { _act: index + 2, name: match[1] });
      scene = null;
      continue;
    }
    if (!tier) fail('缺少层级标题');
    if (/^## 最终结局与尾声（finale\.epilogue(?: · 含 TAPE-05)?）$/.test(heading)) {
      if (key !== 'mod') fail('尾声必须在第十二层之后');
      finishLevel();
      scene = put(pack, 'epilogue', []);
      continue;
    }
    match = /^### 层级(开场|收尾)（([a-z]+)\.(intro|outro)(?: · 含 TAPE-\d\d)?）$/.exec(heading);
    if (match) {
      if (match[2] !== key || (match[1] === '开场') !== (match[3] === 'intro')) fail('层级场景标识不符');
      finishLevel();
      scene = put(tier, match[3], []);
      continue;
    }
    match = /^### ([a-z]+-\d+) · (.+)$/.exec(heading);
    if (match) {
      if (!match[1].startsWith(key + '-') || !tier.intro?.length || tier.outro || pack.epilogue) fail('关卡位置不符 ' + match[1]);
      finishLevel();
      level = put(pack.levels, match[1], { _title: match[2] });
      scene = null;
      continue;
    }
    const item = /^( *)- \*\*([^*]+)\*\*：\s*(.*)$/.exec(line);
    if (!item) fail('无法识别的行 ' + line);
    const nested = !!item[1], label = item[2], value = plain(item[3]);
    if (SPEAKERS.has(label)) {
      if (!scene || nested !== !!level) fail('台词缺少场景或缩进错误 ' + label);
      if (!value || Array.from(value).length > TP.MAX_LINE_CHARS) fail('台词须为 1 至 60 字');
      scene.push({ who: SPEAKERS.get(label), text: value });
    } else if (!nested && !level && !scene && has(META, label)) {
      put(tier, META[label], value);
    } else if (!nested && level && has(FIELDS, label)) {
      put(level, FIELDS[label], value);
      scene = null;
    } else if (!nested && level && !value && /^(关前对话|过关对话)(?:（[^）]+）)?$/.test(label)) {
      scene = put(level, label.startsWith('关前') ? 'before' : 'after', []);
    } else fail('未知字段、说话人或场景 ' + label);
  }
  finishLevel();
  if (count !== expected.length) fail('缺少层级 ' + expected[count]);
}

function convert(dir = TEXT) {
  const pack = {
    _readme: 'SPICE 第二至第四幕。按关卡编号接入，_title 是关卡标题，_act 和 _time 记录幕次与剧情时间。Latot 的台词均来自磁带。',
    format: 'spice-story-text', version: 1, lang: 'zh-CN', game: { title: 'SPICE' },
    tiers: {}, levels: {},
  };
  ACTS.forEach(([file], i) => {
    const decoded = TP.decodeBytes(fs.readFileSync(path.join(dir, file)));
    if (decoded.error) throw new Error(file + ' ' + decoded.error);
    readAct(pack, decoded.text, i);
  });
  return pack;
}

// The demo's temporary ending is the bridge into seq.intro. Keep the actual
// dialogue at the end of alu, drop its teaser, then put the finale after mod-5.
function assemble(base, part) {
  if (base.epilogue?.at(-1)?.text !== TP.LAST_EPILOGUE_LINE) {
    throw new Error('试玩版尾声已变更，请先核对第四层的衔接。');
  }
  // Keep original author notes and validate the raw fields, including any missing ones.
  return {
    ...base,
    _readme: 'SPICE 四幕完整剧情，含现有支线。由 tools/story-from-markdown.js 生成，关卡逻辑由 src/levels 提供。',
    tiers: {
      ...base.tiers,
      alu: TP.merge(base, part).tiers.alu,
      ...part.tiers,
    },
    levels: { ...base.levels, ...part.levels },
    epilogue: part.epilogue,
  };
}

// Use the same validator as build.js with the planned main ids in addition to
// the actual demo ids. No new puzzle definitions are needed for a text check.
function check(input, base = TP.loadBuiltin()) {
  const isFull = !!input.tiers?.mos;
  const pack = isFull ? input : assemble(base, input);
  const levelIds = Object.keys(base.levels).concat(IDS);
  const { errors, warnings } = TP.validate(pack, null, { levelIds });
  const error = (path, message) => errors.push({ path, message });
  if (input.format !== 'spice-story-text' || input.version !== 1 || input.lang !== 'zh-CN') error('format', '需要第 1 版中文剧情包');
  if (input.game?.title !== 'SPICE' || has(input.game, 'subtitle')) error('game', '游戏名须为 SPICE');
  const exactly = (key, expected) => {
    const keys = Object.keys(input[key] || {}).filter(k => !k.startsWith('_'));
    if (keys.join(',') !== expected.join(',')) error(key, '请核对编号与顺序 ' + expected.join('、'));
  };
  exactly('tiers', isFull ? TP.TIER_KEYS.concat(TP.NEXT_TIERS) : TP.NEXT_TIERS);
  exactly('levels', isFull ? levelIds : IDS);
  for (const key of TP.NEXT_TIERS) {
    const tier = input.tiers?.[key];
    if (typeof tier?._time !== 'string' || !tier._time.trim() || !Number.isInteger(tier._act) || !ACTS[tier._act - 2]?.[1].includes(key)) error('tiers.' + key, '幕次或游戏内时间缺失');
  }
  for (const id of IDS) {
    const title = input.levels?.[id]?._title;
    if (typeof title !== 'string' || !title.trim()) error('levels.' + id, '缺少关卡标题');
  }
  for (const id of levelIds) {
    const fact = pack.levels?.[id]?.fact;
    if (!TP.isSideId(id) && typeof fact === 'string' && !fact.trim()) error('levels.' + id + '.fact', '主线关卡缺少历史档案');
  }
  if (input.tiers?.mod?.outro) error('tiers.mod.outro', '第十二层直接进入尾声');
  if (!Array.isArray(input.epilogue) || input.epilogue.at(-1)?.text !== '全剧终 · SPICE（完）') error('epilogue', '缺少 SPICE 结束画面');
  return { pack, errors, warnings };
}

function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--check')) throw new Error('用法  node tools/story-from-markdown.js [--check]');
  const part = convert();
  const { pack, errors, warnings } = check(part);
  if (errors.length) throw new Error(errors.map(i => i.path + ' ' + i.message).join('\n'));
  for (const [name, data] of [[OUTPUT, part], [FULL, pack]]) {
    const file = path.join(TEXT, name), json = TP.stringify(data);
    if (args.includes('--check')) {
      if (fs.readFileSync(file, 'utf8') !== json) throw new Error(name + ' 与原稿不一致，请运行 node tools/story-from-markdown.js');
    } else fs.writeFileSync(file, json);
    console.log(name + '  ' + Object.keys(data.tiers).length + ' 层，' + Object.keys(data.levels).length + ' 关');
  }
  for (const item of warnings) console.warn(item.path + '  ' + item.message);
}

module.exports = { ACTS, convert, check, OUTPUT, FULL };
if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
