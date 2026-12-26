/* SPICE：静电纪元 — level mod-1: puzzle data (stage 'kernel', machine 'pages'). Story text: text/story.zh-CN.json, levels['mod-1'].
 * Design: docs/DESIGN-v22-mod.md §3.1. Guided, like seq-1. New idea: the same address means another room in every program,
 * and a door that is not there cannot be opened. The start is the one hall of the story: three programs, one table.
 * Par 6 rooms / 14 rights: three rooms of their own, one font, one lamp, the valve; nothing more than the work asks for. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;
  const hall = ['1w', '2w', '7w', '3w'];

  SPICE._levelDefs.push(level({
    id: 'mod-1', tier: 'mod', num: 1,
    title: '一人一间屋，谁也别串门',
    goal: '给三家各发一张页表：本子一家一间屋，该共用的页继续共用，无关的门全部关上，这样哪家发疯都伤不到别人。',
    mode: 'stage', stage: 'kernel', machine: 'pages',
    inputs: [], outputs: [], palette: [], tests: [],
    start: { pt: { seat: hall.slice(), ad: hall.slice(), vent: hall.slice() } },
    solution: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '-'], vent: ['5w', '2r', '7w', '3w'] } },
    par: { size: 6, speed: 14 },
    wrong: [
      { why: '全挤在一个大厅里：后写的盖掉先写的', fail: 'mixed', work: { pt: { seat: hall.slice(), ad: hall.slice(), vent: hall.slice() } } },
      { why: '本子分开了，权没收：座椅一发疯就涂花大家的字库', fail: 'hurt', work: { pt: { seat: ['1w', '2w', '7w', '3w'], ad: ['4w', '2w', '7w', '3w'], vent: ['5w', '2w', '7w', '3w'] } } },
      { why: '座椅还留着氧气阀的门', fail: 'hurt', work: { pt: { seat: ['1w', '2r', '7w', '3r'], ad: ['4w', '2r', '-', '-'], vent: ['5w', '2r', '7w', '3w'] } } },
      { why: '让路灯分了两间：呼吸机写在一间，座椅看的是另一间', fail: 'empty', work: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '-'], vent: ['5w', '2r', '7w', '6w'] } } },
      { why: '让路灯和呼吸机的本子放一间：「让路」盖掉了病人的数', fail: 'mixed', work: { pt: { seat: ['1w', '2r', '-', '5r'], ad: ['4w', '2r', '-', '-'], vent: ['5w', '2r', '7w', '5w'] } } },
      { why: '广告还留着一扇门，看得见呼吸机的本子', fail: 'seen', work: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '5r'], vent: ['5w', '2r', '7w', '3w'] } } },
      { why: '关过了头：座椅看不见让路灯', fail: 'shut', work: { pt: { seat: ['1w', '2r', '-', '-'], ad: ['4w', '2r', '-', '-'], vent: ['5w', '2r', '7w', '3w'] } } }
    ],
    unlocks: null,
    hints: [
      '三家写的是同一个地址编号。只要给每家一张自己的页表，同一扇门就可以通向不同的屋子。先看一看谁的本子被谁盖掉了。',
      '0 号门让三家各自通向一间空屋，权限设为读写；1 号门三家通向同一间字库，设为只读；氧气阀只有呼吸机要碰。点中任意一格，就能看到它是干什么用的。',
      '现在只剩 3 号门了。呼吸机在这里写「让路」，座椅从自己的 3 号门去读。两家得看见同一句话，屋号该怎么填？谁写谁看，权限也不一样。',
      '把座椅、广告和呼吸机的本子分别放在 1、4、5 号屋，各自读写。2 号屋字库三家都能只读，谁都不能改。7 号屋氧气阀只给呼吸机读写。3 号「让路灯」由呼吸机读写，座椅只读，广告不许进。'
    ],
    // guided (CONTRACT §6): the bubbles lead through rooms, font and valve; door 3 is left to the player (as hint 3 leaves it)
    tutorial: [
      { text: '现在三家共用同一张门牌，全挤在一个大厅里。先运行一次看看会出什么事。', target: 'run', until: 'ran' },
      { text: '你看座椅读回来的数不是自己写的。点广告的 0 号门，再点屋 4，给广告换一间屋。', target: 'cell:ad:0', until: 'work:ad0', keep: ['room:4'] },
      { text: '呼吸机也需要一间自己的屋子。点呼吸机的 0 号门，再点一间空着的屋子。', target: 'cell:vent:0', until: 'work:own', keep: ['room:5', 'room:6'] },
      { text: '字库谁都要看，但谁也不用修改它。把三家的 1 号门都设成「只读」。', target: 'cell:seat:1', until: 'work:font', keep: ['right:r'] },
      { text: '氧气阀只能由呼吸机操作，所以把座椅和广告的 2 号门都设成「不许进」。', target: 'cell:seat:2', until: 'work:valve', keep: ['right:-'] },
      { text: '最后剩下 3 号门：谁点亮让路灯，谁只看，谁不许碰？设好以后就点运行。', target: 'cell:ad:3', until: 'ran', keep: ['right:r', 'right:-'] }
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
