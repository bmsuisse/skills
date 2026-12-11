#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""
PreToolUse hook: hints when an agent adds a dependency we have a standing rule against.

Agents keep reaching for the same wrong tools, so the moment a package is added the hook tells the agent what to
use instead. It never blocks: some uses are legitimate (jsdom to sanitise HTML on a server, puppeteer in a repo
that already depends on it), so the hint is added as context and the command still runs.

Watches installs from the command line (`uv add`, `uv pip install`, `uv run --with`, `pip install`, `bun add`,
`bun install <pkg>`, `npm/pnpm/yarn add|install`, `bunx`/`npx <pkg>`) and edits that put a package into
package.json / pyproject.toml / requirements*.txt.

Add a rule by appending to RULES: the package names (lowercase, python names with `-`) and the hint to show.
"""

import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from install_cmd import installs, normalise

MANIFESTS = {"package.json", "pyproject.toml"}


@dataclass(frozen=True)
class Rule:
    names: frozenset[str]
    hint: str
    prefixes: tuple[str, ...] = ()  # the whole family: `langchain` matches langchain-openai too

    def matches(self, name: str) -> bool:
        return name in {normalise(n) for n in self.names} or name.startswith(self.prefixes)


RULES = [
    Rule(
        frozenset(
            {
                "puppeteer",
                "puppeteer-core",
                "pyppeteer",
                "@sparticuz/chromium",
                "chrome-aws-lambda",
                "html-pdf",
                "html-pdf-node",
                "html2pdf.js",
                "wkhtmltopdf",
                "pdfkit-html",
            }
        ),
        "Do not render PDFs on the server through a browser (puppeteer, page.pdf(), headless Chromium). Use Typst: "
        "a template plus `typst.compile(...)` (Python: `uv add typst`), see the pdf-typst skill. Chromium stays a "
        "test tool (Playwright e2e), not a renderer. A window.print() button in the user's own browser is fine.",
    ),
    Rule(
        frozenset(
            {
                "happy-dom",
                "@happy-dom/global-registrator",
                "jsdom",
                "global-jsdom",
                "jest-environment-jsdom",
                "linkedom",
                "domino",
            }
        ),
        "Do not test UI in a fake DOM (happy-dom, jsdom, linkedom). Those tests pass while the real app is broken. "
        "Use a real Playwright e2e test against the running app with `data-testid` selectors, see the "
        "testing-strategy and playwright-python skills. Only keep jsdom if non-test code needs it at runtime.",
    ),
    Rule(
        frozenset({"nicegui"}),
        "Do not use NiceGUI anymore. Build a real React app: scaffold it with the init-app-stack skill "
        "(FastAPI backend + React frontend).",
    ),
    Rule(
        frozenset({"langchain", "langgraph"}),
        "We prefer pydantic-ai for agents and LLM apps over langchain / langgraph.",
        prefixes=("langchain", "langgraph"),
    ),
    Rule(
        frozenset({"pdfjs-dist", "react-pdf"}),
        "Usually better to render PDFs on the server with Typst (pdf-typst skill) than to ship pdfjs to the browser.",
    ),
]


def hints_for_command(command: str) -> list[str]:
    hints: list[str] = []
    for install in installs(command):
        for rule in RULES:
            if rule.matches(install.name) and rule.hint not in hints:
                hints.append(rule.hint)
    return hints


def _pkg_pattern(pkg: str) -> str:
    return rf"(?<![\w@/.-]){re.escape(pkg)}(?![\w.-])"


def hints_for_edit(tool_input: dict) -> list[str]:
    path = str(tool_input.get("file_path", ""))
    name = PurePosixPath(path.replace("\\", "/")).name
    if name not in MANIFESTS and not re.fullmatch(r"requirements.*\.txt", name):
        return []
    texts = [str(tool_input.get("content", "")), str(tool_input.get("new_string", ""))]
    texts += [str(e.get("new_string", "")) for e in tool_input.get("edits") or [] if isinstance(e, dict)]
    text = "\n".join(texts).lower()
    try:
        existing = Path(path).read_text(encoding="utf-8", errors="replace").lower()
    except OSError:
        existing = ""
    hints: list[str] = []
    for rule in RULES:
        patterns = [_pkg_pattern(p) for p in rule.names] + [
            rf"(?<![\w@/.-]){re.escape(p)}[\w-]*" for p in rule.prefixes
        ]
        # already a dependency (in the file before the edit) is not what this edit adds
        if rule.hint not in hints and any(re.search(p, text) and not re.search(p, existing) for p in patterns):
            hints.append(rule.hint)
    return hints


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        return

    tool_input = data.get("tool_input") or {}
    if data.get("tool_name") == "Bash":
        hints = hints_for_command(str(tool_input.get("command", "")))
    else:
        hints = hints_for_edit(tool_input)
    if not hints:
        return

    context = "Dependency hint: " + " ".join(hints)
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "additionalContext": context}}))


if __name__ == "__main__":
    main()
