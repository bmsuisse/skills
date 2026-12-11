---
name: pdf-typst
plugin: coding
description: Generate PDFs (invoices, reports, letters, labels) from data or a template with Typst on the server, never with headless Chromium or page.pdf(). A window.print() button in the browser is fine.
---

# PDFs with Typst

Render PDFs on the **server** with **Typst** (a template plus data), not with a browser.

Not allowed server-side: `puppeteer`, `pyppeteer`, `playwright` `page.pdf()`, `wkhtmltopdf`, `html-pdf`, "render the
page in headless Chromium and print it". They ship a 200 MB browser, break on fonts and page breaks, and need a browser
in every deployment. Chromium is for e2e tests only. A `PreToolUse` hook of the `coding` plugin hints when such a
package is added.

Allowed: a print button that calls **`window.print()`** in the user's own browser (with a print stylesheet). That is
the user printing what they see, not the server producing a document, so no extra dependency is involved. Use Typst as
soon as the PDF must be generated, stored, mailed, archived or look the same for everybody.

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

The input is an existing Word/Excel/PowerPoint file: convert it with an Office-to-PDF converter (e.g. office2pdf),
do not rebuild it in Typst.
