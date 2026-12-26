// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'mod-1s1': { step: "让两个观察者共享状态页，同时隔离写权限", give: [/3r.{0,4}3r|3 号门.{0,5}屋 3/i] },
  'mod-1s2': { step: "在私有页隔离之外回收多出的只读能力，合并可共享的页", give: [/4w 6r|1w 6r|2w 6r/i] },
  'mod-2s1': { step: "满足回执顺序并缩短不可中断的检查区间", give: [/logB.{0,5}logA|关中断.{0,5}对账.{0,5}看点头/i] },
  'mod-2s2': { step: "在日志前后分别保护拒绝路径和实际动作，满足八张卡的空间", give: [/nod.{0,4}log|nod.{0,10}cli.{0,10}nod/i] },
  'mod-3s1': { step: "选择覆盖先后和矩形边界，并在命令数与行耗时之间取舍", give: [/FILL 2,4|CLEAR 3,5/i] },
  'mod-3s2': { step: "构造最小重复单元，利用重叠复制扩展到五层", give: [/COPY 3,3|10x11|10×11/i] },
  'mod-4s1': { step: "从过早和过晚的反例求出合适的相对权重", give: [/1[,， ]+1[,， ]+0[,， ]+0|急.{0,3}存电.{0,3}相等/i] },
  'mod-4s2': { step: "把耗电放在正确的方向上，平衡供电余量与期限", give: [/1[,， ]+1[,， ]+[−-]1[,， ]+0|用电.{0,3}[−-]1/i] },
  'mod-5s1': { step: "在限压无余量的条件下排齐依赖并缩小权限", give: [/clamp.{0,3}count.{0,3}sum|限压.{0,3}清点.{0,3}求和/i] },
  'mod-5s2': { step: "沿两条共同到期的依赖倒排工序，处理新增收尾依赖", give: [/vote.{0,3}count.{0,3}books.{0,3}sum|patch.{0,4}clamp.{0,4}bank/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
