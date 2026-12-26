// Standalone interludes with embedded instrumental scores and separate silent renders.
// Uses the same Playwright setup as the other tests. Pass --full for real-time playback.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const cuts = require('../cinematics/cuts.js');
const dir = path.resolve(__dirname, '..', 'cinematics');
const local = pathToFileURL(path.join(dir,'index.html')).href;
const full = process.argv.includes('--full');
function stamp(t) {
  return new Date(t * 1000).toISOString().slice(11,23);
}
async function main() {
  assert.equal(cuts.length,3);
  for (const cut of cuts) {
    for(const file of [cut.id+'.mp4','silent/'+cut.id+'.mp4','score/'+cut.id+'.wav','score/'+cut.id+'.mp3']){
      assert.ok(fs.statSync(path.join(dir,file)).size>0,file);
    }
    let last = 0;
    const captions = fs.readFileSync(path.join(dir, cut.id+'.zh-CN.vtt'),'utf8').replace(/\r\n/g,'\n');
    const items = captions.trim().split('\n\n');
    assert.equal(items.shift(), 'WEBVTT');
    assert.equal(items.length, cut.cues.length);
    for (const [a,b,who,what] of cut.cues) {
      assert.ok(a>=last && a<b && b<cut.duration);
      assert.equal(items.shift(),stamp(a)+' --> '+stamp(b)+'\n'+(who ? who+'　' : '')+what);
      last=b;
    }
  }
  const browser=await chromium.launch(), errors=[];
  try {
    const page=await browser.newPage({ locale: 'zh-CN',viewport:{width:1440,height:900}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{ if (!/^(file|blob|data):/.test(r.url())) errors.push(r.url().slice(0,120)); });
    page.setDefaultTimeout(10000);
    await page.goto(local);
    await page.waitForFunction(()=>document.querySelector('video').readyState>0);
    assert.equal(await page.title(),'SPICE');
    const buttons=page.locator('nav button');
    assert.equal(await buttons.count(),3);
    const movie=page.locator('#movie');
    const volume=page.locator('#volume'), mute=page.locator('#mute');
    const checkSound=async (muted,level)=>{
      await page.waitForFunction(([quiet,gain])=>{
        const video=document.querySelector('video');
        return video.muted===quiet && Math.abs(video.volume-gain)<.001 &&
          document.querySelector('#mute').getAttribute('aria-pressed')===String(quiet);
      },[muted,level]);
      assert.equal(await volume.inputValue(),String(muted ? 0 : Math.round(level*100)));
    };
    assert.ok(await movie.evaluate(m=>m.paused));
    await checkSound(false,1);
    await volume.fill('43');
    await checkSound(false,.43);
    await volume.fill('0');
    await checkSound(true,0);
    await mute.click();
    await checkSound(false,.43);
    await page.locator('#chain').uncheck();
    for(let i=0;i<cuts.length;i++){
      const cut=cuts[i];
      await buttons.nth(i).click();
      await page.waitForFunction(name=>{
        const m=document.querySelector('video');
        return m.currentSrc.endsWith(name+'.mp4') && m.currentTime>.1 && !m.paused && m.readyState>=2;
      },cut.id);
      assert.equal(await buttons.nth(i).getAttribute('aria-current'),'true');
      const info=await movie.evaluate(m=>[m.videoWidth,m.videoHeight,m.duration]);
      assert.deepEqual(info,[1920,1080,cut.duration]);
      await checkSound(i===1,.43);
      if(i===1) await page.keyboard.press('m');
      await checkSound(false,.43);
      await page.waitForFunction(()=>document.querySelector('video').webkitAudioDecodedByteCount>0);
      await page.locator('video').click({position:{x:70,y:60}});
      await page.waitForFunction(()=>document.querySelector('video').paused);
      assert.equal(await page.locator('#mp4').getAttribute('href'),cut.id+'.mp4');
      assert.equal(await page.locator('#vtt').getAttribute('href'),cut.id+'.zh-CN.vtt');
      assert.equal(await page.locator('#wav').getAttribute('href'),'score/'+cut.id+'.wav');
      assert.equal(await page.locator('#silent').getAttribute('href'),'silent/'+cut.id+'.mp4');
      assert.equal(await page.locator('#silent').getAttribute('download'),cut.id+'-silent.mp4');
      for(const [a,b,who,words] of cut.cues){
        await page.locator('#seek').fill(String(Math.floor((a+b)*50)/100));
        await page.waitForFunction(s=>document.querySelector('#words').textContent===s,words);
        assert.equal(await page.locator('#who').textContent(),who);
        assert.ok(await page.locator('#sub').isVisible());
        await page.waitForFunction(()=>!document.querySelector('video').seeking);
      }
      await page.locator('#cc').click();
      assert.ok(await page.locator('#sub').isHidden());
      await page.locator('#cc').click();
      assert.ok(await page.locator('#sub').isVisible());
      await page.locator('#seek').fill(String(cut.duration-.2));
      await page.locator('#play').click();
      await page.waitForFunction(()=>document.querySelector('video').ended);
      assert.ok(await page.locator('#sub').isHidden());
      assert.ok(await page.locator('#error').isHidden());
      if(i===0) {
        await mute.click();
        await checkSound(true,.43);
      }
      console.log(cut.id, 'picture, score, controls, downloads, captions and ending passed.');
    }
    for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1024,768],[1440,900]]) {
      await page.setViewportSize({width,height});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.body.scrollHeight<=innerHeight), width+'×'+height);
      assert.ok(await page.locator('#player').evaluate(p=>{
        const r=p.getBoundingClientRect();
        return Math.abs(r.width/r.height-16/9)<.01;
      }));
    }
    await page.setViewportSize({width:1280,height:800});
    await page.goto(local+'?test#2');
    await page.waitForFunction(()=>document.querySelector('video').readyState>0);
    assert.equal(await buttons.nth(1).getAttribute('aria-current'),'true');
    if(full) {
      await page.evaluate(()=>{
        window.sequence=[];
        const movie=document.querySelector('video');
        window.audioChecks=[];
        movie.addEventListener('ended',()=>{
          window.sequence.push('end');
          window.audioChecks.push([!movie.muted, movie.volume, movie.webkitAudioDecodedByteCount>0]);
        },{capture:true});
        const seen = new MutationObserver(()=>{
          const words=document.querySelector('#words').textContent;
          if(words && window.sequence.at(-1)!==words) window.sequence.push(words);
        });
        seen.observe(document.querySelector('#words'),{childList:true});
      });
      await volume.fill('60');
      await buttons.first().click();
      await page.waitForFunction(()=>window.sequence.filter(x=>x==='end').length===3,null,{timeout:85000});
      const expected=cuts.flatMap(c=>[...c.cues.map(row=>row[3]),'end']);
      assert.deepEqual(await page.evaluate(()=>window.sequence),expected);
      assert.deepEqual(await page.evaluate(()=>window.audioChecks),cuts.map(()=>[true,.6,true]));
      console.log('Continuous playback completed in order with audio and all twelve subtitle cues.');
    }
    assert.deepEqual(errors,[]);
    console.log('Offline movie player passed.');
  } finally {
    await browser.close();
  }
}
main().catch(err=>{console.error(err.stack.slice(0,1500));process.exitCode=1;});
