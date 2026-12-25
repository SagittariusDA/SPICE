// Notes for the translator, per string (docs/CONTRACT.md §14): where a string shows, who speaks, how long it may
// be. tools/i18n.js writes them into text/i18n/source.zh-CN.json next to each Chinese text; nothing here is part
// of the game. The notes are in Chinese: the file is read by the owner and by the model that translates.
'use strict';

// The glossary: Chinese terms that must be translated the same way everywhere. text/i18n/PROMPT-translate.md
// prints this table (tests/i18n.test.js holds the two together); the checker uses it for its consistency note.
const GLOSSARY = [
  { zh: '零件', note: '玩家放到画布上的东西（晶体管、电阻、各种门）。统一用一个词，不要一会儿“零件”一会儿“元件”“组件”' },
  { zh: '零件栏', note: '画布上方那一排可选零件。必须是“零件”的译名 + 栏/盘/托盘之类的一个固定说法' },
  { zh: '引脚', note: '零件上可以接线的端点（pin）' },
  { zh: '导线', note: '连接两个引脚的线（wire）' },
  { zh: '节点', note: '网表里的概念：连在一起的引脚属于同一个节点（node / net）。全篇统一' },
  { zh: '画布', note: '搭电路的区域；也叫“电路板”时译法可以不同，但“画布”要统一' },
  { zh: '运行测试', note: '按钮名。整个游戏里引用这个按钮的地方必须和按钮上的译文一字不差' },
  { zh: '真值表', note: 'truth table' },
  { zh: '网表', note: 'netlist（SPICE 的文字电路清单）' },
  { zh: '提示', note: '按钮名和提示卡（hint）。不要和“教程”“说明”混用' },
  { zh: '教程', note: '关卡里一步一步带着做的气泡（tutorial）' },
  { zh: '游戏说明', note: '右上角书本按钮打开的帮助面板（manual / how to play）' },
  { zh: '设置', note: '右上角齿轮按钮打开的面板（settings）' },
  { zh: '剧情回顾', note: '重看对话的面板（story log）。按钮名，引用时一字不差' },
  { zh: '回看', note: '对话框里的按钮：重读这一段前面的句子（log / backlog）' },
  { zh: '任务', note: '关卡画面左边的面板和标签名（task / briefing）' },
  { zh: '电路', note: '关卡画面中间的标签名（circuit）' },
  { zh: '目标', note: '每关要做到的事（goal）' },
  { zh: '委托', note: '每关的委托人（client / commission）' },
  { zh: '主线', note: '23 关主线关卡（main levels）' },
  { zh: '支线', note: '挂在主线关下面的练习小关（side level / practice level）。“支线练习”“支线练习关”用同一个词根' },
  { zh: '层级', note: '游戏的四大章：晶体管、门电路、半加器、运算器（tier / layer）' },
  { zh: '关卡', note: 'level' },
  { zh: '星级', note: '每关最多三颗星（star rating）' },
  { zh: '标准', note: '过关卡片上参考答案的数值（par / standard）' },
  { zh: '成本', note: '门电路关的指标：所有零件的 NAND 当量之和（cost）' },
  { zh: 'NAND 当量', note: '一个零件相当于几个与非门（NAND equivalents）。NAND 不译' },
  { zh: '延迟', note: '信号经过几级门（delay），单位“级”（gate levels / stages）' },
  { zh: '漏电', note: '晶体管关的指标：电阻一头接 1、一头接 0 时白白流掉的电流（leakage / static current）' },
  { zh: '悬空', note: '没有任何东西驱动的节点，值是 Z（floating）' },
  { zh: '冲突', note: '两路信号打架，值是 X（conflict）' },
  { zh: '短路', note: '电源和地被直接接通（short circuit）' },
  { zh: '电源', note: 'VDD，逻辑 1' },
  { zh: '地', note: 'GND，逻辑 0（ground）' },
  { zh: '栅极', note: '晶体管的 G（gate 端，注意别和“门电路”的 gate 混淆，可写成 gate (G) / gate terminal）' },
  { zh: '漏极', note: '晶体管的 D（drain）' },
  { zh: '源极', note: '晶体管的 S（source）' },
  { zh: '晶体管', note: 'transistor' },
  { zh: '门电路', note: '逻辑门（logic gate）；第二层级的名字' },
  { zh: '与非门', note: 'NAND gate。其余门同理：非门 NOT、与门 AND、或门 OR、或非门 NOR、异或门 XOR、同或门 XNOR' },
  { zh: '半加器', note: 'half adder（HA）；全加器 full adder（FA）' },
  { zh: '运算器', note: 'arithmetic logic unit（ALU）；第四层级的名字' },
  { zh: '历史档案', note: '过关卡片上的史实小注（history file / archive）' },
  { zh: '静电纪元', note: '游戏副标题（The Static Era）。全篇统一' },
  { zh: '全知电网', note: '反派掌管的监控一切的电网（the all-seeing Grid）。专有名词，全篇统一' },
];

