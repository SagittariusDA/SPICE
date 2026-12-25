/* Presentation preferences and illustrated backgrounds. The interface stays in CSS pixels. */
(function (SPICE) {
  'use strict';
  if (!SPICE || typeof document === 'undefined') return;
  const modes = { auto: 0, 720: 720, 1080: 1080, 1440: 1440, 2160: 2160 };
  const defaults = { master: 85, music: 55, effects: 85, resolution: 'auto' };
  const media = SPICE.MEDIA || {};
  let mode = 'auto';
  const images = new Map();
  const Display = SPICE.Display = {
    modes: ['auto', '720', '1080', '1440', '2160'],
    configure(settings) {
      for (const key of ['master', 'music', 'effects']) {
        const value = settings[key];
        settings[key] = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : defaults[key];
      }
      if (!this.modes.includes(settings.resolution)) settings.resolution = defaults.resolution;
      this.set(settings.resolution);
    },
    set(value) {
      mode = value;
      this.draw();
    },
    scale() {
      const short = Math.max(1, Math.min(innerWidth, innerHeight));
      const ratio = modes[mode] ? modes[mode] / short : Math.min(3, window.devicePixelRatio || 1);
      // Bound GPU allocations on ultrawide displays and high-density phones.
      return Math.min(ratio, 5760 / Math.max(innerWidth, innerHeight, 1), Math.sqrt(10000000 / Math.max(1, innerWidth * innerHeight)));
    },
    attach(el, scene = 'title') {
      if (!media[scene]) return;
      let cv = el.querySelector('canvas[data-artwork]');
      if (!cv) {
        cv = document.createElement('canvas');
        cv.className = scene === 'title' ? 'cityscape' : 'scene-art';
        cv.setAttribute('aria-hidden', 'true');
        el.prepend(cv);
      }
      if (cv.dataset.artwork === scene) return;
      cv.dataset.artwork = scene;
      this.paint(cv);
    },
    draw() {
      document.querySelectorAll('canvas[data-artwork]').forEach(cv => this.paint(cv));
    },
    paint(cv) {
      const scene = cv.dataset.artwork;
      // Re-evaluate on rotation. A centre crop of the wide skyline hides both rails.
      const portrait = scene === 'skyline' && media.skylinePortrait && cv.clientWidth < cv.clientHeight;
      const key = portrait ? 'skylinePortrait' : scene;
      if (!images.has(key)) {
        const img = new Image();
        images.set(key, img);
        img.onload = () => this.draw();
        img.src = media[key];
      }
      const art = images.get(key);
      if (!art.naturalWidth) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const title = scene === 'title';
      cv.parentElement.classList.add(title ? 'panorama' : 'illustrated');
      const scale = this.scale();
      const w = cv.width = Math.max(1, Math.round(cv.clientWidth * scale));
      const h = cv.height = Math.max(1, Math.round(cv.clientHeight * scale));
      const k = Math.max(w / art.width, h / art.height);
      const aw = art.width * k, ah = art.height * k;
      // Keep the heroine's hair and the robot's apex visible on tall screens.
      const x = title ? Math.min(0, Math.max(w - aw, w * .515 - aw * .752)) : (w - aw) / 2;
      const focusY = title ? .12 : portrait ? .2 : .35;
      ctx.drawImage(art, x, (h - ah) * focusY, aw, ah);
    }
  };
  window.addEventListener('resize', () => Display.draw());
})(typeof window === 'undefined' ? null : window.SPICE);
