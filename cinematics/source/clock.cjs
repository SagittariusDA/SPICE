// The central clock, the workshop and the first piece of memory.
'use strict';
const { W,H,TAU,clamp,phase,ease,mix,mod,cache,box,oval,circle,pathD,line,text,gradient,glow,cover,shot,dust,petals,pulse } = require('./paint.cjs');

function city(c, t) {
  const push = t / 3.75;
  shot(c, 'skyline', 1.055 + push * push * .42, 836, 448 - push * push * 110);
  const beat = mod(t + .23), power = Math.exp(-beat * 4);
  cover(c, '#100e3e', .14 + .24 * push);
  glow(c, 1221, 68, 535, '#8fcaff', .24 + .22 * Math.sin(5 * t));
  // A clock pulse propagates from the eye and reaches each set of terraces in turn.
  c.save();
  c.translate(837, 170); c.globalCompositeOperation = 'screen';
  for (let j = 0; j < 3; j++) {
    const age = beat + j, x = 23 + age * (185 + age * 230), y = age * 133 + age * age * 32;
    c.globalAlpha = .8 * clamp(1 - age / 2.45);
    for (const [sz, clr] of [[9, '#fe52ff35'], [3, '#ff6ba995'], [1.3, '#fff9ff']])
      oval(c, 0, y, x, x * (.17 + age * .047), null, clr, sz);
    c.globalAlpha *= .48;
    oval(c, 0, y + 2, x * .94, x * (.16 + age * .046), null, '#feb1cb', 1.2);
  }
  c.restore();
  glow(c, 837, 170, 210, '#ff39b7', .28 + .72 * power);
  glow(c, 837, 170, 470, '#ff3fb4', .95 * power, 8);
  glow(c, 837, 170, 45, '#ffe3ff', power);
  for (const [x,y] of [[837,343],[664,384],[978,455],[562,487],[1121,478],[281,257],[1394,258],[531,357],[1176,357],[1175,630]]) {
    const lag = Math.hypot((x-836) * .35, (y-170)) / 430;
    glow(c,x,y,133,'#ffd37a', Math.exp(-mod(t + .23 - lag) * 5) * .92,38);
  }
  const rails = [
    [[92,704],[216,625],[306,563],[385,521],[458,479],[513,455],[542,440],[544,427],[523,413],[434,401]],
    [[1590,697],[1450,606],[1367,556],[1265,502],[1195,462],[1168,444],[1158,428],[1169,413],[1197,400]]
  ];
  for (const rail of rails) pulse(c, rail, mod(t * .72, 1.21), '#ffbd63', 8, .21);
  petals(c,t,42,220);
  // The beat momentarily colors the light in the entire city.
  glow(c,837,170,1200,'#f469de',.42 * ease(t,3.39,3.75));
}

