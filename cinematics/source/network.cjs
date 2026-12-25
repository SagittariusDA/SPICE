// Lightning travels across three depths: cloud, collector and protected battery rack.
'use strict';
const {W,H,TAU,mod,phase,ease,clamp,mix,rand,cache,box,oval,circle,pathD,line,text,gradient,glow,cover,shot,dust,rain,petals,pulse} = require('./paint.cjs');
const collector=[[1265,22],[1245,138],[1223,264],[1214,303],[1207,334],[1195,386],[1184,430],[1156,495],[1131,577],[1122,665]];
const wires=[
  [[1064,700],[1036,739],[1004,766],[939,775],[855,782],[770,794],[600,818],[443,857],[306,910],[250,972]],
  [[1110,696],[1081,745],[1046,767],[992,787],[843,805],[766,819],[681,841],[603,876],[530,943]],
  [[1165,707],[1148,758],[1097,785],[975,808],[885,825],[849,826],[797,840],[764,872],[799,935]]
];
function discharge(x1,y1,x2,y2,seed,roughness) {
  const r=rand(seed), pts=[[x1,y1]];
  function fork(x,y,a,b,n) {
    if(n===0) { pts.push([a,b]);return; }
    const amount=(r()-.5)*roughness;
    const cx=(x+a)*.5+(b-y)*amount, cy=(y+b)*.5+(x-a)*amount;
    fork(x,y,cx,cy,n-1); fork(cx,cy,a,b,n-1);
  }
  fork(x1,y1,x2,y2,7); return pts;
}
const bolt=[[110,-35],[230,79],[324,55],[446,127],[520,143],[648,259],[772,221],[882,235],[1033,123],[1107,132],[1265,22]]
  .flatMap((end,i,all) => i===0 ? [end] : discharge(...all[i-1],...end,88+i,.49).slice(1));
