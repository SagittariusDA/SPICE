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
  { zh: '主线', note: '41 关主线关卡（main levels）' },
  { zh: '支线', note: '挂在主线关下面的练习小关（side level / practice level）。“支线练习”“支线练习关”用同一个词根' },
  { zh: '层级', note: '游戏的七大章依次为晶体管、门电路、半加器、运算器、时序与存储器、CANCER、SPICE（tier / layer）。CANCER 和 SPICE 不译' },
  { zh: '关卡', note: 'level' },
  { zh: '星级', note: '每关最多三颗星（star rating）' },
  { zh: '标准', note: '过关卡片上参考答案的数值（par / standard）' },
  { zh: '成本', note: '门电路关的指标：所有零件的 NAND 当量之和（cost）' },
  { zh: 'NAND 当量', note: '一个零件相当于几个与非门（NAND equivalents）。NAND 不译' },
  { zh: '延迟', note: '信号经过几级门（delay），单位“级”（gate levels / stages）' },
  { zh: '漏电', note: '晶体管关的指标：电阻一头接 1、一头接 0 时白白流掉的电流（leakage / static current）' },
  { zh: '悬空', note: '没有任何东西驱动的节点，值是 Z；电压关里是没有电流能走到、电压定不下来的线（floating）' },
  { zh: '冲突', note: '两路信号打架，值是 X（conflict）' },
  { zh: '短路', note: '电源和地被直接接通；电压关里还有两个电源直接相连、电流超过 10 A（short circuit）' },
  { zh: '电源', note: 'VDD，逻辑 1；电压关里也指电池 BAT、电网 GRID（power supply）' },
  { zh: '地', note: 'GND，逻辑 0；电压关里是 0 V（ground）' },
  { zh: '栅极', note: '晶体管的 G（gate 端，注意别和“门电路”的 gate 混淆，可写成 gate (G) / gate terminal）' },
  { zh: '漏极', note: '晶体管的 D（drain）' },
  { zh: '源极', note: '晶体管的 S（source）' },
  { zh: '晶体管', note: 'transistor。零件 NMOS、PMOS 都是；“三极管”（NPN）是另一种，要用另一个词' },
  { zh: '门电路', note: '逻辑门（logic gate）；第二层级的名字' },
  { zh: '与非门', note: 'NAND gate。其余门同理：非门 NOT、与门 AND、或门 OR、或非门 NOR、异或门 XOR、同或门 XNOR' },
  { zh: '半加器', note: 'half adder（HA）；全加器 full adder（FA）' },
  { zh: '运算器', note: 'arithmetic logic unit（ALU）；第四层级的名字' },
  { zh: '时序与存储器', note: '第五层级的名字：会记事的电路（sequential logic and memory）' },
  { zh: '步骤表', note: '第五层级的关卡用它代替真值表：一行是一步，从上往下按顺序走（step table）' },
  { zh: '时钟', note: '画布上的一个按钮 CLK：按住是 1，松开是 0（clock）' },
  { zh: '上升沿', note: '时钟从 0 变 1 的那一下（rising edge）' },
  { zh: '重新上电', note: '按钮名：断电再开，存着的值全部变回未知（power on again）。引用时一字不差' },
  { zh: '锁存器', note: 'latch：置位复位锁存器 SR、D 锁存器 DLATCH' },
  { zh: '触发器', note: 'flip-flop：D 触发器 DFF' },
  { zh: '寄存器', note: 'register：四位寄存器 REG4' },
  { zh: '电压关', note: '第六层级的关卡：线上是真实的电压，不是 0 和 1（a level in volts）。“关”是游戏的关卡，别译成“电平”（voltage level）' },
  { zh: '打印纸', note: '电压关用它代替真值表：行式打印机的连续纸，一行是电源的一个电压，或负载的一个电流（printout / printer paper）' },
  { zh: '带子', note: '打印纸上的目标范围，也叫“绿带”（band / green band）。不是磁带，也不是绳子' },
  { zh: '铅笔线', note: '打印纸上的一条线：现在的电路算出来的结果，跟着改动走（pencil line）' },
  { zh: '扫描条', note: '画布下面的滑条：拖动它，电源的电压（或负载的电流）从小走到大（scan bar）' },
  { zh: '档位', note: '零件可选的一个个数值（step）。也单说“档”：“小一档”“换一档”“共 13 档”，用同一个词' },
  { zh: '负载', note: '接在 OUT 上、要吃电流的东西：灯、收音机（load）。“负载电流”是它吃的电流' },
  { zh: '平均功率', note: '电压关的指标：打印纸上每一行的功率取平均（average power）' },
  { zh: '电阻', note: '零件 R（resistor）。说大小的时候（“电阻越大”“阻值”）是它的数值（resistance），很多语言要用两个词' },
  { zh: '电容', note: '零件 C（capacitor）；“容量”是它的数值（capacitance）' },
  { zh: '二极管', note: '零件 D（diode）；正极 A（anode），负极 K（cathode）' },
  { zh: '稳压管', note: '零件 DZ：反着用的二极管（Zener diode）' },
  { zh: '三极管', note: '零件 NPN：双极型晶体管（bipolar transistor）。不要和“晶体管”译成同一个词' },
  { zh: '基极', note: '三极管的 B（base）' },
  { zh: '集电极', note: '三极管的 C（collector）' },
  { zh: '发射极', note: '三极管的 E（emitter）' },
  { zh: '沟道', note: '晶体管的 D 和 S 之间的通道（channel）；零件的“宽”是沟道的宽度（width）' },
  { zh: '反相器', note: '输入高、输出就低的电路，也是零件 INV（inverter）' },
  { zh: '翻转点', note: '输出从高翻到低的那个输入电压，也是一关的名字（switching point）' },
  { zh: '总线', note: '第八层级：四根一组的粗线（bus）；“总线上是 13”指它现在的数' },
  { zh: '操作码', note: '一行机器码的前四位，说做什么（operation code / opcode）' },
  { zh: '译码器', note: '把操作码变成控制线的电路，零件 DEC（instruction decoder）；“二四译码器”DEC24 是 2-to-4 decoder' },
  { zh: '程序计数器', note: '记着现在念到第几行的零件 PC（program counter）' },
  { zh: '寄存器堆', note: '四个寄存器 R0–R3 做在一起，零件 RF（register file）' },
  { zh: '三态门', note: '零件 BUF4：可以松手、不往总线上说话（three-state buffer）' },
  { zh: '指令', note: '程序的一行，也是一张卡片（instruction）。MOV、ADD 这些名字不翻译' },
  { zh: '拍', note: '时钟的一整下，机器做一条指令（one beat = one clock cycle）' },
  { zh: '历史档案', note: '过关卡片上的史实小注（history file / archive）' },
  { zh: '全知电网', note: '反派掌管的监控一切的电网（the all-seeing Grid）。专有名词，全篇统一' },
];

