// After midnight. No overlays, lamps or movement on the chassis.
'use strict';
const { W,H,TAU,mod,phase,ease,clamp,mix,rand,cache,media,box,oval,circle,pathD,line,text,gradient,glow,cover,shot,dust,rain } = require('./paint.cjs');
function beyond(c) {
  c.save();
  c.filter='blur(8px) saturate(54%)';
  c.drawImage(media.skyline,-1010,21,3720,2094);
  c.restore();
  box(c,0,0,W,H,gradient(c,0,0,0,H,'#07142bb3','#0614374f','#0b183fd8'));
  const r=rand(813);
  for(let i=0;i<170;i++) {
    const x=r()*W,y=515+r()*514;
    const a=(.04+r()*.12);
    c.globalAlpha=a;
    circle(c,x,y,3+r()*19,i%5===0?'#ffe4b7':'#a5dfff');
  }
  c.globalAlpha=1;
}
function drop(c,x,y,r,h) {
  if(y>1050||y< -160)return;
  c.save();c.translate(x,y);c.scale(r/10,h/10);
  pathD(c,'M-9 5 Q-11 -4 0 -13 Q10 -4 9 4 Q7 12 0 12 Q-8 11 -9 5Z','#05143179','#cde9ff64',.7);
  pathD(c,'M-7 2 Q-6 10 5 5 Q1 13 -6 8Z','#adc7e3ad');
  oval(c,-1,-6,1.7,2.5,'#dfeeffd9');c.restore();
}
function throughGlass(c,t) {
  // Stationary droplets, rivulets with a short acceleration and rain behind the pane.
  const k=ease(t,0,3.8);
  shot(c,null,1.21-.19*k,853-16*k,462+6*k);
  c.drawImage(cache('beyond',beyond),0,0);
  glow(c,851,398,154,'#fd45ba',.25+.15*Math.sin(t*1.3));
  rain(c,t,770,-.16,.75);
  const r=rand(29);
  for(let i=0;i<560;i++) {
    const x=r()*W, y=r()*H, z=r()**3, vel=41+r()*182;
    const j=mod(t+r()*8.8,8.8);
    const d=vel*Math.max(0,j-5.35)**1.58;
    const v=mod(y+d,H+90);
    const p=x+z*3*Math.sin(v*.03);
    if(d>.4 && z>.13){
      const from=Math.max(0,v-d-18);
      const pts=[];
      for(let a=v;a>Math.max(from,v-185);a-=12)pts.push([x+z*3*Math.sin(a*.03),a]);
      if(pts.length>1) {
        line(c,pts,'#09132f4a',z*9);
        line(c,pts,'#c7f9ff33',z*2);
      }
    }
    const radius=1+z*6;
    if(radius<2.2)circle(c,p,v,radius,'#c5e9ff78');
    else drop(c,p,v,radius,radius+Math.min(6,d*.08));
  }
  // Slats in the basement transom. A faint reflection from a single work light.
  for(const y of [115,727]){
    const pts=[[-100,y],[1800,y+102]];
    line(c,pts,'#01091bbf',65);line(c,pts,'#081228',49);
    line(c,[[-100,y-24],[1800,y+78]],'#6383aa',4);
    line(c,[[-100,y-19],[1800,y+83]],'#2d475b',3);
    line(c,[[-100,y+19],[1800,y+121]],'#b2946142',2.4);
  }
  const v=185-65*k;
  box(c,v,0,59,H,gradient(c,v,0,v+59,0,'#061124','#172e4d','#0e1630','#040919'));
  line(c,[[v+57,0],[v+57,H]],'#7996bd',2);
  glow(c,1518,698,399,'#ffc665',.11);
  glow(c,1508,606,265,'#eebe65',.24,119);
  // A first large drop falls in front of the eye.
  const a=phase(t,.65,3.05);
  const y=190+a*a*807;
  line(c,[[882,177],[881,Math.min(323,y)],[881+Math.sin(t*4),Math.min(489,y)],[880,y]],'#d3f1ff33',5*a);
  drop(c,880,y,8+a*3,10+a*13);
}
function basement(c,t) {
  const pull=ease(t,0,5.15);
  shot(c,'empty-chair',1.145-.133*pull,913-77*pull,496-26*pull);
  c.save();
  const p=pathD(c,'M343 0 H1247 V245 L338 199Z');
  c.clip(p);rain(c,t,665,-.095,.75);
  for(let i=0;i<38;i++){
    const x=354+i*23.1;
    const y=mod(i*798.3+t*(28+17*Math.sin(i*2.091)),230);
    line(c,[[x,y-36],[x,y]],'#caeeff42',1.3);
    drop(c,x,y,1.7,3);
  }
  c.restore();
  // The shutter shadows cross the window, the drawer fronts and the floor only.
  const pass=ease(t,.18,3.72);
  c.save();
  c.clip(pathD(c,'M550 0H1295V337L1089 376L907 366L891 525L645 534L590 460Z'));
  const pos=1481-1108*pass;
  box(c,450,0,980,555,gradient(c,pos-117,0,pos+176,51,'#9fcfff00','#8bd2ff27','#9fcfff00'));
  c.restore();
  glow(c,1059,501,217,'#ff8b32',.2+.038*Math.cos(t*3.55));
  glow(c,1540,89,99,'#ffc271',.14);
  const water=mod(t+.14,2.25);
  const fall=phase(water,1.1,1.64);
  if(water<1.64)drop(c,1028,523+fall*fall*274,1.6+2*ease(water,.1,.9),2+5*ease(water,.1,1.1));
  if(water>1.64){
    const k=phase(water,1.64,2.24);
    oval(c,1028,797,5+34*k,2+6*k,'#5a332129');
    c.save();c.globalAlpha=1-k;oval(c,1028,797,40*k,8*k,null,'#ffe1ae',1.3);c.restore();
    for(const v of [-20,-8,6,18]) {
      const y=796-80*k+165*k*k;
      if(y<797)circle(c,1028+v*k*2,y,1.7,'#ffe9af');
    }
  }
  // A tear trembles under her eye. It catches the desk light, not the grid's.
  const tear=ease(t,.55,4.28);
  const [x,y]=line(c,[[1285,516],[1287,527],[1290,533],[1291,545],[1295,554]],'#f5dbbd6f',1,tear);
  drop(c,x,y,1.8+1.5*tear,3+1.8*tear);
  for(let i=0;i<5;i++){
    const s=mod(t*.66+i*.17);
    c.save();c.globalAlpha=.27*(1-s);
    oval(c,527+i*26,650+i*15,4+46*s,1+6*s,null,'#a4ddff',1.1);c.restore();
  }
  c.save(); c.clip(pathD(c,'M665 0 H1672 V941H665Z'));dust(c,t,44,'#d3eafa');c.restore();
}

