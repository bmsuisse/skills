"""Tests for the ask-heavy-deps wrapper: it only forwards to `bdt deps heavy --hook`."""

import json
import os
import stat
import subprocess
import sys
from pathlib import Path

HOOK = Path(__file__).resolve().parents[2] / "hooks" / "ask-heavy-deps.py"
PAYLOAD = json.dumps({"tool_name": "Bash", "tool_input": {"command": "uv add torch"}})


def run_hook(tmp_path: Path, fake_bdt: str | None) -> subprocess.CompletedProcess[str]:
    """Run the wrapper with a PATH holding only `fake_bdt` (a python script body) or no bdt at all."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    if fake_bdt is not None:
        script = bin_dir / "bdt"
        script.write_text(f"#!{sys.executable}\nimport sys\n{fake_bdt}\n")
        script.chmod(script.stat().st_mode | stat.S_IEXEC)
    env = {**os.environ, "PATH": str(bin_dir)}
    command = [sys.executable, str(HOOK)]
    return subprocess.run(command, input=PAYLOAD, capture_output=True, text=True, timeout=30, env=env, check=False)


def test_forwards_stdin_to_bdt_and_prints_its_answer(tmp_path: Path) -> None:
    answer = {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask"}}
    body = (
        'assert sys.argv[1:] == ["deps", "heavy", "--hook"], sys.argv\n'
        'assert "uv add torch" in sys.stdin.read()\n'
        f"print({json.dumps(answer)!r})"
    )
    result = run_hook(tmp_path, body)
    assert json.loads(result.stdout) == answer


def test_silent_without_bdt(tmp_path: Path) -> None:
    result = run_hook(tmp_path, None)
    assert result.returncode == 0 and not result.stdout.strip()


def test_silent_when_bdt_does_not_know_the_command(tmp_path: Path) -> None:
    result = run_hook(tmp_path, 'print("Usage: bdt deps ...", file=sys.stderr)\nsys.exit(2)')
    assert result.returncode == 0 and not result.stdout.strip()


def test_silent_when_bdt_prints_garbage(tmp_path: Path) -> None:
    result = run_hook(tmp_path, 'print("not json")')
    assert result.returncode == 0 and not result.stdout.strip()
