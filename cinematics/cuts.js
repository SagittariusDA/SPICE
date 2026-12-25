// 24 fps. Time in seconds. The same source supplies the offline player and WebVTT.
(function (root) {
  'use strict';
  const cuts = [
    {
      id: '01-second-clock', title: '第二只钟', acts: 'I → II', after: 'alu-7', before: 'seq.intro',
      duration: 16, poster: 'two-clocks',
      cues: [
        [0.65, 3.46, 'Rewop', '全城的钟从今天起一起走。'],
        [3.95, 6.89, '小伏', '全城就一个钟？他打个响指，大家一块儿起床？'],
        [7.30, 10.75, 'Δ', '他有钟。CANCER 也得有一只，外加一本账。'],
        [11.38, 15.36, 'Latot 的批注', '让回路咬住自己的尾巴。两扇门，交叉接。']
      ]
    },
    {
      id: '02-tape-04', title: '第四盘磁带', acts: 'II → III', after: 'spi.outro', before: 'cpu.intro',
      duration: 18, poster: 'empty-chair',
      cues: [
        [0.65, 3.00, '', '全网同步日　黎明前'],
        [4.12, 8.16, '小伏', '等我把开关抢回来，再告诉你这回赢没赢。'],
        [9.32, 12.12, '', '同步日后第一周'],
        [13.22, 17.30, '磁带标签', '给坐在铁三角边上的那个人']
      ]
    },
    {
      id: '03-one-machine', title: '一台大机器', acts: 'III → IV', after: 'fpga.outro', before: 'mc.intro',
      duration: 17.5, poster: 'rooftop',
      cues: [
        [0.52, 3.58, '小伏', '屋顶挂稳了——落下来，全收进罐子里！'],
        [5.12, 7.60, '小伏', '满格了，全满格了！'],
        [8.34, 11.45, '小伏', '单打独斗算不动，那就别单打嘛。'],
        [12.02, 16.68, '小伏', '把所有人的板子串起来，凑台谁也拆不掉的大机器！']
      ]
    }
  ];
  if (typeof module !== 'undefined') module.exports = cuts;
  else root.SPICEInterludes = cuts;
})(globalThis);
