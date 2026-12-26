// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'spi-1s1': { step: "确定放电时间常数并选择电阻电容档位", give: [/10\s*kΩ.{0,6}1\s*nF|R × C = 10/i] },
  'spi-1s2': { step: "改变电容在信号通路中的位置并选取脉冲宽度", give: [/IN.{0,4}串.{0,3}电容|电容.{0,3}串联/i] },
  'spi-2s1': { step: "判断负半周的导通方向", give: [/AC.{0,4}接.{0,3}K\b|OUT.{0,4}接.{0,4}A\b/i] },
  'spi-2s2': { step: "让滤波时间常数介于抑制纹波和建立读数之间", give: [/4\.7\s*kΩ.{0,6}1\s*nF|4700\s*Ω/i] },
  'spi-3s1': { step: "用外部信号直接驱动一级反相整形", give: [/IN.{0,4}接.{0,3}A\b|一(只|个)反相器/i] },
  'spi-3s2': { step: "从单级延迟和环的奇偶性求最短可振荡的级数", give: [/三(只|级|个)反相器|3\s*(只|级|个)/i] },
  'spi-4s1': { step: "既延时又保持极性的整形方案", give: [/(两|2)(只|级|个)反相器|再接一(个|只)/i] },
  'spi-4s2': { step: "由预充时间与释放后延时共同约束 RC", give: [/33\s*kΩ|3\.3\s*nF/i] },
  'spi-5s1': { step: "选择加负载的节点、振荡环级数和取样点", give: [/C.{0,3}接.{0,3}X1|33\s*pF/i] },
  'spi-5s2': { step: "在带负载的自激电路中确定两条反馈路径和时间常数", give: [/22\s*kΩ.{0,8}100\s*pF|47\s*kΩ.{0,8}47\s*pF/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