function dialInk(c) {
  c.translate(310,310);
  c.lineJoin = c.lineCap = 'round';
  circle(c,0,0,292,null,'#603214',2);
  circle(c,0,0,286,null,'#603214',1.2);
  circle(c,0,0,183,null,'#915d36',.9);
  circle(c,0,0,178,null,'#915d36',1.4);
  for(let i=0; i<120; i++) {
    c.save(); c.rotate(i*TAU/120);
    const big = !(i%10), mid = !(i%2);
    line(c,[[0,-283],[0,big?-250:mid?-264:-275]],big?'#402013':'#603514',big?5:mid?2:.8);
    if(big) pathD(c,'M-5 -266 L0 -243 L5 -266Z','#422317');
    if(mid) line(c,[[0,-177],[0,big?-165:-172]],'#804521',big?3:1.2);
    c.restore();
  }
  for(let i=1;i<=12;i++) {
    const a=i*TAU/12;
    text(c,String(i),214*Math.sin(a),-214*Math.cos(a)+3,50,'#361f19','center','Georgia');
  }
  // A maker's mark, derived from the triangular chassis.
  pathD(c,'M-22 -103 L-1 -134 L19 -103Z M-10 -108 L0 -122 L8 -108 M-52 -109H-27 M26 -109H51',null,'#643519',2.7);
  text(c,'L E G',0,-80,18,'#562f1e');
  for (let s of [-1,1]) {
    line(c,[[s*10,109],[s*50,109],[s*57,102],[s*81,102]],'#885033',2);
    circle(c,s*7,109,3,'#67442a');
  }
}
function hand(c,angle,len,w,kind){
  c.save();c.rotate(angle);
  const path = 'M0 '+(-len)+' L'+w+' '+(-len+44)+' L'+(w*.53)+' -30 L'+(w*.85)+' 39 L0 59 L-'+(w*.85)+' 39 L-'+(w*.53)+' -30 L-'+w+' '+(-len+44)+'Z';
  c.shadowColor='#361700a8'; c.shadowOffsetX=-4; c.shadowOffsetY=7; c.shadowBlur=6;
  if(kind===2) {
    box(c,-1.9,-len,3.8,len+85,'#ab251b',1);circle(c,0,68,12,'#c13e1e','#63210f',2);
    c.shadowColor='transparent';circle(c,0,68,6,'#f3a948');
    pathD(c,'M0 -282L-5 -251L5 -251Z','#af2922','#731900',.8);
  } else {
    pathD(c,path,gradient(c,-w,0,w,0,'#192139','#565670','#172137','#080d1e'),'#120c16',2.5);
    c.shadowColor='transparent';
    line(c,[[0,-len+28],[0,-45]],'#efb65c',2);
    circle(c,0,-len+45,w*.47,'#eaa851','#edce82',1);
  }
  c.restore();
}
function clock(c,t){
  const pan=ease(t,0,3.4);
  shot(c,'dial',1.12+.165*pan,896-173*pan,454);
  const k=mod(t+.105), tick=Math.floor(t+.105)+ease(k,0,.089)+.14*Math.sin(k*48)*Math.exp(-k*14);
  const beat=Math.exp(-k*5.8), set=ease(t,2.85,3.04);
  c.save(); c.translate(588,446);
  c.globalCompositeOperation='multiply';c.drawImage(cache('ink',dialInk,620,620),-310,-310);c.restore();
  c.save();c.translate(588,446);
  // The clockwork jumps on each escapement release. Slight damped overshoot.
  hand(c,TAU*(5+(59+(57+tick)/60)/60)/12,157,13,0);
  hand(c,TAU*(59.91+tick/34)/60,249,9,1);
  hand(c,TAU*(57+tick)/60,276,2,2);
  circle(c,0,0,21,'#28202a','#532f11',2);
  circle(c,0,0,16,gradient(c,-14,-13,12,9,'#ffce64','#fff8ae','#d8751a','#351805'),'#ffc761',2);
  circle(c,0,0,6,'#4b2811'); circle(c,2,-4,2,'#fff7c6');
  // Specular reflection on the clock glass.
  c.beginPath(); c.arc(-6,5,301,0,TAU); c.clip();
  const x=-714+215*t;
  box(c,-320,-320,650,650,gradient(c,x,-52,x+370,68,'#d5ecff00','#fffaf136','#fefff526','#fdfcff00'));
  c.restore();
  glow(c,986,146,93,'#f647dd',beat);
  glow(c,1355,538,182,'#ff7624',.3+.68*beat,73);
  glow(c,1355,538,289,'#ffc772',beat,9);
  line(c,[[1365+beat*11,510],[1365+beat*11,557]],'#ffecc1',3);
  for(let j=0;j<2;j++) {
    const a=(j+k)*.52; c.save();c.globalAlpha=(1-a)*.64;
    circle(c,1148,577,35+140*a,null,'#ffb665',1.6);c.restore();
  }
  glow(c,594,160,150,'#ffbc5e',set);
  glow(c,577,207,534,'#ffb752',.24*beat);
  dust(c,t,108);
}

