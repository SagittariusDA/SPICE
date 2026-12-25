// Run "node cinematics/source/render.cjs [1|2|3]" with @napi-rs/canvas and FFmpeg.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { createCanvas } = require('@napi-rs/canvas');
const { W,H,cache,box,load,ease,cover } = require('./paint.cjs');
const cuts = require('../cuts.js');
const dir = path.join(__dirname,'..');
const fps = 24, width = 1920, height = 1080;
const films = [
  ['clock', 'skyline', 'dial', 'two-clocks', 'paper'],
  ['tape', 'skyline', 'empty-chair', 'cassette', 'paper'],
  ['network', 'rooftop', 'cells', 'plan', 'paper']
];
function lens(c) {
  const g = c.createRadialGradient(W/2,H*.47,225,W/2,H*.47,964);
  g.addColorStop(0,'#03051a00');
  g.addColorStop(.6,'#0206212e');
  g.addColorStop(1,'#00051a91');
  box(c,0,0,W,Math.ceil(H),g);
}
async function setup(i) {
  const [name, ...sources] = films[i];
  const sequence = require('./' + name + '.cjs');
  await load(sources);
  const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
  return t => {
    const [at,shot] = sequence.findLast(entry => entry[0]<=t);
    ctx.save();
    ctx.scale(width/W,height/H);
    ctx.fillStyle='#020615';ctx.fillRect(0,0,W,H);
    ctx.imageSmoothingQuality='high';
    ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.save(); shot(ctx,t-at); ctx.restore();
    ctx.drawImage(cache('lens',lens),0,0);
    const fade = ease(t,0,.46) * (1-ease(t,cuts[i].duration-.79,cuts[i].duration-.09));
    cover(ctx,'#020615',1-fade);
    ctx.restore();
    return canvas;
  };
}
async function render(i) {
  const cut=cuts[i], frame=await setup(i);
  const silent=path.join(dir,'silent');
  fs.mkdirSync(silent,{recursive:true});
  const out=path.join(silent,cut.id+'.mp4');
  const temp=path.join(silent,cut.id+'.rendering.mp4');
  const ffmpeg=process.env.FFMPEG || 'ffmpeg';
  const proc=spawn(ffmpeg,[
    '-hide_banner','-nostdin','-loglevel','error','-y',
    '-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0',
    '-an','-vf','scale=in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-color_range','tv',
    '-c:v','libx264','-preset','slow','-tune','animation','-crf','16','-g','48',
    '-threads','8','-movflags','+faststart','-metadata','title=SPICE / '+cut.title,temp
  ],{stdio:['pipe','ignore','inherit'],windowsHide:true});
  const ended = once(proc,'close');
  proc.stdin.on('error',err=>console.error(err.message));
  const n=Math.round(cut.duration*fps);
  console.log('Rendering',cut.id,n,'frames');
  try {
    for(let f=0;f<n;f++){
      const pixels=frame(f/fps).data();
      if(!proc.stdin.write(pixels)) await once(proc.stdin,'drain');
      if(f%96===95) console.log(cut.id,(f+1)+'/'+n);
    }
  } finally { proc.stdin.end(); }
  const [code]=await ended;
  if(code!==0) throw Error('ffmpeg exit '+code);
  fs.renameSync(temp,out);
  require('./score.cjs').score(cut);
  require('./captions.cjs').write(cut);
  console.log(cut.id, fs.statSync(out).size,'bytes');
}
if (require.main === module) (async()=>{
  const ids = process.argv.length>2 ? process.argv.slice(2).map(Number) : [1,2,3];
  for(const id of ids){
    if(!cuts[id-1]) throw Error('Expected a cut number from 1 to 3.');
    await render(id-1);
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={setup};
