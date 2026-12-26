// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'seq-1s1': { step: "判定哪个输入置位、哪个输出表示等待", give: [/BELL.{0,5}(接|送入)\s*S\b|\bQ\b.{0,5}接\s*WAIT/i] },
  'seq-1s2': { step: "为复位构造低烟感许可，不把两路同时置高", give: [/R\s*(与|AND|[&∧])\s*(非|NOT|!)\s*S|S\s*取反.{0,8}(与|AND)/i] },
  'seq-2s1': { step: "把保持信号转换为低有效使能", give: [/HOLD.{0,5}(接|经过|送进)\s*NOT|HOLD.{0,3}取反/i] },
  'seq-2s2': { step: "挑出两输入不等时亮的门并比较原始信号和存储值", give: [/(D.{0,6}Q|Q.{0,6}D).{0,7}(异或|XOR)|XOR.{0,5}接/i] },
  'seq-3s1': { step: "选择在数据通道上反相", give: [/NOT.{0,7}接.{0,3}DFF|D.{0,5}接.{0,4}NOT/i] },
  'seq-3s2': { step: "第二级输入接收前级旧值", give: [/Q.{0,5}接.{0,6}D\b|DFF.{0,4}串联/i] },
  'seq-4s1': { step: "区别写使能和时钟", give: [/STAMP.{0,4}接.{0,4}LD/i] },
  'seq-4s2': { step: "把两份许可合成写使能", give: [/A.{0,4}B.{0,6}(AND|与门)|AND.{0,6}LD/i] },
  'seq-5s1': { step: "挑出计数器正确的分频输出", give: [/Q1.{0,6}WEST|WEST.{0,5}Q1/i] },
  'seq-5s2': { step: "把状态 2 与外部复位合成装入条件", give: [/Q1.{0,8}(OR|或门|RST)|RST.{0,8}Q1/i] },
  'seq-6s1': { step: "区分地址选择与写许可并对应位序", give: [/A.{0,5}接.{0,5}A.{0,8}WE.{0,6}WE|DI1.{0,5}DO1/i] },
  'seq-6s2': { step: "推导有地址条件的写使能", give: [/REC.{0,8}(与|AND).{0,10}KEY|A.{0,4}取反.{0,5}或/i] },
  'seq-7s1': { step: "选择累加器加法码和使能", give: [/F1.{0,5}(VDD|接高)|F1F0.{0,4}10/i] },
  'seq-7s2': { step: "用零标志和出库信号构成禁止条件", give: [/NAND.{0,6}EN|Z.{0,5}OUT.{0,6}(与非|NAND)/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