// The cast, for the "who" note of a story line.
const SPEAKER = { delta: 'Δ', xiaofu: '小伏', rewop: 'Rewop', latot: 'Latot', narrator: '旁白' };

// Where the strings of the table show, by key prefix (the first match wins).
const WHERE = [
  // v1.8, tier 微处理器: boards with bus wires (cpu-1 … cpu-4) and programs (cpu-5 … cpu-7)
  ['cpu.', '编程关：面板的名字（手机上是标签）'],
  ['asm.err.', '编程关：手写的汇编有错时，汇编面板里的红字（前面会自动加上“第 N 行：”）'],
  ['asm.', '编程关：指令卡的小名（一两个字）和它的说明'],
  ['ui.prog.', '编程关：程序列表、指令卡和改卡片的一条'],
  ['ui.codes.', '微处理器层级：操作码表的表头'],
  ['ui.rom.', '微处理器层级：程序存储器，和拨第 3 行的十二个开关'],
  ['ui.beat.', '微处理器层级：让机器一拍一拍走的按钮，和说这一拍做了什么的一句话（一行，要短）'],
  ['ui.trace.', '微处理器层级：逐拍记录的表头'],
  ['ui.tape.', '微处理器层级：收进来和报出去的数，按纸带列'],
  ['ui.step.', '微处理器层级：画布下面的状态行，说总线上现在是几'],
  ['editor.bus.', '画布：粗线（总线）接错、两个零件同时说话时的一句话'],
  ['net.bus', '网表：说明四根一组的节点怎么写'],
  ['run.cpu.', '微处理器层级：测试没通过时红色说明卡的正文（一句话）'],
  ['manual.bus', '游戏说明 · 总线'],
  ['manual.asm', '游戏说明 · 指令和程序'],
  ['ui.hud.', '右上角三个图标按钮的悬停文字（说明、设置、声音）'],
  ['ui.title.', '标题画面'],
  ['ui.select.', '选择关卡画面'],
  ['ui.boss', '选择关卡画面：每个层级最后一关编号旁的小标记'],
  ['ui.level.', '关卡画面：顶部'],
  ['ui.tab.', '关卡画面：三个面板的名字（手机上是三个标签）'],
  ['ui.info.', '关卡画面：任务面板'],
  ['ui.truth.', '关卡画面：真值表'],
  ['ui.goal.', '关卡画面：任务面板里的星级目标（一行一条，要短）'],
  ['ui.paper.', '电压关的打印纸（代替真值表的那张图）'],
  ['ui.scan.', '电压关：画布下面的扫描条'],
  ['ui.value.', '电压关：画布下面的数值条'],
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
  ['ui.listing.', 'SPICE 层级最后一关通过后，像老式打印机一样印出来的一页（里面的英文行不翻译）'],
  ['ui.dlg.', '对话框'],
  ['ui.settings.', '设置面板'],
  ['ui.storyLog.', '剧情回顾面板'],
  ['ui.scene.', '剧情回顾面板：每一场戏的标题'],
  ['ui.tut.', '教程气泡'],
  ['ui.stars.', '星级（读屏标签）'],
  ['ui.switch.', '设置面板里的开关'],
  ['ui.next.', '通关小结和关卡选择中的下一层预告'],
  ['ui.', '界面通用'],
  ['stage.', '后续层级的关卡目标与星级判定'],
  ['manual.spice.c.', '游戏说明 · SPICE 网表：示例代码右边的注释（短）'],
  ['manual.spice.', '游戏说明 · SPICE 网表'],
  ['manual.parts.', '游戏说明 · 零件'],
  ['manual.', '游戏说明 · 怎么玩'],
  ['netlist.', '游戏自动写在网表里的注释（跟在 * 或 ; 后面，一行，要短）'],
  ['net.err.', '玩家手写的网表有错时，网表面板里的红字'],
  ['net.warn.', '玩家手写的网表有小问题时，网表面板里的提醒'],
  ['net.usage.', '网表报错里附带的写法示例'],
  ['net.letter', '网表报错里列出的开头字母（代入 net.err.letterAnalog 的 {list}）'],
  ['sim.', '画布下面的状态行：电路出问题时的一句话'],
  ['run.', '测试没通过时红色说明卡的正文'],
  ['logic.card.', '电压关的零件说明卡和数值条上的数字（一行，要短）'],
  ['logic.', '上面这些消息里拼进去的词（会代入 {what}、{list}、{noun}）'],
  ['list.', '把几个词连成一串时用的符号'],
];

