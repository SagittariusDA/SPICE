// Desktop, a short laptop, and three portrait phones including a browser with its toolbars open.
'use strict';
const sizes = [
  { tag: 'desktop', w: 1440, h: 900 },
  { tag: 'phone', w: 390, h: 844, touch: true },
  { tag: 'phone664', w: 390, h: 664, touch: true },
  { tag: 'phone553', w: 375, h: 553, touch: true },
  { tag: 'laptop', w: 1366, h: 650 },
];
const views = Object.fromEntries(sizes.map(({ tag, w, h, touch }) => [
  tag === 'desktop' ? 'desk' : tag,
  { viewport: { width: w, height: h }, ...(touch ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) },
]));
module.exports = { sizes, views };
