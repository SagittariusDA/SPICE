// Tier 12 in the page: every level from its start to three stars by real presses, with the mouse on a desktop and with a finger on
// a phone (first the run that fails, then the way to the answer), and the end of the whole game once.
// node build.js && NODE_PATH=$(npm root -g) node tests/e2e-mod.js [folder for screenshots] [levels: 1,3,5] [desk,phone]
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { pointer } = require('./fixtures/board-driver.js');
const PAGE = require('node:url').pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlockall=1';
const OPT = require('./fixtures/stage-sizes.js').views;
const SHOTS = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null, ONLY = (process.argv[3] || '1,1s1,1s2,2,2s1,2s2,3,3s1,3s2,4,4s1,4s2,5s1,5s2,5').split(',').map(x => x.includes('s') ? x : Number(x)), VIEWS = process.argv[4] ? process.argv[4].split(',') : Object.keys(OPT);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL ' + m); } return !!c; };
const T = (id) => '[data-testid=' + id + ']', times = (n, x) => Array(n).fill(x);

// The presses, by the names the stage gives its buttons (docs/DESIGN-v22-mod.md §2.2). mod-1 follows its guide: '>1' = the guide stands at its bubble 1 now
const moveToEnd = (...jobs) => jobs.flatMap(job => ['job:' + job, 'last']);
const WAY = {
  '1s1': ['cell:ad:1', 'right:r', 'cell:ad:3', 'room:3', 'right:r'],
  '1s2': ['cell:seat:2', 'right:-', 'cell:seat:3', 'right:r', 'cell:ad:1', 'room:6', 'cell:ad:2', 'right:-', 'cell:ad:3', 'right:-', 'cell:vent:1', 'right:r'],
  '2s1': ['lock:sw', 'lock:mode', 'card:0', 'del', 'add:logA', 'add:cli'],
  '2s2': ['lock:logB', 'lock:cli', 'card:0', 'del', 'del', 'add:logA', 'add:logB', 'add:cli', 'add:cmp', 'add:nod'],
  '3s1': ['add:fill', 'px:2:4', 'px:13:16', 'add:clear', 'px:3:5', 'px:12:15', 'add:fill', 'px:5:7', 'px:6:13', 'add:fill', 'px:9:7', 'px:10:13'],
  '3s2': ['add:fill', 'px:3:3', 'px:12:4', 'add:clear', 'px:5:3', 'px:6:4', 'add:clear', 'px:9:3', 'px:10:4',
    'add:copy', 'end:from', 'px:3:3', 'px:12:13', 'end:to', 'px:3:6', 'add:fill', 'px:2:18', 'px:13:18'],
  '4s1': ['w0+', 'w1+'],
  '4s2': ['w2-', 'w3-', 'w3-'],
  '5s1': [...moveToEnd('count', 'sum', 'vote', 'books', 'bank', 'hosp', 'patch', 'clock', 'inv', 'sw', 'unlock'),
    'tab:right', 'right:homes', 'right:hours', 'right:hours'],
  '5s2': [...moveToEnd('books', 'sum', 'patch', 'clamp', 'bank', 'inv', 'hosp', 'sw', 'clock', 'unlock'),
    'tab:right', 'right:send', 'right:total', 'right:total', 'right:screen', 'right:screen'],
  1: ['>1', 'cell:ad:0', 'room:4', '>2', 'cell:vent:0', 'room:5', '>3', 'cell:seat:1', 'right:r', 'cell:ad:1', 'right:r', 'cell:vent:1', 'right:r', '>4', 'cell:seat:2', 'right:-', 'cell:ad:2', 'right:-', '>5', 'cell:seat:3', 'right:r', 'cell:ad:3', 'right:-'],
  2: ['lock:logB', 'lock:cli', 'lock:sw', 'lock:mode', 'card:0', 'del', 'del', 'add:logA', 'add:logB', 'add:cli', 'add:cmp', 'add:nod', 'add:sw', 'add:ret'],
  3: ['add:fill', 'px:4:4', 'px:11:18', 'add:clear', 'px:5:5', 'px:10:7', 'add:fill', 'px:6:6', 'px:9:7', 'add:copy', 'end:from', 'px:4:5', 'px:11:14', 'end:to', 'px:4:8'],
  4: [...times(2, 'w0+'), 'w1+', 'w2-', ...times(3, 'w3-')],
  5: ['job:clamp', 'last', 'job:bank', 'last', 'job:hosp', 'last', 'job:patch', 'last', 'job:inv', 'last', 'job:clock', 'last', 'job:sw', 'last', 'job:unlock', 'last', 'job:books', 'up', 'tab:right', 'right:total', 'right:total', 'right:homes', 'right:hours', 'right:screen'],
};

