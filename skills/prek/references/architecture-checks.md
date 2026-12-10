# Architecture rules as a hook

A rule like "the gateway only forwards, it holds no business logic" or "this module never calls that backend" erodes
unless something fails when it is broken. Reviews catch it once; a script catches it every time. This file is about
language-agnostic repo checks; nothing here needs the project's own toolchain, only `python3`.

Use it when a boundary was violated and fixed more than once, or when a decision ("the gateway stays pass-through") would
otherwise live only in a document. Don't use it for style (that is a formatter or linter rule) or for a single
one-off cleanup.

## Shape of the script

One stdlib-only file, `scripts/check_architecture.py`, that prints every problem and exits non-zero (skeleton: imports
`argparse`/`re`, a `Tree` reader and the `check_*` functions are yours to write):

```python
GATEWAY = "services/gateway"

# Every top-level module of the gateway and why it is pass-through. A new module is a deliberate edit here.
GATEWAY_MODULES = {
    "main": "route table and forwarding to the upstreams",
    "health": "health endpoint",
}

# Backends the gateway never talks to: they belong behind the API.
GATEWAY_FORBIDDEN = re.compile(r"\b(DATABASE|SEARCH)_URL\b|psycopg|openai\.azure\.com")

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--head", help="check this git revision instead of the working tree")
    tree = Tree(parser.parse_args().head)
    problems = check_gateway(tree) + check_surface(tree)
    print("\n".join(problems))
    return int(bool(problems))
```

Rules that keep it useful and honest:

- **Constants on top, each entry with a reason.** `GATEWAY_MODULES = {"voice": "websocket byte tunnel, no policy"}`. The
  reason is what a reviewer reads when the list changes.
- **The failure message says how to fix it, and that the fix is not the list.** "New gateway module `x`: business logic
  belongs in the API. If this really is pass-through, add it to `GATEWAY_MODULES` with a reason." Put the same sentence in
  the module docstring: "A failure is fixed by moving the code, not by editing a list. A list changes only when the
  architecture decision does."
- **Ceilings that only shrink.** For an area that already violates the rule, record the current set
  (`LEGACY_LISTED = {...}`) and fail when it *grows*; a reviewer sees every shrink and no growth is possible.
- **Tests are exempt.** Recognise them in one function (folder and file-name convention, plus inline test blocks if the
  language has them), so the rule applies to shipped code only.
- **`--head <rev>`** reads files through `git show <rev>:path`, so CI can check the merge result or the base revision
  without checking it out (the revision must be in the object database: `fetchDepth: 0` or a fetch), and a fix can be proven against both sides.
- **Few checks, each one a decision.** Dependency allowlists per package, "module X holds no client for Y", "this
  listing equals that listing in three places (code, JSON contract, test table)". If a check needs a paragraph to explain,
  it is a lint rule for another tool.
- **Test the checker** with a tiny fixture tree per rule (violating, clean, list entry with reason), so a refactor of
  the script does not silently stop checking.

## Wire it in twice

The same script runs locally and in CI: a violation is found at commit time, and CI still catches it when the hook
was skipped (`--no-verify`, a fresh clone without hooks):

```toml
# prek.toml
[[repos]]
repo = "local"
hooks = [
    # Scoped by `files` so unrelated commits do not run it; no filenames passed: the script reads the tree itself.
    { id = "architecture-boundaries", name = "Architecture boundaries", language = "system",
      entry = "python3 scripts/check_architecture.py", pass_filenames = false,
      files = '^(services/gateway/|contracts/surface\.json|scripts/check_architecture\.py)', stages = ["pre-commit"] },
]
```

CI runs it unconditionally, as a cheap early step (no build, no dependencies), for example in the Plan stage of the
pipeline (`skills/branching-strategy/references/pipeline.md`, "Plan stage"):

```yaml
- bash: python3 scripts/check_architecture.py
  displayName: "Check architecture boundaries"
```

The `files` pattern must list every path the check reads, including the script itself and any contract file it
compares; a path the check reads but the pattern omits is a violation that only CI finds.

## Document it where agents read

One line in `AGENTS.md`/`CLAUDE.md`: which boundaries the script enforces, that a failure is fixed by moving code, and
where the decision is written down (a constitution/architecture doc section). Agents otherwise "fix" the list.
