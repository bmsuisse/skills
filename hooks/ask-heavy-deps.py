#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""
PreToolUse hook: makes the user confirm fat dependencies. The logic lives in devtools: `bdt deps heavy --hook`.

This wrapper only hands the hook payload to `bdt` and passes its answer through. Without `bdt` on PATH, or with a
bdt that does not know `deps heavy --hook` yet, it stays silent: a missing tool must never block an install.
"""

import json
import shutil
import subprocess
import sys


def main() -> None:
    bdt = shutil.which("bdt")
    if bdt is None:
        return
    try:
        result = subprocess.run(
            [bdt, "deps", "heavy", "--hook"],
            input=sys.stdin.read(),
            capture_output=True,
            text=True,
            check=False,
            timeout=25,
        )
        answer = json.loads(result.stdout) if result.returncode == 0 and result.stdout.strip() else None
    except (OSError, subprocess.SubprocessError, ValueError):
        return
    if isinstance(answer, dict):
        print(json.dumps(answer))


if __name__ == "__main__":
    main()
