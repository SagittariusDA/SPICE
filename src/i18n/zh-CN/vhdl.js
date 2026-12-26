/* SPICE：静电纪元 — the strings of tier 9 「VHDL」 (stage vhdl: src/stages/vhdl-engine.js and vhdl-view.js; docs/DESIGN-v19-vhdl.md).
 * {name} is a placeholder. The texts of the levels are in src/levels/vhdl-*.js, the story in text/story.zh-CN.json. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  SPICE.I18N_ZH = Object.assign(SPICE.I18N_ZH || {}, {
    // ---------------------------------------------------------------- the frame: tabs, title of the text, two sections of 说明
    'vhdl.tab.main': '卡片',
    'vhdl.tab.net': 'VHDL',
    'vhdl.title.net': 'VHDL 文本',
    'vhdl.manual.1': '一张卡就是一句 VHDL 代码。点一张卡，它的词会排成一行；点其中某个词，就能挑别的词换上去。加卡点「＋」，挪卡点箭头，删卡点「删掉」。文本会跟着变，熟悉语法的话也可以直接改文本。',
    'vhdl.manual.2': 'entity 规定对外有哪些脚：in 是往里进，out 是往外送，buffer 是既往外送、内部又能读。architecture 写内部电路：每一句都是一块一直通电的电路，谁写在前头都一样；只有带 rising_edge(CLK) 的那句，才在时钟跳变的一瞬间动作。',

    // ---------------------------------------------------------------- blocks of cards
    'vhdl.block.socket.port': '插口 entity',
    'vhdl.block.socket.body': '里面 architecture',
    'vhdl.block.states.A': '甲机',
    'vhdl.block.states.B': '乙机',
    'vhdl.block.bench.acts': '倒霉事：一圈一圈地灌',
    'vhdl.block.bench.laws': '规矩：每一拍都查',
    'vhdl.block.books.port': '接法 port map',
    'vhdl.block.books.body': '一边的账房 architecture',
    'vhdl.block.rule': '两条都成立，走前一条；都不成立，站着不动。',   // small, beside 甲机 and 乙机
    'vhdl.block.round': '一圈 {n} 拍',   // small, beside 倒霉事
    'vhdl.block.empty': '还没有卡片，点「＋」加一张。',
    'vhdl.block.full': '这里最多放 {n} 张。',
    'vhdl.head.name': '名字', 'vhdl.head.mode': '方向', 'vhdl.head.wires': '线数',
    'vhdl.head.state': '状态', 'vhdl.head.power': '耗电', 'vhdl.head.if': '要是', 'vhdl.head.go': '就去', 'vhdl.head.elsif': '不然要是',
    'vhdl.head.one': '一号账房', 'vhdl.head.two': '二号账房',
    'vhdl.wires': '{n} 根',
    'vhdl.none': '—',
    'vhdl.name.ask': '起个名字',

    // ---------------------------------------------------------------- cards: the button that adds one, and what it says
    'vhdl.card.when': '当…否则', 'vhdl.card.when.tip': '条件成立时送出前一个值；不成立时送出“否则”后面的值。',
    'vhdl.card.gate': '一个门', 'vhdl.card.gate.tip': '两个信号过一个门。',
    'vhdl.card.reg': '寄存器', 'vhdl.card.reg.tip': '在时钟跳变的那一瞬间抄一次值，然后记住一整拍。',
    'vhdl.card.log': '记一页', 'vhdl.card.log.tip': '在需要记录的那一拍，把 EV 抄成最新一页，最旧的一页会被挤出去。',
    'vhdl.card.state': '状态', 'vhdl.card.state.tip': '这是一个状态，写着耗多少电、遇到什么条件就去哪里。两条都成立，走前一条。都不成立，就留在原地。',
    'vhdl.card.outage': '连续断网', 'vhdl.card.outage.tip': '让电路连续断网 n 拍。之后会一直保持断开，直到遇到「联网」。',
    'vhdl.card.online': '联网', 'vhdl.card.online.tip': '让电路联网 n 拍。之后会一直保持连通，直到遇到「连续断网」。',
    'vhdl.card.jitter': '时钟抖动', 'vhdl.card.jitter.tip': '让接下来的 n 拍里每拍只有 6 ns，而平常是 10 ns。其他条件不变。',
    'vhdl.card.glitch': '掉电毛刺', 'vhdl.card.glitch.tip': 'RST = 1，只有一拍。',
    'vhdl.card.badcode': '畸形暗号', 'vhdl.card.badcode.tip': '送出一拍畸形暗号：从 254 种里抽一个且不重复，全部抽完再从头开始。',
    'vhdl.card.goodcode': '好暗号', 'vhdl.card.goodcode.tip': '喊一拍好暗号 A5。',
    'vhdl.card.law': '规矩', 'vhdl.card.law.tip': '规定每当前一拍发生了什么，这一拍就必须怎么响应。',
    'vhdl.beats': '{n} 拍',

    // ---------------------------------------------------------------- vhdl-4: what a name stands for (small, under the name)
    'vhdl.note.ev': '要记的事', 'vhdl.note.other': '对方的账', 'vhdl.note.mine': '自己的账', 'vhdl.note.red': '红灯', 'vhdl.note.lamp': '{side}的灯',

    // ---------------------------------------------------------------- the strip: what a word of a card is
    'vhdl.slot.n': '名字', 'vhdl.slot.m': '方向', 'vhdl.slot.w': '线数',
    'vhdl.slot.y': '写进', 'vhdl.slot.a': '前一个', 'vhdl.slot.op': '什么门', 'vhdl.slot.b2': '后一个', 'vhdl.slot.x': '送出', 'vhdl.slot.z': '否则',
    'vhdl.slot.cmp': '怎么比', 'vhdl.slot.d': '抄谁', 'vhdl.slot.we': '什么时候记',
    'vhdl.slot.v': '耗电', 'vhdl.slot.c1': '要是', 'vhdl.slot.t1': '就去', 'vhdl.slot.c2': '不然要是', 'vhdl.slot.t2': '就去',
    'vhdl.slot.count': '几拍', 'vhdl.slot.on': '每当', 'vhdl.slot.must': '必须',
    'vhdl.if.near': '在', 'vhdl.if.away': '不在', 'vhdl.if.always': '总是', 'vhdl.if.at': '{s} 时',
    'vhdl.on.rst': '掉过电', 'vhdl.on.off': '断着网', 'vhdl.on.on': '连着网', 'vhdl.on.good': '来了好暗号', 'vhdl.on.bad': '来了畸形暗号', 'vhdl.on.any': '时钟一跳',
    'vhdl.must.zero': 'CNT = 0', 'vhdl.must.up': 'CNT 多 1', 'vhdl.must.open': 'DOOR = 1', 'vhdl.must.shut': 'DOOR = 0',
    'vhdl.law.say': '每当{on}，下一拍 {must}',
    'vhdl.strip.none': '点选一张卡片，它的词就会排在这里。',
    'vhdl.up': '往前挪', 'vhdl.down': '往后挪', 'vhdl.cut': '删掉', 'vhdl.less': '减 1', 'vhdl.more': '加 1',

    // ---------------------------------------------------------------- stars
    'vhdl.star.lines': '语句 ≤ {n} 句', 'vhdl.star.lines.name': '语句',
    'vhdl.star.delay': '延迟 ≤ {n} 级', 'vhdl.star.delay.name': '延迟',
    'vhdl.star.states': '状态 ≤ {n} 个', 'vhdl.star.states.name': '状态',
    'vhdl.star.arrows': '箭头 ≤ {n} 条', 'vhdl.star.arrows.name': '箭头',
    'vhdl.star.cards': '卡片 ≤ {n} 张', 'vhdl.star.cards.name': '卡片',
    'vhdl.star.beats': '两块都抓到 ≤ {n} 拍', 'vhdl.star.beats.name': '抓全用的拍数',
    'vhdl.star.late': '亮灯延迟 ≤ {n} 拍（当拍就亮）', 'vhdl.star.late.name': '亮灯延迟',

    // ---------------------------------------------------------------- what is wrong before anything runs (the words of a VHDL compiler)
    'vhdl.err.noName': '复位脚还没起名字。',
    'vhdl.err.badName': '“{n}”不能用来当名字：VHDL 的名字只能包含英文字母、数字和下划线，且必须以字母开头。',
    'vhdl.err.pin0': '{board}：{port} 还没接。',
    'vhdl.err.pinWide': '{board}：板子上的 {pin} 是 {pw} 根线，可是插口的 {port} 是 {w} 根，线数对不上接不了。',
    'vhdl.err.pinLamp': '{board}：板子上的 {pin} 是灯，等着别人送信号过来；可是插口的 {port} 是 in，也在等信号。',
    'vhdl.err.pinSwitch': '{board}：板子上的 {pin} 是往里送信号的，可是插口的 {port} 却也往外送。两边都在送信号，冲突了。',
    'vhdl.err.pinTwice': '{board}：{pin} 被接了两次，导致另一只脚还空着没接。',
    'vhdl.err.empty': '里面还一句都没有。',
    'vhdl.err.writeIn': '{y} 的方向是 in，只进不出，里面不能给它赋值。',
    'vhdl.err.readOut': '{a} 的方向是 out，只出不进，里面读不到它。可以先写进一个中间信号，再送给它。',
    'vhdl.err.twice': '{y} 同时被两句话写了，撞在一起冲突了。一个信号只能归一句管。',
    'vhdl.err.nobody': '{a} 没有任何语句给它写值，读出来会是 U（未知）。',
    'vhdl.err.noOut': '{y} 还没有人写。',
    'vhdl.err.wide': '{a} 是 {wa} 根线，{b} 是 {wb} 根，比不了。',
    'vhdl.err.bit': '{a} 有 {wa} 根线，可是这里只能放下一根线。',
    'vhdl.err.loop': '{y} 绕了一圈又在等自己的值，中间没有寄存器隔开，谁也停不下来。',
    'vhdl.err.half': '{s} 里有一条箭头只填了一半：条件和要去的状态，这两样都必须填齐。',
    'vhdl.err.clash': '两边都在往 {net} 上写值，冲突撞车了。',
    'vhdl.err.noActs': '一件倒霉事也没往里灌，跑满一万拍也是白跑。',
    'vhdl.err.noLaws': '还没有写规矩：这样不管板子做什么都不算错。先写一条规矩吧。',

    // ---------------------------------------------------------------- what a run says
    'vhdl.run.socket': '{board}第 {k} 行，{ins}：{lamp} 应为 {want}，实际是 {got}。',
    'vhdl.run.socketMore': '{board}，{ins} 的时候：{lamp} 应为 {want}，实际是 {got}。',
    'vhdl.run.socketOk': '三块板子的 {n} 种情况全部验证通过。',
    'vhdl.run.states': '“{name}”第 {k} 拍，巡逻机{near}时：耗电应该是 {want}，但实际是 {got}。',
    'vhdl.run.near1': '在', 'vhdl.run.near0': '不在',
    'vhdl.run.statesMore': '换个来去的次序',
    'vhdl.run.statesOk': '不管巡逻机怎么来、怎么走，全都测试过了，一拍不差。',
    'vhdl.run.wronged': '冤枉了 {n} 号板：第 {k} 拍它没有遵守“{law}”，可是规格书里并没有这么要求。',
    'vhdl.run.wrongedTop': '冤枉了 {n} 号板：第 {k} 拍断网时 CNT 数过了 12。规格书只管到 12，再往后各走各的。',
    'vhdl.run.slipBatch': '{n} 号还没被抓到。看看波形，试验里有没有出现委托人说的那种交接？',
    'vhdl.run.slip3': '3 号板混过去了。要是把它装到门上，断网断到一半，时钟一抖，CNT 就会掉回 0。',
    'vhdl.run.slip5': '5 号板混过去了。如果装上门：有人把暗号两半念反了，下一拍就掉电，从此谁来都不开门。',
    'vhdl.run.late5': '5 号板怕的那个畸形暗号还没轮到：一圈太长，一万拍只喊了 {n} 个，而一共有 254 个。',
    'vhdl.run.more': '还有 {n} 号也混过去了。',
    'vhdl.run.benchOk': '3 号板第 {a} 拍露馅，5 号板第 {b} 拍露馅，四块好板一次也没有冤枉。',
    'vhdl.run.page': '“{name}”第 {k} 拍：{side}应为 {want}，实际是 {got}。',
    'vhdl.run.false': '“{name}”第 {k} 拍：没人动过账本，可是{side}的灯却亮了。',
    'vhdl.run.miss': '“{name}”第 {k} 拍：{hit}被改了一页，可是{side}的灯没有亮。',
    'vhdl.run.missSelf': '“{name}”第 {k} 拍：{hit}被改了一页，可是{side}的灯没有亮，因为它看的 OTHER 就是自己的账。',
    'vhdl.run.out': '“{name}”第 {k} 拍：{side}的灯自己灭掉了，可是两把钥匙还没有一起按。',
    'vhdl.run.stuck': '“{name}”第 {k} 拍：两把钥匙已经一起按过了，可是{side}的灯还是亮着。',
    'vhdl.run.booksMore': '换个时候、换一页改',
    'vhdl.run.booksOk': '一共改了 {n} 次账，每次对方都当场亮灯报警了。',
    'vhdl.run.booksLate': '一共改了 {n} 次账，每次都抓到了，不过灯要晚一拍才亮起来。',
    'vhdl.side.1': '一号', 'vhdl.side.2': '二号', 'vhdl.book.1': '一号账', 'vhdl.book.2': '二号账',
    'vhdl.board.n': '{n} 号',
    'vhdl.mark.ok': '合格', 'vhdl.mark.caught': '抓到', 'vhdl.mark.slipped': '混过去', 'vhdl.mark.wronged': '冤枉',

    // ---------------------------------------------------------------- reading typed text
    'vhdl.read.fixed': '这里是写死的，应为 {want}。',
    'vhdl.read.end': '文本到这里就断掉了，还缺 {want}。',
    'vhdl.read.word': '看不懂“{got}”。',
    'vhdl.read.want': '这里应为 {want}，写的是“{got}”。',
    'vhdl.read.name': '没有叫“{got}”的信号。',
    'vhdl.read.stmt': '这一句不在这道关的卡片里。',
    'vhdl.read.many': '这里最多 {n} 张卡。',
    'vhdl.read.range': '这个数只能是 {a} 到 {b}。',
    'vhdl.read.more': '写到这里就该结束了，后面多出来了“{got}”。',

    // ---------------------------------------------------------------- pictures and sheets
    'vhdl.pic.beat': '第 {k} 拍', 'vhdl.pic.prev': '前一拍', 'vhdl.pic.next': '后一拍', 'vhdl.pic.near': '巡逻机', 'vhdl.pic.power': '耗电', 'vhdl.pic.want': '期望', 'vhdl.pic.got': '实际',
    'vhdl.pic.start': '上电', 'vhdl.pic.boards': '六块送检的板子', 'vhdl.pic.beats': '已经灌了 {n} 拍', 'vhdl.pic.more': '其余 {n} 种，一起试',
    'vhdl.pic.event': '这一拍', 'vhdl.pic.alarm': '告警', 'vhdl.pic.who': '身份', 'vhdl.pic.chat': '闲聊', 'vhdl.pic.none': '没事', 'vhdl.pic.key': '钥匙 {n}', 'vhdl.pic.hit': '被改',
    'vhdl.pic.spec': '规格书', 'vhdl.pic.light': '该亮', 'vhdl.pic.dark': '该灭',
    'vhdl.sheet.title': '测试',
    'vhdl.sheet.board': '据点', 'vhdl.sheet.rst': '复位', 'vhdl.sheet.code': '喊话', 'vhdl.sheet.key': '自家', 'vhdl.sheet.want': '期望', 'vhdl.sheet.got': '实际',
    'vhdl.wave.RST': '掉电', 'vhdl.wave.LINK': '联网', 'vhdl.wave.CODE': '暗号', 'vhdl.wave.JIT': '抖动', 'vhdl.wave.CNT': 'CNT', 'vhdl.wave.DOOR': 'DOOR',
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