function flash(c,t){
  const age=t-1.13;
  if(age<0 || age>1.36) return;
  const k=phase(age,0,.33), brightness=ease(age,0,.15)*(1-ease(age,.44,1.36));
  c.save(); c.globalCompositeOperation='screen';
  const r=rand(628);
  for(let i=0;i<16;i++){
    const n=Math.floor(r()*(bolt.length-1)), p=bolt[n];
    const twig=discharge(...p,p[0]-60+r()*285,p[1]+102+r()*242,7965+i,.66);
    const start=n/bolt.length;
    const branch=phase(k,start*.84,start*.84+.2);
    if(branch>0) {
      c.globalAlpha=brightness*.74;
      line(c,twig,'#757dff70',6,branch);
      line(c,twig,'#bafaff',1.7,branch);
      const pt=twig[49];
      const f=discharge(...pt,pt[0]+134,pt[1]+36,694+i,.57);
      line(c,f,'#dedfff',.85,phase(branch,.5,.99));
    }
  }
  c.globalAlpha=brightness;
  for (const [stroke,color] of [[77,'#447bff14'],[46,'#526aff33'],[24,'#5da6ff88'],[12,'#82f7ff'],[6,'#ffffff']])
    line(c,bolt,color,stroke,k);
  c.restore();
  const strike=ease(age,.25,.36)*(1-ease(age,.49,1.16));
  glow(c,1265,26,584,'#94b7ff',strike);
  glow(c,1265,26,1020,'#ddf5ff',strike,24);
  glow(c,801,45,819,'#568bff',brightness);
  cover(c,'#b2ddff',.125*strike);
}
function roof(c,t){
  const shake=t<1.44 ? 0 : 5.9*Math.exp(-(t-1.44)*4.9);
  const z=1.07-.061*ease(t,.15,2.76);
  shot(c,'rooftop',z,836+Math.sin(t*72)*shake,H/2/z+.8+Math.sin(t*40)*shake*.67);
  cover(c,'#071642',.24*(1-ease(t,.5,1.55)));
  const pulseTime=t-1.41;
  glow(c,979,137,660,'#8859ff',ease(t,.24,1.38)*.68);
  flash(c,t);
  pulse(c,collector,pulseTime*.91,'#77beff',21,.28);
  const field=ease(t,1.79,2.01)*(1-ease(t,2.94,3.87));
  if(field>0) {
    glow(c,1181,455,292,'#608bff',field);
    for(let i=0;i<4;i++){
      c.save();c.translate(1208-i*6,423+i*27);c.rotate(.19);
      c.globalAlpha=field*.82;
      c.beginPath();const ang=(t*2.12+i*.28)*TAU;
      c.ellipse(0,0,156-i*5,34,0,ang,ang+3);
      c.strokeStyle='#77dfff';c.lineWidth=3.6;c.stroke();
      glow(c,(156-i*5)*Math.cos(ang+3),34*Math.sin(ang+3),52,'#5aeaff',1);
      c.restore();
    }
    // Sparks follow ballistic paths and dim before they touch the roof.
    const r=rand(371);
    for(let j=0;j<114;j++) {
      const sec=mod(t*.97+r()*1.1,1.17), side=r()>.53?1:-1;
      const vx=side*(72+321*r()),vy=-165-232*r();
      const x=1188+vx*sec+side*125, y=466+32*r()+vy*sec+501*sec*sec;
      if(y>754)continue;
      c.save(); c.globalAlpha=field*(1-sec/1.17);
      line(c,[[x-vx*.018,y-(vy+1002*sec)*.018],[x,y]],j%4===0?'#fff1be':'#c0f4ff',1+2*r());
      c.restore();
    }
  }
  glow(c,1136,597,144,'#85e9ff',field);
  glow(c,1114,853,172,'#79c6ff',field*.56,170);
  for(let i=0;i<3;i++) {
    const k=(t-2.48-i*.13)*.84;
    pulse(c,wires[i],k,'#49dcff',26,.34);
    pulse(c,wires[i],k-.37,'#bd8bff',12,.24);
  }
  const r=rand(250);
  for (let i=0;i<75;i++){
    const x=r()*W,y=770+r()*172,k=mod(r()+t*(1.8+r()));
    if((x>80 && x<1067) && y>833-.076*(x-312))continue;
    c.save();c.globalAlpha=(1-k)*.37;
    oval(c,x,y,k*33,k*5,null,'#d2f6ff',1.45);
    c.restore();
  }
  rain(c,t,1006,-.44,.85);petals(c,t,19,-589);
}
const topBus=[[181,628],[184,284],[195,252],[219,237],[273,233],[1104,233],[1134,251],[1148,301],[1156,422]];
const lead=[[1258,582],[1323,598],[1354,590],[1370,567],[1371,540],[1351,467],[1354,432],[1366,417],[1405,397],[1441,398]];
function charge(c,t){
  const u=ease(t,.07,3.74);
  shot(c,'cells',1.16-.105*Math.sin(Math.PI*u),733+210*u,460);
  cover(c,'#0e163e',.15*(1-u));
  glow(c,200,237,445,'#4ea5ff',1-ease(t,0,.96));
  pulse(c,topBus,(t+.02)*.89,'#4edbff',21,.29);
  pulse(c,topBus,(t-.37)*.82,'#93f9ff',11,.16);
  const xs=[337,481,622,764,906,1049,1516];
  const onsets=[.3,.64,.98,1.32,1.66,2,2.9];
  for(let i=0;i<7;i++) {
    const x=xs[i], tape=i===6, age=t-onsets[i];
    if(tape)pulse(c,lead,(t-2.32)*1.61,'#53edc8',13,.37);
    if(age<0)continue;
    const y=tape?497:492, count=4, h=tape?11:18;
    const energy=ease(age,0,.39),surge=ease(age,0,.11)*(1-ease(age,.38,.77));
    if(!tape){
      pulse(c,[[x,233],[x,340],[x,415]],phase(age,-.16,.08)*1.18,'#6bfbd3',12,.32);
      glow(c,x,234,72,'#73ffe7',surge);
    }
    for(let j=0;j<count;j++){
      const fill=ease(age,.055+j*.082,.15+j*.082),top=y-h*(j+1);
      if(!fill)continue;
      c.save();c.globalAlpha=fill;
      box(c,x-7.6,top+1,15.2,h-1.7,'#16d884',1.7);
      box(c,x-5.2,top+1,10.4,h-1.7,'#bdff9b',1.5);
      c.restore();
    }
    const mid=y-count*h/2;
    glow(c,x,mid,37,'#32fb91',energy,79);
    glow(c,x,mid,103,'#3effa5',energy*.46+surge*.36,214);
    glow(c,x,mid,166,'#59fdd8',surge*.56,5);
  }
  glow(c,685,453,825,'#46f885',.17*u,371);
  glow(c,1516,479,219,'#67ffa5',ease(t,2.94,3.4)*.36);
  dust(c,t,74,'#fff1bb');
}

