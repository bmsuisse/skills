# Autoresearch — Reporting, Cleanup & Branch Lifecycle (Phase 4)

## 4.1 Results Report

1. Print `$RESULTS_FILE` as a formatted table.
2. Summarize: total experiments / kept / discarded / crashed, baseline → final metric and % delta, top 3 most impactful changes.
3. Show kept commits: `git log --oneline <start-commit>..HEAD`.

## 4.1b Run-Level Review

Rate the entire optimization run (1–10):

| Axis | Question |
| ---- | -------- |
| **Soundness** | Are metric gains real and reproducible, or measurement artifacts? |
| **Quality** | Is the final code cleaner than baseline? Would a senior engineer approve? |
| **Significance** | Does the gain justify added complexity? |
| **Completeness** | Were the most promising directions explored? |

Give a 2–3 sentence summary and flag: fragile wins, unexplored scored ideas, overfitting signs, and inspector-rejected attempts worth revisiting with a cleaner design.

## 4.2 Cleanup

Ask the user once before deleting:
> Run complete. Clean up `$RESULTS_FILE` and `$LOG_FILE` from the working directory? (They stay in git history if needed later.)

If confirmed:
```bash
rm -f "${RESULTS_FILE}" "${LOG_FILE}"
grep -v "^${RESULTS_FILE}$\|^${LOG_FILE}$" .git/info/exclude > /tmp/_exclude_tmp \
  && mv /tmp/_exclude_tmp .git/info/exclude
```

## 4.3 Proposed Next Steps

**Code quality**
- [ ] Run `/deslop` on changed files
- [ ] Run `uv run ty check` across the full project
- [ ] Re-run the full test suite on the branch tip

**Commit hygiene**
- [ ] Squash experiment commits logically (`git rebase -i <start-commit>`) with messages explaining *what changed and why*
- [ ] Update affected docstrings or comments

**Integration**
- [ ] Open a PR from `autoresearch/<run-id>` into the base branch with the summary table
- [ ] List ideas skipped as too risky (algorithmic rewrites, dependency upgrades, schema changes, parallelism)

## 4.4 Branch Lifecycle

- **No net improvement:** offer to delete cleanly (`git checkout <base-branch> && git branch -D autoresearch/${RUN_ID}`).
- **Net improvement:** keep the branch for PR review.