// The cast, for the "who" note of a story line.
const SPEAKER = { delta: 'Δ', xiaofu: '小伏', rewop: 'Rewop', latot: 'Latot', narrator: '旁白' };

// Where the strings of the table show, by key prefix (the first match wins).
const WHERE = [
  ['ui.doc.', '浏览器标签页上的标题'],
  ['ui.hud.', '右上角三个图标按钮的悬停文字（说明、设置、声音）'],
  ['ui.title.', '标题画面'],
  ['ui.select.', '选择关卡画面'],
  ['ui.boss', '选择关卡画面：每个层级最后一关编号旁的小标记'],
  ['ui.level.', '关卡画面：顶部'],
  ['ui.tab.', '关卡画面：三个面板的名字（手机上是三个标签）'],
  ['ui.info.', '关卡画面：任务面板'],
  ['ui.truth.', '关卡画面：真值表'],
  ['ui.goal.', '关卡画面：任务面板里的星级目标（一行一条，要短）'],
  ['ui.palette.', '关卡画面：零件栏'],
  ['ui.part.', '零件的悬停说明卡'],
  ['ui.tool.', '关卡画面：画布下面的工具栏按钮'],
  ['ui.toast.', '关卡画面：操作后的一行小提示'],
  ['editor.', '关卡画面：画布'],
  ['ui.net.', '关卡画面：SPICE 网表面板'],
  ['ui.hint.', '提示卡'],
  ['ui.run.', '运行测试时画布下面的状态，和没通过时红色说明卡的标题'],
  ['ui.fail.', '测试没通过或不能运行时的红色说明卡'],
  ['ui.result.', '过关卡片'],
  ['ui.end.', '通关小结卡片（打完最后一关）'],
  ['ui.dlg.', '对话框'],
  ['ui.settings.', '设置面板'],
  ['ui.storyLog.', '剧情回顾面板'],
  ['ui.scene.', '剧情回顾面板：每一场戏的标题'],
  ['ui.tut.', '教程气泡'],
  ['ui.stars.', '星级（读屏标签）'],
  ['ui.switch.', '设置面板里的开关'],
  ['ui.', '界面通用'],
  ['manual.spice.c.', '游戏说明 · SPICE 网表：示例代码右边的注释（短）'],
  ['manual.spice.', '游戏说明 · SPICE 网表'],
  ['manual.parts.', '游戏说明 · 零件'],
  ['manual.', '游戏说明 · 怎么玩'],
  ['netlist.', '游戏自动写在网表里的注释（跟在 * 或 ; 后面，一行，要短）'],
  ['net.err.', '玩家手写的网表有错时，网表面板里的红字'],
  ['net.warn.', '玩家手写的网表有小问题时，网表面板里的提醒'],
  ['net.usage.', '网表报错里附带的写法示例'],
  ['sim.', '画布下面的状态行：电路出问题时的一句话'],
  ['run.', '测试没通过时红色说明卡的正文'],
  ['logic.', '上面这些消息里拼进去的词（会代入 {what}、{list}、{noun}）'],
  ['list.', '把几个词连成一串时用的符号'],
];

