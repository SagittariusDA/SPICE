// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'fpga-1s1': { step: "按两种函数填写表格，并为迟到的输入缩短路径", give: [/B.{0,4}换.{0,4}A|B.{0,4}第一/i] },
  'fpga-1s2': { step: "让两个卡高格落在两张表的共同有效区，再满足延迟", give: [/C.{0,3}B.{0,3}A.{0,3}D|A.{0,4}交换.{0,4}C/i] },
  'fpga-2s1': { step: "选出奇数拍并切换发送许可，在换图预算内复用片", give: [/K1.{0,4}MOVE.{0,5}T0|K2.{0,5}DARK/i] },
  'fpga-2s2': { step: "提取两种模式共同的时序，再用不同输入和选通条件复用它", give: [/K1.{0,4}T1.{0,6}T0|RX.{0,3}K1.{0,4}0110/i] },
  'fpga-3s1': { step: "选两路合适的线长，分别覆盖断开的两段脉冲", give: [/G1.{0,5}010000|G2.{0,5}000100/i] },
  'fpga-3s2': { step: "按电量分配不等长窗口，再对齐各路接通时间", give: [/G2.{0,4}延迟.{0,3}1|000110/i] },
  'fpga-4s1': { step: "按各节缺口安排单次充电，限制每拍缓冲和闸次数", give: [/B1.{0,6}40000000|B5.{0,6}00004000/i] },
  'fpga-4s2': { step: "满足预充、换板和瞬时电量限制，减少开闸次数", give: [/B6.{0,5}00101404|B5.{0,5}00040030/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
