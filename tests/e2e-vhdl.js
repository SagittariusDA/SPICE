/* SPICE — tests/e2e-vhdl.js: plays every level of tier 9 「VHDL」 to three stars, by mouse on a desk and by finger on a phone (docs/DESIGN-v19-vhdl.md).
 * Run: node build.js && NODE_PATH=$(npm root -g) node tests/e2e-vhdl.js [folder for pictures]
 * Nothing is put into the page: every card is added, every word is chosen through the buttons a player has. The timed boards also run with a deliberate error for replay. */
'use strict';
const path = require('path'), { chromium } = require('playwright');
const PAGE = require('node:url').pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlockall=1&nostory=1', PICTURES = process.argv[2];
const VIEWS = require('./fixtures/stage-sizes.js').views;
let bad = 0, n = 0;
const check = (ok, what) => { n++; if (!ok) { bad++; console.log('  FAILS  ' + what); } };

(async () => {
  const browser = await chromium.launch();
  for (const [name, options] of Object.entries(VIEWS)) {
    const page = await (await browser.newContext({ locale: 'zh-CN', ...options })).newPage(), finger = !!options.hasTouch;
    page.on('pageerror', (e) => check(false, name + ' page error: ' + (e.stack || e)));
    page.on('console', (m) => { if (m.type() === 'error') check(false, name + ' console: ' + m.text()); });
    await page.goto(PAGE);
    const press = async (s) => { const e = page.locator(s).first(); if (finger) await e.tap({ timeout: 4000 }); else await e.click({ timeout: 4000 }); };
    const guide = () => page.evaluate(() => { const t = SPICE.UI.debug.state().tutorial; return t && { index: t.index, until: t.until }; });
    const work = () => page.evaluate(() => SPICE.UI.debug.getCircuit().work);
    const picture = async (id) => { if (PICTURES) await page.screenshot({ path: path.join(PICTURES, id + '-' + name + '.png') }); };
    /** Choose a word of a card and exchange it for the wanted one, as a player does: the card, the word in the strip, the choice. */
    const set = async (id, block, row, slot, change) => {
      for (let k = 0; k < 24; k++) {
        const s = await page.evaluate(([i, b, r, s1, other]) => {
          const l = SPICE.LEVELS.find((x) => x.id === i), E = SPICE.Stage.engine('vhdl'), w = SPICE.UI.debug.getCircuit().work, want = other ?? l.solution[b][r][s1], o = E.options(l, w, { block: b, row: r, slot: s1 });
          return { now: w[b][r][s1], want, pick: o.kind === 'pick' ? o.list.findIndex((x) => x.v === want) : o.max - o.min <= 5 ? want - o.min : null };
        }, [id, block, row, slot, change]);
        if (s.now === s.want || (s.now == null && s.want == null)) return;
        if (!(await page.locator(`.vh-row.on[data-b="${block}"][data-r="${row}"]`).count())) await press(`.vh-row[data-b="${block}"][data-r="${row}"]${block === 'port' || block === 'A' || block === 'B' ? ` [data-s="${slot}"]` : ''}`);
        if (!(await page.locator(`.vh-sw.on[data-word="${slot}"]`).count())) await press(`.vh-sw[data-word="${slot}"]`);
        await press(s.pick != null ? `.vh-op[data-pick="${s.pick}"]` : `.vh-op.by[data-by="${s.want > s.now ? 1 : -1}"]`);
      }
      check(false, `${name} ${id}: ${block}.${row}.${slot} does not reach its value`);
    };
    const slots = (id, block, row) => page.evaluate(([i, b, r]) => SPICE.Stage.engine('vhdl').slots(SPICE.LEVELS.find((x) => x.id === i), SPICE.UI.debug.getCircuit().work, b, r).map((s) => s.s).sort((p, q) => (q === 'a') - (p === 'a')), [id, block, row]);
    const run = async (id) => {
      const t0 = Date.now();
      await press('[data-testid=run]');
      await page.waitForFunction(() => { const f = document.querySelector('[data-testid=fail-message]'); return !!document.querySelector('[data-testid=result-pass]') || (f && !f.hidden); }, null, { timeout: 6000 });
      const r = await page.evaluate(() => { const s = SPICE.UI.debug.state(), c = document.querySelector('[data-testid=result-pass]'); return { pass: !!c, stars: s.lastResult && s.lastResult.stars, rows: [...document.querySelectorAll('.res-tbl tbody tr')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()), said: ((document.querySelector('[data-testid=fail-message]') || {}).innerText || '').replace(/\s+/g, ' ') }; });
      return Object.assign(r, { ms: Date.now() - t0 });
    };

    const ids = await page.evaluate(() => SPICE.LEVELS.filter(l => l.stage === 'vhdl').map(l => l.id));
    for (const id of ids) {
      await page.evaluate((i) => SPICE.UI.debug.gotoLevel(i, { tutorial: true }), id);
      await page.waitForTimeout(500);
      const level = await page.evaluate((i) => { const l = SPICE.LEVELS.find((x) => x.id === i); return { start: l.start, solution: l.solution, steps: (l.tutorial || []).length }; }, id);
      const cards = Object.keys(level.solution).filter((b) => b !== 'port');
      if (id === 'vhdl-1') {   // along the bubbles, up to the last one, which leaves the two statements to the player
        const to = { 'work:named': [['port', 0, 'n']], 'work:out': [['port', 3, 'm']], 'work:wide': [['port', 1, 'w'], ['port', 2, 'w']], 'work:club0': [['port', 0, 'b2']], 'work:club': [1, 2, 3].map((r) => ['port', r, 'b2']), 'work:store': [0, 1, 2, 3].map((r) => ['port', r, 'b3']) };
        for (let i = 0; i < level.steps - 1; i++) {
          const g = await guide();
          check(g && g.index === i, `${name} ${id}: bubble ${i + 1}, the guide says ${JSON.stringify(g)}`);
          if (!g) break;
          if (g.until.startsWith('work:') && g.until !== 'work:card') {
            const visible = await page.evaluate(() => {
              const d = SPICE.UI.debug, r = d.targetRect(d.state().tutorial.target);
              if (!r) return false;
              const p = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2);
              return !!p && !!p.closest('.vh-cards, .vh-opts');
            });
            check(visible, name + ' ' + id + ': the current cell or its choices can be tapped at ' + g.until);
          }
          if (g.until === 'next') await press('[data-testid=tutorial-next]');
          else if (g.until === 'work:card') await press('.vh-plus[data-b="body"][data-add="when"]');
          else for (const c of to[g.until]) await set(id, ...c);
          await page.waitForFunction((k) => { const t = SPICE.UI.debug.state().tutorial; return t && t.index === k; }, i + 1, { timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(200);
        }
      } else {
        for (let i = 0; i < level.steps; ++i) {
          const g = await guide();
          check(g && g.index === i, name + ' ' + id + ': guide step ' + i);
          if (!g) break;
          await picture(id + '-guide-' + i);
          if (g.until === 'next') await press('[data-testid=tutorial-next]');
          else if (g.until === 'work:three') for (let n = 0; n < 2; ++n) await press('.vh-plus[data-b="B"]');
          else if (g.until === 'work:burst') await set(id, 'B', 2, 'v');
          else if (g.until === 'work:ring') for (let n = 0; n < 3; ++n) await set(id, 'B', n, 'c1');
          else throw new Error('Unknown guide step ' + g.until);
          await page.waitForFunction(k => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index === k; }, i + 1, { timeout: 3500 });
          await page.waitForTimeout(200);
        }
        const r = await run(id);   // the board as it lies there: the run says what is missing
        check(!r.pass && r.said.length > 12, `${name} ${id}: the first run fails and says why: ${r.said}`);
      }
      // the cards the reference has, one after the other …
      for (const b of cards) {
        const first = b === 'B' && id === 'vhdl-2' ? 3 : b === 'A' || b === 'B' || id === 'vhdl-1' ? 1 : 0;
        while ((await work())[b].length > first) { await press(`.vh-row[data-b="${b}"][data-r="0"]`); await press('.vh-act[data-act="cut"]'); }
        for (const c of level.solution[b].slice(first)) await press(`.vh-plus[data-b="${b}"][data-add="${c.f || 'state'}"]`);
      }
      // … and their words
      for (const b of Object.keys(level.solution)) for (let r = 0; r < level.solution[b].length; r++) for (const s of await slots(id, b, r)) await set(id, b, r, s);
      check(require('node:util').isDeepStrictEqual(await work(), level.solution), `${name} ${id}: the work is the reference`);
      if (id === 'vhdl-2' || id === 'vhdl-4') {
        // Make a real edit, replay the preceding beat, return to the fault, then repair it.
        const field = id === 'vhdl-2' ? ['B', 2, 'v'] : ['body', 3, 'op'];
        await set(id, ...field, id === 'vhdl-2' ? 0 : 'nor');
        const failed = await run(id);
        check(!failed.pass && failed.ms < 2000, name + ' ' + id + ': deliberate error');
        const beat = () => page.locator('.vh-film output').textContent({ timeout: 2000 }).then(v => Number(v.match(/\d+/)[0]));
        const last = await beat();
        check(last === (id === 'vhdl-2' ? 3 : 8), id + ': ends on the wrong beat');
        await picture(id + '-failed');
        await press('.vh-go[data-go="-1"]');
        check(await beat() === last - 1, id + ': preceding beat');
        await picture(id + '-replay');
        await press('.vh-go[data-go="1"]');
        check(await beat() === last && await page.locator('.vh-go[data-go="1"]').isDisabled(), id + ': back to failure');
        await set(id, ...field);
        check(!await page.locator('.vh-film').count(), id + ': a real edit clears the old replay');
      }
      const small = await page.evaluate((touch) => {
        const v = document.querySelector('.vh'), seen = [...v.querySelectorAll('*')].filter((e) => e.getClientRects().length), out = [];
        seen.forEach((e) => { if ([...e.childNodes].some((x) => x.nodeType === 3 && x.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) out.push('type ' + e.textContent.slice(0, 12)); });
        if (touch) seen.filter((e) => e.matches('button, [role=button]')).forEach((e) => { const r = e.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) out.push('target ' + e.textContent.slice(0, 12) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
        return out;
      }, finger);
      check(!small.length, `${name} ${id}: too small: ${small.slice(0, 4).join(', ')}`);
      await picture(id);
      const r = await run(id);
      check(r.ms <= 2000, name + ' ' + id + ': verdict within two seconds');
      check(!!await page.locator('[data-testid=stage-verdict]').textContent(), name + ' ' + id + ': the verdict is on the card');
      check(r.pass && r.stars === 3 && r.rows.length === 2, `${name} ${id}: three stars: ${JSON.stringify(r)}`);
      await picture(id + '-pass');
      console.log(`${name}  ${id}  ${r.pass ? r.stars + ' stars' : 'NOT PASSED'}  ${r.rows.join(' | ')}  ${r.ms} ms`);
    }
    await page.close();
  }
  await browser.close();
  console.log(bad ? `${bad} of ${n} checks FAIL` : `all ${n} checks hold`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAILED ' + (e.stack || e)); process.exit(1); });