// Notes for single keys: what the placeholders stand for, what a string is joined to, a button's role.
const NOTES = {
  'list.sep': '并列的词之间的分隔符，如 “A、B、C”。西文一般写成 “, ”（逗号加空格）',
  'list.comma': '并列的短句之间的分隔符，如 “A=0，B=1”。西文一般写成 “, ”',
  'list.semi': '并列的句子之间的分隔符。西文一般写成 “; ”',
  'ui.boss': '很小的角标，意思是“这一层级的最后一关”。越短越好（如 BOSS / FINAL）',
  'ui.title.subtitle': '游戏副标题，显示在 SPICE 标志下面',
  'ui.title.tagline2': '<b>…</b> 里的半句会加粗，标记要保留',
  'ui.title.foot': '{ver} 是版本号（如 v1.3），{main} 是主线关数',
  'ui.title.footSide': '{ver} 是版本号，{main} 是主线关数，{side} 是支线关数',
  'ui.select.back': '返回标题画面的按钮，很窄',
  'ui.select.sideTotal': '标题栏里的支线星数，很窄；★ 保留',
  'ui.select.sideTag': '支线小关按钮上的标签，如 “支线 1”，很窄',
  'ui.select.introSide': '接在上一条后面。「支线」要和 ui.select.sideTag 里的说法一致',
  'ui.select.ending': '通关后关卡列表底部的话。“时序与存储器”是下一层级的名字',
  'ui.select.endingAll': '接在 ui.select.ending 后面',
  'ui.select.endingLeft': '接在 ui.select.ending 后面',
  'ui.level.sideNo': '关卡编号，如 “02 · 支线 1”',
  'ui.level.crumb': '关卡标题上面的一行小字：{tier} 层级名，{no} 关卡编号',
  'ui.level.client': '紧跟在上一条后面（窄屏时另起一行）。{client} 是委托人的名字',
  'ui.level.back': '返回关卡列表的按钮，很窄',
  'ui.level.stored': '过场动画里的小标签，{part} 是零件代号（如 OR）',
  'ui.truth.in': '真值表表头，很窄',
  'ui.truth.want': '真值表表头：期望的输出，很窄',
  'ui.truth.got': '真值表表头：实际的输出，很窄',
  'ui.palette.new': '零件栏里新零件按钮上的字，{part} 是零件代号（如 NAND）。很窄：如 “NEW NAND” 或 “NAND ✦”',
  'ui.part.stat': '{cost} 和 {delay} 是数字',
  'ui.tool.delete': '工具栏按钮，窄',
  'ui.tool.clear': '工具栏按钮，窄',
  'ui.tool.fit': '工具栏按钮（把整块电路板放进视野），窄',
  'ui.tool.hint': '工具栏按钮；也是提示卡的名字',
  'ui.tool.run': '最重要的按钮。别处用「运行测试」引用它时，译文要和这里一字不差',
  'ui.tool.running': '运行测试时，同一个按钮上临时显示的字',
  'ui.net.line': '{n} 是行号，{msg} 是整条报错',
  'ui.net.synced': '开头的 ✓ 保留',
  'ui.hint.head': '提示卡标题：{k} 已看条数，{n} 总条数',
  'ui.hint.next': '按钮：{n} 是第几条。游戏说明里用「看第 1 条提示」引用它',
  'ui.run.progress': '{i} 当前行，{n} 总行数。很窄',
  'ui.run.rowFailedWith': '{inputs} 是这一行的输入，如 “A=0，B=1”',
  'ui.result.needTwo': '过关卡片表格里的小字：这一行达标了，但要先拿到 ★★ 才算。★★ 保留',
  'ui.result.better': '过关卡片表格里的一格，窄',
  'ui.result.noStar': '过关卡片表格里的一格：这一项不影响星级。窄',
  'ui.result.best': '接在上一句规则后面，所以开头有两个空格：译文开头也留空格',
  'ui.result.ruleBuiltinR': '接在 ui.result.ruleSwitch 后面',
  'ui.result.newPart': '{name} 零件名，{type} 零件代号',
  'ui.result.retry': '按钮：留在这一关继续改电路。游戏说明里用「再优化一次」引用它',
  'ui.result.moreListEtc': '{list} 是两个板块名，后面的“等”表示还有别的',
  'ui.result.moreShort': '手机上卡片底部的小按钮，很窄',
  'ui.end.kicker': '{ver} 是版本号',
  'ui.end.allPassed': '{n} 关卡总数，{full} 拿到三星的关数',
  'ui.end.allStars': '接在上一句后面',
  'ui.end.starsLeft': '接在上一句后面',
  'ui.dlg.ok': '对话最后一句时的按钮，很短（如 OK）',
  'ui.dlg.skipArmed': '按一次 Esc 后，「跳过」按钮上显示 2 秒的字。Esc 不译',
  'ui.settings.lang': '设置里的一节：语言',
  'ui.settings.motto': 'Δ 的口头禅，也是设置里“文字速度”的预览句。要和剧情里这句台词的译文一致',
  'ui.settings.speed.slow': '四个并排的小按钮之一，很窄',
  'ui.settings.speed.normal': '四个并排的小按钮之一，很窄',
  'ui.settings.speed.fast': '四个并排的小按钮之一，很窄',
  'ui.settings.speed.instant': '四个并排的小按钮之一：整句立刻显示。很窄',
  'ui.scene.level': '{tier} 层级名，{num} 关卡编号，{title} 关卡名',
  'ui.scene.intro': '{name} 是层级名或关卡名；“开场”指进关前的那场戏',
  'ui.scene.after': '“过关”指过关后的那场戏',
  'ui.scene.outro': '“收尾”指打完一个层级后的那场戏',
  'ui.tut.inTab': '{tab} 是面板名（任务 / 电路 / 网表）',
  'ui.tut.backTo': '按钮：{tab} 是面板名。西文在动词和面板名之间加空格',
  'ui.tut.switchTo': '按钮：{tab} 是面板名。西文在动词和面板名之间加空格',
  'manual.keys.1': '[Tab] 这样的方括号是键帽，原样保留（键名不译）',
  'manual.keys.4': '「跳过」「再按一次 Esc 跳过」要和 ui.dlg.skip、ui.dlg.skipArmed 的译文一字不差',
  'manual.touch.7': '「任务 / 电路 / 网表」是三个标签名，和 ui.tab.* 的译文一致',
  'manual.hints': '「接通」是第一关的名字（level.mos-1.title）；「看第 1 条提示」见 ui.hint.next',
  'manual.spice.form': '网表一行的格式示意，词之间用空格对齐：名字、节点 1、节点 2、…、型号',
  'manual.parts.desc': '{desc} 是零件说明，{extra} 是括号里的补充',
  'netlist.title': '网表第一行注释：{tier} 层级名，{num} 关卡编号，{title} 关卡名',
  'logic.counted': '{cn} 是中文数词（两、三…），{n} 是同一个数的阿拉伯数字，{noun} 是下面的 logic.noun.*。别的语言请用 {n}，如 “{n} {noun}”',
  'logic.noun.outputs': '复数。代入 “{n} {noun}”，如 “2 outputs”',
  'logic.noun.inputs': '复数。代入 “{n} {noun}”',
  'logic.noun.sources': '复数。代入 “{n} {noun}”：泛指能驱动节点的东西（输出、输入开关、电源、地）',
  'net.err.multiDrive': '{what} 是 “两个输出” 这样的词组，{list} 列出它们',
  'net.err.joinDrive': '{name} 是那一行导线的名字，{what} 是 “两个输出” 这样的词组',
  'sim.conflict': '{what} 是 “两个输出” 这样的词组',
  'sim.short': '{one} 是接到 1 的一方（如 电源），{zero} 是接到 0 的一方（如 地）',
};

