---
name: codeunit-analyzer
plugin: onetrade
description: >
  Use when analyzing Classic Microsoft Dynamics NAV (C-AL) codeunits, tables, or
  pages for performance bottlenecks, locking, or FlowField issues. Triggers:
  "/codeunit-analyzer", "analyze codeunit", "scan bottlenecks", "setloadfields".
---

# Classic NAV C-AL Performance Analyzer

> [!IMPORTANT]
> Targets **Classic Microsoft Dynamics NAV (C-AL)** — NOT Business Central AL.
> `SETLOADFIELDS` does not exist in Classic NAV; run `setloadfields` only when explicitly targeting Business Central.

Zero-dependency, offline Python 3.10+ stdlib analyzer (script: `scripts/analyze.py`).

## Read-Only Rule — Never Modify Source Files

> [!CAUTION]
> Strictly **read-only**. Never write to, overwrite, or modify `.cs`, `.c-al`, or other source files.
>
> - Print reports to the console or save to a separate JSON/Markdown report file.
> - If asked to apply a fix, **copy the file first** (e.g., `<name>.patched.cs`) and edit only the copy.
> - Confirm whether the user wants a report of suggested changes (default) or a patched copy.

## Sub-Commands

| Command | Purpose |
| --- | --- |
| `list` | List all `.cs` and `.c-al` files with object name and ID |
| `analyze <file>` | Deep bottleneck detection, dependencies, and side effects |
| `scan` | Project-wide bottleneck scan with ranked top-10 report |
| `optimize <file>` | Phased optimization plan with code examples |
| `setloadfields [file]` | BC-only `SELECT *` audit ranked by column width × rows × loop penalty |

## Pre-Flight Setup

Resolve Python, skill path, and codeunits directory once before running any command:

```bash
PYTHON=$(command -v python3 || command -v python || echo "uv run python")
$PYTHON --version || { echo "Python not found. Install via: brew install python OR uv python install 3.12"; exit 1; }

SKILL="$(dirname "$(dirname "$(find . -path '*codeunit-analyzer/scripts/analyze.py' | head -1)")")"

CODEUNITS_DIR=$(
  for candidate in codeunits data/codeunits src/codeunits .agents/data/codeunits; do
    [ -d "$candidate" ] && { echo "$candidate"; break; }
  done
)
if [ -z "$CODEUNITS_DIR" ]; then
  CODEUNITS_DIR=$(find . -name "*.c-al" -o -name "*.cs" 2>/dev/null | head -1 | xargs dirname 2>/dev/null)
fi
export CODEUNITS_DIR
echo "Python: $PYTHON | Skill: $SKILL/scripts/analyze.py | Codeunits: $CODEUNITS_DIR"
```

If `CODEUNITS_DIR` is empty, ask the user for the directory and set `export CODEUNITS_DIR=/path/to/codeunits`.

## Quick Start

```bash
$PYTHON $SKILL/scripts/analyze.py list
$PYTHON $SKILL/scripts/analyze.py analyze 1.cs
$PYTHON $SKILL/scripts/analyze.py scan -o bottlenecks.json
$PYTHON $SKILL/scripts/analyze.py optimize 80.cs
$PYTHON $SKILL/scripts/analyze.py setloadfields --top 10 -o slf_report.json
```

## References

- [`references/anti-patterns.md`](references/anti-patterns.md) — Read when interpreting findings or recommending fixes (all 9 Classic NAV patterns incl. `Page Navigation Trigger Abuse` + AL-Perf checks).
- [`references/cli-reference.md`](references/cli-reference.md) — Read for usage flows, JSON/console schemas, troubleshooting, limitations, standalone vs full service, and PDF/DOCX export guidance.