(async () => {
  const browser = await chromium.launch();
  for (const view of VIEWS) {
    const touch = !!OPT[view].hasTouch, ctx = await browser.newContext({ locale: 'zh-CN', ...OPT[view] }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (/error|warning/.test(m.type())) errs.push(m.text()); });
    const shot = (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name + '-' + view + '.png') });
    const state = () => page.evaluate(() => SPICE.UI.debug.state());
    const hit = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    /** A real press in the middle of a button, and only if nothing lies over it */
    async function press(sel, what, at) {
      await page.waitForFunction(() => !document.getAnimations().some(a => /^(left|top)$/.test(a.transitionProperty)), null, { timeout: 1500 }).catch(() => {});   // cards that glide to their new places arrive first
      const p = await page.evaluate(([sel, at]) => {
        const e = document.querySelector(sel); if (!e) return { why: 'is not there' };
        if (e.getAttribute('aria-disabled') === 'true' || e.disabled) return { why: 'is switched off' };
        e.scrollIntoView({ block: 'nearest' });
        const b = e.getBoundingClientRect(), x = b.left + b.width * (at ? at[0] : .5), y = b.top + b.height * (at ? at[1] : .5), top = document.elementFromPoint(x, y);
        return { x, y, why: top && (top === e || e.contains(top)) ? '' : 'is covered by ' + (top ? top.tagName + '.' + top.className : 'nothing') };
      }, [sel, at]);
      if (!check(!p.why, view + ' ' + what + ' ' + p.why)) return false;
      await hit(p.x, p.y); await page.waitForTimeout(30); return true;
    }
    const item = (id, what) => /^px:/.test(id) ? press('.stage-kernel [data-id=px]', what + ' ' + id, [(+id.split(':')[1] + .5) / 16, (+id.split(':')[2] + .5) / 20]) : press('.stage-kernel [data-id="' + id + '"]', what + ' ' + id);
    /** Everything on the stage can be read and hit */
    const looks = async (what) => {
      const r = await page.evaluate(() => {
        const out = [], host = document.querySelector('.stage-host');
        host.querySelectorAll('button').forEach(b => { const q = b.getBoundingClientRect(); if (q.width < 43.5 || q.height < 43.5) out.push('small ' + b.dataset.id + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); });
        const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let n;
        while ((n = walk.nextNode())) {
          const e = n.parentElement; if (!n.data.trim() || !e.offsetParent || e.closest('[role=status]')) continue;
          const px = parseFloat(getComputedStyle(e).fontSize); if (px < 11.95) out.push(px + 'px ' + n.data.trim().slice(0, 20));
          const box = e.closest('.k-box, .k-text, .k-mark'), g = document.createRange(); g.selectNodeContents(n); const t = g.getBoundingClientRect(), b = box && box.getBoundingClientRect(), h = host.getBoundingClientRect();
          if (t.left < h.left - 1 || t.right > h.right + 1) out.push('over the edge: ' + n.data.trim().slice(0, 24));
          if (b && box.classList.contains('k-box') && (t.left < b.left - 1 || t.right > b.right + 1 || t.top < b.top - 3 || t.bottom > b.bottom + 3)) out.push('out of its box: ' + n.data.trim().slice(0, 24));
        }
        const words = [...host.querySelectorAll('.k-text')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return [e.textContent.trim(), g.getBoundingClientRect()]; }).filter(x => x[0]);
        host.querySelectorAll('button').forEach(b => { const q = b.getBoundingClientRect(); words.forEach(([t, r]) => { if (r.left < q.right - 2 && r.right > q.left + 2 && r.top < q.bottom - 3 && r.bottom > q.top + 3) out.push('"' + t.slice(0, 20) + '" lies over ' + b.dataset.id); }); });
        return [...new Set(out)];
      });
      check(!r.length, view + ' ' + what + ': ' + r.slice(0, 6).join(' | '));
    };
    const run = async (sel, id) => {
      const t0 = Date.now();
      await press(T('run'), 'run');
      if (id === 'mod-3' || id === 'mod-5') {
        await page.waitForSelector('.stage-kernel [data-now="won"]', { timeout: 2000 });
        const at = Date.now();
        check(!await page.$(T('result-pass')), view + ' ' + id + ': the picture comes before the verdict');
        await shot(id + '-4-lit');
        await page.waitForSelector(sel, { timeout: 2000 });
        check(Date.now() - at >= 280, view + ' ' + id + ': the lit picture stays in view');
      } else await page.waitForSelector(sel, { timeout: 4000 });
      check(Date.now() - t0 < 2000, view + ' ' + (id || 'failure') + ': verdict took ' + (Date.now() - t0) + ' ms');
    };
    const guide = async (id, k) => {
      await page.waitForFunction(k => SPICE.UI.debug.state().tutorial?.index === k, k, { timeout: 3000 });
      await page.waitForTimeout(400);
      const q = await page.evaluate(() => {
        const t = SPICE.UI.debug.state().tutorial, r = SPICE.UI.debug.targetRect(t.target), b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect();
        const f = document.querySelector('[data-testid=fail-message]:not([hidden])')?.getBoundingClientRect();
        const free = a => b.left >= a.right || b.right <= a.left || b.top >= a.bottom || b.bottom <= a.top;
        return { name: t.target, r, ok: !!r && r.x >= 0 && r.y >= 0 && r.x+r.w <= innerWidth + 1 && r.y+r.h <= innerHeight + 1 &&
          free({left:r.x, right:r.x+r.w, top:r.y, bottom:r.y+r.h}) && (!f || free(f)) };
      });
      check(q.ok, view + ' ' + id + ' guide ' + k + ' needs a visible target and verdict ' + JSON.stringify(q));
      await shot(id + '-guide-' + (k+1));
    };
    const advance = async () => { await press(T('tutorial-next'), 'advance'); await page.waitForTimeout(280); };
    // Drawing by touch and by tapping the corners must leave identical work. Try the drag in reverse.
    const draw = async () => {
      await item('add:fill', 'draw');
      const canvas = page.locator('.stage-kernel [data-id=px]');
      await canvas.scrollIntoViewIfNeeded();
      const b = await canvas.boundingBox(), dot = (x,y) => ({ x:b.x+(x+.5)*b.width/16, y:b.y+(y+.5)*b.height/20 });
      const hand = await pointer(page, touch);
      await hand.drag(dot(11,18), dot(4,4));
      const shape = () => page.evaluate(() => SPICE.UI.debug.getCircuit().work.ops[1]);
      const op = await shape();
      check(op && op.x === 4 && op.y === 4 && op.w === 8 && op.h === 15, view + ' mod-3: drag from corner to corner ' + JSON.stringify(op));
      await shot('mod-3-drag');
      await press(T('undo'), 'undo the drag');
      check(JSON.stringify(op) !== JSON.stringify(await shape()), view + ' mod-3: undo the drag in one step');
      await item('px:4:4', 'first corner'); await item('px:11:18', 'second corner');
      check(JSON.stringify(op) === JSON.stringify(await shape()), view + ' mod-3: the two corners match the drag');
    };

    await page.goto(PAGE);
    check(await page.evaluate(() => SPICE.STORY.nextTier === null && SPICE.MAIN_LEVELS[SPICE.MAIN_LEVELS.length - 1].id === 'mod-5'), view + ': the main line ends with mod-5, no tier is to come');
    for (const n of ONLY) {
      const id = 'mod-' + n, what = id;
      await page.evaluate(id => SPICE.UI.debug.gotoLevel(id, { tutorial: true }), id); await page.waitForTimeout(250);
      if (typeof n === 'number') await guide(id, 0);
      else check(!(await state()).tutorial, view + ' ' + id + ': practice opens ready for play');
      if (n === 3 || n === 4) { await advance(); await guide(id, 1); await advance(); }
      await looks(id + ' start'); await shot(id + '-1-start');
      await run(T('fail-message')); check((await page.textContent(T('fail-message'))).trim().length > 8, view + ' ' + id + ': the first run says what went wrong'); await page.waitForTimeout(120);
      await looks(id + ' after a run that failed'); await shot(id + '-2-failed');
      if (n === 2 || n === 5) {
        await guide(id, 1);
        if (n === 2) {
          const clear = await page.evaluate(() => {
            const f = document.querySelector('[data-testid=fail-message]').getBoundingClientRect();
            return ['prev', 'next', 'edit'].every(name => {
              const r = document.querySelector('.stage-kernel [data-id="' + name + '"]').getBoundingClientRect();
              return r.bottom <= f.top || r.top >= f.bottom || r.right <= f.left || r.left >= f.right;
            });
          });
          check(clear, view + ' ' + id + ': verdict leaves the whole replay toolbar free');
          await item('prev', id); await item('next', id); await item('edit', id);
        }
        await advance(); await guide(id, 2);
        if (n === 5) {
          await item('job:hosp', id);
          check(await page.locator('.m-patch .need').count() === 3, view + ': hospital dependencies lit');
          check(await page.locator('.m-patch .c-er.bad').count() === 1, view + ': hospital failure still visible');
        }
        await advance(); await guide(id, 3);
        if (n === 5 && await page.$('.stage-kernel [data-id="tab:right"]')) {
          await item('tab:right', id); await guide(id, 3);
          await advance(); await item('tab:list', id);
        } else await advance();
      }
      if (n !== 1 && await page.isVisible(T('fail-close'))) await press(T('fail-close'), id + ' close verdict');
      if (n === 3) await draw();
      let k = 0;
      for (const step of (n === 3 ? WAY[n].slice(3) : WAY[n])) {
        if (step[0] === '>') { await guide(id, +step.slice(1)); continue; }
        if (step === 'tab:right' && !(await page.$('.stage-kernel [data-id="tab:right"]'))) continue;   // a tab only where the two halves do not fit side by side
        if (!(await item(step, what))) { await shot(id + '-X-' + (++k)); }
      }
      await looks(id + ' answered'); await shot(id + '-4-answer');
      await run(T('result-pass'), id); await page.waitForTimeout(250); await shot(id + '-5-result');
      const s = (await state()).save.done[id], card = await page.textContent('.res-card');
      check(s && s.stars === 3, view + ' ' + id + ': three stars, got ' + JSON.stringify(s)); check(/测试通过/.test(card) && !/电路通过/.test(card), view + ' ' + id + ': the card says 测试通过');
    }
    // the end of the whole game: 完成 → the closing talk of mod-5 and of the tier → the epilogue → the end card → the list of levels
    if (ONLY.includes(5)) {
      const talk = await page.evaluate(() => { const l = SPICE.LEVELS.find(x => x.id === 'mod-5'), s = SPICE.STORY; return l.dialogueAfter.concat((s.tierOutro || {}).mod || [], s.epilogue).map(x => x.text); });
      await press(T('next'), 'finish'); await page.waitForSelector(T('dialogue'), { timeout: 5000 }); await page.waitForTimeout(500); await shot('end-1-talk');
      const heard = []; let rooftop = false;
      for (let i = 0; i < 400 && !(await page.$(T('end-card'))); i++) {
        const current = await page.evaluate(() => {
          const d = SPICE.UI.debug.state().dialogue;
          return d && !d.typing && {
            text: document.querySelector('.dlg-text').textContent,
            end: d.total === SPICE.STORY.epilogue.length,
            skyline: !!document.querySelector('.illustrated .scene-art[data-artwork=skyline]'),
          };
        });
        if (current) {
          if (current.end) {
            check(current.skyline, view + ': the rooftop scene shows the skyline at line ' + heard.length);
            if (!rooftop) { await page.waitForTimeout(350); await shot('end-2-rooftop'); rooftop = true; }
          }
          heard.push(current.text);
        }
        const b = await page.$(T('dialogue-next'));
        if (b) await (touch ? b.tap({ timeout: 1200 }) : b.click({ timeout: 1200 }));
        await page.waitForTimeout(40);
      }
      check(await page.$(T('end-card')), view + ': the end card stands after the epilogue'); await page.waitForTimeout(400); await shot('end-3-card');
      const clean = text => text.replace(/\s/g, '');
      check(rooftop && heard.length === talk.length && talk.every((t,i) => clean(heard[i]) === clean(t)),
        view + ': every closing line in order (' + heard.length + ' of ' + talk.length + ')');
      const st = await state(); check(st.save.seen.epilogue === true, view + ': the epilogue is marked as seen');
      const end = await page.textContent('.end-card'); check(!/敬请期待|未完/.test(end), view + ': the end card promises no more tiers'); console.log(view + ' end card: ' + end.replace(/\s+/g, ' ').slice(0, 260));
      await press(T('end-levels'), 'end card'); await page.waitForTimeout(500); check((await state()).screen === 'select', view + ': back at the levels');
    }
    check(!errs.length, view + ': no errors: ' + errs.slice(0, 3).join(' | ').slice(0, 400));
    await ctx.close();
  }
  await browser.close();
  console.log('e2e-mod: ' + ok + ' passed, ' + bad + ' failed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message.slice(0, 600)); process.exit(1); });
