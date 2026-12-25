// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'vhdl-1s1': { step: "按输入输出方向和位宽完成映射，保留编号零的相等判断", give: [/GO\s*<=|when CODE/i] },
  'vhdl-1s2': { step: "区分同宽的两路编号，组合失配、空站和复位条件", give: [/GO\s*<=|S1\s*<=/i] },
  'vhdl-2s1': { step: "分别给两台机器安排翻转及暂停条件", give: [/A0.{0,6}A1|B0.{0,6}B1/i] },
  'vhdl-2s2': { step: "利用航标相位逐档恢复，并保证巡逻机同时出现时先断电", give: [/B3.{0,5}A[01]|A2.{0,6}B3/i] },
  'vhdl-3s1': { step: "预置非零状态后覆盖两类复位故障", give: [/outage.{0,8}goodcode|rst.{0,5}shut/i] },
  'vhdl-3s2': { step: "构造两种相邻事件，并用规格允许的断言检查", give: [/online.{0,6}zero|jitter.{0,8}goodcode/i] },
  'vhdl-4s1': { step: "区分两本账输入和输出，单独选出告警写使能", give: [/OTHER.{0,6}BOOK2|log\s*\(ALM/i] },
  'vhdl-4s2': { step: "让单事件控制写入，并在双钥匙到位前锁存差异", give: [/ALM.{0,5}XOR.{0,5}WHO|K1.{0,6}NAND.{0,6}K2/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
