/* SPICE：静电纪元 — level mod-4: puzzle data (stage 'kernel', machine 'score'). Story text: text/story.zh-CN.json, levels['mod-4'].
 * Design: docs/DESIGN-v22-mod.md §3.4. New idea: one neuron. Four weights give every place a score, the scores give the switching table.
 * A night reads 'spare by  er shop depot old seats'; a place is four digits: urgent, power it brings, power it takes, rules.
 * tests are the four nights the player sees, hidden the forty of 抽查: weights that only fit the four are found out there.
 * Of all 2401 settings 28 pass the four nights and 6 pass the forty too (check.js). Par 5 clicks / the hospital's places add up to 5. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-4', tier: 'mod', num: 4,
    title: '一个不听电网话的助手',
    goal: '给四个数各定一个权重，让助手排出切换先后：备用电不能成负数，急诊要赶在自己的电池用完前。',
    mode: 'stage', stage: 'kernel', machine: 'score',
    inputs: [], outputs: [], palette: [],
    tests: ['1 2 3121 0513 1222 1031 0233', '2 2 3020 0421 1430 2110 0233', '1 2 3120 0522 0213 1120 0222', '0 3 3020 0312 1413 2112 0013'],
    hidden: [
      '2 2 3121 0423 1422 2110 0013', '2 2 3130 0312 1411 1133 0231', '2 2 3121 0522 1313 1031 0123', '2 2 3021 0423 1411 2131 0233', '2 3 3131 0522 1222 1022 0223',
      '2 3 3131 0523 1420 1113 0032', '2 3 3030 0423 1422 1020 0211', '2 3 3131 0523 1333 1011 0232', '2 3 3131 0513 1222 2123 0212', '2 3 3120 0320 0410 2123 0221',
      '2 3 3121 0421 0410 1030 0122', '2 2 3121 0312 1410 1011 0023', '2 3 3020 0420 1422 2133 0013', '1 2 3121 0520 0332 2022 0233', '2 2 3120 0512 0313 1012 0011',
      '2 3 3131 0413 1330 1012 0233', '2 2 3130 0311 0322 2022 0213', '2 2 3120 0310 1210 1123 0013', '1 2 3031 0512 0223 1010 0113', '1 3 3120 0520 1310 1030 0221',
      '2 3 3021 0523 0420 1030 0223', '1 2 3031 0513 0320 1123 0023', '2 3 3121 0411 0210 2112 0031', '2 2 3120 0413 0423 2120 0213', '2 2 3121 0313 1410 2112 0012',
      '2 3 3131 0412 1413 1112 0023', '2 3 3020 0411 0310 2132 0221', '1 2 3120 0510 1431 1022 0232', '2 2 3130 0313 1411 1031 0013', '2 3 3120 0520 0213 2132 0111',
      '2 2 3130 0313 0420 1131 0221', '2 3 3020 0422 1211 2121 0221', '2 2 3121 0411 1412 2111 0121', '2 3 3021 0410 0331 1030 0221', '2 2 3121 0521 0321 2132 0112',
      '1 2 3120 0423 1413 1022 0223', '2 3 3131 0511 1312 2020 0113', '1 2 3121 0311 1413 2011 0111', '2 2 3131 0421 1423 1130 0013', '1 3 3121 0510 0210 1122 0113'
    ],
    start: { w: [0, 0, 0, 3] },
    solution: { w: [2, 1, -1, 0] },
    par: { size: 5, speed: 5 },
    wrong: [
      { why: '只看合规，跟总调度一样排：急诊总在后头', fail: 'late', work: { w: [0, 0, 0, 3] } },
      { why: '只看谁急：急的都不带电，切上几步备用电就空了', fail: 'dark', work: { w: [3, 0, 0, 0] } },
      { why: '只看谁有电：电池铺和仓库先切，急诊等不到', fail: 'late', work: { w: [0, 3, 0, 0] } },
      { why: '急和存电一样重：夜 2 的急诊排到第三', fail: 'late', work: { w: [1, 1, 0, 0] } },
      { why: '没算用电：夜 4 急诊和仓库同分，急诊先切，备用电不够', fail: 'dark', work: { w: [2, 1, 0, 0] } },
      { why: '给合规留了一格：四夜都过，抽查露馅', fail: 'hidden.dark', work: { w: [2, 1, 0, 1] } }
    ],
    unlocks: null,
    hints: [
      '总调度只看合规，急诊就总排在后头。先想想：哪个数越大越该往前，哪个越大越该往后，哪个根本不该算？',
      '急诊那一行，急最大，所以「急」要给正的。可有的夜晚备用电不够，得让存电多的先来，「存电」也得给一点，但不能盖过「急」。',
      '「急」+2，「存电」+1，合规 0，前三夜就过了。夜 4 急诊和仓库同分，急诊先切，备用电不够。比比两家的用电，那个旋钮该往哪头拧？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
