#!/usr/bin/env python3
"""Dump .pptx decks to Markdown, one `## Slide N` section per slide (text, tables, speaker notes).

    python3 deck_text.py deck1.pptx deck2.pptx --out scratch/decks

Writes <out>/<deck-name>.md per deck and prints the slide count. Read the files by slide range
(`sed -n`), grep them for screen numbers or "Must|Should|Could|open|decision",
and never paste a whole deck into context.
Stdlib only.
"""

from __future__ import annotations

import argparse
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
NUM = re.compile(r"(\d+)\.xml$")


def paragraphs(xml: bytes) -> list[str]:
    root = ET.fromstring(xml)
    out = []
    for p in root.iter(f"{A}p"):
        t = "".join(x.text or "" for x in p.iter(f"{A}t")).strip()
        if t:
            out.append(t)
    return out


def slide_number(name: str) -> int:
    m = NUM.search(name)
    assert m, name  # callers pass names that matched ppt/slides/slide<N>.xml
    return int(m.group(1))


def dump(path: Path) -> tuple[str, int]:
    z = zipfile.ZipFile(path)
    slides = sorted(
        (n for n in z.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)),
        key=slide_number,
    )
    md = [f"# {path.stem}\n"]
    for n in slides:
        i = slide_number(n)
        paras = paragraphs(z.read(n))
        md.append(f"\n## Slide {i}" + (f": {paras[0][:80]}" if paras else "") + "\n")
        md.extend(f"- {t}" for t in paras)
        notes = f"ppt/notesSlides/notesSlide{i}.xml"
        if notes in z.namelist():
            nt = [t for t in paragraphs(z.read(notes)) if not t.isdigit()]
            if nt:
                md.append("\nNotes: " + " ".join(nt))
    return "\n".join(md) + "\n", len(slides)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("decks", nargs="+")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for d in a.decks:
        md, n = dump(Path(d))
        target = out / (re.sub(r"[^\w.-]+", "-", Path(d).stem).strip("-") + ".md")
        target.write_text(md)
        print(f"{n:3d} slides  {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
