/* SPICE：静电纪元 — level mc-3: puzzle data (stage 'lanes', machine 'share'; docs/DESIGN-v21-mc.md §4.3).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: a rule must hold in every order of events, not only in today's. The start is the story's joke: the shop writes
 * into the ledger, nobody calls out, the warehouse reads its old note.
 * Par 6 / 88: the protocol MSI. Writing every change into the ledger and calling out (4 rules, 113 beats) → ★★; hint 3
 * leaves what the owner does when somebody asks for the number. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // rules({ 'S.write': 'inv M' }): what is called out and the next state; a cell that is not named does nothing
  const rules = (o) => {
    const w = {};
    ['I', 'S', 'M'].forEach((s) => { w[s] = {}; ['read', 'write', 'get', 'inv'].forEach((e) => {
      const l = (o[s + '.' + e] || s).split(' '), to = l.pop(); w[s][e] = { say: l.join(' '), to };
    }); });
    return w;
  };
  const START = { 'I.read': 'get S', 'I.write': 'wb S', 'S.write': 'wb S' };
  const MSI = { 'I.read': 'get S', 'I.write': 'inv M', 'S.write': 'inv M', 'S.inv': 'I', 'M.get': 'wb S', 'M.inv': 'I' };
  const but = (o) => rules(Object.assign({}, MSI, o));
  // the day of six nodes: 0 battery shop, 1 warehouse, 2 basement, 3 repair shop, 4 clinic, 5 club. R reads, W writes a number.
  const R = (node) => ({ node }), W = (node, write) => ({ node, write });

  SPICE._levelDefs.push(level({
    id: 'mc-3', tier: 'mc', num: 3,
    title: '卖光了记得喊一声',
    goal: '填好规矩表：六处不管谁先谁后，都不许念到旧数；今天的流水 115 拍以内跑完。',
    mode: 'stage', stage: 'lanes', machine: 'share',
    share: {
      nodes: 6, first: 3,                                    // the story's last three batteries
      sizes: [2, 3, 6],                                      // every order of events of so many nodes
      numbers: [0, 5, 2, 8, 1, 6, 4, 7, 9],                  // what is written in an order that fails: the shop gives out the last ones first
      cost: { own: 1, get: 4, wb: 4, inv: 1 }, limit: 115,   // beats: a look at the own note, a number over the bus, into the ledger, a call
    },
    start: rules(START),
    tests: [R(0), R(1), W(0, 0), R(1), W(1, 2), W(1, 4), W(1, 6), R(0), R(1), R(0), W(0, 5), W(0, 4), W(0, 3), R(4), R(1), R(4),
      W(1, 5), W(1, 7), R(1), R(0), R(2), R(3), R(4), R(5)],
    solution: rules(MSI),
    par: { size: 6, speed: 88 },
    wrong: [
      { why: '开局原样：改了只记总账，谁也不喊', work: rules(START), says: '电池铺改成了 0，仓库念自己的小抄本，还是 3' },
      { why: '喊了作废，听见的不理', work: but({ 'S.inv': 'S' }), says: '念自己的小抄本' },
      { why: '抄本上改了不喊', work: but({ 'S.write': 'M' }), says: '念自己的小抄本' },
      { why: '独占的听见要数，不记总账', work: but({ 'M.get': 'S' }), says: '去总账要数，拿到的还是 3' },
      { why: '记了总账，却还算独占', work: but({ 'M.get': 'wb M' }), says: '念自己的小抄本' },
      { why: '独占的听见作废，不理', work: but({ 'M.inv': 'M' }), says: '念自己的小抄本' },
      { why: '空白的小抄本也敢念', work: but({ 'I.read': 'S' }), says: '上头是空白的' },
      { why: '干脆不记小抄本，回回跑总账', work: rules({ 'I.read': 'get I', 'I.write': 'wb I' }), says: '今天的流水跑了 120 拍' },
    ],
    unlocks: null,
    hints: [
      '改数的喊「作废」，听见的把自己那份变成「空白」，下回要念就得重新去要。喊了没人理，等于没喊。',
      '「抄本」上改、「空白」上改，都得喊。改一回记一回总账，也不会出错，只是记总账一趟要 4 拍，改得越勤越吃亏。',
      '喊过「作废」，手里就是独一份：记成「独占」，接着改谁也不用惊动。可总账从这时起就是旧的，有人要数，独占的那位该怎么办？',
      '独占时自己再改，可以安静地改。要是别人来要，先把最新的数写回总账。交出去以后，自己手里的那份就不再是独一份了。',
      '听见别人喊「作废」，不管原来是哪一种状态，都退回空白。下一次要自己念时，再去要一份新的。',
      '读空白时先要数，拿到抄本。改空白或抄本时喊「作废」，转成独占。独占时有人要数，就写回总账，退回抄本。听到「作废」一律清空。'
    ],
    tutorial: [
      { text: '一格是一条规矩，管喊什么、变成什么。「空白」没记数，「抄本」跟总账一样，「独占」只有自己记着。', target: 'rules', until: 'next' },
      { text: '流水里，红色表示念到了旧数。点那一列看看。', target: 'chart', until: 'next', keep: ['strip'] },
      { text: '「运行测试」不光跑今天的流水，还会试遍所有先后，专挑会出错的那一种。', target: 'run', until: 'ran' },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
