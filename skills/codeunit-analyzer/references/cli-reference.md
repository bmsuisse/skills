# Classic NAV C-AL Analyzer — CLI Reference & Output Formats

All commands below assume `$PYTHON`, `$SKILL`, and `$CODEUNITS_DIR` are set using the Pre-Flight Setup in `SKILL.md`.

## Usage Patterns

### 1. List Files
Triggers: "List all codeunits", "Show me available files", "What codeunits, tables, or pages can I analyze?"
```bash
$PYTHON $SKILL/scripts/analyze.py list
```
Output: table showing `File name | Object name | ID`.

### 2. Analyze Specific Codeunit or Table
Triggers: "Analyze codeunit 80", "Explain what codeunit 1.cs does", "Analyze table 18", "Analyze <filename>"
```bash
$PYTHON $SKILL/scripts/analyze.py analyze <filename>
```
Steps:
1. If no filename provided, run `list` first.
2. Execute `analyze`.
3. Display bottlenecks sorted by severity.
4. Show dependencies and side effects (`INSERT`/`MODIFY`/`DELETE`/`COMMIT`).
5. If critical issues are found, suggest running `optimize`.

### 3. Scan All Codeunits
Triggers: "Scan for bottlenecks", "Find all performance issues", "Which codeunits are slow?", "Performance audit"
```bash
$PYTHON $SKILL/scripts/analyze.py scan
$PYTHON $SKILL/scripts/analyze.py scan -o bottlenecks_$(date +%Y%m%d).json
```
Output: total issue count by severity, top 10 worst codeunits by score, first 5 critical issues detailed, optional JSON export.

### 4. Optimize Codeunit
Triggers: "Optimize codeunit 80", "How can I improve performance?", "Fix bottlenecks in <file>", "Make it faster"
```bash
$PYTHON $SKILL/scripts/analyze.py optimize <filename>
```
Output: Phase 1 (Critical), Phase 2 (High), Phase 3 (Medium), recommendations summary, estimated performance gains.

### 5. SETLOADFIELDS Audit *(Business Central only)*
Triggers: "Find all missing SETLOADFIELDS", "Which tables are we doing SELECT * on?", "SETLOADFIELDS performance audit"
```bash
$PYTHON $SKILL/scripts/analyze.py setloadfields
$PYTHON $SKILL/scripts/analyze.py setloadfields <filename>
$PYTHON $SKILL/scripts/analyze.py setloadfields --top 10 -o slf_report.json
```
Flags: `--top N` (show only top N urgent tables), `--json` (raw JSON output), `-o <file>` (save JSON file).

Scores combine column-width multiplier × row-count multiplier × loop penalty + FlowField bonus. Table metadata JSON files can optionally include `field_count` (int) and `has_flow_fields` (bool).

## Interactive Flow

- `/codeunit-analyzer list` → run `$PYTHON $SKILL/scripts/analyze.py list`.
- `/codeunit-analyzer analyze` (no file) → run `list`, ask which file, then run `analyze <selected_file>`.
- `/codeunit-analyzer analyze 1.cs` → run directly and display results.
- Generic "Find performance issues" → infer `scan`.

## Output Formatting

### Console Output
```text
================================================================================
[1] [CRITICAL] - N Plus One Query
================================================================================
Procedure: PostSalesOrder
Score: 150 points

Issue:
  Database query inside loop - causes N+1 query problem

Recommendation:
  Load all records at once using FINDSET, then process in memory
```

### Severity Levels
- `[CRITICAL]` — Immediate action required (150 points)
- `[HIGH]` — Fix this sprint (100–120 points)
- `[MEDIUM]` — Plan for next sprint (60 points)
- `[LOW]` — Backlog item

### JSON Export Format
```json
[
  {
    "pattern": "n_plus_one_query",
    "severity": "critical",
    "score": 150,
    "procedure": "PostSalesOrder",
    "explanation": "Database query inside loop - causes N+1 query problem",
    "recommendation": "Load all records at once using FINDSET",
    "example": "// Use FINDSET outside loop\nIF Table.FINDSET THEN...",
    "codeunit": {
      "file": "80.cs",
      "object_name": "Sales-Post",
      "object_id": "80"
    }
  }
]
```

## Troubleshooting & Limitations

- **Requirements:** Python 3.10+ (stdlib only; zero external packages, offline capable, Windows compatible).
- **No codeunits found:** Confirm `$CODEUNITS_DIR` points to your `.cs` / `.c-al` folder (`ls data/codeunits/*.cs | wc -l`).
- **File not found:** Run `$PYTHON $SKILL/scripts/analyze.py list` to verify available filenames.
- **Permission denied (Linux/Mac):** `chmod +x "$SKILL/scripts/analyze.py"` and invoke via `$PYTHON $SKILL/scripts/analyze.py list`.
- **Performance:** `list` < 1s for 2000+ files; `analyze` / `optimize` < 2s per file; `scan` ~1–2s per file (no caching).
- **Limitations:** Regex-based parser — may miss complex nested logic, dynamic table references, indirect procedure calls, or edge-case patterns.

## Standalone vs Full Service

| Feature | Standalone Script | Full Service |
| --- | --- | --- |
| Dependencies | None | Pydantic, Cashews, etc. |
| Setup | Zero | Virtual env + pip install |
| Speed | Fast | Faster (cached) |
| Accuracy | Good (regex) | Excellent (full parser) |
| Offline | Yes | Yes |
| Table metadata | No | Yes |
| AI explanations | No | Yes (with Azure) |
| Best for | Quick scans, CI/CD, zero-dep envs | Production workflows |

## Examples

```bash
$PYTHON $SKILL/scripts/analyze.py list
$PYTHON $SKILL/scripts/analyze.py analyze 80.cs
$PYTHON $SKILL/scripts/analyze.py scan -o scan_results.json
```

## Tips

1. Start with `scan` for an overview before drilling into individual codeunits.
2. Save dated scan reports (`-o bottlenecks_$(date +%Y%m%d).json`) to track progress.
3. Focus on `[CRITICAL]` issues first for the largest impact.
4. Test thoroughly after any suggested optimization (remember the Read-Only Rule — modify copies, never originals).

## Exporting Reports as PDF or DOCX

When the user asks to export results as a PDF or Word document, capture JSON output (`--json` or `-o report.json`) and delegate to:
- Word (`.docx`): `docx` (`https://skills.sh/anthropics/skills/docx`)
- PDF (`.pdf`): `pdf` (`https://skills.sh/anthropics/skills/pdf`)
