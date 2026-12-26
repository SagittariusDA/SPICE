/* Design v1.6/v1.7: every new interface string of docs/DESIGN-v16-analog.md, by its key for src/i18n/zh-CN.js, final
 * Chinese. analog.js and paper.js speak through this table and, where the game has the words already, through SPICE.I18N;
 * check.js fails when a key they use is missing, when a design key and the live text differ, or when a text reads badly.
 * Part names and descriptions: PARTS in analog.js. The keys marked v1.7 are not needed before tier 7. */
'use strict';
module.exports = {
  // ---------------------------------------------------------------- a board that cannot be computed (status line, red card)
  'sim.analog.shortGnd': '{a} 直接接到了 GND：短路',
  'sim.analog.shortTwo': '{a} 和 {b} 直接连在了一起，两个电源互相顶着，发生短路了',
  'sim.analog.burn': '{id} 里的电流超过了 10 A，相当于短路，因为这条路上没有电阻限制电流',
  'sim.analog.noConv': '算不出稳定的电压：回路里的信号互相冲突，请检查绕回来的导线',
  'sim.analog.tooFast': '电路翻转得太快，打印纸画不下，请检查有没有哪条回路缺了电容',            // v1.7

  // ---------------------------------------------------------------- the row the red card names
  'run.analog.dcRow': '{x} = {at} 时 {out} {band}，实际 {v} V',
  'run.analog.timeRow': '通电后 {at} 时 {out} {band}，实际 {v} V',                      // v1.7
  'run.analog.in': '应在 {lo}–{hi} {unit}',
  'run.analog.over': '应高于 {lo} {unit}',
  'run.analog.under': '应低于 {hi} {unit}',
  'run.analog.floating': '输出 {out} 悬空了，没有一条能让电流通过的路径连到它',
  'run.analog.measured': '{out} 的{name}{band}，实际 {v}',                              // v1.7, and the five below
  'run.analog.period': '周期',
  'run.analog.high': '高电平',
  'run.analog.low': '低电平',
  'run.analog.still': '输出 {out} 一直停在 {v} V 不动，没有持续翻转下去',
  'run.analog.slow': '输出 {out} 在 {span} 里没有翻满两个来回，可能是翻得太慢，也可能是正在停下来',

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
  'net.err.letterAnalog': '看不懂“{name}”：本关的正文只能写 {list}或 V（0 伏导线）开头的行',
  'net.err.capNodes': '{name} 的节点数不对：电容要写两个节点，后面可以再加容量，例如 {name} OUT 0 10n',
  'net.err.capValue': '看不懂电容 {name} 的容量“{word}”，请写成 10n、4.7n、330p 或 1u 这样的格式',
  'net.err.capPositive': '电容 {name} 的容量必须大于 0',
  'net.err.diodeNodes': '{name} 的节点数不对：二极管要写正极 A、负极 K 两个节点，最后写型号，例如 {name} IN OUT D',
  'net.err.diodeModel': '{name} 的最后一项应该是型号 D 或 DZ（稳压管），这里写成了“{word}”',
  'net.err.bjtNodes': '{name} 的节点数不对：三极管要写集电极 C、基极 B、发射极 E 三个节点，最后写型号，例如 {name} BAT N1 OUT NPN',
  'net.err.bjtModel': '{name} 的最后一项应该是型号 NPN，这里写成了“{word}”',
  'net.err.width': '看不懂 {name} 的宽度“{word}”，请写成 W=25u 这样的格式',
  'net.warn.step': '{name}：没有 {value} 这一档，已经改用最接近的 {used}',
  'net.warn.length': '{name}：沟道长度固定为 10 µm',
  'net.warn.bulk': '{name}：衬底固定接在 {node}，已经替你改好了',
  'net.warn.paramsAnalog': '已忽略参数 {params}：这一关只用得到宽度 W',

  // ---------------------------------------------------------------- 打印纸 (in the place of the 真值表)
  'ui.paper.title': '打印纸',
  'ui.paper.rows': '{n} 行',
  'ui.paper.legend': '绿带是目标范围，铅笔线是现在的电路，* 是打印出来的采样结果',
  'ui.paper.tip': '按住打印纸上下拖动，板子就会停在那一行，每一处的电压都看得见',
  'ui.paper.aria': '打印纸：{n} 行里有 {k} 行在带子里',
  'ui.paper.cut': '后面翻转得太快，没有印出来',                                                // v1.7

  // ---------------------------------------------------------------- 扫描条
  'ui.scan.aria': '扫描条：{name}',
  'ui.scan.at': '{name} = {v}',
  'ui.scan.tip': '拖动它：看板上每一处的电压怎么变',
  'ui.scan.play': '播放',
  'ui.scan.pause': '暂停',
  'ui.scan.power': '总功率 {p}',                                                        // of the line the board shows; not in time

  // ---------------------------------------------------------------- 数值条
  'ui.value.empty': '点一下带数值的零件，就可以在这里换档',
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
  'ui.result.ruleAnalog': '通过测试得一星。零件数和平均功率各算一星，哪一项达标就加上哪一颗。',

  // ---------------------------------------------------------------- board, netlist panel, endings
  'editor.floating': '悬空',
  'ui.net.analog': '电路级',
  'ui.net.copyAll': '复制整份网表',                                                      // v1.7, and the two below
  'ui.net.copied': '已经复制好了。存成 .cir 文件，真正的 SPICE 也能运行。',
  'ui.net.copyFailed': '没能复制成功，请选中网表里的文字，再手动复制。',

  'ui.listing.title': '作业结束',                                                        // v1.7: the last page after SPICE
  'ui.listing.skip': '点一下跳过',

  // ---------------------------------------------------------------- 说明
  'manual.analog': '电压关',
  'manual.analog.1': '到了 CANCER 和 SPICE，导线上显示的是实际电压，真值表也换成了打印纸。沿着纸往下看，代表电源电压逐渐升高或时间往后推移。绿色带是目标范围，铅笔线是你的电路算出的结果。',
  'manual.analog.2': '点选带数值的零件，可以用滑块或 − 和 ＋ 调整档位。边调边看，打印纸上的铅笔线会跟着变化。',
  'manual.analog.3': '拖动扫描条，可以让画布停在你想看的那一行。导线越亮代表正电压越高，光点跑得越快代表电流越大。',
  'manual.analog.4': '按「运行测试」后逐行打印，* 表示落在绿色带里，X 表示超出了范围。',
  'manual.colors.5': '琥珀色导线上标着「?」，说明信号目前还不确定，会记事的电路刚上电时就可能这样。',
  'manual.stars.2': '比如门电路关看成本（NAND 当量）和延迟：只要延迟达标，就算成本超了也能拿两星，反过来也一样；两项都达标就是三星。',
  'manual.stars.3': '晶体管关看零件数和漏电行数，电阻两头分别接 1 和 0 就算漏电；电压关看零件数和平均功率；其他关卡看任务栏标星的两项要求。',
  'manual.spice.analog': '电压关',
  'manual.spice.analog.1': '数值后面的字母代表倍数：k 是一千，meg 是一百万，m 是千分之一，u、n、p 再依次各小一千倍。',
  'manual.spice.analog.2': '网表开头和结尾也是 SPICE 语句。.DC 用于扫描直流工作点，.TRAN 用于计算电路随时间的变化，.MODEL 给出零件的模型参数。',
  'manual.spice.c.cap': '电容：两端节点 + 容量',
  'manual.spice.c.diode': '二极管写法：正极 负极 型号。',
  'manual.spice.c.bjt': '三极管：C B E 型号',
};