// A real paper leaf in projection. Front and back use separate ink drawings.
// The stamped margin marks count the days without showing a date in the game UI.
function sheet(c,n) {
  c.lineCap='round';c.lineJoin='round';
  const r=rand(78+n),ink='#32506a',rust='#a1452b';
  box(c,0,0,548,718,gradient(c,0,0,548,220,'#b49069','#f2dbad','#fae8c5','#ebd3aa'),8,'#644931',3);
  for(let y=107;y<668;y+=24)line(c,[[47,y],[508,y]],'#2b576b3d',1);
  line(c,[[70,29],[70,680]],'#bd4a3b60',1.5);
  for(let i=0;i<3300;i++)box(c,r()*548,r()*718,1.1,r()*2,'#61381d12');
  for(let i=0;i<n+1;i++)line(c,[[99+13*i,66],[105+13*i,41]],rust,3.5);
  line(c,[[82,80],[510,80]],ink,1.3);
  text(c,'0'+(n+1),496,55,24,ink,'right');
  // The binary notes are rough addresses and data, with no literal narration in the image.
  for(let row=0;row<6;row++){
    let str=(Math.max(n,0)*16+row).toString(16).padStart(2,'0').toUpperCase()+'   ';
    for(let b=0;b<8;b++)str+=r()>.54?'1 ':'0 ';
    c.save();c.translate(91,488+row*24);c.rotate((r()-.5)*.018);
    text(c,str,0,0,21,ink,'left','Consolas',400);c.restore();
    line(c,[[391,490+row*24],[408,484+row*24],[413,492+row*24],[451+r()*39,485+row*24]],'#48483c9f',1.4);
  }
  if(n===6){
    // A cassette outline beside a pencilled pointer to the bottom of the archive box.
    c.save(); c.translate(277,278);c.rotate(-.085);
    box(c,-138,-88,276,176,'#f2deb9',10,ink,4);
    box(c,-115,-33,230,75,null,8,ink,3);
    for(let s of [-1,1]) {
      circle(c,69*s,3,26,null,ink,4);circle(c,69*s,3,15,null,ink,2);
    }
    box(c,-32,-10,64,23,null,3,ink,2);
    text(c,'04',-94,-60,25,rust);
    line(c,[[-94,85],[-86,58],[87,58],[94,85]],ink,3);
    c.restore();
    pathD(c,'M406 167C524 222 505 378 389 407 M408 380L384 408L422 422',null,rust,4);
  } else {
    const x=214+(n%2)*45,y=234;
    for(let i=0;i<8;i++) {
      const left=110+r()*66,right=443+r()*49,dy=y+i*19;
      line(c,[[left,dy-21],[left+17,dy-21],[left+39,dy],[x,dy]],ink,1.9);
      line(c,[[x+140,dy],[right-28,dy],[right,dy-11]],ink,1.9);
      circle(c,left,dy-21,3,ink);
    }
    box(c,x,y-17,140,172,'#f7e4bf',1,ink,3);
    circle(c,x+18,y,5,null,ink,2);
    pathD(c,'M92 177H132V143H197V177H234V143H293V177H335V143H397V177H482',null,ink,3);
    text(c,n===-1?'SR':['ALU','PC','R0','R1','IR','ROM'][n],x+70,y+66,35,ink);
    const yy=428;
    line(c,[[113,yy],[465,yy],[457,yy+6],[466,yy],[457,yy-7]],rust,3);
  }
  for(let k=0;k<4;k++) {
    const x=90+k*67;
    line(c,[[x,660],[x+9,655],[x+12,663],[x+27,659],[x+29,662],[x+53,659]],'#754331aa',1.6);
  }
}
function notebook(c,t) {
  const a=ease(t,0,3.9);
  shot(c,'paper',1.18+.17*a,827+132*a,469-25*a);
  cover(c,'#0f1c46',.39-a*.19);
  c.translate(834,448); c.rotate(-.035);
  c.shadowColor='#090f21b8';c.shadowBlur=31;c.shadowOffsetX=-18;c.shadowOffsetY=25;
  box(c,-590,-384,1180,785,'#483329',18,'#161424',6);c.shadowColor='transparent';
  box(c,-580,-375,1160,760,'#6b3d26',13,'#c89157',3);
  box(c,-580,-375,1160,760,null,11,'#291916',1.5);
  box(c,-53,-375,106,761,'#452b1c');
  for(let i=6;i>0;i--)for(const x of [-558,9])box(c,x, -359+i*3,549,717,'#e4cfa6',6,'#7b5c43',1);
  const leaf = n => cache('leaf'+n, b=>sheet(b,n),548,718);
  const turn=Math.min(6,Math.max(0,(t-.23)/.478)), n=Math.floor(turn), f=turn-n;
  const old=n-1;
  c.drawImage(leaf(old),-557,-359);
  c.drawImage(leaf(Math.min(6,n+1)),9,-359);
  if(n<6) {
    // Rotate a flexible paper leaf around the spine. Its outside edge lags the binding.
    const theta=Math.PI*ease(f,0,.94), facing=theta<Math.PI/2;
    const front=leaf(n),shade=Math.sin(theta);
    c.save();
    const sx=Math.cos(theta)*337;
    c.globalAlpha=.44*shade;
    box(c,sx-283,-359,566,718,gradient(c,sx-283,0,sx+283,0,'#2a140e00','#301b09c9','#2a140e00'));c.restore();
    const pieces=36;
    for(let i=0;i<pieces;i++){
      const s=i/pieces, e=(i+1)/pieces;
      const xyz=u=>{
        const angle=theta-.29*shade*u;
        return [Math.cos(angle)*(9+u*548),Math.sin(angle)*u*548];
      };
      const [x,z]=xyz(s), [xx,zz]=xyz(e);
      const d=Math.abs(xx-x);
      if(d<.25)continue;
      const k=1+z*.00018, w=d+1.3;
      const start=xx>x ? x : xx;
      const from=xx>x ? s : 1-e;
      c.drawImage(front,from*548,0,548/pieces,718,start,-359*k-zz*.034,w,718*k);
      c.save(); c.globalAlpha=shade*(.28+Math.abs(.28-s)*.17);
      box(c,start,-359*k-zz*.034,w,718*k,facing?'#6d492f':'#fff2c8');
      c.restore();
    }
  }
  box(c,-110,-359,220,718,gradient(c,-110,0,110,0,'#281a1000','#38281a37','#27180f8c','#57372629','#27180000'));
  for(let i=0;i<9;i++){
    const y=-305+i*76;
    for(let s of [-1,1])circle(c,s*33,y,8,'#281817');
    line(c,[[-34,y+2],[34,y+2]],'#2c2018',12);
    line(c,[[-33,y],[33,y]],gradient(c,-34,0,34,0,'#3a3027','#c59d5e','#ffdfac','#986035','#6a4835'),9);
    line(c,[[-15,y-3],[17,y-3]],'#ffe1a3',2);
  }
  glow(c,477,-365,735,'#ffe0a3',.15+.29*a);
  dust(c,t,33);
}

