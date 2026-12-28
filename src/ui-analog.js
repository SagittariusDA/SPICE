/* SPICE：静电纪元 — ui-analog.js: the panels of the analog levels (v1.6, board mode 'analog'; docs/CONTRACT.md §8 'The analog
 * board', the reasons in docs/DESIGN-v16-analog.md §5): the 打印纸 in the place of the 真值表, the two star lines, the value
 * strip and the scan bar under the board, the live loop and the printing of a run. ui.js owns the screen and asks this
 * file through short hooks; editor.js draws the board; paper.js draws the sheet; analog.js has all numbers and words.
 *
 * SPICE.UIAnalog.create(ctx) -> the object UA of ui.js. ctx: what it needs of ui.js:
 *   S            the state of the screen (level, circuit, selection, sim, par, running)
 *   h, tx, esc, icon, starSvg, Sound, sleep, FAST, REDUCED     helpers and flags
 *   edCall(name, …)      a method of the board;  redraw()  = simulateLive(): live() again, then everything that shows it
 *   tutEvent(kind)       'value:R1' (its value was changed), 'scanned'
 *   leaveNet()           the 网表 is no longer being typed in: what stands there is read
 *
 * One level is open at a time; U is its state. Two questions are kept apart:
 *   what does the circuit do?          compute(): the run and its curves, once per edit
 *   what does the board show of it?    board(): one line of the sheet (U.scan), once per edit and per move of the scan bar */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;   // Node: nothing to do

  const SLOW_MS = 4, WAIT_MS = 120;                 // a circuit that takes longer than SLOW_MS is computed when the edits pause
  const PLAY_MS = { dc: 3000, tran: 4000 };         // ▶ runs through the whole sheet in this time
  const LINE_MS = 80, SHEET_MS = 1200;              // a run prints a line in LINE_MS at most, the sheet in SHEET_MS at most
  const TICK_MS = 50;                               // the printer's sound: 20 ticks a second at most
  const TIME_STEPS = 1000;                          // the scan bar's steps on a waveform
  const HOLD_MS = 420, REPEAT_MS = 110;             // − and ＋ held down: the first repeat, the next ones
  const VALUE_TICK_MS = 70;                         // the sound of a value step, at most this often
  const STAY_MS = 500, TAP_STAY_MS = 1100;          // the sheet over the board stays this long after the finger left the slider, − or ＋
  const REST_MS = 650;                              // the tutorial goes on when the finger has been off the strip or the bar for this long
  // heights in CSS px, as styles/analog.css has them: strip (with, without its text line), bar, the goal above the board by its lines
  const STRIP = 70, FLAT = 52, BAR = 48, FLAT_BAR = 52, GOAL_LINE = 18, GOAL_BOX = 18, SHEET_MIN = 110;
  const SLIDER_MIN = 100;                           // the words of the bar go above its slider when they leave it less than this

  function create(ctx) {
    const { S, h, tx, esc, icon, starSvg, Sound, sleep, edCall, redraw, tutEvent, FAST } = ctx;
    const A = SPICE.analog, P = SPICE.Paper;
    let U = null;

    const is = (level) => !!(level && level.mode === 'analog');
    const isDc = () => U.level.analysis.type === 'dc';
    const lib = (type) => (SPICE.LIB && SPICE.LIB[type]) || { name: type, short: type };
    /** A number and its unit never part at the end of a line. */
    const nb = (s) => String(s == null ? '' : s).replace(/(\d) (?=[A-Za-zµΩ])/g, '$1\u00a0')
      .replace(/V (?=以[上下])/g, 'V\u00a0');
    const setText = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
    /** A power in words; below 1 nW, where the sum of nothing ends up, it is 0 W, as on the part cards. */
    const watts = (p) => nb(A.show(Math.abs(p) < 1e-9 ? 0 : p, 'W'));

    /* ---------------------------------------------------------------- a level opens and closes */

    /** Before the panels of the level are built. */
    function open(level) {
      close();
      if (!is(level)) return;
      U = {
        level, el: {}, scan: A.opening(level), sig: null, res: null, curves: null, stale: false, cost: 0, timer: 0,
        printed: [], raf: 0, play: 0, ro: null, geo: new Map(),
        held: null, upAt: -1e9, hold: 0, said: new Set(), ticked: -1e9,       // the finger on the strip, the bar or a sheet
        flash: 0, mode: '', band: 0, goalLines: 0, goalFull: 1, note: '', midRo: null, peekT: 0, printing: false,   // what stands under and over the board
        rest: 0, guide: false,                                                // the tutorial: its next bubble waits, its bubble is about the sheet
      };
    }
    function close() {
      if (!U) return;
      stop();
      [U.timer, U.hold, U.flash, U.peekT, U.rest].forEach(clearTimeout);
      if (U.raf) cancelAnimationFrame(U.raf);
      if (U.ro) U.ro.disconnect();
      if (U.midRo) U.midRo.disconnect();
      U = null;
    }
    /** A saved board on today's value lists. */
    const tidy = (level, circuit) => (is(level) && circuit ? A.tidy(level, circuit) : circuit);

    /* ---------------------------------------------------------------- 任务: star lines and sheet */

    function goalLines() {
      const p = S.par || {}, E = U.el;
      const row = (words, now) => h('div', { class: 'row' }, h('span', { class: 'st', html: starSvg(true) }), h('span', { class: 'w', text: words }), now);
      E.nowParts = h('span', { class: 'now' }); E.nowPower = h('span', { class: 'now' });
      return h('div', { class: 'an-goals', testid: 'analog-goals' },
        row(p.parts === 0 ? tx('ui.goal.noParts') : tx('ui.goal.parts', { n: p.parts }), E.nowParts),
        row(nb(tx('ui.goal.power', { p: watts(p.power) })), E.nowPower));
    }
    function sheet() {
      const E = U.el;
      E.paper = canvas('paper');
      E.legend = h('p', { class: 'an-legend', text: tx('ui.paper.legend').replace('* ', '*\u00a0') });
      E.tip = h('p', { class: 'tt-tip', html: icon('tap') + '<span>' + esc(tx('ui.paper.tip')) + '</span>' });
      const measured = U.level.tests.some(t => t.measure);
      E.sheet = h('div', { class: 'truth an-sheet' + (measured ? ' an-measured' : '') },
        h('div', { class: 'sec-h' }, h('span', { class: 'pad' }), tx('ui.paper.title'), h('span', { class: 'grow' }), h('span', { class: 'note', text: tx('ui.paper.rows', { n: P.rowsOf(U.level).length }) })),
        E.paper, E.legend, E.tip);
      return E.sheet;
    }
    /** A sheet. Pressed and dragged it moves the line the board stands at, as the scan bar does (on a waveform: any moment
     *  between two lines too); so do ↑ ↓, Page Up and Down, Home and End. */
    function canvas(id) {
      const c = h('canvas', { class: 'an-paper', testid: id, role: 'img', tabindex: '0' });
      let down = null;                                   // the pointer that drags; a second finger changes nothing
      const to = (e) => {
        const g = U && U.geo.get(c), y = e.clientY - c.getBoundingClientRect().top;
        if (g) { if (isDc()) scanLine(g.rowAt(y)); else scanTo(g.xAt(y)); }
      };
      c.addEventListener('pointerdown', (e) => {
        if (e.button || down !== null) return;
        down = e.pointerId;
        try { c.setPointerCapture(down); } catch (x) { /* a synthetic event */ }
        to(e);
      });
      c.addEventListener('pointermove', (e) => { if (down === e.pointerId) to(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => c.addEventListener(n, (e) => { if (down === e.pointerId) down = null; }));
      c.addEventListener('contextmenu', (e) => { if (down !== null) e.preventDefault(); });   // a long press is a drag that has not moved yet
      c.addEventListener('keydown', (e) => {
        if (!U || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = lineNow(), at = { ArrowUp: k - 1, ArrowDown: k + 1, PageUp: k - 5, PageDown: k + 5, Home: 0, End: P.rowsOf(U.level).length - 1 }[e.key];
        if (at == null) return;
        e.preventDefault(); scanLine(at);
      });
      return c;
    }

    /* ---------------------------------------------------------------- 电路: value strip, scan bar, the sheet without numbers */

    function tools() {
      const E = U.el, L = U.level, dc = isDc(), n = A.lines(L).length;
      E.vId = h('b'); E.vName = h('span', { class: 'vs-n' }); E.vVal = h('span', { class: 'vs-v' }); E.vNow = h('span', { class: 'vs-now' });
      E.down = holdable(h('button', { class: 'btn vs-b', testid: 'value-down', 'aria-label': tx('ui.value.down'), title: tx('ui.value.down'), text: '−' }), () => bump(-1));
      E.up = holdable(h('button', { class: 'btn vs-b', testid: 'value-up', 'aria-label': tx('ui.value.up'), title: tx('ui.value.up'), text: '＋' }), () => bump(1));
      E.slider = h('input', { type: 'range', class: 'an-range', testid: 'value-slider', min: 0, max: 1, step: 1, oninput: () => { const p = part(), l = p && A.steps(L, p.type); if (l) setValue(p, l[Number(E.slider.value)]); } });
      E.strip = h('div', { class: 'an-strip', testid: 'value-strip' },
        h('div', { class: 'vs-t' }, E.vId, E.vName, E.vVal, E.vNow),
        h('div', { class: 'vs-c' }, E.down, E.slBox = h('div', { class: 'an-r' }, E.slider), E.up),
        E.vLive = h('div', { class: 'vs-live' }),
        h('div', { class: 'vs-none', html: icon('tap') + '<span>' + esc(tx(Object.keys(L.values || {}).length ? 'ui.value.empty' : 'ui.value.none')) + '</span>' }));

      E.play = h('button', { class: 'btn sc-b', testid: 'scan-play', onclick: () => { Sound.play('click'); if (U.play) stop(); else play(); } });
      E.scan = h('input', { type: 'range', class: 'an-range', testid: 'scan', min: 0, max: dc ? n - 1 : TIME_STEPS, step: 1, title: tx('ui.scan.tip'), 'aria-label': tx('ui.scan.aria', { name: A.place(L, 0).name }),
        oninput: () => { const v = Number(E.scan.value); scanTo(dc ? A.lines(L)[v] : moment(v)); } });
      // each number stands in a box as wide as its longest text, so that nothing moves while the bar does
      const box = (cls, longest) => { const t = h('span'); return [h('span', { class: 'sc-w ' + cls }, h('i', { 'aria-hidden': 'true', text: longest }), t), t]; };
      const longest = (list) => list.reduce((a, b) => (b.length > a.length ? b : a), '');
      const at = A.lines(L).concat(dc ? [] : Array.from({ length: 143 }, (_, k) => moment(7 * k))).map((x) => A.place(L, x)).map((p) => nb(tx('ui.scan.at', { name: p.name, v: p.value })));
      const [atBox, outBox, pBox] = [box('sc-at', longest(at)), box('sc-out', nb(L.outputs[0] + ' −888 mV')), box('sc-p', nb(tx('ui.scan.power', { p: '88.8 mW' })))];
      E.at = atBox[1]; E.out = outBox[1]; E.power = pBox[1];
      E.bar = h('div', { class: 'an-scan', testid: 'scan-bar' }, E.play, E.scBox = h('div', { class: 'an-r' + (dc ? '' : ' smooth') }, E.scan), E.words = h('div', { class: 'sc-t' }, atBox[0], outBox[0], pBox[0]));
      slide(E.scBox, 0, n);

      E.small = canvas('paper-strip');
      E.smallBox = h('div', { class: 'an-small' }, E.small);
      playIcon();
      return [E.strip, E.bar, E.smallBox];
    }
    /** Once the panels are in the page: the sheets follow the size of their boxes. */
    function mounted() {
      if (!U) return;
      const E = U.el, box = E.sheet && E.sheet.closest('.scroll');
      U.sig = null;                                       // built again in another language: the messages of the last run too
      if (U.ro) U.ro.disconnect();
      U.geo.clear();
      if (typeof ResizeObserver !== 'undefined') {
        // the 任务 panel and what stands beside the sheet in it (a brief that opens or closes), and the small sheet's box:
        // a tab that comes up, a window that changes. The sheet itself is not watched, its height is what fit() decides
        U.ro = new ResizeObserver(() => { fit(); paint(); });
        [box, E.smallBox].concat(box ? [].slice.call(box.children) : []).forEach((el) => { if (el && el !== E.sheet) U.ro.observe(el); });
      }
      fit(); paint();
    }
    // a window that moves to a finer or coarser screen: the boxes keep their size, only the canvases need more or fewer pixels.
    // One query is right for one pixel ratio, so each change asks for the next
    (function watchPixels() {
      try { window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)').addEventListener('change', () => { paint(); watchPixels(); }, { once: true }); } catch (e) { /* an old browser: the next edit draws again */ }
    })();
    /** The height of the sheet: lines as high as the panel has room for without scrolling, inside the limits of paper.js. The
     *  legend and the tip stand under it where room is left beside the highest lines, the legend first; where 任务 is a tab of
     *  its own (a phone) both always do, and what does not fit scrolls. */
    function fit() {
      const E = U && U.el, c = E && E.paper, box = c && c.closest('.scroll');
      if (!box || !box.clientHeight || !c.offsetParent) return;
      const cs = getComputedStyle(box), kids = box.children, tab = S.ref.tabs && S.ref.tabs.main;
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) - (parseFloat(cs.getPropertyValue('--tut-pad')) || 0);   // not the room under a tutorial bubble
      const rest = (legend, tip) => {                     // px of everything but the sheet, with or without the two texts
        E.legend.hidden = !legend; E.tip.hidden = !tip;
        return kids[kids.length - 1].getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top - c.getBoundingClientRect().height + pad;
      };
      const full = P.height(U.level, P.LINE.max), room = box.clientHeight;
      let others = rest(true, true);
      if (!(tab && tab.getClientRects().length)) {
        if (others + full > room) others = rest(true, false);
        if (others + full > room) others = rest(false, false);
      }
      const want = P.height(U.level, P.lineHeight(U.level, room - others)) + 'px';
      if (c.style.height !== want) c.style.height = want;
    }

    /* ---------------------------------------------------------------- what stands where: board, strip, bar, small sheet, goal */

    // styles/analog.css says which of three ways the window has (--an-lay on .an-mid):
    //   under    the big sheet is beside the board (1440, 1024 × 768): board, strip, bar
    //   column   upright phones and tablets: board, strip, bar and, when there is room, the small sheet
    //   side     a phone on its side: board | small sheet, and strip | bar in one row under them
    // and arrange() how much of it there is room for (a phone's browser bars take 100 to 180 px off its height), as a class:
    //   tall     (column) with the small sheet: it gets what the board at its full size leaves
    //   text     no small sheet: it comes over the board while a finger is on the value strip (peek) and while a run prints
    //   flat     … and the strip and the bar have their words above their sliders instead of a line of their own
    function arrange() {
      const E = U && U.el, m = E && E.strip && E.strip.parentNode, w = m ? m.clientWidth : 0, all = m ? m.clientHeight : 0;
      if (!w || !all) return;                              // on another tab: again when it shows
      const lay = getComputedStyle(m).getPropertyValue('--an-lay').trim(), pad = w < 520 ? 6 : 14;
      const board = Math.ceil(0.6 * (w - 2 * pad)) + 2 * Math.min(pad, 8);        // the height the whole board takes at this width (editor.js _layout)
      E.bar.classList.remove('above');
      const long = w - 84 - E.words.offsetWidth < SLIDER_MIN, bar = long ? FLAT_BAR : BAR;       // long words (another language) go above the slider; 84: ▶ and the gaps
      const two = 2 * GOAL_LINE + GOAL_BOX, over = all - STRIP - bar - board;       // over: what the board, the strip and the bar leave
      const mode = lay === 'side' ? 'flat' : lay !== 'column' ? (all - STRIP - bar < Math.min(board, 300) ? 'flat' : 'text')
        : over >= two + SHEET_MIN ? 'tall' : over >= two + 8 ? 'text' : 'flat';
      ['tall', 'text', 'flat'].forEach((c) => m.classList.toggle(c, c === mode));
      E.bar.classList.toggle('above', long || mode === 'flat');
      U.mode = lay + ' ' + mode;
      const free = mode === 'flat' ? all - FLAT - FLAT_BAR - board : mode === 'tall' ? over - SHEET_MIN : over;
      foldGoal(lay === 'column' ? Math.floor((free - GOAL_BOX) / GOAL_LINE) : 0, w);
      // With only the folded goal above a very short board, a warning in the bottom
      // corner covers the second battery. Use the free end of the parts row instead.
      const live = S.ref.liveChip;
      const palette = lay === 'column' && !U.goalLines && w < 520 && S.ref.root.querySelector('.palette');
      const target = palette || S.ref.chipRow;
      if (live.parentNode !== target) target.insertBefore(live, palette ? null : S.ref.runChip);
      m.style.setProperty('--sheet-h', Math.max(SHEET_MIN, over - U.band) + 'px');
      if (lay === 'side') {
        // Keep the board at its natural aspect ratio where possible. Reserve
        // up to 170px for the warning, without using more than half the row.
        const boardWidth = (all - FLAT_BAR - 12) / 0.6 + 12;
        const sheetWidth = Math.min(w / 2, Math.max(170, Math.min(320, w - boardWidth)));
        m.style.setProperty('--sheet-w', Math.round(sheetWidth) + 'px');
      }
      if (!hasPeek()) peek(false, 0); else if (U.guide) peek(true);
      renderNote(true);
      ctx.insets();
    }
    /** Is the small sheet kept back on this screen, and laid over the board when it is wanted? */
    const hasPeek = () => /^column (text|flat)$/.test(U.mode);
    /** The small sheet over the board (on) and, `stay` ms later, away again. */
    function peek(on, stay) {
      const m = U.el.strip && U.el.strip.parentNode;
      if (!m) return;
      clearTimeout(U.peekT);
      m.classList.toggle('guide', U.guide && hasPeek());
      if (on) { if (hasPeek()) m.classList.add('peek'); m.classList.remove('leave'); if (!U.guide) ctx.tutPlace(); return; }
      if (!m.classList.contains('peek') || (U.guide && hasPeek())) return;            // the tutorial talks about it: it stays
      const off = () => m.classList.remove('peek', 'leave');
      if (!stay) off(); else U.peekT = setTimeout(() => { m.classList.add('leave'); U.peekT = setTimeout(off, 160); }, stay);
    }
    // While a run prints on such a screen the sheet lies over the board; after a failure it stays there, for its X, until the next press.
    function peekRun() {
      if (S.running) { if (U.printed.length && !U.printing) { U.printing = true; peek(true); } return; }
      if (!U.printing) return;
      U.printing = false;
      if (!U.printed.length || (U.res && U.res.passed)) { peek(false, 0); return; }
      const u = U, away = (e) => { if (e.target && e.target.closest && e.target.closest('.fail-msg')) return; window.removeEventListener('pointerdown', away, true); if (U === u && !(U.held && U.held.value)) peek(false, 0); };
      window.addEventListener('pointerdown', away, true);
    }

    // The goal over the board (phones and tablets; beside the board the 任务 panel has it). It stands above the board, never on
    // it: in full when there is room for its lines, else cut, else only 「目标」 in the corner; then a tap opens and closes it.
    // What is wrong with the circuit stands on the 打印纸, where the pencil line is missing. A narrow phone without a sheet has it
    // here, under the goal, which gives up a line for it; a wide screen, whose sheet may be behind another tab, in the status line.
    function goalChip() {
      const E = U.el, turn = () => { if (!E.goal.classList.contains('cut')) return; Sound.play('click'); openGoal(!E.goal.classList.contains('open')); };
      E.goalT = h('div', { class: 'gc-t' }, h('b', { text: tx('ui.info.goal') }), h('span', { text: nb(U.level.goal || '') }));
      E.goalM = h('div', { class: 'gc-m', 'aria-live': 'polite' });
      E.goal = h('div', { class: 'chip goal-chip an-goal', testid: 'goal-chip', onclick: turn }, E.goalT, E.goalM, h('span', { class: 'gc-v', html: icon('chev') }));
      return E.goal;
    }
    function openGoal(on) { const g = U.el.goal; g.classList.toggle('open', on); g.setAttribute('aria-expanded', String(on)); }
    /** The goal gets at most `max` lines (0: none is free above the board). */
    function foldGoal(max, w) {
      const E = U.el, g = E.goal;
      U.band = 0; U.goalLines = 0;
      if (!g || !g.offsetParent) return;
      g.classList.remove('pill', 'cut', 'note'); openGoal(false);
      g.style.setProperty('--gl', 'none');
      const full = Math.max(1, Math.round(E.goalT.offsetHeight / GOAL_LINE)), n = Math.max(0, Math.min(max, full));
      g.classList.toggle('pill', !n); g.classList.toggle('cut', n < full);
      U.goalLines = n; U.goalFull = full; U.band = n ? n * GOAL_LINE + GOAL_BOX : 0;
      g.style.setProperty('--gl', Math.max(1, n));
      E.strip.parentNode.classList.toggle('note-top', !!n && w < 520 && !/tall$/.test(U.mode));
    }
    /** What the goal covers of the board's canvas, for the editor. The status line only speaks of trouble: the board does not make room for it. */
    const insets = () => ({ top: U ? U.band : 0, bottom: 0 });

    /** What is wrong with the board, for the status line: { text, bad } or null. A board without a wire is not wrong yet. */
    function status() {
      const sim = S.sim;
      if (!U || !sim || !sim.message || !((S.circuit && S.circuit.wires) || []).length) return null;
      const bad = !sim.ok || !!sim.burnt;
      return bad || !S.tut ? { text: nb(sim.message), bad } : null;      // half a circuit is no mistake while a guide has it built wire by wire
    }
    function renderNote(again) {
      const E = U.el, g = E.goal, st = status(), text = st ? st.text : '';
      if (!g || (text === U.note && !again)) return;
      U.note = text;
      setText(E.goalM, text); E.goalM.classList.toggle('bad', !!st && st.bad);
      const on = !!st && U.goalLines > 0 && E.strip.parentNode.classList.contains('note-top');
      g.classList.toggle('note', on);
      const left = on ? U.goalLines - Math.round(E.goalM.offsetHeight / GOAL_LINE) : U.goalLines;     // the lines left for the goal
      g.classList.toggle('nogoal', on && left < 1); g.classList.toggle('cut', left < U.goalFull);
      g.style.setProperty('--gl', Math.max(1, left));
    }
    /** Once the panels are in the page, before mounted(). */
    function placed() {
      if (!U) return;
      const m = U.el.strip.parentNode;
      if (U.midRo) U.midRo.disconnect();
      if (typeof ResizeObserver !== 'undefined') { U.midRo = new ResizeObserver(() => { if (U) arrange(); }); U.midRo.observe(m); }
      arrange();
    }

    /* ---------------------------------------------------------------- the finger on the strip, the bar or a sheet */

    // U.held: what is pressed there now. Two things wait for the release: the tutorial's next bubble (it would come up under
    // the finger), and on a short phone the sheet over the board goes.
    window.addEventListener('pointerdown', (e) => {
      if (!U || !e.target || !e.target.closest) return;
      if (U.el.goal && U.el.goal.classList.contains('open') && !e.target.closest('.an-goal')) openGoal(false);
      if (U.held || e.button) return;
      const el = e.target.closest('.an-strip, .an-scan, .an-paper');
      if (!el) return;
      ctx.leaveNet();
      U.held = { id: e.pointerId, value: el === U.el.strip, slider: e.target === U.el.slider, button: !!e.target.closest('.vs-b') };
      clearTimeout(U.rest);
      if (U.held.value && !U.el.slider.disabled) peek(true);
    }, true);
    ['pointerup', 'pointercancel'].forEach((n) => window.addEventListener(n, (e) => {
      const H = U && U.held;
      if (!H || H.id !== e.pointerId) return;
      U.held = null; U.upAt = performance.now();
      clearTimeout(U.hold);
      if (H.value) { peek(false, H.slider ? STAY_MS : TAP_STAY_MS); renderStrip(); }
      tell();
    }, true));
    /** The tutorial hears of it when the finger has let go and rested, and ▶ has come to its end: who steps through three
     *  values looks at the pencil line, not at the next bubble. */
    const say = (kind) => { U.said.add(kind); tell(); };
    const busy = () => !!(U && (U.held || U.play));
    // A single press can send dozens of value changes. Its identity lasts until release.
    const valueGesture = () => U && U.held && U.held.value ? U.held : null;
    const valueFocused = () => !!(U && U.el && U.el.slider === document.activeElement);
    // A delayed release belongs to the previous step, never to a restored one.
    function cancelGuideEvents() {
      if (!U) return;
      clearTimeout(U.rest);
      U.said.clear();
    }
    function tell() {
      if (!U) return;
      clearTimeout(U.rest);
      if (busy() || !U.said.size) return;
      const u = U;
      U.rest = setTimeout(() => { if (U !== u) return; const said = Array.from(U.said); U.said.clear(); said.forEach((kind) => tutEvent(kind)); }, FAST ? 0 : REST_MS);
    }
    /** − and ＋: one step at the press, then again and again while it is held down. */
    function holdable(b, act) {
      b.addEventListener('pointerdown', (e) => {
        if (!U || e.button || b.disabled) return;
        clearTimeout(U.hold); act();
        const again = () => { if (U && U.held && U.held.id === e.pointerId) { act(); U.hold = setTimeout(again, REPEAT_MS); } };
        U.hold = setTimeout(again, HOLD_MS);
      });
      b.addEventListener('click', (e) => { if (U && (!e.detail || performance.now() - U.upAt > 700)) act(); });   // the keyboard; the press itself has acted
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return b;
    }

    /* ---------------------------------------------------------------- the part whose value the strip changes */

    /** The selected part of the player's circuit, or null. */
    function part() {
      const s = S.selection;
      return (s && s.kind === 'comp' && ((S.circuit && S.circuit.comps) || []).find((c) => c.id === s.id)) || null;
    }
    function setValue(p, v) {
      if (!U || S.running || !(v > 0) || v === p.value) return;
      if (S.ed && typeof S.ed.setValue === 'function') edCall('setValue', p.id, v);
      else ctx.reload(Object.assign({}, S.circuit, { comps: S.circuit.comps.map((c) => (c.id === p.id ? Object.assign({}, c, { value: v }) : c)) }));   // until editor.js has setValue
      const now = performance.now();
      if (now - U.ticked >= VALUE_TICK_MS) { U.ticked = now; Sound.play('tick-soft'); }
      say('value:' + p.id);
    }
    function bump(dir) { const p = part(); if (p && A.steps(U.level, p.type)) setValue(p, A.step(U.level, p, dir)); }

    /** 「两端 3.95 V，电流 840 µA，功率 3.32 mW」 in pieces that stay whole: what does not fit goes, the last one first. */
    const pieces = (text) => (text ? nb(text).split(/(?=[，,])/) : []);
    function setPieces(el, list) {
      while (el.children.length > list.length) el.lastChild.remove();
      list.forEach((t, i) => setText(el.children[i] || el.appendChild(h('span')), t));
    }
    function renderStrip() {
      const E = U.el, p = part(), l = p && A.steps(U.level, p.type);
      E.strip.setAttribute('data-kind', !p ? 'none' : l ? 'value' : 'fixed');
      const off = !l || !!S.running;
      E.slider.disabled = off;
      if (!l) E.down.disabled = E.up.disabled = true;
      if (!p) return;
      const live = S.sim && S.sim.parts ? S.sim.parts[p.id] : null, [own, now] = A.numbers(p, live), unit = SPICE._analog.PARTS[p.type].unit;
      setText(E.vId, p.id); setText(E.vName, lib(p.type).name); setText(E.vVal, l ? nb(A.show(p.value, unit)) : '');
      setPieces(E.vNow, pieces(l ? now : own)); setPieces(E.vLive, l ? [] : pieces(now));
      if (!l) return;
      const k = l.reduce((b, v, i) => (Math.abs(Math.log(v / p.value)) < Math.abs(Math.log(l[b] / p.value)) ? i : b), 0);
      E.slider.max = l.length - 1; E.slider.value = k;
      slide(E.slBox, k / (l.length - 1), l.length);
      E.slider.setAttribute('aria-label', tx('ui.value.aria', { id: p.id }));
      E.slider.setAttribute('aria-valuetext', nb(tx('ui.value.at', { v: A.show(p.value, unit), k: k + 1, n: l.length })));
      if (!(U.held && U.held.button)) { E.down.disabled = off || k === 0; E.up.disabled = off || k === l.length - 1; }   // a button that goes dead under the finger would never hear its release
    }
    /** The look of a slider: filled up to p (0…1), a mark at each of its n places. */
    function slide(box, p, n) { box.style.setProperty('--p', p.toFixed(4)); if (n) box.style.setProperty('--n', n); }

    /* ---------------------------------------------------------------- the line the board stands at */

    const lineNow = () => (S.sim && S.sim.place ? S.sim.place.line : 0);
    /** The k-th place of the bar on a waveform. */
    const moment = (k) => U.level.analysis.stop * k / TIME_STEPS;
    function scanTo(x, by) {
      if (!U || S.running) return;
      if (by !== 'play') stop();
      if (x === U.scan) return;
      U.scan = x;
      redraw();
      say('scanned');
    }
    function scanLine(k) { const xs = A.lines(U.level); scanTo(xs[Math.max(0, Math.min(xs.length - 1, k))]); }
    function play() {
      const xs = isDc() ? A.lines(U.level) : null, stopAt = xs ? xs.length - 1 : U.level.analysis.stop;
      const from = xs ? lineNow() : U.scan, start = from >= stopAt * 0.999 ? 0 : from, t0 = performance.now(), all = FAST ? 1 : PLAY_MS[U.level.analysis.type];
      const step = () => {
        const p = start + stopAt * (performance.now() - t0) / all, end = p >= stopAt;
        scanTo(xs ? xs[end ? stopAt : Math.floor(p)] : end ? stopAt : moment(Math.round(TIME_STEPS * p / stopAt)), 'play');
        if (end) stop(); else U.play = requestAnimationFrame(step);
      };
      U.play = requestAnimationFrame(step);
      playIcon();
    }
    function stop() { if (U && U.play) { cancelAnimationFrame(U.play); U.play = 0; playIcon(); tell(); } }
    function playIcon() {
      const b = U.el.play; if (!b) return;
      b.innerHTML = U.play ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : icon('play');
      b.setAttribute('aria-label', tx(U.play ? 'ui.scan.pause' : 'ui.scan.play')); b.title = tx(U.play ? 'ui.scan.pause' : 'ui.scan.play');
    }
    /** A supply on the board was tapped: it has no switch, the scan bar is where its value changes. */
    function onSupply() {
      const b = U && U.el.bar; if (!b) return;
      b.classList.add('flash');
      clearTimeout(U.flash); U.flash = setTimeout(() => b.classList.remove('flash'), 450);
      Sound.play('click');
    }
    function renderBar() {
      const E = U.el, sim = S.sim || {}, L = U.level, at = A.place(L, U.scan);
      E.scan.value = isDc() ? lineNow() : Math.round(TIME_STEPS * U.scan / L.analysis.stop);
      slide(E.scBox, E.scan.value / E.scan.max);
      E.scan.disabled = E.play.disabled = !!S.running;
      const said = nb(tx('ui.scan.at', { name: at.name, v: at.value })), out = L.outputs[0], v = sim.outputs ? sim.outputs[out] : null;
      E.scan.setAttribute('aria-valuetext', said);
      const v0 = said.lastIndexOf(nb(at.value));
      setPieces(E.at, v0 > 0 ? [said.slice(0, v0), said.slice(v0)] : [said]);        // where there is no room for both, the name ends in 「…」, not the number
      setText(E.out, v == null ? (sim.ok ? out + ' ' + tx('editor.floating') : '') : nb(out + ' ' + A.show(Math.abs(v) < 5e-4 ? 0 : v, 'V')));
      setText(E.power, sim.power != null ? nb(tx('ui.scan.power', { p: watts(sim.power) })) : '');
    }

    /* ---------------------------------------------------------------- the live loop */

    // what the numbers depend on: parts with their values, and wires. Positions do not count.
    function signature(c) {
      return ((c && c.comps) || []).map((x) => x.id + ':' + x.type + ':' + x.value).sort().join(',') + '|' +
        ((c && c.wires) || []).map((w) => { const a = w.a.comp + '.' + w.a.pin, b = w.b.comp + '.' + w.b.pin; return a < b ? a + '>' + b : b + '>' + a; }).sort().join(',');
    }
    const circuit = () => S.circuit || SPICE.emptyCircuit();
    function compute(res) {
      const t0 = performance.now();
      clearTimeout(U.timer);
      U.res = res || A.run(U.level, circuit());
      U.curves = A.curves(U.level, circuit(), U.res);
      U.cost = performance.now() - t0; U.stale = false;
    }
    /** simulate() for this screen: the board of S.circuit at the place of the scan bar (what editor.setSimResult takes). */
    function live() {
      const sig = signature(circuit());
      if (sig !== U.sig) {
        U.sig = sig; U.printed = [];                          // an edit wipes the marks off the paper
        if (U.res && U.cost > SLOW_MS && !FAST) {
          U.stale = true; clearTimeout(U.timer);
          const u = U; U.timer = setTimeout(() => { if (U === u && U.stale) { compute(); redraw(); } }, WAIT_MS);
          if (!isDc() && S.sim) return S.sim;                 // a waveform has no board of its own at one moment
        } else compute();
      }
      return board();
    }
    function board() {
      const L = U.level, place = A.at(L, U.stale ? null : U.res, U.scan), v = A.view(L, circuit(), place), row = P.rowsOf(L)[place.line], outputs = {};
      for (const o of L.outputs) outputs[o] = v.ok ? v.volts['OUT:' + o + '.P'] : null;
      return Object.assign({ analog: true, warnings: [] }, v, {
        outputs, expected: row ? row.expected : {}, place: { x: place.x, line: place.line, inputs: place.inputs },
        message: (!U.stale && A.trouble(L, U.res)) || v.message || null, status: v.ok && !v.burnt ? 'ok' : 'short',
      });
    }

    /* ---------------------------------------------------------------- drawing */

    function render() {
      if (!U || !U.el.strip) return;
      renderStrip(); renderBar(); renderGoals(); renderNote(); peekRun(); ctx.card();
      if (!U.raf) U.raf = requestAnimationFrame(() => { if (U) { U.raf = 0; paint(); } });
    }
    function renderGoals() {
      const E = U.el, m = U.res && U.res.metrics, p = S.par || {};
      const now = (el, v, text, par) => { if (!el) return; setText(el, v == null ? '' : nb(tx('ui.goal.now', { v: text }))); el.classList.toggle('over', v != null && par != null && v > par); };
      now(E.nowParts, m ? m.parts : null, m ? String(m.parts) : '', p.parts);
      now(E.nowPower, m && !U.stale ? m.power : null, m && m.power != null ? watts(m.power) : '', p.power);
    }
    /** Both sheets, those that are on the screen. While a run prints, its marks and the print bar; else the scan line. */
    function paint() {
      if (!U) return;
      const L = U.level, C = U.curves || {}, res = U.res, wave = res && res.wave, printing = !!(U.run && S.running), wrong = res ? A.trouble(L, res) : null;
      const st = {
        pencil: C.pencil, also: C.also, live: res ? res.rows : [], stale: U.stale, printed: U.printed, head: printing,
        cut: wave && !wave.ok && !wrong ? unprinted(res) : null, named: res && !printing && U.printed.length ? res.named : -1,
        scan: S.sim && S.sim.place ? S.sim.place.x : U.scan, message: wrong ? nb(wrong) : null, grave: !!(res && res.errors.length),
      };
      [[U.el.paper, false], [U.el.small, true]].forEach(([c, compact]) => {
        if (!c || !c.offsetParent) return;
        const w = c.clientWidth, hh = c.clientHeight, d = Math.min(3, window.devicePixelRatio || 1);
        if (w < 40 || hh < 40) return;
        if (c.width !== Math.round(w * d) || c.height !== Math.round(hh * d)) { c.width = Math.round(w * d); c.height = Math.round(hh * d); }
        const g = c.getContext('2d');
        g.setTransform(c.width / w, 0, 0, c.height / hh, 0, 0);
        U.geo.set(c, P.draw(g, { x: 0, y: 0, w, h: hh }, L, Object.assign({ compact, dpr: d }, st)));
      });
      // what a screen reader says of the sheet: at once when the level opens, later when things are at rest, not at every
      // line and step on the way there
      const u = U, say = () => {
        if (U !== u) return;
        const inside = (st.live || []).filter((r) => r.passed && !r.measure).length;
        const said = tx('ui.paper.aria', { n: P.rowsOf(L).length, k: inside }) + (st.message ? tx('list.semi') + st.message : '');
        [U.el.paper, U.el.small].forEach((c) => { if (c && c.getAttribute('aria-label') !== said) c.setAttribute('aria-label', said); });
      };
      clearTimeout(U.labelT);
      if (U.labelled) U.labelT = setTimeout(say, LABEL_MS); else { U.labelled = true; say(); }
    }
    const LABEL_MS = 350;
    /** How many lines a run has that had to stop early. */
    const unprinted = (res) => { const k = res.rows.findIndex((r) => r.measure || U.level.outputs.every((o) => r.actual[o] == null)); return k < 0 ? res.rows.length : k; };

    /* ---------------------------------------------------------------- 运行测试 */

    /**
     * Prints the run, line by line; the board follows the print head. until(ms): waits for that time after the press;
     * late(ms): is that time over already?; alive(): is the run still wanted? A failing run is printed to its end too; then the
     * board goes to the line its message names, after a pass back to where it was. A board that cannot be computed prints nothing.
     * -> false when the run was called off (it leaves no mark, and the board where it was), else a function: are the marks of
     *    this run still on the paper?
     */
    async function print(res, { until, late, alive, progress }) {
      const u = U, L = U.level, run = { back: U.run ? U.run.back : U.scan };       // a run called off a moment ago has not cleaned up yet
      stop();
      if (res !== U.res) compute(res);
      const xs = A.lines(L), strip = U.res.wave && !U.res.wave.ok ? unprinted(res) : xs.length, below = res.rows.length - xs.length;
      const n = A.trouble(L, res) ? 0 : strip + Math.max(0, below), step = FAST || ctx.REDUCED ? 0 : Math.min(LINE_MS, SHEET_MS / Math.max(1, n));
      let ticked = -Infinity;
      U.run = run; U.printed = [];
      for (let k = step ? 0 : Math.max(0, n - 1); k < n; k++) {
        if (step && k < n - 1 && late((k + 1) * step)) continue;       // behind the clock: printed together with the next line
        U.printed = res.rows.slice(0, k < strip ? k + 1 : xs.length + k + 1 - strip);
        if (k < strip) U.scan = xs[k];
        progress(k + 1, n); redraw();
        const now = performance.now();
        if (step && now - ticked >= TICK_MS - 4) { ticked = now; Sound.play('tick-soft'); }
        if (step) await until((k + 1) * step);
        if (U !== u || U.run !== run) return false;                    // another level, or the next run has begun
        if (!alive()) { U.run = null; U.printed = []; U.scan = run.back; return false; }
      }
      const marks = U.printed = n ? res.rows.slice() : [], bad = res.rows[res.named];
      U.run = null;
      U.scan = !n || !bad || bad.measure ? run.back : xs[res.named];
      return () => U === u && U.printed === marks;
    }
    /** The red card of a run that failed: { title, text, low }. The number at the end stays with the word before it. low: the
     *  line it names is in the lower half of the sheet (on a short phone the card lies on the sheet, and keeps to the other half). */
    function failed(res) {
      const wrong = A.trouble(U.level, res), m = res.rows[res.named];
      if (wrong) return { title: tx('ui.fail.cannotRun'), text: nb(res.errors.length ? res.errors.join(tx('list.semi')) : wrong), low: false };
      const bad = res.rows.filter((r) => !r.passed && !r.measure).length;
      return {
        title: m && m.measure ? tx('ui.run.measureFailed') : tx('ui.run.outOfBand', { n: bad }), low: !!m && !m.measure && res.named >= P.rowsOf(U.level).length / 2,
        text: nb(res.message).replace(/ (?=[−\d.]+\u00a0?\S*$)/, '\u00a0'),
      };
    }
    /** The rows of the result card: [key, label, star, how the number is written]. */
    const resultRows = () => [['parts', tx('ui.result.parts'), '★', String], ['power', tx('ui.result.power'), '★', watts]];

    /* ---------------------------------------------------------------- the part card, the tutorial, the tests */

    /** What PartTip shows for a part of this level; id: a part on the board (its own numbers and what flows now). */
    function partInfo(type, id) {
      if (!SPICE._analog.PARTS[type]) return null;
      const c = id && ((S.circuit && S.circuit.comps) || []).find((x) => x.id === id), live = c && S.sim && S.sim.parts ? S.sim.parts[id] : null;
      return { name: lib(type).name, type: c ? id : type, stat: nb(c ? A.numbers(c, live).join('\n') : A.range(U.level, type)), desc: nb(SPICE.partDesc(type, 'analog')) };
    }
    /** The element of a tutorial target: 'scan' (the bar), 'truth' (the sheet that is on the screen). */
    const target = (t) => (!U ? null : t === 'scan' ? U.el.bar : t === 'strip' ? U.el.strip : t === 'truth' ? (U.el.small && U.el.small.offsetParent ? U.el.smallBox : U.el.sheet) : null);
    /** Does the 电路 panel have a sheet of its own on this screen (a phone; a short one lays it over the board when it is wanted)? */
    const sheetInMain = () => !!(U && /^(column|side)/.test(U.mode));
    /** The step the tutorial shows, or null: a bubble about the sheet brings out the one that a short phone keeps back. */
    function guide(step) {
      if (!U) return;
      const on = !!step && step.target === 'truth';
      if (on !== U.guide) { U.guide = on; peek(on, 0); }
      renderNote();
    }
    /**
     * What the bubble of a step must leave free besides the step's target and the toolbar (ban), and what it had better not
     * cover ([element, weight]; goal, side, own: the weights of the goal above the board, of the 网表 and of the player's
     * parts); palette: is the 零件栏 needed for this step?
     * 「点一下电阻，换一档数值，看铅笔线」: part, strip and sheet; 「拖动扫描条，板上的电压跟着变」: bar, BAT and OUT, then the rest
     * of the board; 「运行测试」: the player may still be choosing values.
     */
    function guideRoom(step) {
      const E = U.el, kind = (step.until || 'next').split(':')[0], small = /tall$|^side/.test(U.mode) ? E.smallBox : null, sheets = [small, E.paper], board = E.strip.parentNode.querySelector('.canvas-wrap');
      // Changing a component updates the same voltage readouts as a sweep.
      const meters = () => [...U.level.inputs.map((n) => 'input:' + n), ...U.level.outputs.map((n) => 'output:' + n)];
      // On sideways phones the paper already uses half the width. Prioritize
      // the selected resistor and its controls over the inactive meters.
      const sideways = /^side/.test(U.mode);
      if (kind === 'value') return { ban: ['comp:' + step.until.slice(6), E.strip, ...sheets, ...(sideways ? [] : meters())], soft: [[E.bar, 2]], goal: 0.4, side: 0.1, own: 12, palette: false };
      // On portrait phones, leave the parts tappable through the last step.
      // Before running, the player may still need to switch from C1 to R1.
      const parts = () => /^column/.test(U.mode) ? circuit().comps.map(c => 'comp:' + c.id) : [];
      if (kind === 'scanned') return { ban: [E.bar, ...meters(), ...parts()], soft: [[board, 3], [E.strip, 0.3], [small, 0.3]], goal: 0.4, side: 0.01, own: 4, palette: false };
      if (kind === 'ran') return { ban: [E.strip, ...sheets, ...parts()], soft: [[board, 0.3], [E.bar, 2]], goal: 0.4, side: 0.01, own: 12, palette: false };
      return { ban: [], soft: [[E.strip, 0.03], [E.bar, 0.03]], goal: 2, side: 0.3, own: 12, palette: true };
    }
    /** Where the sheet lies over the board because a finger is on the value strip or a run prints, or null. */
    function peekRect() {
      const m = U && U.el.strip && U.el.strip.parentNode;
      return m && m.classList.contains('peek') && !U.guide ? U.el.smallBox.getBoundingClientRect() : null;
    }
    const debug = () => (!U ? null : {
      rows: P.rowsOf(U.level).length, printed: U.printed.length, scan: { x: S.sim && S.sim.place ? S.sim.place.x : U.scan, line: lineNow() },
      volts: S.sim && S.sim.volts ? Object.assign({}, S.sim.volts) : null, message: S.sim ? S.sim.message : null,
      result: U.res ? { passed: U.res.passed, stars: U.res.stars, power: U.res.metrics.power, named: U.res.named } : null,
    });

    return { is, open, close, tidy, goalLines, sheet, tools, placed, mounted, goalChip, insets, status, live, render, onSupply, print, failed, resultRows, partInfo, target, sheetInMain, guide, guideRoom, peekRect, busy, valueGesture, valueFocused, cancelGuideEvents, debug, nb };
  }

  SPICE.UIAnalog = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