// A translated label should stay within about this many columns (a Chinese character counts 2, a letter 1).
// Only where the layout is tight; the checker warns, it never refuses.
const MAX = {
  'ui.boss': 8, 'ui.select.back': 12, 'ui.level.back': 12, 'ui.select.sideTag': 12, 'ui.select.sideTotal': 22,
  'ui.select.locked': 14, 'ui.select.summary': 22,
  'ui.tab.info': 12, 'ui.tab.main': 12, 'ui.tab.net': 12,
  'ui.truth.in': 10, 'ui.truth.want': 12, 'ui.truth.got': 10,
  'ui.palette.new': 12, 'ui.tool.delete': 10, 'ui.tool.clear': 10, 'ui.tool.fit': 10, 'ui.tool.hint': 12, 'ui.tool.run': 16, 'ui.tool.running': 16,
  'ui.run.progress': 18, 'ui.run.rowFailed': 26, 'ui.run.allPassed': 20,
  'ui.result.metric': 12, 'ui.result.yours': 10, 'ui.result.par': 10, 'ui.result.better': 18, 'ui.result.noStar': 14,
  'ui.result.next': 16, 'ui.result.finish': 16, 'ui.result.retry': 20, 'ui.result.moreShort': 8,
  'ui.dlg.next': 12, 'ui.dlg.ok': 8, 'ui.dlg.skip': 10, 'ui.dlg.log': 10, 'ui.dlg.skipArmed': 30,
  'ui.settings.speed.slow': 9, 'ui.settings.speed.normal': 9, 'ui.settings.speed.fast': 9, 'ui.settings.speed.instant': 9,
  'ui.switch.on': 6, 'ui.switch.off': 6,
  'ui.tut.next': 14, 'ui.tut.gotIt': 14, 'ui.tut.skipStep': 22, 'ui.tut.close': 22, 'ui.net.syntax': 10, 'ui.net.switch': 22, 'ui.net.gate': 22,
  'ui.storyLog.replay': 12, 'ui.fail.netDrop': 30, 'manual.tab.play': 16, 'manual.tab.parts': 12, 'ui.net.title': 18,
};

