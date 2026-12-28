/* SPICE — one in-game interlude. The currentTime of the movie is the only
 * clock: pausing, background tabs, seeking and dropped frames keep captions in sync. */
(function (S) {
  'use strict';
  if (!S || typeof document === 'undefined') return;

  function subtitle(cut, i, tx) {
    const key = 'ui.film.' + cut.id + '.' + (i + 1);
    return { who: cut.cues[i][2] ? tx(key + '.who') : '', text: tx(key + '.text') };
  }
  function label(cut, tx) {
    return tx('ui.film.label', { acts: cut.acts, name: tx('ui.film.' + cut.id + '.title') });
  }
  const stamp = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const duration = cut => stamp(Math.ceil(cut.duration));
  const pauseIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';

  function create(cut, { h, icon, tx, settings, toggleMute, reduced, replay, done }) {
    let closed = false, started = false, showCaptions = true, manual = reduced, resume = false;
    let src, raf, watchdog, timer, lastCue = -2, lastGlow = -1, lastStamp = '';
    const title = label(cut, tx);
    // Resolve once per playback. Replays in another language reuse the original cues.
    const times = cut.timings?.[S.I18N.lang];
    const timeline = cut.cues.map((cue, i) => times?.[i + 1] || cue);
    const video = h('video', { class: 'film-video', testid: 'film-video', playsinline: true, preload: 'auto', 'aria-label': title, disablepictureinpicture: true });
    const glow = h('canvas', { class: 'film-glow', width: '32', height: '18', 'aria-hidden': 'true' });
    const name = h('b'), words = h('span');
    const caption = h('div', { class: 'film-caption', testid: 'film-caption', 'aria-live': 'polite', 'aria-atomic': 'true' }, name, words);
    const button = (id, fn) => h('button', { class: 'film-btn', testid: 'film-' + id, type: 'button', onclick: fn });
    const play = button('play', toggle), sound = button('mute', () => { toggleMute(); soundUI(); });
    const cc = button('cc', () => { showCaptions = !showCaptions; captionUI(); });
    cc.textContent = 'CC';
    const skip = button('skip', () => finish('skip'));
    skip.append(tx(replay ? 'ui.film.back' : 'ui.film.skip'));
    skip.insertAdjacentHTML('beforeend', icon('chev'));
    const prompt = h('div', { class: 'film-prompt', hidden: true, 'aria-hidden': 'true' });
    const time = h('span', { class: 'film-time' });
    const bar = h('div', { class: 'film-progress', 'aria-hidden': 'true' }, h('i'));
    const box = h('div', { class: 'film-view', onclick: toggle }, video, prompt);
    const el = h('div', { class: 'overlay film', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, testid: 'interlude', 'data-film': cut.id },
      glow, box,
      h('div', { class: 'film-top' }, h('div', { class: 'film-title' }, h('small', { text: 'SPICE  /  ' + cut.acts }), h('b', { text: tx('ui.film.' + cut.id + '.title') })), cc, sound),
      caption, h('div', { class: 'film-bottom' }, play, time, bar, skip));
    function nameButton(b, s) { b.title = s; b.setAttribute('aria-label', s); }
    function soundUI() {
      const on = !!settings.sound;
      nameButton(sound, tx(on ? 'ui.hud.mute' : 'ui.hud.unmute'));
      sound.setAttribute('aria-pressed', String(!on));
      sound.innerHTML = icon(on ? 'sound' : 'mute');
    }
    function captionUI() {
      nameButton(cc, tx(showCaptions ? 'ui.film.hide' : 'ui.film.show'));
      cc.setAttribute('aria-pressed', String(showCaptions));
      caption.hidden = !showCaptions;
    }
    function playbackUI() {
      const paused = video.paused;
      const text = tx(paused ? (started ? 'ui.film.resume' : 'ui.film.play') : 'ui.film.pause');
      nameButton(play, text);
      play.innerHTML = paused ? icon('play') : pauseIcon;
      prompt.hidden = !(manual && paused);
      if (!prompt.hidden) {
        prompt.innerHTML = icon('play');
        prompt.append(text);
      }
    }
    function draw() {
      if (closed) return;
      const t = video.currentTime;
      const i = timeline.findIndex(q => q[0] <= t && t < q[1]);
      if (i !== lastCue) {
        const line = i < 0 ? null : subtitle(cut, i, tx);
        name.textContent = line ? line.who : '';
        words.textContent = line ? line.text : '';
        lastCue = i;
      }
      const value = stamp(t) + ' / ' + duration(cut);
      if (value !== lastStamp) time.textContent = lastStamp = value;
      bar.firstChild.style.transform = 'scaleX(' + Math.min(1, t / cut.duration) + ')';
      // Extend the colours into the letterbox on tall phones without cropping the frame.
      if (glow.clientWidth && !reduced && video.readyState >= 2 && Math.abs(t - lastGlow) >= .2) {
        const ctx = glow.getContext('2d');
        if (ctx) ctx.drawImage(video, 0, 0, 32, 18);
        lastGlow = t;
      }
    }
    function frame() {
      draw();
      if (!closed && !video.paused) raf = requestAnimationFrame(frame);
    }
    function watch() {
      clearTimeout(watchdog);
      if (!manual && !document.hidden && !closed) watchdog = setTimeout(fail, 8000);
    }
    function fail() {
      if (closed || el.classList.contains('failed')) return;
      clearTimeout(timer);
      clearTimeout(watchdog);
      el.classList.add('failed');
      video.pause();
      prompt.hidden = false;
      prompt.textContent = tx('ui.film.unavailable');
      timer = setTimeout(() => finish('error'), 1250);
    }
    function run() {
      if (closed || el.classList.contains('failed')) return;
      clearTimeout(timer);
      if (document.hidden) { resume = true; return; }
      manual = false;
      playbackUI();
      watch();
      const rejected = e => {
        if (closed || manual || resume) return;
        if (e && (e.name === 'NotAllowedError' || e.name === 'AbortError')) {
          manual = true; watch(); playbackUI(); // a real tap is required
        } else fail();
      };
      try { Promise.resolve(video.play()).catch(rejected); } catch (e) { rejected(e); }
    }
    function toggle() {
      if (closed || el.classList.contains('failed')) return;
      if (video.paused) run();
      else { manual = true; video.pause(); watch(); playbackUI(); }
    }
    function suspend() {
      if (closed || manual || resume || el.classList.contains('failed')) return;
      resume = true;
      clearTimeout(timer); clearTimeout(watchdog);
      video.pause();
    }
    function restore() {
      if (resume && !closed && !document.hidden) { resume = false; run(); }
    }
    function visibility() { if (document.hidden) suspend(); else restore(); }
    function key(e) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      const k = e.key.toLowerCase();
      if (k === ' ' && e.target !== play && e.target.closest && e.target.closest('button')) return;
      if (!['escape', ' ', 'k', 'm', 'c'].includes(k)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'escape') finish('skip');
      else if (k === 'm') sound.click();
      else if (k === 'c') cc.click();
      else toggle();
    }
    function finish(reason) {
      if (closed) return;
      closed = true;
      clearTimeout(timer); clearTimeout(watchdog); cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', restore);
      video.pause();
      S.Music.endFilm();
      video.removeAttribute('src');
      video.load();
      if (src) URL.revokeObjectURL(src);
      el.remove();
      done(reason);
    }
    function start() {
      soundUI(); captionUI(); playbackUI(); draw();
      try { play.focus({ preventScroll: true }); } catch (_) { /* optional */ }
      document.addEventListener('visibilitychange', visibility);
      window.addEventListener('pagehide', suspend);
      window.addEventListener('pageshow', restore);
      video.addEventListener('ended', () => finish('ended'));
      video.addEventListener('error', fail);
      video.addEventListener('play', playbackUI);
      video.addEventListener('playing', () => {
        if (closed) return;
        started = true; manual = false; playbackUI(); watch();
        cancelAnimationFrame(raf); frame();
      });
      video.addEventListener('pause', () => {
        cancelAnimationFrame(raf);
        if (closed || el.classList.contains('failed') || video.ended || !video.paused || resume) return;
        manual = true; watch(); playbackUI();
      });
      video.addEventListener('timeupdate', () => { draw(); watch(); });
      video.addEventListener('loadeddata', draw);
      try {
        const delay = S.Music.beginFilm(video, cut.id);
        video.src = src = S.Music.sourceURL(cut.id);
        if (!manual) {
          if (!delay) run();
          else timer = setTimeout(run, delay);
        }
      } catch (_) { fail(); }
    }
    return { el, key, start, cancel: () => finish('cancel') };
  }
  S.Interludes = { create, label, subtitle, duration };
})(typeof window === 'undefined' ? null : window.SPICE);
