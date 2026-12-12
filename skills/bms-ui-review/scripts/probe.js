() => {
  const out = [], add = (kind, where, detail, el) => {  // el: an element or a rect, kept as a page box for a crop
    const p = {kind, where, detail}, r = el && (el instanceof Element ? el.getBoundingClientRect() : el);
    if (r && r.width > 0 && r.height > 0) p.box = [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round);
    out.push(p); };
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0; };
  const name = (e) => (e.getAttribute('data-testid') || e.getAttribute('aria-label') || e.innerText || e.tagName)
    .trim().replace(/\s+/g, ' ').slice(0, 60);
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) add('page-overflow', 'page', (doc.scrollWidth - doc.clientWidth) + 'px wider than the window');

  // text: placeholders that leaked, untranslated keys, clipped text without an ellipsis, tiny text
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode.textContent.trim(), el = walker.currentNode.parentElement;
    if (!t || !el || !vis(el) || seen.has(el)) continue;
    seen.add(el);
    if (/\b(undefined|NaN|null|\[object Object\])\b/.test(t)) add('leaked-value', name(el), t.slice(0, 80), el);
    if (/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_]+){1,}$/.test(t) && !/\.(com|ch|json|md|csv|xlsx|py|ts)$/.test(t)) add('i18n-key', name(el), t, el);
    const s = getComputedStyle(el);
    if (parseFloat(s.fontSize) < 11) add('tiny-text', name(el), s.fontSize, el);
    if (el.clientWidth > 2 && el.scrollWidth > el.clientWidth + 1 && s.overflow.includes('hidden') && s.textOverflow !== 'ellipsis' && !el.title)
      add('clipped-text', name(el), 'cut off, no ellipsis, no title', el);
  }
  // contrast of text against the first opaque background behind it (WCAG AA: 4.5, 3 for large text)
  // any CSS colour (oklch, color(), rgb) to [r, g, b, a 0..255] through a 1x1 canvas
  const cx = Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext('2d', {willReadFrequently: true});
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => { const f = (v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bg = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor);
    if (c[3] > 230) return c; } return [255, 255, 255, 255]; };
  const checked = new Set();
  for (const el of seen) {
    const s = getComputedStyle(el), c = rgb(s.color);
    if (c[3] < 128) continue;
    const key = s.color + '|' + bg(el).join(',');
    if (checked.has(key)) continue; checked.add(key);
    const [a, b] = [lum(c), lum(bg(el))], ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) add('low-contrast', name(el), ratio.toFixed(2) + ':1 (' + s.color + ')', el);
  }
  // controls without an accessible name, images without alt, duplicate ids
  document.querySelectorAll('button, a[href], [role=button], input, select, textarea').forEach((e) => {
    if (!vis(e)) return;
    const label = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || e.innerText.trim()
      || (e.id && document.querySelector('label[for="' + e.id + '"]')) || e.closest('label') || e.getAttribute('placeholder');
    if (!label) add('no-accessible-name', e.tagName.toLowerCase(), e.outerHTML.slice(0, 100), e);
  });
  // a scrollbar inside the page (cards, tiles, panels): usually content that does not fit its box
  document.querySelectorAll('body *').forEach((e) => {
    if (!vis(e) || e.matches('main, [role=main], nav, aside, table, [role=grid], [role=listbox], [role=dialog] > *')) return;
    const s = getComputedStyle(e);
    const y = /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.clientHeight < innerHeight * 0.6;
    const x = /(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && !e.querySelector('table, [role=grid]');
    if (x || y) add('inner-scrollbar', name(e), (x ? 'sideways ' : '') + (y ? 'vertical' : '') + ' scrollbar in a ' + Math.round(e.clientWidth) + 'x' + Math.round(e.clientHeight) + ' box', e);
  });
  // a row of controls whose vertical centres differ (items-start with mixed heights): buttons and chips off one line
  document.querySelectorAll('body *').forEach((row) => {
    if (!vis(row)) return;
    const s = getComputedStyle(row);
    if (!s.display.includes('flex') || s.flexDirection !== 'row') return;
    const kids = [...row.children].filter((c) => vis(c) && (c.matches('button, [role=button], input, select, a') || c.querySelector(':scope > button, :scope > [role=button]')));
    const rows = {};  // group by wrapped line (top within 4px), then compare centres on each line
    kids.forEach((c) => { const r = c.getBoundingClientRect(); const k = Object.keys(rows).find((t) => Math.abs(t - r.top) < 4 || Math.abs((rows[t][0].top + rows[t][0].height / 2) - (r.top + r.height / 2)) < r.height / 2); (rows[k ?? r.top] ??= []).push(r); });
    Object.values(rows).forEach((line) => {
      if (line.length < 2) return;
      const centres = line.map((r) => r.top + r.height / 2), spread = Math.max(...centres) - Math.min(...centres);
      if (spread > 3) add('misaligned-row', name(row), 'controls ' + Math.round(spread) + 'px off one centre line (align-items: ' + s.alignItems + ')', row);
    });
  });
  // an open list, menu or dialog that runs past the window: options or buttons the user cannot reach
  document.querySelectorAll('[role=listbox], [role=menu], [role=dialog], [role=alertdialog]').forEach((e) => {
    if (!vis(e)) return;
    const r = e.getBoundingClientRect();
    if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1)
      add('popup-offscreen', name(e), Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' in a ' + innerWidth + 'x' + innerHeight + ' window', e);
  });
  // an option of an open list cut short with no tooltip: the user cannot read what they would pick
  document.querySelectorAll('[role=listbox] [role=option], [role=menu] [role=menuitem]').forEach((o) => {
    if (!vis(o)) return;
    const cut = [o, ...o.querySelectorAll('*')].find((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible');
    if (cut && !o.title && !cut.title) add('option-cut', name(o), 'option text cut, no tooltip', o);
  });
  // a disabled control should say why (title, aria-describedby, or a visible hint next to it)
  document.querySelectorAll('button:disabled, [aria-disabled=true]').forEach((e) => {
    if (vis(e) && !e.title && !e.getAttribute('aria-describedby') && !e.closest('[title]')) add('disabled-no-reason', name(e), 'disabled, no title or description', e);
  });
  // overlap: a control drawn over text or another control that is not its parent or child (a reset button over a
  // select's label). Glyph boxes, not element boxes, so a clear button in an input's padding is fine; each box is cut
  // to its scrolling ancestors. Left out: charts, maps, svg, canvas, aria-hidden decorations, count badges, text on
  // text (tight line boxes touch), and a popup over the page.
  const SKIP = 'svg, canvas, [aria-hidden=true], [class*=chart i], [class*=legend i], .leaflet-container, .maplibregl-map, .react-flow';
  const LAYER = '[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=tooltip], [popover]';
  const cut = (a, b) => { const l = Math.max(a.left, b.left), t = Math.max(a.top, b.top);
    return new DOMRect(l, t, Math.min(a.right, b.right) - l, Math.min(a.bottom, b.bottom) - t); };
  // per ancestor: the box it clips to (overflow), whether it is transparent, whether it starts a layer of its own (a
  // popup, a sticky or fixed bar: what scrolls under a sticky footer is meant to)
  const anc = new Map(), look = (p) => { if (!anc.has(p)) { const s = getComputedStyle(p);
    anc.set(p, [s.overflow === 'visible' ? null : p.getBoundingClientRect(), s.opacity === '0', /fixed|sticky/.test(s.position) || p.matches(LAYER)]); }
    return anc.get(p); };
  const units = [], place = (el, r, text) => { let layer = null;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const [c, gone, top] = look(p);
      if (gone) return;
      if (c) r = cut(r, c);
      if (r.width <= 2 || r.height <= 2) return;  // scrolled out of its box, or a sliver
      if (top && !layer) layer = p;
    }
    units.push({el, r, text, layer}); };
  const rg = document.createRange();
  for (const el of seen) {
    if (el.closest(SKIP) || (getComputedStyle(el).position === 'absolute' && el.innerText.trim().length <= 3)) continue;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { rg.selectNodeContents(n); place(el, rg.getBoundingClientRect(), true); }
  }
  document.querySelectorAll('button, a[href], [role=button], [role=combobox], [role=tab], [role=switch], [role=checkbox], input:not([type=hidden]), select, textarea').forEach((el) => {
    if (!vis(el) || el.closest(SKIP)) return;
    let r = el.getBoundingClientRect();
    if (el.matches('input, select, textarea')) { const s = getComputedStyle(el), pl = parseFloat(s.paddingLeft);
      r = new DOMRect(r.left + pl, r.top, r.width - pl - parseFloat(s.paddingRight), r.height); }
    place(el, r, false);
  });
  const pairs = new Set();
  units.forEach((c, i) => { if (c.text) return;
    units.forEach((u, j) => {
      if (u === c || (!u.text && j < i) || c.el.contains(u.el) || u.el.contains(c.el) || u.el.closest('label')?.control === c.el) return;
      const x = Math.min(c.r.right, u.r.right) - Math.max(c.r.left, u.r.left), y = Math.min(c.r.bottom, u.r.bottom) - Math.max(c.r.top, u.r.top);
      if (x <= 2 || y <= 2 || c.layer !== u.layer) return;
      const key = [name(c.el), name(u.el)].sort().join(' / ');  // one finding per pair, whichever side found it
      if (pairs.has(key)) return;
      pairs.add(key);
      const l = Math.min(c.r.left, u.r.left), t = Math.min(c.r.top, u.r.top);
      add('overlap', key, Math.round(x) + 'x' + Math.round(y) + 'px drawn over each other',
        new DOMRect(l, t, Math.max(c.r.right, u.r.right) - l, Math.max(c.r.bottom, u.r.bottom) - t));
    });
  });
  document.querySelectorAll('img:not([alt])').forEach((e) => vis(e) && add('img-no-alt', 'img', e.src.slice(-60), e));
  const idc = {}; document.querySelectorAll('[id]').forEach((e) => idc[e.id] = (idc[e.id] || 0) + 1);
  Object.entries(idc).filter(([, n]) => n > 1).forEach(([id, n]) => add('duplicate-id', id, n + ' times'));

  // style inventory: what a consistent UI keeps few of
  const inv = {font: {}, radius: {}, buttonHeight: {}, h1: [], color: {}, actions: {}};
  const bump = (m, k) => m[k] = (m[k] || 0) + 1;
  document.querySelectorAll('body *').forEach((e) => {
    if (!vis(e)) return;
    const s = getComputedStyle(e);
    if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      { bump(inv.font, s.fontSize + ' ' + s.fontWeight); bump(inv.color, s.color); }
    if (s.borderRadius !== '0px') bump(inv.radius, s.borderRadius.split(' ').map((r) => parseFloat(r) >= 999 ? 'pill' : r).join(' '));
    if (e.matches('button, [role=button]') && e.getBoundingClientRect().height >= 16) bump(inv.buttonHeight, Math.round(e.getBoundingClientRect().height) + 'px');
    if (e.matches('button, [role=button], [role=menuitem], [role=tab], a[href]')) {
      const t = (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().replace(/\s+/g, ' ');
      if (t && t.length <= 40) bump(inv.actions, t);
    }
  });
  document.querySelectorAll('h1').forEach((e) => vis(e) && inv.h1.push(e.innerText.trim().slice(0, 60)));
  const graphics = !!document.querySelector('canvas') || [...document.querySelectorAll('svg')].some((e) => {
    const r = e.getBoundingClientRect(); return r.width > 150 && r.height > 100; });  // a chart, a map or a diagram
  return {problems: out, styles: inv, graphics};
}