function whereOf(key) {
  for (let i = 0; i < WHERE.length; i++) if (key.indexOf(WHERE[i][0]) === 0) return WHERE[i][1];
  return '';
}

// e: an entry of SPICE.I18N.entries(game); game: the assembled SPICE → { where, who?, max?, note? }
function describe(e, game) {
  const out = {};
  const levels = {};
  (game.LEVELS || []).forEach(function (l) { levels[l.id] = l; });
  const tierName = function (id) { const t = (game.TIERS || []).find(function (x) { return x.id === id; }); return t ? t.name : id; };
  const lvName = function (id) { const l = levels[id]; return l ? (l.side != null ? '支线关 ' : '关卡 ') + id + '「' + l.title + '」' : id; };
  if (e.kind === 'ui') {
    out.where = whereOf(e.key);
    if (/Aria$|\.aria$/.test(e.key)) out.where += '（读屏软件读的标签，屏幕上不显示：写清楚就行，不用省字）';
    else if (/Title$/.test(e.key) && e.key !== 'ui.truth.rowTitle') out.where += '（鼠标停在按钮上时的悬停文字）';
    if (NOTES[e.key]) out.note = NOTES[e.key];
    if (MAX[e.key]) out.max = MAX[e.key];
  } else if (e.kind === 'game') {
    out.where = '游戏副标题'; out.max = 26;
  } else if (e.kind === 'char') {
    out.where = /\.name$/.test(e.key) ? '角色的名字（对话框、剧情回顾、任务面板）' : '角色的头衔（对话框里名字后面的小字）';
    out.who = SPEAKER[e.who] || e.who;
    if (/\.name$/.test(e.key)) out.note = e.who === 'xiaofu' ? '小伏：名字来自电压单位“伏特”（Volt），“小”是昵称。可音译（Xiao Fu）或取一个带 Volt 意思的小名，全篇统一' : '拉丁字母的名字原样保留（Rewop、Latot la Noitcif 是倒着拼的 Power、Fiction al Total，是故意的）；Δ 保留';
    out.max = /\.name$/.test(e.key) ? 20 : 30;
  } else if (e.kind === 'tier') {
    out.where = '层级「' + tierName(e.tier) + '」的' + ({ name: '名字（选择关卡画面、关卡顶部）', era: '年代（名字下面的小字）', blurb: '简介（选择关卡画面）' })[e.field];
    if (e.field === 'name') out.max = 22;
    if (e.field === 'era') out.max = 26;
  } else if (e.kind === 'part') {
    out.where = '零件 ' + e.type + ' 的' + (e.field === 'name' ? '名字（悬停说明卡、过关卡片、游戏说明）' : '说明（悬停说明卡、游戏说明；一两句）');
    if (e.field === 'name') { out.max = 28; out.note = '代号 ' + e.type + ' 另外显示，名字里不用重复'; }
  } else if (e.kind === 'level') {
    const what = {
      title: '的名字（关卡列表的按钮上，越短越好）', client: '的委托人（任务面板）', brief: '的委托说明（任务面板，故事口吻）',
      goal: '的目标（任务面板和画布上方的一行：要准确，逻辑不能变）', fact: '的历史档案（过关卡片上的史实小注）',
      tutorial: '的教程气泡 第 ' + e.index + '/' + e.of + ' 步（气泡很小：要短）', hints: '的提示 第 ' + e.index + '/' + e.of + ' 条（从浅到深；不能比原文多说，尤其不能说出答案）',
    }[e.field];
    out.where = lvName(e.level) + what;
    if (e.field === 'title') out.max = e.side ? 22 : 24;
    if (e.field === 'client') out.max = 30;
  } else if (e.kind === 'story') {
    const m = /^tier\.(\w+)\.(intro|outro)$/.exec(e.scene);
    let sc;
    if (e.scene === 'prologue') sc = '序章';
    else if (e.scene === 'epilogue') sc = '尾声';
    else if (m) sc = '层级「' + tierName(m[1]) + '」' + (m[2] === 'intro' ? '开场' : '收尾');
    else { const k = e.scene.lastIndexOf('.'); sc = lvName(e.scene.slice(0, k)) + (e.scene.slice(k + 1) === 'before' ? '进关前的对话' : '过关后的对话'); }
    out.where = sc + ' 第 ' + e.index + '/' + e.of + ' 句';
    out.who = SPEAKER[e.who] || e.who;
  }
  return out;
}

module.exports = { GLOSSARY, SPEAKER, WHERE, NOTES, MAX, describe, whereOf };