function duo(c,t){
  const k=ease(t,0,4);
  shot(c,'two-clocks',1.015+.16*k,836+76*k,470-53*k);
  const wave=Math.exp(-mod(t+.34)*5.4);
  glow(c,944,163,115,'#fa1cc4',.76*wave);
  glow(c,899,423,112,'#ffa125',wave,42);
  glow(c,554,416,92,'#ff7300',.6*wave);
  glow(c,671,184,90,'#ffa309',.22+.32*Math.sin(t*4)**2);
  glow(c,768,232,64,'#ffb516',.32);
  const flash=Math.exp(-Math.abs(t-2.79)*8);
  glow(c,940,140,450,'#58b9ff',.6*flash);
  glow(c,1259,231,711,'#ffb253',.09+.12*Math.sin(1.2*t)**2);
  // One blink, with hand-inked eyelids and lashes in the coordinates of the painting.
  const blink = ease(t,1.16,1.26) * (1-ease(t,1.31,1.43));
  if(blink>.015){
    c.save(); c.globalAlpha = clamp(blink*5);
    // Each eyelid follows the curvature of the eye, with a thin line under the lashes.
    const skin=gradient(c,1216,341,1211,383,'#de794c','#f69662','#ffac75');
    const y1=mix(342,382,blink),y2=mix(338,386,blink),end=mix(375,382,blink);
    pathD(c,'M1206 368 Q1216 333 1236 344 Q1259 347 1274 384 L1261 '+end+
      ' C1244 '+y2+' 1220 '+y1+' 1206 368Z',skin);
    pathD(c,'M1206 368 C1220 '+(y1-2)+' 1244 '+(y2-3)+' 1261 '+(end-2)+
      ' Q1265 '+(end+1)+' 1274 '+(end-2)+' Q1266 '+(end+4)+' 1257 '+(end+3)+
      ' C1244 '+(y2+5)+' 1220 '+(y1+4)+' 1206 368Z','#301116');
    for(let j=0;j<3;j++) {
      const y=end-3+j*2;
      pathD(c,'M1257 '+y+' q8 -1 12 -4 q-2 4 -9 7Z','#301116');
    }
    pathD(c,'M1215 354 Q1230 333 1250 353',null,'#a44829',1.2);
    const a=mix(302,345,blink),b=mix(314,351,blink);
    pathD(c,'M1138 340 L1139 323 Q1150 298 1166 320 Q1174 332 1167 352 C1167 '+b+' 1146 '+a+' 1138 340Z',
      gradient(c,1161,310,1153,348,'#b85534','#e88155','#ffb17c'));
    pathD(c,'M1133 333 L1141 337 C1149 '+(a-3)+' 1169 '+(b-2)+' 1167 352 C1160 '+(b+4)+' 1152 '+(a+5)+' 1140 341Z','#2b1215');
    c.restore();
  }
  // Light runs across the blueprints and reaches the pencil point.
  const p=phase(t,2.09,3.81);
  const trace=[[720,839],[757,841],[794,823],[871,824],[890,837],[926,836],[969,811],[1025,811],[1042,792],[1183,792]];
  if(p>0) {
    line(c,trace,'#c261344f',4,p);
    pulse(c,trace,p*1.05,'#ff9443',10,.24);
    glow(c,1183,792,230,'#ffc16a',ease(p,.84,1));
  }
  dust(c,t,88);
}

