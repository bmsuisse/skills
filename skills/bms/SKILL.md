---
name: bms
description: >
  Use when invoking /bms, /bms sql, /bms python, /bms data, or activating
  bmsuisse platform coding guidelines.
---

# BMsuisse Master Skill

Detect sub-command and load the skill files listed for that mode. Apply all loaded skills in full.

| Invocation    | Skills to load                                                                    |
|---------------|-----------------------------------------------------------------------------------|
| `/bms`        | coding-guidelines-sql · coding-guidelines-python · coding-guidelines-typescript · fabricks-glossary |
| `/bms sql`    | coding-guidelines-sql · sql-optimization · fabricks-glossary                     |
| `/bms python` | coding-guidelines-python                                                          |
| `/bms data`   | data-modeling-dimensional · fabricks-glossary                                     |

## Activation

1. Run the helper script to load all skill content for the active mode:
   ```bash
   uv run <skill-dir>/scripts/load_skills.py [base|sql|python|data]
   ```
   This outputs the combined content of all relevant SKILL.md files.
2. Apply all rules from the loaded output in full.
3. Respond with one confirmation line:
   - `/bms` → "BMS active. Core guidelines loaded (SQL · Python · TypeScript)."
   - `/bms sql` → "BMS SQL active."
   - `/bms python` → "BMS Python active."
   - `/bms data` → "BMS Data active."
4. Proceed immediately. No preamble.

For deep optimization invoke the specialized skills:
- SQL performance → `/databricks-sql-autotuner`
- Python performance → `/python-autotuner`
