# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright", "pillow"]
# ///
"""Screenshot built screens and put each next to its mock-up screenshot, for a slice's PR.

    uv run slice_shots.py --crawl scratch/mockup --base-url http://localhost:5173 \
        --screen 04=/quotes/follow-up --screen 07=/customers/123 --out scratch/shots/slice-04
    ... --storage-state auth.json     (a signed-in Playwright session; or the app's dev-auth mode)
    ... --after "04=button:has-text('Lost reasons')"   (click this once before the shot: a pop-up or tab state)

For each `NN=/path` it writes <out>/NN-built.png (full page, at the mock-up screenshot's width) and
<out>/NN-compare.png (mock-up left, built right, labelled). Post them with
`bdt pr comment --screenshot <file>` (repeatable). The comparison is for a human to judge: sample data and fonts
differ, so it reports nothing numeric.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright


def side_by_side(left: Path, right: Path, out: Path) -> None:
    a, b = Image.open(left).convert("RGB"), Image.open(right).convert("RGB")
    bar, gap = 28, 12
    h = max(a.height, b.height)
    canvas = Image.new("RGB", (a.width + b.width + gap, h + bar), "white")
    canvas.paste(a, (0, bar))
    canvas.paste(b, (a.width + gap, bar))
    d = ImageDraw.Draw(canvas)
    d.text((6, 8), "MOCK-UP", fill="black")
    d.text((a.width + gap + 6, 8), "BUILT", fill="black")
    canvas.save(out)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--crawl", required=True, help="the crawl_mockup.py output folder")
    ap.add_argument("--base-url", required=True)
    ap.add_argument("--screen", action="append", required=True, metavar="NN=/path")
    ap.add_argument("--after", action="append", default=[], metavar="NN=selector")
    ap.add_argument("--storage-state")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    crawl, out = Path(a.crawl), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    index = {f"{s['n']:02d}": s for s in json.loads((crawl / "index.json").read_text())}
    after = dict(x.split("=", 1) for x in a.after)

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)
        for spec in a.screen:
            nn, path = spec.split("=", 1)
            mock = crawl / index[nn]["dir"] / "screen.png"
            width = Image.open(mock).width
            ctx = browser.new_context(viewport={"width": width, "height": 900}, storage_state=a.storage_state)
            page = ctx.new_page()
            page.goto(a.base_url.rstrip("/") + path, wait_until="networkidle")
            if nn in after:
                page.click(after[nn])
                page.wait_for_timeout(400)
            built = out / f"{nn}-built.png"
            page.screenshot(path=str(built), full_page=True)
            side_by_side(mock, built, out / f"{nn}-compare.png")
            print(f"{nn} -> {out}/{nn}-compare.png")
            ctx.close()
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
