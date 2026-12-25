/* The editor and the hint page share a permanent panel. Only the two navigation
   buttons change rows on small screens. Neither page is rebuilt when switching. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  function create({ R, h, tx, netName }) {
    const panel = R.net, card = R.hintCard, editor = panel.querySelector('.nl');
    const header = panel.querySelector('.panel-h'), top = R.tabs.main.parentNode;
    const nav = h('div', { class: 'hint-tabs', role: 'tablist', 'aria-label': tx('ui.hint.pages', { net: netName }) });
    header.prepend(nav);
    const buttons = [R.tabs.net, R.tabs.hint];
    for (const [i, page] of [editor, card].entries()) {
      const name = i ? 'hint' : 'net', button = buttons[i];
      button.id = 'side-tab-' + name;
      button.dataset.testid = 'hint-tab-' + name;
      page.id = 'side-page-' + name;
      page.setAttribute('role', 'tabpanel');
      page.setAttribute('aria-labelledby', button.id);
      button.setAttribute('aria-controls', page.id);
    }
    R.hint.setAttribute('aria-controls', card.id);
    nav.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const target = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : Number(e.target === buttons[0]);
      buttons[target].click();
      buttons[target].focus();
    });

    function sync(wide, showHint) {
      const row = wide ? nav : top;
      if (buttons[0].parentNode !== row) {
        for (const b of buttons) {
          b.className = wide ? 'hint-tab' : 'tab tab-' + b.dataset.tab;
          row.appendChild(b);
        }
      }
      nav.hidden = !wide;
      header.hidden = !wide && showHint;
      panel.dataset.page = showHint ? 'hint' : 'net';
      panel.dataset.layout = wide ? 'wide' : 'compact';
      panel.setAttribute('aria-label', showHint ? tx('ui.tool.hint') : netName);
      editor.hidden = showHint;
      card.hidden = !showHint;
      for (const b of buttons) b.tabIndex = wide && b.getAttribute('aria-selected') !== 'true' ? -1 : 0;
    }
    return { sync };
  }
  SPICE.HintDock = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
