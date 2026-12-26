// TEST FIXTURE, not part of the game: a player's hands for the browser suites (e2e-v14-board, e2e-v15-levels).
//   pointer(page, touch) → { touch, tap(p), drag(a, b, opt) }   one finger (CDP touch) or the mouse, client px
//   hands(page, P) → { stats, misses, place(part), wire(a, b), reveal(x, y, m), onCanvas(p, m) }   parts out of the
//     零件栏, wires from pin to pin, the view dragged where something is out of sight
//   build(page, P, log?) → { stats, misses, parts, wires }      the reference circuit of the level on screen, by hand
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dbg = (page, fn, arg) => page.evaluate(fn, arg);
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
const worldPt = (page, x, y) => dbg(page, c => SPICE.UI.debug.editor().worldToClient(c[0], c[1]), [x, y]);
const circuit = page => dbg(page, () => SPICE.UI.debug.getCircuit());
// one-finger touch through CDP (real touch → pointer events with pointerType 'touch')
async function touchSession(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: 0 })) });
  return {
    async drag(a, b, opt) {
      const n = (opt && opt.steps) || 8;
      await send('touchStart', [a]);
      for (let i = 1; i <= n; i++) { await send('touchMove', [{ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }]); await sleep(16); }
      if (opt && opt.hold) await opt.hold();
      // a finger rests on the pin it has reached before it lifts. Lifted while it still moves it is a flick, and for the
      // next 0.2 to 0.3 s this browser takes a tap on any button as "stop the fling" and sends no click (on a bare page too)
      await sleep(80);
      await send('touchEnd', []);
    },
    async tap(p) { await send('touchStart', [p]); await sleep(30); await send('touchEnd', []); },
  };
}
// a pointer for the solver: the same moves by finger or by mouse
async function pointer(page, touch) {
  if (touch) { const T = await touchSession(page); return { touch: true, tap: p => T.tap(p), drag: (a, b, opt) => T.drag(a, b, opt) }; }
  return {
    touch: false,
    async tap(p) { await page.mouse.click(p.x, p.y); },
    async drag(a, b, opt) {
      await page.mouse.move(a.x, a.y); await page.mouse.down();
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 });
      if (opt && opt.hold) await opt.hold();
      await page.mouse.up();
    },
  };
}