function girl(c,t) {
  const u=ease(t,0,3.81);
  shot(c,'plan',1.21-.145*u,754+60*u,486-4*u);
  c.save(); c.clip(pathD(c,'M1090 0H1450V96L1281 266L1133 307Z'));
  rain(c,t,356,-.11,.65);c.restore();
  glow(c,1377,383,183,'#3efaa0',.43+.13*Math.sin(t*4));
  glow(c,1487,249,387,'#ff8f29',.23+.07*Math.cos(t*2.88));
  // A blink on the two upper lids.
  const b=ease(t,.92,1.017)*(1-ease(t,1.067,1.19));
  if(b>.012) {
    c.save(); c.globalAlpha=clamp(5*b);
    const y=mix(279,336,b);
    pathD(c,'M657 276Q686 271 739 291Q762 300 758 333Q711 '+y+' 681 300Z',gradient(c,692,280,693,334,'#c4613d','#ed8852','#ff9d66'));
    pathD(c,'M679 282Q714 284 749 308',null,'#9c4128',1.8);
    pathD(c,'M851 328Q874 317 898 325',null,'#9c4128',1.8);
    pathD(c,'M663 289Q709 '+(y-2)+' 759 332Q703 '+(y+12)+' 680 304L656 285Z','#291013');
    for(let k=0;k<3;k++){
      const point=285+13*b+k*4;
      pathD(c,'M'+(692+8*k)+' '+point+'q-8 -2 -13 -12q2 13 10 15Z','#36101c');
    }
    const a=mix(324,363,b);
    pathD(c,'M827 353Q849 309 921 323L890 351Q877 '+a+' 827 353Z',gradient(c,866,322,867,357,'#d77340','#ffa877'));
    pathD(c,'M831 352Q869 '+(a-3)+' 904 339L920 330L898 349Q872 '+(a+6)+' 831 352Z','#300f14');
    c.restore();
  }
  // Static jumps between a curl and the edge of the goggles.
  for(let i=0;i<2;i++) {
    const age=t-(.34+1.33*i);
    if(age<0 || age>.57) continue;
    const j=Math.floor(age*13), p=i===0?discharge(551,100,648,87,178+j,.46):discharge(924,97,1016,135,73+j,.52);
    c.save();c.globalAlpha=Math.sin(age/.57*Math.PI);
    line(c,p,'#56faff70',8);line(c,p,'#f7ffff',2);
    glow(c,...p[0],93,'#6befff',.81);c.restore();
  }
  const p=[[667,735],[708,711],[789,694],[972,672],[1103,638],[1290,628],[1403,621],[1505,614]];
  const q=[[667,735],[518,745],[409,751],[319,770]];
  glow(c,669,736,113,'#ffcc62',ease(t,1.4,1.8)*.72);
  for(const path of [p,q]) pulse(c,path,(t-1.57)*(path===q?.93:.51),'#ffd691',11,.17);
  glow(c,707,336,75,'#ffd498',.21);
  dust(c,t,92);
}

