"""Tests for the hint-banned-deps PreToolUse hook."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

HOOK = Path(__file__).resolve().parents[2] / "hooks" / "hint-banned-deps.py"


def run_hook(tool_name: str, tool_input: dict) -> str | None:
    payload = json.dumps({"tool_name": tool_name, "tool_input": tool_input})
    result = subprocess.run(
        [sys.executable, str(HOOK)], input=payload, capture_output=True, text=True, timeout=10, check=False
    )
    if not result.stdout.strip():
        return None
    out = json.loads(result.stdout)["hookSpecificOutput"]
    assert out["hookEventName"] == "PreToolUse"
    assert "permissionDecision" not in out, "hint only, never blocks"
    return out["additionalContext"]


def bash(command: str) -> str | None:
    return run_hook("Bash", {"command": command})


@pytest.mark.parametrize(
    "command",
    [
        "uv add pyppeteer",
        "uv add --dev puppeteer",
        "uv pip install Pyppeteer==0.2",
        "pip install puppeteer-core",
        "python3 -m pip install pyppeteer",
        "bun add puppeteer",
        "bun add -d puppeteer@23.1.0",
        "npm install --save @sparticuz/chromium",
        "pnpm add html-pdf-node",
        "bun install puppeteer",
        "bunx puppeteer browsers install chrome",
        "npx puppeteer screenshot",
        "uv run --with pyppeteer python x.py",
        "cd app && bun add puppeteer && bun run build",
        "FOO=1 uv add pyppeteer",
    ],
)
def test_hints_on_browser_pdf_packages(command: str) -> None:
    hint = bash(command)
    assert hint is not None and "Typst" in hint


@pytest.mark.parametrize(
    "command",
    [
        "bun add -d happy-dom",
        "bun add -d jsdom @types/jsdom",
        "npm i -D jest-environment-jsdom",
        "pnpm add -D @happy-dom/global-registrator",
        "yarn add linkedom",
    ],
)
def test_hints_on_fake_dom_packages(command: str) -> None:
    hint = bash(command)
    assert hint is not None and "Playwright" in hint


def test_install_after_quoted_heredoc_marker_is_seen() -> None:
    assert bash("echo '<<EOF'\nbun add jsdom\nEOF") is not None


@pytest.mark.parametrize(
    ("command", "word"),
    [
        ("uv add nicegui", "init-app-stack"),
        ("pip install langchain", "pydantic-ai"),
        ("uv add langchain-openai langgraph-checkpoint-sqlite", "pydantic-ai"),
        ("uv add Langchain_Community", "pydantic-ai"),
        ("bun add pdfjs-dist", "Typst"),
        ("bun add react-pdf", "Typst"),
    ],
)
def test_hints_on_discouraged_packages(command: str, word: str) -> None:
    hint = bash(command)
    assert hint is not None and word in hint


def test_langchain_prefix_does_not_catch_unrelated_names() -> None:
    assert bash("uv add langdetect pydantic-ai") is None


def test_manifest_edit_adding_a_langchain_family_member_hints(tmp_path: Path) -> None:
    manifest = tmp_path / "pyproject.toml"
    manifest.write_text('dependencies = ["pydantic-ai"]\n')
    assert run_hook(
        "Write", {"file_path": str(manifest), "content": 'dependencies = ["pydantic-ai", "langchain-openai>=1"]'}
    )
    assert run_hook("Write", {"file_path": str(manifest), "content": 'dependencies = ["pydantic-ai", "httpx"]'}) is None


def test_both_rules_in_one_command() -> None:
    hint = bash("bun add puppeteer happy-dom")
    assert hint is not None and "Typst" in hint and "Playwright" in hint


@pytest.mark.parametrize(
    "command",
    [
        "uv add typst",
        "uv add playwright pytest-playwright",
        "bun add -d @playwright/test",
        "bun add react",
        "uv sync",
        "bun install",
        "pip install -r requirements.txt",
        "echo 'bun add puppeteer'",
        "git commit -m 'drop happy-dom'",
        "grep -r puppeteer src",
        "bun remove happy-dom",
        "uv remove pyppeteer",
        "uv run pytest",
        "bunx playwright test",
        "pipx install jsdom",
        "pipx install pyppeteer",
    ],
)
def test_no_hint_otherwise(command: str) -> None:
    assert bash(command) is None


@pytest.mark.parametrize(
    ("path", "tool_input"),
    [
        ("package.json", {"new_string": '"puppeteer": "^23.0.0"'}),
        ("web/package.json", {"content": '{"devDependencies": {"happy-dom": "^15"}}'}),
        ("pyproject.toml", {"new_string": 'dependencies = ["pyppeteer>=2"]'}),
        ("requirements-dev.txt", {"content": "jsdom\n"}),
        ("package.json", {"edits": [{"old_string": "a", "new_string": '"jsdom": "1"'}]}),
    ],
)
def test_hints_on_manifest_edits(path: str, tool_input: dict) -> None:
    assert run_hook("Edit", {"file_path": f"/repo/{path}", **tool_input}) is not None


@pytest.mark.parametrize(
    ("path", "tool_input"),
    [
        ("package.json", {"new_string": '"typst": "1"'}),
        ("README.md", {"new_string": "we dropped puppeteer"}),
        ("package.json", {"new_string": '"@my/happy-dom-helpers": "1"'}),
        ("pyproject.toml", {"new_string": "dependencies = ['my-jsdom-thing']"}),
    ],
)
def test_no_hint_on_other_edits(path: str, tool_input: dict) -> None:
    assert run_hook("Edit", {"file_path": f"/repo/{path}", **tool_input}) is None


def test_write_of_manifest_that_already_has_the_package_is_quiet(tmp_path: Path) -> None:
    manifest = tmp_path / "package.json"
    manifest.write_text('{"devDependencies": {"jsdom": "1", "vite": "5"}}')
    updated = '{"devDependencies": {"jsdom": "1", "vite": "6"}}'
    assert run_hook("Write", {"file_path": str(manifest), "content": updated}) is None
    assert run_hook("Write", {"file_path": str(manifest), "content": updated.replace("vite", "happy-dom")}) is not None


def test_ignores_garbage_input() -> None:
    result = subprocess.run(
        [sys.executable, str(HOOK)], input="not json", capture_output=True, text=True, timeout=10, check=False
    )
    assert result.returncode == 0 and not result.stdout.strip()
