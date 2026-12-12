(rootSel) => {
  const root = rootSel ? [...document.querySelectorAll(rootSel)].filter((e) => e.getBoundingClientRect().width > 0).pop() : document.body;
  if (!root) return '';
  const lines = [], seen = new Set();
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const push = (tag, t) => { t = clean(t); const l = tag + ': ' + t; if (t && !seen.has(l)) { seen.add(l); lines.push(l); } };
  const named = (e) => clean(e.getAttribute('aria-label') || e.innerText || e.title || e.getAttribute('placeholder'));
  const walk = (e) => {
    const s = getComputedStyle(e);
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' || e.getAttribute('aria-hidden') === 'true') return;
    const tag = e.tagName.toLowerCase(), role = e.getAttribute('role');
    if (/^h[1-3]$/.test(tag)) return push(tag, e.innerText);
    if (e.matches('[aria-label*=breadcrumb i]')) return push('breadcrumb', e.innerText.split('\n').filter((x) => x.trim()).join(' > '));
    if (e.matches('table, [role=grid], [role=table], [role=treegrid]')) {
      push('table', [...e.querySelectorAll('th, [role=columnheader]')].map(named).join(' | '));
      [...e.querySelectorAll('tr, [role=row]')].filter((r) => r.querySelector('td, [role=gridcell], [role=cell]')).slice(0, 3)
        .forEach((r) => push('row', [...r.querySelectorAll('td, [role=gridcell], [role=cell]')].map(named).join(' | ')));
      return;
    }
    if (e.matches('[role=alert], [role=status], [data-sonner-toast]')) return push('alert', e.innerText);
    if (e.matches('button, [role=button], [role=tab], [role=menuitem], [role=option]'))  // a select shows its value too
      return push(role || 'button', named(e) + (role === 'combobox' && e.getAttribute('aria-label') && e.innerText.trim() ? ' = ' + clean(e.innerText) : ''));
    if (e.matches('a[href]')) return push('link', named(e));
    if (e.matches('label')) return push('label', e.innerText);
    if (e.matches('input, textarea, select, [role=combobox]'))
      return push(tag === 'select' || role === 'combobox' ? 'select' : 'input', [e.getAttribute('aria-label'),
        e.getAttribute('placeholder') && '[' + e.getAttribute('placeholder') + ']', e.value && '= ' + e.value].filter(Boolean).join(' '));
    for (const n of e.childNodes) n.nodeType === 3 ? push('text', n.textContent) : n.nodeType === 1 && walk(n);
  };
  walk(root);
  const out = lines.join('\n');
  return out.length > 4000 ? out.slice(0, 4000) + '\n... (cut at 4 kB)' : out;
}
