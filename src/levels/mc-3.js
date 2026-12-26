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
    goal: '填好缓存规矩表：保证六处无论先后顺序，都不会念到旧数；同时今天的流水在 115 拍以内跑完。',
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
      { why: '开局原样：改了只记总账，谁也不喊', work: rules(START), says: '电池铺改成了 0，可是仓库念自己的小抄本，念到的还是 3' },
      { why: '喊了作废，听见的不理', work: but({ 'S.inv': 'S' }), says: '念自己的小抄本' },
      { why: '抄本上改了不喊', work: but({ 'S.write': 'M' }), says: '念自己的小抄本' },
      { why: '独占的听见要数，不记总账', work: but({ 'M.get': 'S' }), says: '去总账要数，拿到的还是 3' },
      { why: '记了总账，却还算独占', work: but({ 'M.get': 'wb M' }), says: '念自己的小抄本' },
      { why: '独占的听见作废，不理', work: but({ 'M.inv': 'M' }), says: '念自己的小抄本' },
      { why: '空白的小抄本也敢念', work: but({ 'I.read': 'S' }), says: '本子还是空白的' },
      { why: '干脆不记小抄本，回回跑总账', work: rules({ 'I.read': 'get I', 'I.write': 'wb I' }), says: '今天的流水跑了 120 拍' },
    ],
    unlocks: null,
    hints: [
      '改数的时候要喊「作废」，别处听见以后，就把自己手里的那份变成「空白」，下次要念时再去重新要。要是喊了没人理，那就等于没喊。',
      '不管是「抄本」上改，还是「空白」上改，都必须喊。改一次就记一次总账虽然也不会出错，只是记总账一趟要 4 拍，改得越勤快就越吃亏。',
      '喊过「作废」之后，自己手里就是独一份，记成「独占」，接着再改谁也不用惊动。可总账从这时起就变旧了，如果别人来要数，独占的那一家该怎么办？',
      '独占的时候自己再改，可以安安静静地改。但要是别人来要数，就必须先把最新的数写回总账。交出去之后，自己手里的就不再是独一份了。',
      '只要听见别处喊了「作废」，不管自己原来是什么状态，都立刻退回空白。等到下次自己要念的时候，再去重新要一份新的。',
      '读空白时先喊要数，拿到抄本；改空白或抄本时喊「作废」，转为独占；独占时听到别人要数，就先记总账再退回抄本；只要听到「作废」一律退回空白。'
    ],
    tutorial: [
      { text: '表格里每一格是一条规矩，管喊什么、变成什么状态。「空白」没记数，「抄本」跟总账一样，「独占」只有自己记着。', target: 'rules', until: 'next' },
      { text: '表里显示的是今天的流水，标红的地方说明有人念到了旧数。点开那一列看看是怎么回事。', target: 'chart', until: 'next', keep: ['strip'] },
      { text: '点「运行测试」不光会跑完今天的流水，还会把所有可能发生的先后顺序都试一遍，专挑会出错的那一种。', target: 'run', until: 'ran' },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
