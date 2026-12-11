---
name: pdf-typst
plugin: coding
description: Generate PDFs (invoices, reports, letters, labels) from data with Typst, never with headless Chromium. Use whenever a task says "PDF", "export", "print view" or "report".
---

# PDFs with Typst

Render PDFs with **Typst** (a template plus data), not by printing HTML in a browser.

Not allowed: `puppeteer`, `pyppeteer`, `playwright` `page.pdf()`, `wkhtmltopdf`, `html-pdf`, "render the page
and print it". They ship a 200 MB browser, break on fonts and page breaks, and need a browser in every deployment.
Chromium is for e2e tests only. A `PreToolUse` hook of the `coding` plugin hints when such a package is added.

## Python

```bash
uv add typst
```

```typst
// templates/invoice.typ
#let d = json(bytes(sys.inputs.data))
= Invoice #d.nr
#table(columns: (1fr, auto), ..d.rows.map(r => (r.name, str(r.amount))).flatten())
```

```python
import json
import typst

pdf: bytes = typst.compile(
    "templates/invoice.typ",
    sys_inputs={"data": json.dumps({"nr": 7, "rows": [{"name": "A", "amount": 3}]})},
)
```

- Pass data through `sys_inputs` (strings only, so `json.dumps` it and read it with `json(bytes(sys.inputs.data))`).
  Never build Typst source by string-formatting user data: that is injection, and `#` in a value breaks the page.
- `compile` is CPU-bound and blocking: in FastAPI call it from `asyncio.to_thread` or a sync route.
- Fonts: put the brand fonts next to the template and pass `font_paths=["fonts"], ignore_system_fonts=True` so
  the output is the same on every machine.
- Add images and logos to the template folder and use `root="templates"` so relative paths resolve.
- Check the result by turning a page into an image (`typst.compile(..., format="png", ppi=100)`) and looking at it.

## Other stacks

Use the `typst` CLI (`typst compile in.typ out.pdf --input data=...`, `--font-path fonts`) or the `typst` crate in Rust.

## Not this skill

The input is an existing Word/Excel/PowerPoint file: convert it with the `docx`/`pdf` skills or office2pdf, do not
rebuild it in Typst.