// What a player does with a board: a part dragged from the 零件栏 to its place, a wire drawn by a drag from pin to pin
// when both ends are in view, otherwise by a tap on each end with the view dragged over in between. Every step is
// checked against the circuit; a wire that lands on another pin than the one aimed at is recorded (and taken out again).
function hands(page, P) {
  const stats = { placeDrags: 0, moveDrags: 0, wireDrags: 0, wireTaps: 0, pans: 0, retries: 0 };
  const misses = [];
  const cvBox = () => page.locator('[data-testid=canvas]').boundingBox();
  // is this client point on the bare canvas, `m` px inside it?
  const onCanvas = (p, m) => dbg(page, ([p, m]) => {
    const cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    if (p.x < cv.left + m || p.x > cv.right - m || p.y < cv.top + m || p.y > cv.bottom - m) return false;
    const e = document.elementFromPoint(p.x, p.y);
    return e === SPICE.UI.debug.editor().canvas; // The temporary analog printout is another canvas.
  }, [p, m]);
  // drag the view by (dx, dy) px with one finger (or the mouse) on empty board
  const pan = async (dx, dy) => {
    const start = await dbg(page, ([dx, dy, ptype]) => {
      const ed = SPICE.UI.debug.editor(), cv = ed.canvas.getBoundingClientRect();
      let best = null, bd = Infinity;
      // whole pixels: that is where the finger lands (send() rounds), and a spot may be just outside a pin's reach
      for (let y = Math.ceil(cv.top) + 20; y < cv.bottom - 20; y += 10) for (let x = Math.ceil(cv.left) + 20; x < cv.right - 20; x += 10) {
        const ex = x + dx, ey = y + dy;
        if (ex < cv.left + 8 || ex > cv.right - 8 || ey < cv.top + 8 || ey > cv.bottom - 8) continue;
        const e = document.elementFromPoint(x, y);
        if (e !== ed.canvas) continue;
        if (ed._hitTest(x - cv.left, y - cv.top, ptype).kind !== 'empty') continue;
        const d = Math.hypot(x - (cv.left + cv.right) / 2, y - (cv.top + cv.bottom) / 2);
        if (d < bd) { bd = d; best = { x, y }; }
      }
      return best;
    }, [dx, dy, P.touch ? 'touch' : 'mouse']);
    if (!start) throw new Error('no empty spot on the board to drag the view from');
    await P.drag(start, { x: start.x + dx, y: start.y + dy });
    stats.pans++;
    await sleep(60);
  };
  // bring a world point into view, `m` px inside the canvas (and its finger point `fy` px below it)
  const reveal = async (wx, wy, m, fy) => {
    for (let i = 0; i < 8; i++) {
      const p = await worldPt(page, wx, wy);
      if (await onCanvas(p, m) && (!fy || await onCanvas({ x: p.x, y: p.y + fy }, 4))) return p;
      const cv = await cvBox();
      const tx = Math.max(cv.x + m + 30, Math.min(cv.x + cv.width - m - 30, p.x));
      let dx = tx - p.x, dy = 0;
      if (p.y < cv.y + m + 30) dy = cv.y + m + 60 - p.y; else if (p.y + (fy || 0) > cv.y + cv.height - m - 30) dy = cv.y + cv.height - m - 60 - p.y - (fy || 0);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) { if (p.x < cv.x + 100) dx = 90; else dy = 40; }   // under one of the UI's chips: any move helps; from under 「‹ N」 at the edge only one to the side
      // A drag must be shorter than the visible board, leaving space to start on an empty patch.
      const stepY = Math.min(160, cv.height * 0.45);
      dx = Math.max(-220, Math.min(220, dx)); dy = Math.max(-stepY, Math.min(stepY, dy));
      await pan(dx, dy);
    }
    throw new Error('could not bring (' + wx + ', ' + wy + ') into view');
  };
  const pinWorld = (ref) => dbg(page, (r) => SPICE.UI.debug.editor()._pinWorld(r.comp, r.pin), ref);

  // a part { id, type, x, y } out of the 零件栏 to its place → the id it got
  async function place(sc) {
    const lift = P.touch ? 44 : 0;   // the ghost (and the drop point) rides 44 px above a finger
    const to = await reveal(sc.x, sc.y, 40, lift);
    const btn = page.locator('[data-testid=palette-' + sc.type + ']');
    await btn.scrollIntoViewIfNeeded();
    const b = await btn.boundingBox();
    const before = (await circuit(page)).comps.map(k => k.id);
    const to2 = await worldPt(page, sc.x, sc.y);
    await P.drag({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: to2.x, y: to2.y + lift }, { steps: 10, hold: P.touch ? async () => {
      await waitFor(page, t => { const g = document.querySelector('[data-testid=palette-ghost]'); if (!g) return false; const r = g.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - t.x) < 3 && Math.abs(r.top + r.height / 2 - t.y) < 3; }, to2, 1500);
    } : null });
    stats.placeDrags++;
    await sleep(150);
    const now = (await circuit(page)).comps;
    const made = now.filter(k => before.indexOf(k.id) < 0);
    if (made.length !== 1 || made[0].type !== sc.type) throw new Error('dropping ' + sc.type + ' made ' + JSON.stringify(made));
    // not where it was aimed (the drop snapped elsewhere, or it was moved clear of something): drag it there
    // (a reference circuit may stand between grid points; a dropped part is on the grid: one grid step off is its place)
    let cur = made[0];
    const off = (k) => Math.max(Math.abs(k.x - sc.x), Math.abs(k.y - sc.y)) > 20;
    for (let i = 0; i < 3 && off(cur); i++) {
      misses.push({ what: 'part', id: sc.id, type: sc.type, wanted: [sc.x, sc.y], got: [cur.x, cur.y] });
      await reveal(sc.x, sc.y, 40);
      const from = await reveal(cur.x, cur.y, 30);
      const dst = await worldPt(page, sc.x, sc.y);
      await P.drag(from, dst, { steps: 10 });
      stats.moveDrags++;
      await sleep(100);
      cur = (await circuit(page)).comps.find(k => k.id === cur.id);
    }
    if (off(cur)) throw new Error(sc.id + ' could not be moved to its place: ' + JSON.stringify(cur));
    return cur.id;
  }

  // a wire between two pins { comp, pin }; throws when it cannot be drawn
  const same = (w, a, b) => (w.a.comp === a.comp && w.a.pin === a.pin && w.b.comp === b.comp && w.b.pin === b.pin) || (w.a.comp === b.comp && w.a.pin === b.pin && w.b.comp === a.comp && w.b.pin === a.pin);
  async function wire(a, b) {
    let done = false;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const before = (await circuit(page)).wires;
      const wa = await pinWorld(a), wb = await pinWorld(b);
      let pa = await worldPt(page, wa.x, wa.y), pb = await worldPt(page, wb.x, wb.y);
      let how;
      if (attempt === 0 && await onCanvas(pa, 34) && await onCanvas(pb, 34)) {
        await P.drag(pa, pb, { steps: 10 });
        stats.wireDrags++; how = 'drag';
      } else {
        pa = await reveal(wa.x, wa.y, 14);
        await P.tap(pa);
        await sleep(40);
        pb = await reveal(wb.x, wb.y, 14);
        await P.tap(pb);
        stats.wireTaps += 2; how = 'taps';
      }
      await sleep(70);
      const after = (await circuit(page)).wires;
      const made = after.filter(k => !before.some(o => o.id === k.id));
      if (made.length === 1 && same(made[0], a, b)) { done = true; break; }
      misses.push({ what: 'wire', how, wanted: a.comp + '.' + a.pin + ' — ' + b.comp + '.' + b.pin, got: made.map(k => k.a.comp + '.' + k.a.pin + ' — ' + k.b.comp + '.' + k.b.pin), pa, pb });
      stats.retries++;
      // take the wrong wire out again (not a player's move: the count of a miss is what is reported)
      await dbg(page, (ids) => { const c = SPICE.UI.debug.getCircuit(); c.wires = c.wires.filter(w => ids.indexOf(w.id) < 0); SPICE.UI.debug.setCircuit(c); SPICE.UI.debug.editor().cancelWire(); }, made.map(k => k.id));
      await sleep(60);
    }
    if (!done) throw new Error('wire ' + a.comp + '.' + a.pin + ' — ' + b.comp + '.' + b.pin + ' could not be drawn');
  }
  return { stats, misses, place, wire, reveal, onCanvas };
}
// the reference circuit of the level on screen, part by part and wire by wire
async function build(page, P, log) {
  const H = hands(page, P);
  const sol = await dbg(page, () => SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level).solution);
  const idOf = {};
  for (const sc of sol.comps) idOf[sc.id] = await H.place(sc);
  if (log) log('parts placed', H.stats);
  const ref = (e) => ({ comp: idOf[e.comp] || e.comp, pin: e.pin });
  for (const sw of sol.wires) await H.wire(ref(sw.a), ref(sw.b));
  return { stats: H.stats, misses: H.misses, parts: sol.comps.length, wires: sol.wires.length };
}

module.exports = { sleep, dbg, waitFor, worldPt, circuit, touchSession, pointer, hands, build };