const blue='#263f65', scarlet='#b33526';
// The five points are proposals on Xiaofu's paper, not an already activated network.
const places=[[408,560],[644,237],[1164,211],[1320,536],[896,709]];
const legs=[
  [[408,560],[486,437],[481,345],[544,305],[644,237]],
  [[644,237],[713,168],[859,155],[1041,168],[1164,211]],
  [[1164,211],[1246,296],[1243,388],[1320,536]],
  [[1320,536],[1268,610],[1176,657],[987,649],[896,709]],
  [[896,709],[722,739],[597,686],[408,560]]
];
function garden(c,x,y,r,h,eye=false) {
  c.save();c.translate(x,y); c.scale(r/60,r/60);
  const top=h*60/r;
  const shade='#91513a';
  oval(c,9,4,69,17,'#6f452329');
  oval(c,0,0,57,16,'#bc8b56',blue,2);
  box(c,-46,-top,92,top,'#e8c993');
  for(let i=-45;i<=45;i+=9)line(c,[[i,5],[i,-top]],blue,i===-45 || i===45?2:1);
  for(let k=0;k<top-5;k+=34){
    oval(c,0,-k,56,15,'#d6b782',blue,2);
    oval(c,0,-k-4,56,15,'#edcf9d',blue,1.6);
    oval(c,0,-k-7,49,10,'#d2ad6f',blue,1.4);
    if(k+10<top) {
      box(c,-44,-Math.min(k+34,top),88,Math.min(k+34,top)-k-5,'#efd8a2');
      for(let i=-44;i<=44;i+=8)line(c,[[i,-Math.min(k+34,top)],[i,-k-10+7*Math.cos(i/29)]],blue,i%16===0?1.8:1.1);
      oval(c,0,-k-6,44,8,'#eacb91',blue,1.25);
    }
  }
  oval(c,0,-top,62,17,'#f9d6a2',blue,2);
  oval(c,0,-top-5,61,15,'#fae0ad',blue,1.5);
  oval(c,0,-top-6,47,11,eye?'#e4be98':'#85a391',blue,1.4);
  if(eye){
    pathD(c,'M-25 -47L-20 -147L-14 -107L-5 -175L-2 -204L5 -173L10 -110L16 -152L23 -47Z','#536580',blue,2);
    for(let i=-1;i<=1;i++)line(c,[[i*13,-44],[i*13,-129]],'#f9d6a2',1);
    for(let j=0;j<3;j++)oval(c,0,-105-j*19,35+j*6,8,null,shade,1.4);
    pathD(c,'M-14 -129L0 -136L14 -129L0 -123Z','#f1cb89','#893e29',1.4);
    circle(c,0,-129,4,scarlet);
  } else {
    for(let i=-3;i<=3;i++) {
      const q=top+9+8*Math.cos(i*34);
      line(c,[[i*11,-top-4],[i*11,-q-4]],blue,1.3);
      circle(c,i*11,-q-6,5+3*Math.cos(i),'#749682',blue,1);
    }
  }
  c.restore();
}
function mapArt(c) {
  c.lineJoin=c.lineCap='round';
  const r=rand(926);
  c.save();
  c.clip(pathD(c,'M202 211 Q214 93 672 119 L1155 105 Q1390 183 1478 342L1483 727Q1324 828 1065 824L376 821Q166 793 202 554Z'));
  // Street grids divided into neighborhoods.
  for(let j=0;j<20;j++) {
    c.save(); c.translate(175+(j%5)*265,111+Math.floor(j/5)*186);
    c.rotate(r()*.59-.295);
    for(let x=0;x<5;x++)for(let y=0;y<5;y++){
      if(r()<.2)continue;
      const a=48*x,b=y*33,w=20+r()*22;
      box(c,a,b,w,26,r()<.3?'#6a928138':'#d29d6738',2,'#5b645d87',1.2);
      line(c,[[a+w*.65,b],[a+w*.65,b+26]],'#4f596044',1);
      if(r()<.36)box(c,a+3,b+3,w*.54,18,'#dfbd96',1,'#7362528c',.8);
    }
    c.restore();
  }
  // Circular routes skirt the river. The bridges and garden decks are drawn last.
  for (let r=210;r<=740;r+=144){
    oval(c,856,466,r,r*.548,null,'#6b59426c',14);
    oval(c,856,466,r,r*.548,null,'#ffebc5',10);
    oval(c,856,466,r,r*.548,null,'#63513487',1);
  }
  const river='M943 25C665 190 1088 241 823 333C599 413 536 474 725 542C877 595 926 597 662 891';
  for(const [w,clr] of [[81,'#4f5862'],[78,'#fbe4c1'],[63,'#547994'],[59,'#7aabc4'],[49,'#9fb9c1']])
    pathD(c,river,null,clr,w);
  for (let i=0;i<6;i++){
    c.save();c.translate(r()*36-15,r()*23-15);
    c.setLineDash([3+r()*45,12+r()*18]); c.lineDashOffset=r()*55;
    pathD(c,river,null,'#e6f4e8aa',.9+r()*1.5);c.restore();
  }
  for(const [x,y,angle] of [[867,152,-.43],[879,311,.94],[615,468,.14],[782,565,-1.19],[796,709,.58]]){
    c.save();c.translate(x,y);c.rotate(angle);
    box(c,-66,-10,132,20,'#dfbf8d',0,blue,2);
    for(let x=-61;x<65;x+=9)line(c,[[x,-8],[x,8]],'#665548',.8);
    c.restore();
  }
  for(let i=0;i<55;i++) {
    const x=234+r()*1183,y=158+r()*635;
    if(places.some(([a,b])=>Math.hypot(x-a,y-b)<100) || Math.hypot(x-889,y-430)<167)continue;
    garden(c,x,y,16+r()*20,8+r()*44);
  }
  for(const [x,y,s] of [[330,383,41],[568,652,55],[473,773,29],[1052,586,52],[1016,288,26],[757,298,28],[1084,409,44],[1210,502,27],[681,511,31],[1276,724,41]])garden(c,x,y,s,54);
  oval(c,896,457,184,56,'#dcb67c',blue,2);
  oval(c,896,451,185,56,'#f5d7a8',blue,1.6);
  oval(c,896,447,143,43,null,blue,1.2);
  garden(c,896,447,86,83,true);
  c.restore();
  // Drawing compass and scale.
  c.save();c.translate(257,178);c.rotate(.28);
  circle(c,0,0,48,null,blue,1.8);circle(c,0,0,41,null,blue,1.2);
  pathD(c,'M0 -54L10 -8L53 0L9 8L0 54L-9 8L-53 0L-10 -8Z','#f6dbac',blue,1.7);
  pathD(c,'M0 -54L9 -8L0 0Z M0 0L53 0L10 8Z M0 0V54L-9 8Z M0 0H-53L-10 -8Z',blue);
  c.restore();
  for(let i=0;i<8;i++)box(c,1217+i*24,807,24,8,i%2?blue:'#f3d2a0',0,blue,1);
}
function symbol(c,j) {
  const paint='#283b58';
  // Repair, storage, clinic, battery, storm chasers. Mark each by hand.
  if(j===1) {
    box(c,-34,-23,68,46,'#f2dbb1',3,paint,3);
    line(c,[[-34,-11],[34,-11]],paint,3);text(c,'LEG',0,7,24,paint);
  } else if(j===0){
    pathD(c,'M-29 17L1 -11Q-2 -33 20 -30L10 -19L18 -11L30 -23Q38 -1 13 1L-16 31Q-30 36 -29 17Z',paint);
    circle(c,-20,23,3.4,'#f3d2a0');
  } else if(j===2) {
    pathD(c,'M-11 -31H11V-11H31V11H11V31H-11V11H-31V-11H-11Z',scarlet);
  } else if(j===3){
    box(c,-31,-19,57,38,null,4,paint,4);box(c,27,-9,7,18,paint,2);
    for(let k=0;k<3;k++)box(c,-24+k*15,-12,12,24,'#447862');
  } else {
    pathD(c,'M9 -37L-24 5L-4 6L-12 38L26 -10L5 -8L16 -37Z','#e48120',paint,3);
  }
}
function map(c,t) {
  const u=ease(t,0,5.38);
  const centerX=644+192*u;
  shot(c,'paper',1.52-.493*u,centerX,457+12*u);
  c.drawImage(cache('city-plan',mapArt),0,0);
  const starts=[.16,1.03,1.87,2.67,3.44];
  for(let i=0;i<legs.length;i++){
    const path=legs[i], k=ease(t,starts[i],starts[i]+.88);
    if(!k)continue;
    const shade=i===0 || i===3 ? '#175693' : scarlet;
    const tip=line(c,path,shade,6.5,k);
    if(k<1) {
      circle(c,...tip,6,shade);
      glow(c,...tip,59,'#f5d585',.72);
    }
    c.save();c.translate(-1,3);line(c,path,'#68200d77',1.1,k);c.restore();
  }
  for (let j=0;j<places.length;j++) {
    const [x,y]=places[j];
    const start=j===0 ? -.03 : starts[j-1]+.56;
    const k=ease(t,start,start+.45);
    if(k===0)continue;
    c.save();c.translate(x,y);
    const size=.77+.23*k+.09*Math.sin(k*Math.PI);
    c.scale(size,size);c.globalAlpha=k;
    c.rotate([-.11,.08,-.13,.06,-.17][j]);
    circle(c,0,0,54,'#ffebbf',blue,1.1);
    symbol(c,j);
    c.beginPath();c.ellipse(0,0,59,55,.15,-2.05,-2.05+TAU*k*1.087);
    c.strokeStyle=scarlet; c.lineWidth=5.7;c.stroke();
    c.beginPath();c.ellipse(1,2,62,56,-.18,-2.55,-2.55+TAU*k*.92);c.lineWidth=1.9;c.stroke();
    c.restore();
  }
  // Red and blue paths deliberately bypass the central grid tower.
  const last=ease(t,4.13,4.72);
  if(last>0){
    for(let i=0;i<5;i++)pulse(c,legs[i],(t-4.12)*1.09,'#ffbb43',8,.19);
    for(const [x,y] of places)glow(c,x,y,134,'#ffc34b',.32*last);
  }
  glow(c,1369,125,444,'#ffd585',.23+.08*Math.cos(t));
  dust(c,t,62);
}
module.exports = [[0,roof],[4,charge],[8,girl],[11.75,map]];
