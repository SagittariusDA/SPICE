/* SPICE — ui-stage.js: a stage on the level screen (v1.8, tiers 9 to 12; docs/CONTRACT.md §15).
 *
 * ui.js asks an editor for the board. On a level with mode 'stage' it gets the object of editor() below, which has the few
 * methods of SPICE.Editor that make sense there and passes them to the view of the level's kind (SPICE.Stage.view). Everything
 * else (saving, undo, 清空, the live text, the run, the result card) stays as it is on the other levels. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const Stage = SPICE.Stage;
  const clone = (v) => JSON.parse(JSON.stringify(v));

  /** ctx: h, tx, starSvg, esc, Sound, touchOnly(), changed({ merge }) = the player changed the work */
  function create(ctx) {
    const { h, tx, starSvg, esc, Sound } = ctx;
    const is = Stage.is;

    function apiOf(ed) {
      return {
        get: () => clone(ed.work),
        set: (work, opts) => {
          const next = clone(work);
          if (JSON.stringify(next) === JSON.stringify(ed.work)) return;
          ed.work = next; ed.result = null;
          ctx.changed({ edit: true, merge: opts && opts.merge ? 'stage:' + opts.merge : null });
          ed.update();
        },
        t: tx, touch: ctx.touchOnly(), size: () => ({ w: ed.host.clientWidth, h: ed.host.clientHeight }),
        sound: (name) => Sound.play(name),
        event: (name) => { if (ctx.event) ctx.event(name); },   // something the guide waits for ('stepped:4')
      };
    }

    // Workbenches have no board canvas. Shrink a preview of the player's live listing into the
    // same chip as a circuit. Keeping it independent of the DOM also works with the text tab closed.
    function snapshot(ed) {
      const box = ed.host.getBoundingClientRect(), level = ed.level;
      const w = Math.min(436, box.width - 16, (box.height - 12) * 2);
      if (w < 96) return null;
      const canvas = document.createElement('canvas');
      canvas.width = 872; canvas.height = 436;
      const g = canvas.getContext('2d'), style = getComputedStyle(ed.host);
      g.scale(2, 2);
      g.fillStyle = '#080e20'; g.fillRect(0, 0, 436, 218);
      g.fillStyle = '#0a283b'; g.fillRect(0, 0, 436, 44);
      g.strokeStyle = '#39e6ff'; g.lineWidth = 2; g.strokeRect(1, 1, 434, 216);
      g.fillStyle = '#c9f7ff'; g.font = 'bold 19px ' + style.getPropertyValue('--font-ui');
      g.fillText(level.title, 17, 29, 360);
      g.strokeStyle = '#3dff9a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(398, 22); g.lineTo(405, 29); g.lineTo(418, 15); g.stroke();
      const code = Stage.engineOf(level).text(level, ed.work);
      g.font = '16px ' + style.getPropertyValue('--font-mono');
      const lines = code.split('\n').filter(s => s.trim() && !/^\s*(#|;|--|\/\/)/.test(s)).slice(0, 7);
      lines.forEach((s, i) => {
        const y = 67 + i * 22;
        g.fillStyle = '#50849e'; g.fillRect(17, y - 7, 8, 3);
        g.fillStyle = '#a9e9ff';
        if (g.measureText(s).width > 380) {
          s = s.slice(0, 48);
          while (s && g.measureText(s + '…').width > 380) s = s.slice(0, -1);
          s += '…';
        }
        g.fillText(s, 40, y);
      });
      return { canvas, rect: { x: box.left + (box.width - w) / 2, y: box.top + (box.height - w / 2) / 2, w, h: w / 2 } };
    }

    function editor(host, level, sheetHost) {
      const V = Stage.view(level.stage);
      if (!V) throw new Error('no view for the stage ' + level.stage);
      const ed = { host, level, work: Stage.engineOf(level).empty(level), result: null };
      const api = apiOf(ed), box = h('div', { class: 'stage-host stage-' + level.stage, testid: 'stage' });
      const spot = h('div', { class: 'stage-spot', 'aria-hidden': 'true' });
      host.append(box, spot);
      ed.host = box;
      const view = V.mount(box, level, api);
      const sheet = sheetHost && V.sheet ? V.sheet(sheetHost, level, api) : null;
      ed.update = () => { view.update(clone(ed.work)); if (sheet) sheet.update(clone(ed.work), ed.result); };
      return {
        stage: true, view, api,
        load(lv, circuit) { ed.work = clone(Stage.workOf(level, circuit)); ed.result = null; ed.update(); },
        getCircuit: () => Stage.circuitOf(ed.work),
        snapshot: () => snapshot(ed),
        clear() { ed.work = clone(Stage.engineOf(level).empty(level)); ed.result = null; ed.update(); },
        resize() { if (view.resize) view.resize(); },
        destroy() { try { if (view.destroy) view.destroy(); } finally { host.replaceChildren(); } },
        /** The run on the stage; it ends when the view has shown it. */
        play(result, ms) { ed.result = null; if (sheet) sheet.update(clone(ed.work), null); return Promise.resolve(view.play ? view.play(result, ms) : null); },
        verdict(result) { ed.result = result; if (sheet) sheet.update(clone(ed.work), result); },
        forget() { if (ed.result) { ed.result = null; if (sheet) sheet.update(clone(ed.work), null); } },
        /** An element for a tutorial's target: the view's own, or a frame laid over the rect it names. */
        target(name) {
          const t = view.target ? view.target(name) : null;
          if (!t) return null;
          if (t.nodeType === 1) return t;
          const o = host.getBoundingClientRect(), w = t.width != null ? t.width : t.w, hh = t.height != null ? t.height : t.h;
          const x = t.left != null ? t.left : t.x, y = t.top != null ? t.top : t.y;
          if (!(w > 0 && hh > 0)) return null;
          Object.assign(spot.style, { left: (x - o.left) + 'px', top: (y - o.top) + 'px', width: w + 'px', height: hh + 'px' });
          return spot;
        },
      };
    }

    /** The two star lines of 任务: [{ label, limit }] of the engine, one star each. */
    const lines = (level) => { const e = Stage.engineOf(level); return (e.stars ? e.stars(level) : []) || []; };
    const words = (s) => (s.limit == null || String(s.label).indexOf(String(s.limit)) >= 0 ? s.label : tx('stage.star', { label: s.label, n: s.limit }));
    function starGoals(level) {
      return h('div', null,
        h('div', { class: 'sec-h' }, h('span', { class: 'pad amber' }), tx('ui.goal.title')),
        h('div', { class: 'stars-goal' }, [{ label: tx('ui.goal.pass') }].concat(lines(level)).map(s =>
          h('div', { class: 'row', html: starSvg(true) + '<span>' + esc(words(s)) + '</span>' }))));
    }
    /** The rows of the result card: [metric, label, star]. */
    function resultRows(level) {
      const names = lines(level).map((s) => s.name || String(s.label).replace(/\s*(≤|不超过|至多|最多).*$/, ''));
      return [['size', names[0] || tx('stage.size'), '★'], ['speed', names[1] || tx('stage.speed'), '★']];
    }
    // A short screen keeps one line in the grid. Expanding the text never moves a control.
    function goalChip(level) {
      const text = h('span', { class: 'goal-copy' }, h('b', { text: tx('ui.info.goal') }), level.goal || '');
      const chip = h('div', { class: 'chip goal-chip', testid: 'goal-chip' }, text);
      function toggle() {
        if (!chip.hasAttribute('aria-expanded')) return;
        Sound.play('click');
        chip.setAttribute('aria-expanded', String(chip.getAttribute('aria-expanded') !== 'true'));
      }
      chip.addEventListener('click', toggle);
      chip.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      return chip;
    }
    function closeGoal(g) {
      if (g && g.hasAttribute('aria-expanded')) g.setAttribute('aria-expanded', 'false');
    }
    function fitGoal(g) {
      closeGoal(g);
      const text = g.firstChild;
      if (text.scrollWidth > text.clientWidth + 1) {
        g.setAttribute('role', 'button'); g.tabIndex = 0; g.setAttribute('aria-expanded', 'false');
      } else for (const attr of ['role', 'tabindex', 'aria-expanded']) g.removeAttribute(attr);
    }

    // Start with the rules of the current puzzle. The other machines keep their own chapters.
    function manual(level) {
      const range = { mod: [[1, 2], [3, 4], [5], [6, 7], [8]], fpga: [[1, 2], [3], [4], [5]] };
      const keys = level.tier === 'mc' ? [level.num + 1, 1] : range[level.tier] && range[level.tier][level.num - 1];
      const prefix = level.tier + '.manual.';
      const items = keys ? keys.map(i => prefix + i) : Object.keys(SPICE.I18N_ZH).filter(k => k.startsWith(prefix));
      return items.map(k => tx(k));
    }
    return { is, editor, starGoals, resultRows, goalChip, fitGoal, closeGoal, manual };
  }

  SPICE.UIStage = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
