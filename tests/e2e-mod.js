// Tier 12 in the page: every level from its start to three stars by real presses, with the mouse on a desktop and with a finger on
// a phone (first the run that fails, then the way to the answer), and the end of the whole game once.
// node build.js && NODE_PATH=$(npm root -g) node tests/e2e-mod.js [folder for screenshots] [levels: 1,3,5] [desk,phone]
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PAGE = require('node:url').pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlockall=1';
const SHOTS = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null, ONLY = (process.argv[3] || '1,1s1,1s2,2,2s1,2s2,3,3s1,3s2,4,4s1,4s2,5s1,5s2,5').split(',').map(x => x.includes('s') ? x : Number(x)), VIEWS = (process.argv[4] || 'desk,phone').split(',');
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
const OPT = { desk: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };

(async () => {
  const browser = await chromium.launch();
  for (const view of VIEWS) {
    const touch = view === 'phone', ctx = await browser.newContext(OPT[view]), page = await ctx.newPage(), errs = [];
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
    const run = async (sel) => { await press(T('run'), 'run'); await page.waitForSelector(sel, { timeout: 4000 }); };

    await page.goto(PAGE);
    check(await page.evaluate(() => SPICE.STORY.nextTier === null && SPICE.MAIN_LEVELS[SPICE.MAIN_LEVELS.length - 1].id === 'mod-5'), view + ': the main line ends with mod-5, no tier is to come');
    for (const n of ONLY) {
      const id = 'mod-' + n, what = id;
      await page.evaluate(([id, t]) => SPICE.UI.debug.gotoLevel(id, { tutorial: t }), [id, n === 1]); await page.waitForTimeout(250);
      if (n === 1) { check(await page.isVisible(T('tutorial')), view + ' mod-1: the guide'); await shot(id + '-0-guide'); }
      await looks(id + ' start'); await shot(id + '-1-start');
      await run(T('fail-message')); check((await page.textContent(T('fail-message'))).trim().length > 8, view + ' ' + id + ': the first run says what went wrong'); await page.waitForTimeout(120);
      await looks(id + ' after a run that failed'); await shot(id + '-2-failed');
      let k = 0;
      for (const step of WAY[n]) {
        if (step[0] === '>') { await page.waitForTimeout(650); const i = (await state()).tutorial; check(i && i.index === +step.slice(1), view + ' mod-1: the guide stands at ' + step + ', got ' + JSON.stringify(i && i.index)); await shot(id + '-3-bubble' + step.slice(1)); continue; }
        if (step === 'tab:right' && !(await page.$('.stage-kernel [data-id="tab:right"]'))) continue;   // a tab only where the two halves do not fit side by side
        if (!(await item(step, what))) { await shot(id + '-X-' + (++k)); }
      }
      await looks(id + ' answered'); await shot(id + '-4-answer');
      await run(T('result-pass')); await page.waitForTimeout(250); await shot(id + '-5-result');
      const s = (await state()).save.done[id], card = await page.textContent('.res-card');
      check(s && s.stars === 3, view + ' ' + id + ': three stars, got ' + JSON.stringify(s)); check(/测试通过/.test(card) && !/电路通过/.test(card), view + ' ' + id + ': the card says 测试通过');
    }
    // the end of the whole game: 完成 → the closing talk of mod-5 and of the tier → the epilogue → the end card → the list of levels
    if (ONLY.includes(5)) {
      const talk = await page.evaluate(() => { const l = SPICE.LEVELS.find(x => x.id === 'mod-5'), s = SPICE.STORY; return l.dialogueAfter.concat((s.tierOutro || {}).mod || [], s.epilogue).map(x => x.text); });
      await press(T('next'), 'finish'); await page.waitForSelector(T('dialogue'), { timeout: 5000 }); await page.waitForTimeout(500); await shot('end-1-talk');
      const heard = []; let quiet = 0;
      for (let i = 0; i < 400 && !(await page.$(T('end-card'))); i++) {
        const t = await page.evaluate(() => { const s = SPICE.UI.debug.state().dialogue; return s ? JSON.stringify(s) : ''; }); if (t && heard[heard.length - 1] !== t) heard.push(t);
        const b = await page.$(T('dialogue-next')); if (b) { await (touch ? b.tap({ timeout: 800 }) : b.click({ timeout: 800 })).catch(() => {}); } else quiet++;
        await page.waitForTimeout(25); if (i === 60) await shot('end-2-later');
      }
      check(await page.$(T('end-card')), view + ': the end card stands after the epilogue'); await page.waitForTimeout(400); await shot('end-3-card');
      check(heard.length >= talk.length, view + ': every line was shown (' + heard.length + ' of ' + talk.length + ')');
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
