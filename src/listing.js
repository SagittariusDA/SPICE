/* SPICE：静电纪元 — listing.js: the last page of the tier SPICE (v1.7; docs/CONTRACT.md §8 '作业结束', the reasons in
 * docs/DESIGN-v16-analog.md §5.10). When a level with `listing: true` is passed for the first time, a line printer's listing
 * comes up over the screen: one line for every solved level in volts with its average power, then the words that closed a
 * real SPICE listing. The time is a real one, too: what this device needs to compute all these levels again.
 *
 * SPICE.Listing = { MS, jobs, rows, build }
 *   jobs(levels, save)      [{ level, power, circuit }]: the solved ones, in the order of the game
 *   rows(levels, save)      the lines: [{ kind: 'title' | 'blank' | 'job' | 'end' | 'time', left, name, right }]
 *   build(ctx, rows, done)  { el, start(), stop() }: the page as an overlay. ctx = { h, tx, Sound, still, grown }: helpers of
 *                           ui.js; still = no motion; grown(paper, up) after every line: the paper will rise by `up` px more.
 *                           A tap prints the rest at once, the next one calls done(). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const MS = 2000;                                        // the whole page is printed in this time
  const pad2 = (n) => String(n).padStart(2, '0');

  function jobs(levels, save) {
    const done = (save && save.done) || {}, circuits = (save && save.circuits) || {};
    return levels.filter((l) => l.mode === 'analog' && l.parent == null && done[l.id]).map((level) => {
      const m = done[level.id].metrics;
      return { level, power: m && typeof m.power === 'number' ? m.power : null, circuit: circuits[level.id] || level.solution };
    });
  }

  function rows(levels, save) {
    const list = jobs(levels, save), out = [{ kind: 'title' }];
    const t0 = performance.now();
    for (const j of list) { try { SPICE.runLevel(j.level, j.circuit); } catch (e) { /* a damaged save: the page is not about it */ } }
    const seconds = (performance.now() - t0) / 1000;
    let tier = null;
    for (const j of list) {
      const T = (SPICE.TIERS || []).find((t) => t.id === j.level.tier);
      if (j.level.tier !== tier) { out.push({ kind: 'blank' }); tier = j.level.tier; }
      out.push({ kind: 'job', id: j.level.id, left: (T ? T.name : j.level.tier) + ' ' + pad2(j.level.num), name: j.level.title, right: j.power == null ? '—' : SPICE.analog.show(j.power, 'W') });
    }
    // English in every language, like the cards of the deck: they are the program's own words
    out.push({ kind: 'blank' }, { kind: 'end', left: 'JOB CONCLUDED' }, { kind: 'time', left: 'TOTAL JOB TIME', right: seconds.toFixed(2) + ' s' });
    return out;
  }

  function build(ctx, list, done) {
    const { h, tx, Sound, still, grown } = ctx;
    const lines = list.map((r) => h('div', { class: 'lst-line ' + r.kind, 'data-level': r.id || null, hidden: true },
      r.kind === 'title' ? h('b', { text: tx('ui.listing.title') })
        : r.kind === 'blank' ? null
          : [h('span', { class: 'l', text: r.left }), r.name ? h('span', { class: 'n', text: r.name }) : null, r.right ? [h('i', { 'aria-hidden': 'true' }), h('span', { class: 'r', text: r.right })] : null]));
    const tail = h('div', { class: 'lst-tail', 'aria-hidden': 'true' });
    const paper = h('div', { class: 'lst-paper' }, lines, tail);
    const go = h('button', { class: 'btn', testid: 'listing-go', text: tx('ui.listing.skip') });
    const out = h('div', { class: 'lst-out' }, go);
    const el = h('div', { class: 'overlay lst', testid: 'listing', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.listing.title') }, h('div', { class: 'backdrop' }), paper, out);

    const each = MS / lines.length;
    let n = 0, t0 = 0, timer = 0;
    const upTo = (k) => { while (n < k) lines[n++].hidden = false; paper.scrollTop = paper.scrollHeight; grown(paper, 0); };
    const all = () => n >= lines.length;
    function finish() {
      clearTimeout(timer);
      upTo(lines.length);
      // the paper is fed on until the text stands in the middle of the screen
      const rest = Math.max(0, Math.round((el.clientHeight - out.offsetHeight - paper.offsetHeight) / 2));
      tail.style.height = rest + 'px';
      grown(paper, rest);
      go.textContent = tx('ui.listing.next');
      el.classList.add('is-done');
    }
    function step() {
      upTo(Math.min(lines.length, 1 + Math.floor((performance.now() - t0) / each)));
      Sound.play('tick-soft');
      if (all()) finish(); else timer = setTimeout(step, each);
    }
    el.addEventListener('click', () => { if (!all()) { finish(); return; } Sound.play('click'); done(); });
    return {
      el,
      start() { t0 = performance.now(); if (still) finish(); else step(); try { go.focus({ preventScroll: true }); } catch (e) { /* ignore */ } },
      stop() { clearTimeout(timer); },
    };
  }

  SPICE.Listing = { MS, jobs, rows, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