const reset=[[352,242],[723,242]], set=[[352,646],[723,646]];
const high=[[1015,291],[1313,291]], low=[[1015,597],[1313,597]];
const feedbackA=[[1119,291],[1119,358],[595,513],[595,548],[723,548]];
const feedbackB=[[1119,597],[1119,531],[595,376],[595,340],[723,340]];
const ink='#223557', blue='#2c5680', red='#ba3221';
function gate(c,y) {
  c.save();c.translate(693,y);
  pathD(c,'M0 -91 Q70 0 0 91 L98 91 Q197 91 262 0 Q197 -91 98 -91Z','#f6e3c4',ink,6);
  pathD(c,'M23 -73 L114 -73 Q178 -66 219 -20',null,'#6e7787',1.5);
  circle(c,282,0,20,'#f8deba',ink,6);
  line(c,[[302,0],[322,0]],ink,6);
  c.restore();
}
function sketchBase(c) {
  c.lineJoin=c.lineCap='round';
  const light='#3652736b';
  for(const x of [352,595,693,1015,1119,1313]) {
    line(c,[[x,154],[x,734]],light,1);
    line(c,[[x-6,166],[x+6,154]],blue,1.45);
  }
  for(const y of [154,291,445,597,734]) line(c,[[283,y],[1391,y]],light,1);
  for (const p of [reset,set,high,low]) line(c,p,ink,5);
  for (const y of [291,597]) {
    gate(c,y);
    circle(c,1119,y,7,ink);
    circle(c,1313,y,17,'#e7d2bc',ink,4);
  }
  for(const [ch,y] of [['R',242],['S',646]]) {
    circle(c,352,y,12,'#f9e7c8',ink,4); text(c,ch,300,y,47,ink);
  }
  text(c,'Q',1373,291,47,ink); text(c,'Q',1373,597,47,ink);
  line(c,[[1356,568],[1390,568]],ink,4);
  c.save(); c.translate(244,142); c.rotate(-.05);
  pathD(c,'M-20 -16H20V15H-20Z M20 -8H27V8H20 M-11 0H11 M0 -9V9',null,blue,3);
  c.restore();
  // Drafting marks in graphite.
  for (let k=0;k<5;k++) {
    line(c,[[294+k*14,789],[307+k*14,769]],light,1.8);
    line(c,[[1311+k*14,123],[1323+k*14,103]],light,1.8);
  }
  const r=28;
  circle(c,1362,737,r,null,blue,1.3);
  pathD(c,'M1343 737 H1350 V726 H1360 V747 H1370 V736 H1382',null,blue,2.5);
}
function pencil(c, x, y, tilt, cool) {
  c.save(); c.translate(x,y); c.rotate(tilt);
  c.shadowColor='#280e077d'; c.shadowBlur=14; c.shadowOffsetX=-22; c.shadowOffsetY=28;
  pathD(c,'M0 0 L-16 72 L-16 820 H16 V72Z','#e59c4e','#58261a',1.5);
  c.shadowColor='transparent';
  pathD(c,'M0 0 L-14 70 L-5 64 L4 70Z','#fce8b8');
  pathD(c,'M0 0 L-4 20 Q1 16 4 20Z',cool?'#163156':'#731c20');
  pathD(c,'M-16 72 Q-10 54 -5 72 V830 H-16Z',cool?'#213968':'#9b1e1e');
  pathD(c,'M-5 72 Q2 55 8 72 V830 H-5Z',cool?'#35669e':'#ea3d26');
  pathD(c,'M8 72 Q12 61 16 72 V830 H8Z',cool?'#1b2b57':'#791517');
  line(c,[[-5,73],[-5,816]],cool?'#7ed0fe':'#ff9664',2);
  c.restore();
}
function sketch(c,t) {
  const z=ease(t,0,4.5);
  shot(c,'paper',1.23-.21*z,903-67*z,445+24*z);
  c.drawImage(cache('sketch',sketchBase),0,0);
  const a=ease(t,.18,1.38), b=ease(t,1.8,2.94);
  let tip=line(c,feedbackA,red,6,a);
  if(t>1.38 && t<1.8) tip=[723,548];
  if(b>0) {
    if(b>.48) line(c,feedbackB,'#ffe6c7',16,Math.min(b,.62),.48);
    tip=line(c,feedbackB,blue,5.7,b);
    circle(c,1119,597,7,blue);
  }
  // S is momentary. Q stays high when S returns to zero.
  const press=ease(t,3.02,3.13)*(1-ease(t,3.79,3.98));
  const hold=ease(t,3.22,3.38);
  if(press>0){
    c.save(); c.globalAlpha=press;line(c,set,red,6);circle(c,352,646,9,red);c.restore();
  }
  if(hold>0) {
    c.save(); c.globalAlpha=hold; line(c,high,red,6);
    circle(c,1119,291,8,red);
    circle(c,1313,291,18,'#f6441a','#8e281c',4);circle(c,1308,286,6,'#ffd09e');
    glow(c,1313,291,97,'#ff6821',.93);c.restore();
    pulse(c,feedbackA,(t-3.36)*1.1,'#ff4c00',14,.26);
  }
  if(t<3.46){
    if(t<1.83) {
      const up=ease(t,1.38,1.83);
      pencil(c,tip[0]-140*up,tip[1]+530*up,-.56-.12*Math.sin(t*2.3),false);
    }
    if(t>1.39) {
      const up=1-ease(t,1.39,1.8)+ease(t,2.94,3.43);
      const [x,y]=t<1.8 ? feedbackB[0] : tip;
      pencil(c,x+up*793,y+up*322,-.51-.11*Math.sin(t*2.3),true);
    }
  }
  glow(c,1366,123,565,'#ffad31',.18+.08*Math.sin(t*.83));
  dust(c,t,48);
}
module.exports = [[0,city], [3.75,clock], [7,duo], [11,sketch]];