// Notes for single keys: what the placeholders stand for, what a string is joined to, a button's role.
const NOTES = {
  'list.sep': '并列的词之间的分隔符，如 “A、B、C”。西文一般写成 “, ”（逗号加空格）',
  'list.comma': '并列的短句之间的分隔符，如 “A=0，B=1”。西文一般写成 “, ”',
  'list.semi': '并列的句子之间的分隔符。西文一般写成 “; ”',
  'ui.boss': '很小的角标，意思是“这一层级的最后一关”。越短越好（如 BOSS / FINAL）',
  'ui.title.tagline2': '<b>…</b> 里的半句会加粗，标记要保留',
  'ui.title.foot': '{ver} 是版本号（如 v1.6），{first} 和 {last} 是第一个和最后一个层级的名字，{main} 是主线关数',
  'ui.title.footSide': '{ver} 是版本号，{first} 和 {last} 是第一个和最后一个层级的名字，{main} 是主线关数，{side} 是支线关数',
  'ui.select.back': '返回标题画面的按钮，很窄',
  'ui.select.sideTotal': '标题栏里的支线星数，很窄；★ 保留',
  'ui.select.sideTag': '支线小关按钮上的标签，如 “支线 1”，很窄',
  'ui.select.introSide': '接在上一条后面。「支线」要和 ui.select.sideTag 里的说法一致',
  'ui.select.ending': '通关后关卡列表底部的话。“微处理器”是下一层级的名字，照普通词语译',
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
  'ui.tool.repower': '时序关的工具栏按钮：电路断电再上电，存着的值全部变成未知。窄',
  'ui.tool.repowerTitle': '「重新上电」按钮的悬停说明。? 是画布上“未知”的记号，保留',
  'ui.clock.tip': '时序关里时钟按钮（CLK）的悬停说明：按住时输入是 1，松开是 0',
  'ui.net.line': '{n} 是行号，{msg} 是整条报错',
  'ui.net.synced': '开头的 ✓ 保留',
  'ui.net.copyAll': '网表面板里的按钮：把整份网表（开头、正文、结尾）复制到剪贴板',
  'ui.net.copied': '点了复制以后，网表面板底部的一句话。“.cir” 是文件扩展名，不翻译',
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
  'ui.end.kicker': '{ver} 是版本号。前面已固定显示 SPICE，不再加游戏名',
  'ui.settings.resolutionDesc': '{w} 和 {h} 是适配窗口后的渲染像素宽度和高度',
  'ui.end.next': 'SPICE 是下一层级的名字，不翻译（和 ui.select.ending 一样）',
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
  'manual.steps.1': '{tier} 是层级名（tier.seq.name）。“会记事”指电路能存住一位或一个数；步骤表见 ui.steps.title',
  'manual.steps.2': '「?」和「–」是步骤表里的两个记号，原样保留；说法和 ui.steps.legend.x、ui.steps.legend.none 一致',
  'manual.steps.3': '“上升沿”和 ui.steps.legend.rise 的译文一致；↑ 原样保留',
  'manual.steps.5': '「重新上电」和 ui.tool.repower 的译文一字不差',
  'manual.touch.7': '「任务 / 电路 / 网表」是三个标签名，和 ui.tab.* 的译文一致',
  'manual.hints': '「接通」是第一关的名字（level.mos-1.title）；「看第 1 条提示」见 ui.hint.next',
  'manual.spice.form': '网表一行的格式示意，词之间用空格对齐：名字、节点 1、节点 2、…、型号',
  'manual.parts.desc': '{desc} 是零件说明，{extra} 是括号里的补充',
  'netlist.title': '网表第一行注释，前面已固定显示 SPICE。{tier} 层级名，{num} 关卡编号，{title} 关卡名',
  'logic.counted': '{cn} 是中文数词（两、三…），{n} 是同一个数的阿拉伯数字，{noun} 是下面的 logic.noun.*。别的语言请用 {n}，如 “{n} {noun}”',
  'logic.noun.outputs': '复数。代入 “{n} {noun}”，如 “2 outputs”',
  'logic.noun.inputs': '复数。代入 “{n} {noun}”',
  'logic.noun.sources': '复数。代入 “{n} {noun}”：泛指能驱动节点的东西（输出、输入开关、电源、地）',
  'net.err.multiDrive': '{what} 是 “两个输出” 这样的词组，{list} 列出它们',
  'net.err.joinDrive': '{name} 是那一行导线的名字，{what} 是 “两个输出” 这样的词组',
  'sim.conflict': '{what} 是 “两个输出” 这样的词组',
  'netlist.chipClocked': '时序零件的引脚顺序：{type} 零件代号，{ins} 输入引脚，{outs} 输出引脚，{clock} 是它的时钟引脚（如 CLK）',
  'netlist.clock': '{name} 是时钟输入的名字（如 CLK）；画布上它是一个按住为 1、松开为 0 的按钮',
  'ui.steps.title': '时序关的测试表的名字：每一行是一步，按顺序往下走（代替「真值表」）',
  'ui.steps.count': '{n} 是步骤表一共有几步',
  'ui.steps.col': '步骤表第一列的表头：这一列是第几步（0、1、2…）。尽量一个字',
  'ui.steps.legend.x': '步骤表图例，前面是记号 ?：这个值未知',
  'ui.steps.legend.none': '步骤表图例，前面是记号 –：这一步不检查这个输出',
  'ui.steps.legend.rise': '步骤表图例，前面是记号 ↑：时钟在这一步从 0 变 1',
  'ui.steps.tip': '步骤表下面的提示：点表里的一行，画布从上电开始重放到这一步',
  'ui.run.stepFailed': '{k} 是没通过的那一步的编号（上电那一步是 0）',
  'ui.run.stepFailedWith': '{inputs} 是这一步各个开关的值，如 D=5，LD=1，CLK=↑',
  'run.step': '时序关（按步骤测试）：{k} 是第几步（上电那一步是 0），{list} 是一条或几条 run.stepPin，用 list.semi 连起来',
  'run.stepPin': '{pin} 输出的名字，{exp} 应有的值（0、1 或一个数），{act} 实际的值（0、1、一个数或下面的 run.step.x）',
  'run.stepOpen': '同 run.stepPin，用在灯没有接到任何信号（悬空）的时候',
  'run.why': '接在 run.step 那句话后面（那句话末尾没有句号，所以这里以句号开头）：{why} 是一整句原因，自带句号',
  'run.why.osc': '没通过的原因：开关一变，绕圈的信号一直变个不停，存的值丢了。{when} 是下面三条之一',
  'run.why.on': '代入 run.why.osc 的 {when}：上电那一步',
  'run.why.one': '代入 run.why.osc 的 {when}：{name} 是开关的名字，{v} 是它的新值（0 或 1）',
  'run.why.many': '代入 run.why.osc 的 {when}：{list} 是同时变化的几个开关的名字',
  'run.step.x': '代入 run.stepPin 的 {act}：灯显示 ?（值未知）。? 保留',
  'run.step.z': '画布下面那一行里灯的值：没有接到任何信号（如 Q=悬空）。很短',
  'run.step.none': '代入 run.stepPin 的 {act}：找不到这个输出',
  'sim.warn.seqOsc': '{list} 是一直在变的节点名（如 N3、Q）',
  'sim.warn.seqNarrow': '{id} 是零件编号（如 X1）',
  'sim.warn.seqUnstable': '{id} 是零件编号（如 X1）',
  'sim.warn.seqUncertain': '{id} 是零件编号（如 X1）。? 是画布上“未知”的记号，保留',
  'sim.short': '{one} 是接到 1 的一方（如 电源），{zero} 是接到 0 的一方（如 地）',
  'ui.goal.power': '{p} 是功率，如 1 mW',
  'ui.goal.now': '写在星级目标后面，跟着电路变：{v} 是现在的零件数或平均功率（如 913 µW）',
  'ui.paper.title': '电压关里代替真值表的那张图：一张行式打印机的连续纸，越往下，电压（或时间）越大',
  'ui.paper.rows': '{n} 是打印纸一共有几行',
  'ui.paper.legend': '打印纸下面的图例。* 是打印机印出来的记号，保留',
  'ui.paper.aria': '打印纸的读屏标签：{n} 总行数，{k} 在带子里的行数',
  'ui.paper.cut': '写在打印纸的空白处：电路翻得太快，后面的行没有印',
  'ui.scan.aria': '读屏标签：{name} 是被扫描的电源的名字（如 BAT）或“时间”',
  'ui.scan.at': '{name} 是电源的名字（如 BAT），{v} 是电压或电流（如 4.5 V）',
  'ui.scan.play': '▶ 按钮的读屏标签和悬停文字',
  'ui.scan.pause': '⏸ 按钮的读屏标签和悬停文字',
  'ui.scan.power': '{p} 是整块板子现在的功率，如 675 µW',
  'ui.value.empty': '没有选中零件时，数值条上的一句话',
  'ui.value.down': '− 按钮的读屏标签和悬停文字：换成小一级的数值',
  'ui.value.up': '＋ 按钮的读屏标签和悬停文字：换成大一级的数值',
  'ui.value.aria': '滑块的读屏标签：{id} 是零件编号（如 R1）',
  'ui.value.at': '滑块的读屏文字：{v} 是现在的数值（如 4.7 kΩ），{k} 第几级，{n} 总级数',
  'editor.floating': '画布上写在一段没有接好的导线旁边：上面没有确定的电压',
  'ui.net.analog': '网表面板标题旁的小字，和 ui.net.switch、ui.net.gate 并列',
  'ui.run.outOfBand': '红色说明卡的标题：{n} 是没落在绿带里的行数',
  'ui.run.measureFailed': '红色说明卡的标题：每一行都对，但量出来的周期或电压不对',
  'logic.card.steps': '零件栏里的说明卡：{from} 最小的数值，{to} 最大的数值，{n} 一共几级',
  'logic.card.liveFrom': '{from} 和 {to} 是引脚名（如 C、E 或 D、S），{v} 是两脚之间的电压',
  'logic.card.liveINV': '{a} 是输入的电压，{y} 是输出的电压',
  'net.err.letterAnalog': '{list} 是几条 net.letter 连起来的一串，如 “R（电阻）、D（二极管）”，后面直接跟“或 V（…）”',
  'net.letter': '{letter} 是字母（如 R），{name} 是下面的 net.letter.*',
  'net.warn.step': '{value} 是玩家写的数值，{used} 是换成的数值',
  'net.warn.bulk': '{node} 是 0 或 vdd',
  'sim.analog.shortTwo': '{a} 和 {b} 是两个电源的名字（如 GRID 和 BAT）',
  'sim.analog.burn': '{id} 是零件编号（如 D1）',
  'run.analog.dcRow': '一行没进带子：{x} 是被扫描的电源（如 BAT），{at} 是它的电压，{out} 是输出的名字，{band} 是下面的 run.analog.in / over / under，{v} 是数字',
  'run.analog.timeRow': '同上，但按时间：{at} 是时刻（如 60 µs）',
  'run.analog.in': '代入上面的 {band}：{lo} 和 {hi} 是带子的两边，{unit} 是单位（如 V）',
  'run.analog.over': '代入上面的 {band}',
  'run.analog.under': '代入上面的 {band}',
  'run.analog.measured': '{name} 是下面的 run.analog.period / high / low，{band} 是上面的 run.analog.in / over / under',
  'run.analog.high': '代入 run.analog.measured 的 {name}',
  'run.analog.low': '代入 run.analog.measured 的 {name}',
  'run.analog.period': '代入 run.analog.measured 的 {name}',
  'run.analog.slow': '{span} 是打印纸的总时间（如 50 µs）',
  'manual.analog.3': '“光点”是导线上流动的小点',
  'manual.analog.4': '* 和 X 是打印机印出来的记号，保留；「运行测试」和 ui.tool.run 的译文一字不差',
  'tier.can.blurb': 'CANCER 是缩写，“非线性电路计算机分析，不含辐射”就是它的全称：Computer Analysis of Nonlinear Circuits, Excluding Radiation。请照这个全称译',
  'manual.spice.c.bjt': 'C B E 是三个引脚的名字，保留',
};

