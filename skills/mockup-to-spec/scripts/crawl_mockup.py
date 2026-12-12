# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright"]
# ///
"""Turn a clickable HTML mock-up into a folder the model can read instead of the HTML.

    uv run crawl_mockup.py mockup.html --out scratch/mockup
    uv run crawl_mockup.py http://localhost:8000/mockup --out scratch/mockup --width 1440

A mock-up is often one huge file (embedded fonts, a runtime per screen: 40 MB is normal). Never read it.
This renders it in a browser and writes, per screen, <out>/<NN-slug>/:

    screen.png    full height screenshot of the screen
    text.txt      the visible text
    aria.yml      the accessibility tree (roles, names, structure)
    elements.json buttons, links (with targets; `nav` marks menu links), inputs (label, type, placeholder),
                  tables (headers), headings

plus <out>/index.json and <out>/index.md (one row per screen: label, sizes, where its links lead, menu links left out).

What counts as a screen, tried in this order:
  1. <section class="board"> with an <iframe> and an <h2> label (the bundler/Claude Design export)
  2. several top-level iframes (label from title or name)
  3. the page itself, as one screen

It never clicks or types: pop-ups, tabs and other states that need a click are not captured. Reach them
interactively (playwright-cli) and add them to the screen's notes.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import ElementHandle, Frame, Page, sync_playwright

ELEMENTS_JS = r"""() => {
  const t = (e) => (e.innerText || e.value || e.getAttribute('aria-label') || '')
    .trim().replace(/\s+/g, ' ').slice(0, 80);
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const all = (sel) => [...document.querySelectorAll(sel)].filter(vis);
  const label = (e) => {
    const id = e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`);
    return (id && t(id)) || (e.closest('label') && t(e.closest('label')))
      || e.getAttribute('aria-label') || '';
  };
  return {
    headings: all('h1,h2,h3,h4').map(e => ({level: +e.tagName[1], text: t(e)})),
    buttons: all('button,[role=button]').map(t).filter(Boolean),
    links: all('a[href]').map(e => ({
      text: t(e), href: e.getAttribute('href'), nav: !!e.closest('nav,[role=navigation]')})),
    inputs: all('input,textarea,select').map(e => ({
      tag: e.tagName.toLowerCase(), type: e.type || '', label: label(e), placeholder: e.placeholder || '',
      required: !!e.required,
      options: e.tagName === 'SELECT' ? [...e.options].map(o => o.text).slice(0, 12) : undefined})),
    tables: all('table').map(tb => [...tb.querySelectorAll('th')].map(t)),
    tabs: all('[role=tab]').map(t),
  };
}"""


def slug(s: str) -> str:
    s = re.sub(r"^\s*\d+[\s.:)-]*", "", s)  # the label's own number: the folder already has one
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:48] or "screen"


def find_screens(page: Page) -> list[tuple[str, Frame | None, ElementHandle]]:
    """(label, frame or None for the page itself, element to screenshot)."""
    boards = page.query_selector_all("section.board")
    out: list[tuple[str, Frame | None, ElementHandle]] = []
    for b in boards:
        iframe = b.query_selector("iframe")
        h2 = b.query_selector("h2")
        if iframe and iframe.content_frame():
            label = (h2.inner_text() if h2 else "").strip() or f"screen {len(out) + 1}"
            out.append((label, iframe.content_frame(), iframe))
    if out:
        return out
    for i in page.query_selector_all("iframe"):
        fr = i.content_frame()
        if fr:
            label = fr.title() or i.get_attribute("name") or f"screen {len(out) + 1}"
            out.append((label, fr, i))
    if len(out) > 1:
        return out
    return [(page.title() or "page", None, page.locator("body").element_handle())]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", help="mock-up .html file or URL")
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=1600)
    ap.add_argument("--height", type=int, default=1000)
    ap.add_argument("--wait", type=float, default=3.0, help="seconds to let the runtime settle (default 3)")
    a = ap.parse_args()

    url = a.source if "://" in a.source else Path(a.source).resolve().as_uri()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": a.width, "height": a.height})
        page.goto(url, wait_until="load", timeout=120_000)
        # the bundler page removes this element once every screen is unpacked
        with contextlib.suppress(Exception):
            page.wait_for_function("!document.getElementById('__bundler_loading')", timeout=120_000)
        page.wait_for_timeout(int(a.wait * 1000))

        index: list[dict] = []
        for n, (label, frame, el) in enumerate(find_screens(page), 1):
            target = frame or page
            d = out / f"{n:02d}-{slug(label)}"
            d.mkdir(exist_ok=True)
            if frame is not None:  # grow the iframe to its content so the screenshot is the whole screen
                h = frame.evaluate("document.documentElement.scrollHeight")
                el.evaluate(f"e => {{ e.style.height = '{h}px'; e.style.maxHeight = 'none'; }}")
                page.wait_for_timeout(300)
            el.screenshot(path=str(d / "screen.png"))
            text = target.evaluate("document.body ? document.body.innerText : ''")
            (d / "text.txt").write_text(text)
            try:
                (d / "aria.yml").write_text(target.locator("body").aria_snapshot())
            except Exception as e:  # old Playwright: no aria_snapshot
                (d / "aria.yml").write_text(f"# unavailable: {e}\n")
            els = target.evaluate(ELEMENTS_JS)
            (d / "elements.json").write_text(json.dumps(els, indent=1, ensure_ascii=False))
            links = {k["href"] for k in els["links"] if k["href"] and not k["href"].startswith("#") and not k["nav"]}
            index.append(
                {
                    "n": n,
                    "label": label,
                    "dir": d.name,
                    "text_chars": len(text),
                    "buttons": len(els["buttons"]),
                    "inputs": len(els["inputs"]),
                    "links_to": sorted(links),
                }
            )
        browser.close()

    (out / "index.json").write_text(json.dumps(index, indent=1, ensure_ascii=False))
    rows = ["| # | Screen | Text chars | Buttons | Inputs | Links to |", "|---|---|---|---|---|---|"]
    rows.extend(
        f"| {s['n']:02d} | {s['label']} | {s['text_chars']} | {s['buttons']} | {s['inputs']} "
        f"| {', '.join(s['links_to'][:6])} |"
        for s in index
    )
    (out / "index.md").write_text("\n".join(rows) + "\n")
    print(f"{len(index)} screens -> {out}/index.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
