// What the player still has to decide after reading all three clues.
'use strict';
const STEPS = {
  'cpu-1s1': { step: "从四种运算的编码求出两根控制线的极性", give: [/OP2.{0,4}NOT|OP1.{0,4}F0/i] },
  'cpu-1s2': { step: "分两次选出原数、搬运数据或逻辑运算值", give: [/OP2.{0,4}(S|XRET)|OP1.{0,4}OP0.{0,4}NOR/i] },
  'cpu-2s1': { step: "将计数器的输出送入地址端并编码带立即数的指令", give: [/1101\s*0000\s*0111|0xD07/i] },
  'cpu-2s2': { step: "选择 D 的数据源并让暂停和复位各行其职", give: [/Q.{0,4}接.{0,3}D\b|RUN.{0,5}NOT/i] },
  'cpu-3s1': { step: "给两只三态门分配互斥的使能信号", give: [/SEL.{0,3}接.{0,3}EN|NOT.{0,5}EN/i] },
  'cpu-3s2': { step: "由 W 和 D 产生互斥写使能，另行选择读取端", give: [/W.{0,4}AND.{0,4}D|S.{0,4}接.{0,3}XR1/i] },
  'cpu-4s1': { step: "组合极性条件并用请求信号限制 PC 装载", give: [/Z.{0,4}XOR.{0,4}REV|XOR.{0,4}AND/i] },
  'cpu-4s2': { step: "保持上次运算的标志并合并有条件与无条件跳转", give: [/Z.{0,3}接.{0,3}D\b|CAL.{0,3}接.{0,3}E\b/i] },
  'cpu-5s1': { step: "选择输出、减一和检查终点的先后", give: [/OUT R0.{0,4}SUB|SUB R0.{0,5}JZ/i] },
  'cpu-5s2': { step: "把两次输出组成一轮并单独处理结束码", give: [/OUT #2.{0,6}OUT #11|MOV R\d,#12/i] },
  'cpu-6s1': { step: "不破坏押金实现翻倍，并循环读取下一组", give: [/ADD R0,R0|ADD R1,R1/i] },
  'cpu-6s2': { step: "让倒数的层号直接参与累加并在入圈前判断零层", give: [/ADD R0,R1.{0,6}SUB R1|SUB R1,#0/i] },
  'cpu-7s1': { step: "检验差值的高位，按符号选择保留或取相反数", give: [/AND R\d,#8|MOV R\d,#0.{0,6}SUB/i] },
  'cpu-7s2': { step: "重复减去盒容量，辨认越界并还原最后一次合法余数", give: [/AND R\d,#8|ADD R0,R1/i] }
};
module.exports = { STEPS, EXCEPTIONS: {} };