// A translated label should stay within about this many columns (a Chinese character counts 2, a letter 1).
// Only where the layout is tight; the checker warns, it never refuses.
const MAX = {
  'ui.boss': 8, 'ui.select.back': 12, 'ui.level.back': 12, 'ui.select.sideTag': 12, 'ui.select.sideTotal': 22,
  'ui.select.locked': 14, 'ui.select.summary': 22,
  'ui.tab.info': 12, 'ui.tab.main': 12, 'ui.tab.net': 12,
  'ui.truth.in': 10, 'ui.truth.want': 12, 'ui.truth.got': 10,
  'ui.palette.new': 12, 'ui.tool.delete': 10, 'ui.tool.clear': 10, 'ui.tool.fit': 10, 'ui.tool.hint': 12, 'ui.tool.run': 16, 'ui.tool.running': 16,
  'ui.run.progress': 18, 'ui.run.rowFailed': 26, 'ui.run.allPassed': 20, 'ui.run.outOfBand': 26, 'ui.run.measureFailed': 26,
  'ui.result.metric': 12, 'ui.result.yours': 10, 'ui.result.par': 10, 'ui.result.better': 18, 'ui.result.noStar': 14,
  'ui.result.next': 16, 'ui.result.finish': 16, 'ui.result.retry': 20, 'ui.result.moreShort': 8, 'ui.result.power': 18,
  'ui.dlg.next': 12, 'ui.dlg.ok': 8, 'ui.dlg.skip': 10, 'ui.dlg.log': 10, 'ui.dlg.skipArmed': 30,
  'ui.settings.speed.slow': 9, 'ui.settings.speed.normal': 9, 'ui.settings.speed.fast': 9, 'ui.settings.speed.instant': 9,
  'ui.switch.on': 6, 'ui.switch.off': 6,
  'ui.tut.next': 14, 'ui.tut.gotIt': 14, 'ui.tut.skipStep': 22, 'ui.tut.close': 22, 'ui.net.syntax': 10, 'ui.net.switch': 22, 'ui.net.gate': 22, 'ui.net.analog': 22,
  'ui.paper.title': 16, 'ui.paper.rows': 12, 'ui.goal.now': 14, 'ui.scan.power': 18, 'ui.value.empty': 44,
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
  } else if (e.kind === 'char') {
    out.where = /\.name$/.test(e.key) ? '角色的名字（对话框、剧情回顾、任务面板）' : '角色的头衔（对话框里名字后面的小字）';
    out.who = SPEAKER[e.who] || e.who;
    if (/\.name$/.test(e.key)) out.note = e.who === 'xiaofu' ? '小伏：名字来自电压单位“伏特”（Volt），“小”是昵称。可音译（Xiao Fu）或取一个带 Volt 意思的小名，全篇统一' : '拉丁字母的名字原样保留（Rewop、Latot la Noitcif 是倒着拼的 Power、Fiction al Total，是故意的）；Δ 保留';
    out.max = /\.name$/.test(e.key) ? 20 : 30;
  } else if (e.kind === 'tier') {
    out.where = '层级「' + tierName(e.tier) + '」的' + ({ name: '名字（选择关卡画面、关卡顶部）', era: '年代（名字下面的小字）', blurb: '简介（选择关卡画面）' })[e.field];
    if (e.field === 'name') out.max = 22;
    if (e.field === 'era') out.max = 26;
    if (NOTES[e.key]) out.note = NOTES[e.key];
  } else if (e.kind === 'part') {
    out.where = '零件 ' + e.type + ' 的' + (e.field === 'name' ? '名字（悬停说明卡、过关卡片、游戏说明）' : e.field === 'tipAnalog' ? '说明，电压关用的那一份（悬停说明卡；一两句）' : '说明（悬停说明卡、游戏说明；一两句）');
    if (e.field === 'name') { out.max = 28; out.note = '代号 ' + e.type + ' 另外显示，名字里不用重复'; }
  } else if (e.kind === 'level') {
    const what = {
      title: '的名字（关卡列表的按钮上，越短越好）', client: '的委托人（任务面板）', brief: '的委托说明（任务面板，故事口吻）',
      goal: '的目标（任务面板和画布上方的一行：要准确，逻辑不能变）',
      loadName: '里接在 OUT 上的东西（画布上写在输出旁边，一个词）', sweepLabel: '里打印纸逐行变化的量（代入 ui.scan.at 和 run.analog.dcRow 的 {name}、{x}，一个词）', fact: '的历史档案（过关卡片上的史实小注）',
      tutorial: '的教程气泡 第 ' + e.index + '/' + e.of + ' 步（气泡很小：要短）', hints: '的提示 第 ' + e.index + '/' + e.of + ' 条（从浅到深；不能比原文多说，尤其不能说出答案）',
    }[e.field];
    out.where = lvName(e.level) + what;
    if (e.field === 'title') out.max = e.side ? 22 : 24;
    if (e.field === 'client') out.max = 30;
    if (e.field === 'loadName') out.max = 14;
    if (e.field === 'sweepLabel') out.max = 16;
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
