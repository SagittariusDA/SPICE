// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'can-1s1': { step: "由两个相等压降推回电阻比例并降低功耗", give: [/两(只|个)电阻.{0,5}(一样大|相等|相同)|阻值.{0,3}相等/i] },
  'can-1s2': { step: "推导 3 比 1 的权重与阻值方向", give: [/WIN.{0,6}(三倍|30 k)|ROOM.{0,6}10 k/i] },
  'can-2s1': { step: "用负载本身作一臂求串联电阻", give: [/2\s*kΩ|2000\s*Ω/i] },
  'can-2s2': { step: "在压降范围与静态功耗之间挑选阻值", give: [/330\s*Ω|两只.{0,4}330/i] },
  'can-3s1': { step: "判断允许电流通过的方向", give: [/IN.{0,5}接.{0,4}A\b|K.{0,4}接.{0,4}OUT/i] },
  'can-3s2': { step: "确定钳位二极管阴极方向以及输入串联限流", give: [/REF.{0,4}接.{0,4}K\b|K.{0,4}接.{0,4}REF/i] },
  'can-4s1': { step: "选择稳压管串联方向", give: [/BAT.{0,4}接.{0,4}K|K.{0,4}接.{0,4}BAT/i] },
  'can-4s2': { step: "在并联稳压支路中串入方向合适的普通二极管", give: [/D1\.A.{0,5}D2\.A|两个 A.{0,4}接/i] },
  'can-5s1': { step: "寻找发射极输出和独立的集电极供电", give: [/E.{0,4}接.{0,3}OUT|OUT.{0,5}接.{0,4}E\b/i] },
  'can-5s2': { step: "用共射极结构并限制基极电流", give: [/E.{0,3}接地.{0,8}C|C.{0,4}接.{0,4}OUT/i] },
  'can-6s1': { step: "保持信号极性同时恢复电平", give: [/(两[只块个]|2).{0,3}INV|INV.{0,5}串联/i] },
  'can-6s2': { step: "用一只 NMOS 和无源上拉调整下拉强度", give: [/栅极.{0,4}接.{0,3}IN|D.{0,4}接.{0,3}OUT/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