function reel(c,x,y,radians) {
  c.save(); c.translate(x,y);
  circle(c,0,0,52,gradient(c,-20,-45,30,43,'#e9c294','#fff2d2','#c89878','#ffdbb4'),'#c59d80',1.4);
  circle(c,0,0,45,'#171016','#a87658',2);
  c.rotate(radians);
  for(let i=0;i<6;i++) {
    c.rotate(TAU/6);
    pathD(c,'M-9 -47 L-8 -34 Q0 -30 8 -34 L10 -47Z','#f7d5a9','#b5815f',1.3);
    line(c,[[-7,-34],[6,-34]],'#fff4d9',2);
    pathD(c,'M12 -32L20 -28L16 -17L8 -20Z','#584737','#362121',1);
  }
  circle(c,0,0,25,gradient(c,-27,-8,21,19,'#33211b','#684e42','#281e1e'),'#140e15',1.5);
  circle(c,0,0,14,'#130f16','#8e6952',1);
  circle(c,0,0,6,'#806650','#241412',2);
  line(c,[[-3.5,-3],[3.5,3]],'#170e18',2.5);
  c.restore();
}
function cassette(c,t) {
  const press=ease(t,2.48,2.64), k=ease(t,0,4.9);
  const spin= Math.max(t-2.58,0) * ease(t,2.58,2.82);
  const push = ease(t,3.04,5.42);
  shot(c,'cassette',1.015+.066*k+.185*push,828+4*k,470+20*k-68*push);
  // Ink on the physical label. Anything the audience needs translated lives in the VTT.
  c.save(); c.translate(836,283);c.rotate(-.012); c.globalCompositeOperation='multiply';
  const ink='#3a2b25';
  text(c,'TAPE-04',-345,1,63,ink,'left');
  line(c,[[-347,34],[-94,34]],'#a43019',3);
  for(let i=0;i<24;i++){
    const x=-36+i*7;
    line(c,[[x,-4],[x,i%5===0?11:4]],'#a36d4d',1.8);
  }
  // A pencilled triangle and the low empty stool, matching the preceding shot.
  pathD(c,'M177 28L214 -29L258 25L176 28 M187 13L246 12',null,ink,4);
  line(c,[[210,19],[222,19]],ink,2.8);
  oval(c,308,-4,30,9,null,ink,3.2);
  pathD(c,'M278 -4L279 4Q307 18 338 4V-4 M287 6L281 30 M330 6L337 30 M309 10L309 24',null,ink,3);
  c.restore();
  reel(c,633,420,-spin*2.78); reel(c,1036,420,-spin*3.71);
  // Re-ink the meter and drive its needle from rest with a damped spring.
  c.save(); c.translate(1420,274);c.rotate(-.036);
  box(c,-52,-40,104,82,gradient(c,0,-41,0,42,'#dd9a55','#ffe9a4','#ffc263'),7,'#a46134',1.5);
  c.translate(2,44);
  c.beginPath();c.arc(0,0,57,-2.44,-.78);c.strokeStyle='#662d15';c.lineWidth=1.8;c.stroke();
  for(let i=-8;i<9;i++){
    c.save();c.rotate(i*.093);
    line(c,[[0,-54],[0,-(i%4===0?69:62)]],i>4?'#bd391a':'#662d15',1.5);
    c.restore();
  }
  c.save();
  c.rotate(-.705+press*(.68-.37*Math.exp(-spin*5)*Math.cos(spin*21)+.046*Math.cos(spin*14)));
  line(c,[[0,0],[0,-66]],'#bb351a',3);
  c.restore();
  pathD(c,'M-12 0 Q0 -22 12 0Z','#94451a','#4f211a',2);c.restore();
  box(c,783,784,136,136,'#100e17',8);
  const y=791+press*18;
  box(c,791,y+8,118,917-y-9,'#241d20',6,'#100f14',2);
  box(c,791,y,118,90,gradient(c,795,y,884,y+93,'#261e2c','#46323b','#221c23'),6,'#b07b43',2);
  pathD(c,'M835 '+(y+24)+' l40 21 -40 20Z',press?'#fff4ac':'#efaa62','#b86e32',1.7);
  glow(c,850,y+46,81,'#ff9129',.16+.7*press);
  glow(c,1423,270,79,'#ffa633',.15+.58*press);
  const x=-630+ease(t,0,2.3)*2420;
  box(c,0,0,W,H,gradient(c,x-210,0,x+250,173,'#050a2100','#070d2448','#080e28c4'));
  const d=phase(t,1.15,3.19);
  glow(c,456+880*d,280,335,'#fff2bb',Math.sin(d*Math.PI)*.21,180);
  dust(c,t,78,'#ffe0a9');
}
module.exports = [[0,throughGlass],[3.5,basement],[8.75,notebook],[12.5,cassette]];
