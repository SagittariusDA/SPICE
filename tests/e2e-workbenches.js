// Shared controls on the real workbenches and headers on all main and practice levels.
// node build.js && node tests/e2e-workbenches.js [--shots=directory] [--size=phone553,phone664]
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { sizes } = require('./fixtures/stage-sizes.js');
const opt = key => (process.argv.find(a => a.startsWith('--' + key + '=')) || '').split('=')[1];
const pageURL = pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlockall=1&nostory=1&fast=1';
const test = x => '[data-testid="' + x + '"]';
const shots = opt('shots') || process.env.SPICE_SHOTS;
let n = 0, bad = 0;
const check = (ok, msg) => { n++; if (!ok) { bad++; console.log('FAIL ' + msg); } };
if (shots) fs.mkdirSync(shots, { recursive: true });

async function checkWindow(browser, size) {
  const { tag, w, h, touch } = size;
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width:w, height:h }, isMobile:!!touch, hasTouch:!!touch });
  const page = await ctx.newPage();
  const shot = name => shots && page.screenshot({ path:path.join(shots, name + '-' + tag + '.png'), animations:'disabled' });
  const press = async sel => {
    const el = page.locator(sel).first();
    if (touch) await el.tap(); else await el.click();
  };
  page.setDefaultTimeout(3000);
  page.on('pageerror', e => check(false, tag + ': ' + e));
  await page.goto(pageURL);
  const levels = await page.evaluate(() => SPICE.LEVELS.map(l => ({ id:l.id, home:l.parent || l.id, stage:l.stage, tier:l.tier })));
  let opened = 0;
  for (const { id, home, stage, tier } of levels) {
    const here = tag + ' ' + id;
    try {
      await page.evaluate(id => {
        const d = SPICE.UI.debug;
        d.closeOverlays(); d.gotoLevel(id, { tutorial:false });
      }, id);
      const issues = await page.evaluate(async id => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const l = SPICE.LEVELS.find(x => x.id === id), out = [];
        const t = document.querySelector('.lv-title h1'), r = t.getBoundingClientRect();
        if (t.textContent !== l.title || !r.width || t.scrollHeight > t.clientHeight+1 || t.scrollWidth > t.clientWidth+1) out.push('title clipped ' + l.title);
        const expected = { 'spi-3':'INV', 'seq-7':'ALU4', 'cpu-2':'CNT4' }[id];
        if (expected && !document.querySelector('[data-testid="palette-' + expected + '"].fresh')) out.push('missing new badge ' + expected);
        if (id === 'mod-3' && !document.querySelector('.face [data-art=xiaofu]')) out.push('wrong client portrait');
        if (l.mode !== 'stage') return out;
        const clear = document.querySelector('[data-testid=clear]');
        if (!clear.title.includes('重来') || clear.getAttribute('aria-label') !== '重来') out.push('reset label');
        const tab = document.querySelector('#side-tab-net');
        if (['mc','fpga'].includes(l.tier) && tab.textContent !== '配置') out.push('wrong config tab');
        if (l.stage === 'asm') {
          const sheet = document.querySelector('.asm-guide');
          for (const op of l.palette) if (!sheet.textContent.includes(op) || !sheet.textContent.includes(SPICE.I18N.t('asm.' + op + '.desc'))) out.push('missing ' + op);
        }
        return out;
      }, id);
      check(!issues.length, here + ' ' + issues.join(', '));
      if (!stage) {
        if (['seq-4','seq-5','seq-6','seq-7','can-1','can-4','can-5','spi-2','spi-3','spi-5','cpu-2'].includes(id)) await shot(id);
        continue;
      }
      if (['fpga','mc'].includes(tier)) {
        await press('#side-tab-net');
        check(await page.locator(test('netlist-input')).isVisible() &&
          (await page.locator('.p-net .panel-h').textContent()).includes('配置文件'), here + ' missing live configuration');
        if (await page.locator('.tab-main').isVisible()) await press('.tab-main');
      }
      const chip = page.locator(test('goal-chip'));
      if (touch && h < 700) {
        // Returning from the text tab makes the chip visible again. Give ResizeObserver a frame.
        // Detect truncation from the text itself, so a missing expander cannot skip the test.
        const goal = await chip.evaluate(async el => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const copy = el.querySelector('.goal-copy');
          return { width:copy.clientWidth, clipped:copy.scrollWidth > copy.clientWidth + 1, expanded:el.getAttribute('aria-expanded') };
        });
        check(goal.width > 0 && goal.expanded === (goal.clipped ? 'false' : null), here + ' wrong goal toggle ' + JSON.stringify(goal));
        const before = await page.locator('.stage-host').boundingBox();
        check((await chip.boundingBox()).height <= 37, here + ' goal has more than one line');
        if (goal.clipped) {
          opened++;
          await press(test('goal-chip'));
          check(await chip.getAttribute('aria-expanded') === 'true', here + ' goal cannot open');
          check(await page.locator('.goal-copy').evaluate(e => {
            const r = e.getBoundingClientRect();
            return e.scrollHeight <= e.clientHeight+1 && r.right <= innerWidth && r.bottom < innerHeight &&
              e.contains(document.elementFromPoint(r.x + r.width/2, r.bottom-6));
          }), here + ' expanded goal clipped or covered');
          const after = await page.locator('.stage-host').boundingBox();
          check(before.y === after.y && before.height === after.height, here + ' expanding goal moved the editor');
          if (/^(mod-5|mc-2|fpga-2|vhdl-2|cpu-5)$/.test(id)) await shot(id + '-goal');
          await press(test('goal-chip'));
        }
      }
      await press(test('open-manual'));
      const manual = await page.locator('.man-body').evaluate(e => ({
        current:!!e.querySelector('[data-testid=manual-stage],[data-testid=manual-asm]'),
        rules:e.querySelectorAll('.stars-goal .row').length,
        other:!!e.querySelector('.ctl-grid,[data-testid=manual-analog],[data-testid=manual-steps]'),
        wide:e.scrollWidth > e.clientWidth + 1,
      }));
      check(manual.current && manual.rules === 3 && !manual.other && !manual.wide, here + ' manual ' + JSON.stringify(manual));
      if (['cpu-5','vhdl-2','fpga-2','mc-2','mod-5'].includes(id)) await shot(id + '-manual');
      await press(test('manual-close'));
      await press(test('run'));
      const fail = page.locator(test('fail-message'));
      await fail.waitFor({ state:'visible' });
      if (touch) {
        if (!await fail.evaluate(e => e.classList.contains('compact'))) await press(test('fail-toggle'));
        const a = await fail.boundingBox(), b = await chip.boundingBox(), editor = await page.locator('.stage-host').boundingBox();
        check(Math.abs(a.y - b.y) < 2 && a.y + a.height <= editor.y + 1, here + ' folded verdict blocks the board ' + JSON.stringify([a,b,editor]));
        await shot(id + '-fold');
        await press(test('fail-close'));
      } else {
        const control = { asm:'.asm-mode:not([disabled]), .asm-card', vhdl:'.vh-row', fabric:'.fb-tab', storm:'.st-cell,.st-w', lanes: home === 'mc-1' ? '[data-id="cut:0"]' : home === 'mc-4' ? '[data-id="brush:1"]' : '.ln-step:not(:disabled)', kernel:'.k-box.tap:not(.off)' }[stage];
        await press('.stage-host :is(' + control + ')');
        check(!await fail.isVisible(), here + ' desktop press left old verdict on screen');
      }
    } catch (e) { check(false, here + ' ' + e.message.slice(0,230)); await shot(id + '-error'); }
  }
  // Two different two-star runs must not combine into a three-star personal best.
  // The first two FPGA examples meet opposite limits. VHDL also has examples with just one star.
  const examples = await page.evaluate(() => SPICE.MAIN_LEVELS.filter(l => SPICE.Stage.is(l)).flatMap(l =>
    [...(l.second || []), ...(l.also || [])].map((a, i) => ({ id:l.id, i, stars:a.stars }))));
  check(examples.length === 15, tag + ' missing examples of independent star awards');
  const best = new Map();
  for (const { id, i, stars } of examples) {
    await page.evaluate(({ id, i }) => {
      const d = SPICE.UI.debug, l = SPICE.LEVELS.find(x => x.id === id);
      d.closeOverlays();
      d.gotoLevel(id, { tutorial:false });
      const example = [...(l.second || []), ...(l.also || [])][i];
      d.setCircuit(SPICE.Stage.circuitOf(example.work));
    }, { id, i });
    await press(test('run'));
    await page.locator(test('result-pass')).waitFor();
    const got = await page.evaluate(id => ({
      lit:document.querySelectorAll('[data-testid=result-pass] .res-stars .lit').length,
      saved:SPICE.UI.debug.state().save.done[id].stars,
    }), id);
    best.set(id, Math.max(best.get(id) || 0, stars));
    check(got.lit === stars && got.saved === best.get(id),
      tag + ' ' + id + ' alternative ' + (i+1) + ': expected ' + stars + ' stars and best ' + best.get(id) + ', saw ' + JSON.stringify(got));
  }
  console.log(tag + ' ' + levels.length + ' headers, ' + levels.filter(l => l.stage).length +
    ' stage controls, ' + opened + ' goals opened and ' + examples.length + ' alternative solutions checked');
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const s of sizes) if (!opt('size') || opt('size').split(',').includes(s.tag)) await checkWindow(browser, s);
  } finally { await browser.close(); }
  console.log('e2e-workbenches: ' + (n-bad) + ' passed, ' + bad + ' failed');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
