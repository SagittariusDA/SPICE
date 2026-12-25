/* Design v1.6/v1.7: every new interface string of docs/DESIGN-v16-analog.md, by its key for src/i18n/zh-CN.js, final
 * Chinese. analog.js and paper.js speak through this table and, where the game has the words already, through SPICE.I18N;
 * check.js fails when a key they use is missing, when a new key is in the game already, or when a text reads badly.
 * Part names and descriptions: PARTS in analog.js. The keys marked v1.7 are not needed before tier 7. */
'use strict';
module.exports = {
  // ---------------------------------------------------------------- a board that cannot be computed (status line, red card)
  'sim.analog.shortGnd': '{a} 直接接到了 GND：短路',
  'sim.analog.shortTwo': '{a} 和 {b} 直接接在一起：两个电源顶着，短路',
  'sim.analog.burn': '{id} 里的电流超过 10 A，等于短路：这条路上没有电阻挡着',
  'sim.analog.noConv': '算不出稳定的电压：这个电路自己跟自己打架，检查绕回来的线',
  'sim.analog.tooFast': '电路翻得太快，打印纸画不下：检查没有电容拖住的圈',            // v1.7

  // ---------------------------------------------------------------- the row the red card names
  'run.analog.dcRow': '{x} = {at} 时 {out} {band}，实际 {v} V',
  'run.analog.timeRow': '通电后 {at} 时 {out} {band}，实际 {v} V',                      // v1.7
  'run.analog.in': '应在 {lo}–{hi} {unit}',
  'run.analog.over': '应高于 {lo} {unit}',
  'run.analog.under': '应低于 {hi} {unit}',
  'run.analog.floating': '{out} 悬空：没有一条能走电流的路通到它',
  'run.analog.measured': '{out} 的{name}{band}，实际 {v}',                              // v1.7, and the five below
  'run.analog.period': '周期',
  'run.analog.high': '高电平',
  'run.analog.low': '低电平',
  'run.analog.still': '{out} 停在 {v} V 不动：没有一直翻下去',
  'run.analog.slow': '{out} 在 {span} 里没翻满两个来回：太慢了，或者正在停下来',

  // ---------------------------------------------------------------- the part card: its numbers, then its live ones
  'logic.card.R': '阻值 {v}',
  'logic.card.C': '容量 {v}',
  'logic.card.D': '导通约 0.7 V',
  'logic.card.DZ': '导通约 0.7 V，反着 5.1 V',
  'logic.card.NPN': '放大 {n} 倍，B 到 E 约 0.7 V',
  'logic.card.NMOS': '宽 {v}，长 10 µm，开启 0.7 V',
  'logic.card.PMOS': '宽 {v}，长 10 µm，开启 −0.7 V',
  'logic.card.INV': '翻转 2.5 V，输入 4 pF，输出 16 pF',
  'logic.card.steps': '{from} 到 {to}，共 {n} 档',
  'logic.card.live': '两端 {v}，电流 {i}，功率 {p}',
  'logic.card.liveBack': '反着 {v}，电流 {i}，功率 {p}',                                  // D, DZ
  'logic.card.liveBurn': '两端 {v}，电流超过 10 A：短路',
  'logic.card.liveFrom': '{from} 到 {to} {v}，电流 {i}，功率 {p}',                         // NPN, NMOS, PMOS
  'logic.card.liveC': '两端 {v}，电流 {i}',                                             // v1.7, and the next
  'logic.card.liveINV': '输入 {a}，输出 {y}，功率 {p}',

  // ---------------------------------------------------------------- reading a typed netlist (the other messages exist)
  'net.letter': '{letter}（{name}）',
  'net.letter.R': '电阻',
  'net.letter.C': '电容',
  'net.letter.D': '二极管',
  'net.letter.Q': '三极管',
  'net.letter.M': '晶体管',
  'net.letter.X': '反相器',
  'net.err.letterAnalog': '看不懂 “{name}”：本关的正文只能写 {list}或 V（0 伏导线）开头的行',
  'net.err.capNodes': '{name} 的节点数不对：电容要写两个节点，可再加容量，例如 {name} OUT 0 10n',
  'net.err.capValue': '电容 {name} 的容量 “{word}” 看不懂：请写成 10n、4.7n、330p 或 1u 这样的形式',
  'net.err.capPositive': '电容 {name} 的容量必须大于 0',
  'net.err.diodeNodes': '{name} 的节点数不对：二极管要写正极 A、负极 K 两个节点，最后写型号，例如 {name} IN OUT D',
  'net.err.diodeModel': '{name} 的最后一项应该是型号 D 或 DZ（稳压管），这里写的是 “{word}”',
  'net.err.bjtNodes': '{name} 的节点数不对：三极管要写集电极 C、基极 B、发射极 E 三个节点，最后写型号，例如 {name} BAT N1 OUT NPN',
  'net.err.bjtModel': '{name} 的最后一项应该是型号 NPN，这里写的是 “{word}”',
  'net.err.width': '{name} 的宽度 “{word}” 看不懂：请写成 W=25u 这样的形式',
  'net.warn.step': '{name}：没有 {value} 这一档，改用最近的 {used}',
  'net.warn.length': '{name}：沟道长度固定为 10 µm',
  'net.warn.bulk': '{name}：衬底固定接 {node}，已经替你改好',
  'net.warn.paramsAnalog': '已忽略参数 {params}：这里只用得到宽度 W',

  // ---------------------------------------------------------------- 打印纸 (in the place of the 真值表)
  'ui.paper.title': '打印纸',
  'ui.paper.rows': '{n} 行',
  'ui.paper.legend': '绿带是目标，铅笔线是现在的电路，* 是打印结果',
  'ui.paper.tip': '按住纸上下拖：板子就停在那一行，每一处的电压都看得见',
  'ui.paper.aria': '打印纸：{n} 行里有 {k} 行在带子里',
  'ui.paper.cut': '后面翻得太快，没有印',                                                // v1.7

  // ---------------------------------------------------------------- 扫描条
  'ui.scan.aria': '扫描条：{name}',
  'ui.scan.at': '{name} = {v}',
  'ui.scan.tip': '拖动它：看板上每一处的电压怎么变',
  'ui.scan.play': '播放',
  'ui.scan.pause': '暂停',
  'ui.scan.power': '总功率 {p}',                                                        // of the line the board shows; not in time

  // ---------------------------------------------------------------- 数值条
  'ui.value.empty': '点一下带数值的零件，在这里换档',
  'ui.value.down': '小一档',
  'ui.value.up': '大一档',
  'ui.value.aria': '{id} 的数值',
  'ui.value.at': '{v}，第 {k} 档，共 {n} 档',

  // ---------------------------------------------------------------- stars, red card, result card
  'ui.goal.power': '平均功率 ≤ {p}',
  'ui.goal.now': '现在 {v}',
  'ui.run.outOfBand': '{n} 行没进带子',
  'ui.run.measureFailed': '量出来的数不对',                                              // v1.7
  'ui.result.power': '平均功率',
  'ui.result.ruleAnalog': '★★ 零件数不超过标准；★★★ 平均功率也不超过标准。',

  // ---------------------------------------------------------------- board, netlist panel, endings
  'editor.floating': '悬空',
  'ui.net.analog': '电路级',
  'ui.net.copyAll': '复制整份网表',                                                      // v1.7, and the two below
  'ui.net.copied': '已复制。存成 .cir 文件，真正的 SPICE 也能跑。',
  'ui.net.copyFailed': '没能复制。请选中网表里的文字，再手动复制。',

  'ui.listing.title': '作业结束',                                                        // v1.7: the last page after SPICE
  'ui.listing.line': '{title}  {power}',
  'ui.listing.skip': '点一下跳过',

  // ---------------------------------------------------------------- 说明
  'manual.analog': '电压关',
  'manual.analog.1': 'CANCER 和 SPICE 两个层级，线上是真实的电压。真值表换成了一张打印纸，越往下，电源的电压（或者时间）走得越远。绿带是目标，铅笔线是你现在的电路。',
  'manual.analog.2': '点一下带数值的零件，画布下面会出现它的档位：拖滑块，或者按 − 和 ＋。铅笔线马上跟着变。',
  'manual.analog.3': '拖动扫描条，板子就停在纸上的那一行：导线越亮，电压越高；光点是电流，走得越快，电流越大。',
  'manual.analog.4': '点「运行测试」，打印机把每一行印出来：* 在带子里，X 在带子外。',
  'manual.colors.5': '电压关里，导线的颜色就是它的电压：0 V 是暗的，越高越亮，负电压是品红色',
  'manual.stars.2': '★★ 晶体管关和电压关：零件不比标准答案多；门电路和其他层级的关：成本（NAND 当量）不比标准答案高',
  'manual.stars.3': '★★★ 晶体管关：漏电的测试行也不比标准答案多（电阻一头接 1、一头接 0 就算漏电）；电压关：平均功率也不比标准答案大；门电路和其他层级的关：延迟也不比标准答案长',
  'manual.spice.analog': '电压关',
  'manual.spice.analog.1': '数值后面的字母是倍数：k 是一千，meg 是一百万，m 是千分之一，u、n、p 再依次小一千倍。',
  'manual.spice.analog.2': '开头和结尾也是真的 SPICE：.DC 是一条曲线，.TRAN 是一段时间，.MODEL 是零件的脾气。',
  'manual.spice.c.cap': '电容：两端节点 + 容量',
  'manual.spice.c.diode': '二极管：正极 负极 型号',
  'manual.spice.c.bjt': '三极管：C B E 型号',
};
