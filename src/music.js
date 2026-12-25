/* SPICE — streamed instrumental score and movie sound. The effects synthesizer
 * owns the shared AudioContext. Large audio/video data stays inert until needed. */
(function (S) {
  'use strict';
  if (!S || typeof document === 'undefined') return;
  const tracks = S.Score.tracks;
  const amplitude = db => Math.pow(10, db / 20);
  const clamp = n => Math.max(0, Math.min(1, n));

  function sourceURL(id) {
    const node = document.getElementById('spice-av-' + id);
    if (!node) throw new Error('Missing media: ' + id);
    const encoded = node.content.textContent;
    const bytes = [];
    if (typeof Uint8Array.fromBase64 === 'function') bytes.push(Uint8Array.fromBase64(encoded));
    else {
      // Keep the fallback's transient string small on low-memory phones.
      for (let i = 0; i < encoded.length; i += 65536) {
        const bin = atob(encoded.slice(i, i + 65536));
        const chunk = new Uint8Array(bin.length);
        for (let j = 0; j < bin.length; j++) chunk[j] = bin.charCodeAt(j);
        bytes.push(chunk);
      }
    }
    return URL.createObjectURL(new Blob(bytes, { type: node.dataset.mime }));
  }

  let context = null, bus = null, unlocked = false, volume = 0;
  let wanted = null, intensity = 1, movie = null, hidden = document.hidden;
  const players = [], positions = new Map(), failed = new Set();
  // A rejected media play and a suspended audio context are independent gates.
  // An explicit play action is only useful when the user actually wants sound.
  let onBlocked = null;
  function reportPlayback() {
    if (!onBlocked) return;
    const s = players.find(p => p.id && p.id === wanted);
    onBlocked(!!(s && !movie && !hidden && volume && (s.blocked ||
      (s.gain && (context.state === 'suspended' || context.state === 'interrupted')))));
  }

  // One gain for master × music, then an independent envelope for each stream.
  // No decoded full-length AudioBuffers. Browsers without Web Audio use element volume.
  function route(el) {
    const stream = { el, node: null, gain: null, level: 0, anim: 0 };
    if (bus) {
      try {
        const gain = context.createGain();
        gain.gain.value = 0;
        stream.node = context.createMediaElementSource(el);
        stream.node.connect(gain);
        gain.connect(bus);
        stream.gain = gain;
      } catch (_) { /* native element playback */ }
    }
    return stream;
  }
  function put(s, level) {
    s.level = level;
    if (s.gain) s.gain.gain.setTargetAtTime(level, context.currentTime, .012);
    else s.el.volume = clamp(volume * level);
    s.el.muted = !volume;
  }
  function fade(s, to, ms, end) {
    cancelAnimationFrame(s.anim);
    const from = s.level, start = performance.now();
    const step = now => {
      const t = ms ? clamp((now - start) / ms) : 1;
      put(s, from + (to - from) * t);
      if (t < 1) s.anim = requestAnimationFrame(step);
      else { s.anim = 0; if (end) end(); }
    };
    step(start);
  }
  function empty(s) {
    cancelAnimationFrame(s.anim);
    s.anim = 0;
    if (!s.id) return;
    // Returning to a work song continues its phrase. Each new boss gets the downbeat.
    if (['theme', 'light', 'tense'].includes(s.id)) positions.set(s.id, s.el.currentTime);
    s.el.onerror = null;
    s.el.pause();
    s.el.removeAttribute('src');
    s.el.load();
    if (s.url) URL.revokeObjectURL(s.url);
    s.id = s.url = s.pending = null;
    s.blocked = false;
    put(s, 0);
    if (s.gain) s.gain.gain.setValueAtTime(0, context.currentTime);
  }
  function deck() {
    if (players.length < 2 && !players.some(s => !s.id)) {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      players.push(route(audio));
    }
    const s = players.find(p => !p.id) || players.reduce((a, b) => a.level <= b.level ? a : b);
    empty(s);
    return s;
  }
  function play(s) {
    if (!s.el.paused || s.pending || !s.id) return;
    const ticket = s.pending = {};
    const settle = error => {
      if (s.pending !== ticket) return;
      s.pending = null;
      s.blocked = !!(error && error.name === 'NotAllowedError');
      reportPlayback();
    };
    try {
      // A mobile browser may only accept play() on touchend. Retry on the next gesture.
      Promise.resolve(s.el.play()).then(() => settle(), settle);
    } catch (error) { settle(error); }
  }
  function reconcile() {
    if (!unlocked || movie || hidden || !volume) return;
    let current = players.find(p => p.id && p.id === wanted);
    if (wanted && !current && !failed.has(wanted)) {
      try {
        current = deck();
        const id = current.id = wanted;
        const url = current.url = sourceURL(id);
        const s = current;
        s.el.onerror = () => {
          if (s.url !== url || !s.el.error) return;
          failed.add(id);
          empty(s);
        };
        put(s, 0);
        s.el.src = url;
        if (positions.has(id)) s.el.currentTime = positions.get(id);
      } catch (_) {
        if (current) empty(current);
        failed.add(wanted);
        current = null;
      }
    }
    for (const s of players) {
      if (s === current) {
        play(s);
        fade(s, intensity * amplitude(tracks[s.id].db), s.level ? 260 : 650);
      } else if (s.id) fade(s, 0, wanted ? 480 : 360, () => empty(s));
    }
  }
  function set(id, gain = 1) {
    if (wanted === id && intensity === gain) return;
    wanted = id;
    intensity = gain;
    reconcile();
  }
  function unlock(ctx) {
    if (!unlocked) {
      unlocked = true;
      if (ctx && ctx.createMediaElementSource) {
        try {
          context = ctx;
          bus = ctx.createGain();
          bus.gain.value = volume;
          bus.connect(ctx.destination);
          ctx.addEventListener('statechange', reportPlayback);
        } catch (_) { bus = null; }
      }
      reconcile();
    } else if (!hidden && !movie && volume && wanted) {
      const s = players.find(p => p.id === wanted);
      if (s && s.el.paused) play(s);
    }
  }
  function pauseSongs() {
    for (const s of players) if (s.id) {
      if (s.id !== wanted) empty(s);
      else { s.el.pause(); s.pending = null; fade(s, 0, 0); }
    }
  }
  function mix(settings) {
    const old = volume;
    volume = settings.sound ? clamp(settings.master * settings.music / 10000) : 0;
    if (bus) bus.gain.setTargetAtTime(volume, context.currentTime, .015);
    if (movie) put(movie, movie.level);
    for (const s of players) if (s.id) put(s, s.level);
    if (!volume) pauseSongs();
    else if (!old) reconcile();
    reportPlayback();
  }
  // The movie's existing, sample-synchronised AAC soundtrack owns the bus exclusively.
  function beginFilm(video, id) {
    movie = route(video);
    put(movie, amplitude(S.Score.filmDb[id] || 0));
    let delay = 0;
    for (const s of players) if (s.id) {
      if (s.el.paused || !s.level) empty(s);
      else { delay = 240; fade(s, 0, 200, () => empty(s)); }
    }
    video.addEventListener('play', () => players.forEach(empty), { once: true });
    return delay;
  }
  function endFilm() {
    if (!movie) return;
    players.forEach(empty);
    if (movie.node) movie.node.disconnect();
    if (movie.gain) movie.gain.disconnect();
    movie = null;
    wanted = null; // the caller selects the following scene, never the previous boss
  }
  function visibility(value) {
    if (hidden === value) return;
    hidden = value;
    if (hidden) pauseSongs();
    else reconcile();
    reportPlayback();
  }
  document.addEventListener('visibilitychange', () => visibility(document.hidden));
  window.addEventListener('pagehide', () => visibility(true));
  window.addEventListener('pageshow', () => visibility(document.hidden));
  S.Music = { set, unlock, mix, beginFilm, endFilm, sourceURL,
    onBlocked(fn) { onBlocked = fn; reportPlayback(); }
  };
})(typeof window === 'undefined' ? null : window.SPICE);
