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
import shlex
import sys
from dataclasses import dataclass
from pathlib import PurePosixPath

ASSIGNMENT = re.compile(r"[A-Za-z_]\w*=")
HEREDOC = re.compile(r"(?<!<)<<(?!<)-?\s*(['\"]?)([A-Za-z_]\w*)\1")
WRAPPERS = {"nohup", "setsid", "time", "command", "exec", "env", "sudo", "timeout", "xargs", "builtin"}
KEYWORDS = {"if", "then", "else", "elif", "do", "while", "until", "!", "{", "}"}
SHELL_PUNCT = set(";&|()\n")
PKG_NAME = re.compile(r"^(@[^/@\s]+/[^@=<>~!\[\s]+|[^@=<>~!\[\s]+)")
MANIFESTS = {"package.json", "pyproject.toml"}


@dataclass(frozen=True)
class Rule:
    names: frozenset[str]
    hint: str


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
        "Do not render PDFs through a browser (puppeteer, page.pdf(), headless Chromium). Use Typst: a template "
        "plus `typst.compile(...)` (Python: `uv add typst`), see the pdf-typst skill. Chromium stays a test tool "
        "(Playwright e2e), not a renderer.",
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
]


def strip_heredocs(command: str) -> str:
    """Drop heredoc bodies so their lines are not parsed as shell commands."""
    out: list[str] = []
    pending: list[tuple[str, bool]] = []
    for line in command.split("\n"):
        if pending:
            delim, dash = pending[0]
            if (line.strip() if dash else line) == delim:
                pending.pop(0)
            continue
        out.append(line)
        pending = [(m.group(2), "<<-" in m.group(0)) for m in HEREDOC.finditer(line)]
    return "\n".join(out)


def split_simple_commands(command: str) -> list[list[str]]:
    """Split a command line into simple commands, respecting quotes and line continuations."""
    command = strip_heredocs(command.replace("\\\n", ""))
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    try:
        tokens = list(lexer)
    except ValueError:
        tokens = command.split()
    out: list[list[str]] = [[]]
    for tok in tokens:
        if tok and set(tok) <= SHELL_PUNCT:
            out.append([])
        else:
            out[-1].append(tok)
    return out


def _normalise(name: str) -> str:
    """Python names compare with `-`/`_`/`.` equal; npm scoped names only lowercase."""
    return re.sub(r"[-_.]+", "-", name.lower()) if not name.startswith("@") else name.lower()


def _rule_names() -> dict[str, Rule]:
    return {_normalise(n): r for r in RULES for n in r.names}


def _with_values(args: list[str]) -> list[str]:
    """Values of `--with X` / `--with=X` (uv run, uvx)."""
    out: list[str] = []
    for i, tok in enumerate(args):
        if tok == "--with" and i + 1 < len(args):
            out.append(args[i + 1])
        elif tok.startswith("--with="):
            out.append(tok.removeprefix("--with="))
    return out


def installed_specs(tokens: list[str]) -> list[str]:
    """Package specs a simple command would install or run, or [] if it is not an install."""
    while tokens and (ASSIGNMENT.match(tokens[0]) or tokens[0] in KEYWORDS):
        tokens = tokens[1:]
    if tokens and tokens[0] in WRAPPERS:
        tokens = tokens[1:]
        while tokens and (ASSIGNMENT.match(tokens[0]) or tokens[0].startswith("-")):
            tokens = tokens[1:]
    if not tokens:
        return []
    prog = PurePosixPath(tokens[0]).name
    args = tokens[1:]
    if prog.startswith("python") and args[:2] == ["-m", "pip"]:
        prog, args = "pip", args[2:]
    if prog.startswith("pip"):
        return args[1:] if args[:1] == ["install"] else []
    if prog == "uv":
        if args[:1] == ["add"]:
            return args[1:]
        if args[:2] == ["pip", "install"]:
            return args[2:]
        return _with_values(args) if args[:1] == ["run"] else []
    if prog == "uvx":
        return _with_values(args)
    if prog in ("bunx", "npx", "pnpx"):
        rest = [a for a in args if not a.startswith("-")]
        return rest[:1] + _with_values(args)
    if prog in ("bun", "npm", "pnpm", "yarn"):
        if args[:1] in (["add"], ["install"], ["i"]):
            return args[1:]
        if prog == "bun" and args[:1] == ["x"]:
            return [a for a in args[1:] if not a.startswith("-")][:1]
    return []


def hints_for_command(command: str) -> list[str]:
    rules = _rule_names()
    hints: list[str] = []
    for tokens in split_simple_commands(command):
        for spec in installed_specs(tokens):
            if spec.startswith("-") or not (m := PKG_NAME.match(spec)):
                continue
            rule = rules.get(_normalise(m.group(1)))
            if rule and rule.hint not in hints:
                hints.append(rule.hint)
    return hints


def hints_for_edit(tool_input: dict) -> list[str]:
    path = str(tool_input.get("file_path", ""))
    name = PurePosixPath(path.replace("\\", "/")).name
    if name not in MANIFESTS and not re.fullmatch(r"requirements.*\.txt", name):
        return []
    texts = [str(tool_input.get("content", "")), str(tool_input.get("new_string", ""))]
    texts += [str(e.get("new_string", "")) for e in tool_input.get("edits") or [] if isinstance(e, dict)]
    text = "\n".join(texts).lower()
    hints: list[str] = []
    for rule in RULES:
        for pkg in rule.names:
            if re.search(rf"(?<![\w@/.-]){re.escape(pkg)}(?![\w.-])", text) and rule.hint not in hints:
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
