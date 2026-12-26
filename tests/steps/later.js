// The last hint can point at a problem without printing the final connection, instruction or scheduling choice.
// Include the briefs, task introductions and previous pass cards through hints-steps.test.js.
'use strict';

module.exports.STEPS = {
  'cpu-1': { step: 'recognize MOV with NOR', give: [/MV\s*=\s*NOR|用或非门.{0,8}(?:MOV|MV)|OP1.{0,8}OP0.{0,6}或非/] },
  'cpu-2': { step: 'encode the immediate 3', give: [/1001\s*0000\s*0011|后四位.{0,4}0011/] },
  'cpu-3': { step: 'disable the S decoder for immediate data', give: [/NUM.{0,5}接.{0,5}OFF|OFF.{0,5}接.{0,5}NUM/] },
  'cpu-4': { step: 'join conditional and unconditional jump signals', give: [/LD\s*=\s*.*(?:OP|Z)|用或门.{0,10}接到?\s*LD/] },
  'cpu-5': { step: 'initialize the two-outputs-per-loop counter', give: [/MOV\s+R\d\s*,\s*#10|(?:初值|开头装|循环).{0,3}(?:10|十)(?:次|圈)/] },
  'cpu-6': { step: 'handle zero repetitions with a four-bit accumulator', give: [/(?:加十六次|加\s*16\s*次).{0,10}(?:等于|得到|就是|留下的是)\s*(?:0|零)/] },
  'cpu-7': { step: 'restore a before subtracting it from b', give: [/SUB\s+R1\s*,\s*R0|恢复.{0,5}再用\s*b\s*减\s*a/] },
  'vhdl-1': { step: 'put the CODE equality test on the shorter path', give: [/先.{0,4}CODE\s*=\s*0.{0,10}再.{0,4}CODE\s*=\s*KEY/] },
  'vhdl-2': { step: 'keep the lowest state while near overrides a bump', give: [/巡逻机还在.{0,10}冒.{0,8}(?:留在|回到)\s*(?:0|A2)/] },
  'vhdl-3': { step: 'time the outage and jitter', give: [/断网.{0,2}(?:六|6)\s*拍.{0,4}抖/] },
  'vhdl-4': { step: 'take the light before the register', give: [/灯.{0,3}接在?寄存器前(?:头|面)(?!还是)/] },
  'fpga-1': { step: 'get the late selector C close to the output', give: [/C\s*[,，和与跟]\s*A\s*(?:对调|互换)|C\s*接(?:到|在)?(?:第?一层|最靠近\s*Y)|CBAD/] },
  'fpga-2': { step: 'store K4 and K5 of the day the other way round, so that the night only changes wires', give: [/K4.{0,2}(?:和|跟|与|、).{0,2}K5.{0,8}反|K4\s*(?:=|改成|换成|填|存成)\s*(?:1000|或非|NOR)|K5\s*(?:=|改成|换成|填|存成)\s*(?:0010|DARK\s*且\s*非)/] },
  'fpga-3': { step: 'choose the final channel delay', give: [/G3.{0,5}延迟\s*(?:2|两)\s*档/] },
  'fpga-4': { step: 'place the first pulse on B2', give: [/第\s*0\s*拍.{0,8}(?:给|选|用)\s*B2|B2.{0,6}第\s*0\s*拍.{0,3}3/] },
  'mc-1': { step: 'interleave the two instruction streams', give: [/两块板.{0,6}(?:穿插|交替)(?:着|执行|排)|0[,， ]4[,， ]1[,， ]5[,， ]2[,， ]6/] },
  'mc-2': { step: 'divide four cells across cache lines', give: [/(?:手边|L1).{0,6}(?:2|两)行.{0,4}(?:2|两)格/] },
  'mc-3': { step: 'write back the modified copy on a remote read', give: [/独占.{0,8}(?:有人读|有人要数).{0,6}写回/] },
  'mc-4': { step: 'schedule the last two requests', give: [/0[,， ]1[,， ]2[,， ]3[,， ]5[,， ]4/] },
  'mod-1': { step: 'map the common page with different permissions', give: [/座椅.{0,6}3\s*号只读.{0,8}呼吸机.{0,5}可写|3r.{0,8}3w/] },
  'mod-2': { step: 'place the interrupt barrier before verification', give: [/关中断.{0,5}(?:放在|插在).{0,4}(?:比对|对账)前/] },
  'mod-3': { step: 'choose the height of the overlapping copy', give: [/搬.{0,6}(?:十|10)\s*行|(?:高度|高).{0,3}(?:十|10)\s*行/] },
  'mod-4': { step: 'assign the power demand a negative weight', give: [/用电.{0,4}(?:[-−]1|负一|调成负)/] },
  'mod-5': { step: 'order invalidation and the independent clock before the switch', give: [/先作废旧令.{0,6}再.{0,4}自己的钟|inv[,， ]clock[,， ]sw[,， ]unlock/] },
};
