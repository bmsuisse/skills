#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""
PreToolUse hook: makes the user confirm big installs.

A fat dependency (torch, a browser downloader) or one that drags in dozens of packages is a decision for the
user, not the agent. When a command or manifest edit adds such a package, the hook answers `ask`, so Claude Code
shows the user a prompt with the numbers before anything is installed.

"Heavy" means one of:
  - the package is on the STATIC_HEAVY list (known giants, no network needed), or
  - the resolved tree has more than MAX_PACKAGES packages, or
  - the tree's artifacts add up to more than MAX_MB, measured from the PyPI / npm registry metadata.

Python trees are resolved with `uv pip compile` (metadata only), npm trees are walked through the registry with
every range read as "latest", so the npm numbers are an estimate. Packages already declared in the nearest
pyproject.toml / package.json and our internal packages are skipped. Only public registries are asked: Python trees
resolve on pypi.org ignoring any configured index, and npm scopes mapped to a registry in .npmrc / bunfig.toml are
skipped, so private packages are not looked up. Anything that goes wrong (offline, timeout, unknown package) is
silent: the hook never blocks on its own failure. Same watched commands and manifests as
hint-banned-deps.py.
"""

import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path, PurePosixPath
from urllib.parse import quote

from install_cmd import Install, installs, normalise

MAX_PACKAGES = 30
MAX_MB = 150
DEADLINE_S = (
    18  # whole hook budget; the plugin gives the hook 30 s, one slow request can still overrun it by HTTP_TIMEOUT_S
)
HTTP_TIMEOUT_S = 8
MB = 1024 * 1024

STATIC_HEAVY: dict[str, str] = {
    # python
    "torch": "PyTorch (~1 GB with CUDA)",
    "torchvision": "PyTorch vision (pulls torch)",
    "torchaudio": "PyTorch audio (pulls torch)",
    "tensorflow": "TensorFlow (~600 MB)",
    "tensorflow-cpu": "TensorFlow (~250 MB)",
    "jax": "JAX (pulls jaxlib)",
    "jaxlib": "JAX binaries",
    "pyspark": "Spark (~300 MB)",
    "opencv-python": "OpenCV (~60 MB)",
    "opencv-contrib-python": "OpenCV (~70 MB)",
    "onnxruntime-gpu": "ONNX Runtime GPU (~300 MB)",
    # npm
    "electron": "Electron downloads a full Chromium (~200 MB)",
    "cypress": "Cypress downloads a ~500 MB binary",
    "puppeteer": "Puppeteer downloads Chromium (~170 MB)",
    "@tensorflow/tfjs-node": "TensorFlow native binaries",
    "onnxruntime-node": "ONNX Runtime native binaries",
}
STATIC_HEAVY_PREFIXES = ("nvidia-",)  # CUDA wheels, hundreds of MB each

INTERNAL_PREFIXES = ("bmsdna-", "@bmsuisse/")
INTERNAL_NAMES = {"pgdevkit", "arrowbricks", "onetrade-mock", "tree-sitter-cal", "playwright-bun-unofficial"}
MANIFESTS = {"package.json", "pyproject.toml"}
NOT_PACKAGES = {"version", "node", "npm", "bun", "yarn", "pnpm"}

NPM_DEP = re.compile(r'"(@?[\w./-]+)"\s*:\s*"(?:[\^~<>=]*\d[^"]*|latest|\*)"')
PY_DEP_SPEC = re.compile(r"""["']([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*(?:==|>=|<=|~=|!=|<|>)[^"']*["']""")
PY_DEP_BARE = re.compile(r"""^\s*["']([A-Za-z][\w.-]*)(?:\[[^\]]*\])?["'],?\s*$""", re.MULTILINE)
REQ_LINE = re.compile(r"^([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*(?:[<>=~!;].*)?$", re.MULTILINE)


def fetch_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": "bms-skills-hooks", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT_S) as resp:
            return json.load(resp)
    except (urllib.error.URLError, OSError, ValueError):
        return None


def is_internal(name: str) -> bool:
    return name in INTERNAL_NAMES or name.startswith(INTERNAL_PREFIXES)


def static_reason(install: Install) -> str | None:
    if reason := STATIC_HEAVY.get(install.name):
        return reason
    if install.name.startswith(STATIC_HEAVY_PREFIXES):
        return "NVIDIA CUDA wheel (hundreds of MB)"
    return None


# --- PyPI -------------------------------------------------------------------------------------------------------


def public_index_env() -> dict[str, str]:
    """Our environment minus every uv/pip index setting: names are only ever looked up on public PyPI."""
    return {k: v for k, v in os.environ.items() if not re.match(r"(UV|PIP)_.*(INDEX|FIND_LINKS)", k)}


def pypi_resolve(spec: str, timeout: float) -> list[tuple[str, str]] | None:
    """Pinned (name, version) pairs `uv pip compile` resolves on public PyPI, or None if it can't.

    Config files and index env vars are ignored, so a package that lives on a private index simply fails to resolve
    (silent) instead of its name being sent to pypi.org.
    """
    with tempfile.TemporaryDirectory() as tmp:
        try:
            result = subprocess.run(
                [
                    *("uv", "pip", "compile", "-", "-q", "--no-header", "--no-annotate", "--no-build", "--no-config"),
                    *("--default-index", "https://pypi.org/simple"),
                ],
                input=spec + "\n",
                capture_output=True,
                text=True,
                timeout=max(timeout, 1),
                cwd=tmp,
                env=public_index_env(),
            )
        except (OSError, subprocess.SubprocessError):
            return None
    if result.returncode != 0:
        return None
    return [
        (m.group(1), m.group(2)) for line in result.stdout.splitlines() if (m := re.match(r"^([\w.-]+)==(\S+)$", line))
    ]


def pypi_artifact_size(name: str, version: str) -> int:
    data = fetch_json(f"https://pypi.org/pypi/{quote(name)}/{quote(version)}/json")
    files = (data or {}).get("urls") or []
    wheels = [f.get("size") or 0 for f in files if f.get("packagetype") == "bdist_wheel"]
    return max(wheels or [f.get("size") or 0 for f in files] or [0])


def pypi_tree(install: Install, deadline: float) -> list[tuple[str, int]] | None:
    """[(package, bytes)] of the install's resolved tree; sizes not fetched before the deadline count as 0."""
    resolved = pypi_resolve(install.spec if install.version else install.name, deadline - time.monotonic())
    if not resolved:
        return None

    def size(nv: tuple[str, str]) -> int:
        return pypi_artifact_size(*nv) if time.monotonic() < deadline else 0

    with ThreadPoolExecutor(max_workers=16) as pool:
        sizes = list(pool.map(size, resolved))
    return [(name, size) for (name, _), size in zip(resolved, sizes)]


# --- npm --------------------------------------------------------------------------------------------------------


def npm_meta(name: str, version: str | None) -> dict | None:
    return fetch_json(f"https://registry.npmjs.org/{quote(name, safe='@')}/{version or 'latest'}")


def npm_tree(install: Install, deadline: float) -> list[tuple[str, int]] | None:
    """[(package, bytes)] from walking `dependencies` level by level, every range read as latest.

    Stops once the tree is over MAX_PACKAGES (already heavy) or the deadline has passed (partial result).
    """
    seen: dict[str, int] = {}
    level: list[tuple[str, str | None]] = [(install.name, install.version)]
    with ThreadPoolExecutor(max_workers=16) as pool:
        while level and len(seen) <= MAX_PACKAGES and time.monotonic() < deadline:
            metas = list(pool.map(lambda nv: npm_meta(*nv), level))
            nxt: list[tuple[str, str | None]] = []
            for (name, _), meta in zip(level, metas):
                if meta is None:
                    if name == install.name:
                        return None
                    continue
                seen[name] = (meta.get("dist") or {}).get("unpackedSize") or 0
                nxt += [(dep, None) for dep in (meta.get("dependencies") or {}) if dep not in seen]
            level = list(dict.fromkeys(nxt))
    return list(seen.items())


# --- decision ---------------------------------------------------------------------------------------------------


def heavy_reason(install: Install, deadline: float) -> str | None:
    if reason := static_reason(install):
        return f"{install.name}: {reason}"
    if is_internal(install.name):
        return None
    packages = pypi_tree(install, deadline) if install.ecosystem == "pypi" else npm_tree(install, deadline)
    if not packages:
        return None
    total = sum(size for _, size in packages)
    if len(packages) <= MAX_PACKAGES and total <= MAX_MB * MB:
        return None
    biggest = sorted(packages, key=lambda p: -p[1])[:3]
    largest = ", ".join(f"{n} {s / MB:.0f} MB" for n, s in biggest if s >= MB)
    count = f"{len(packages)}+" if install.ecosystem == "npm" and len(packages) > MAX_PACKAGES else str(len(packages))
    est = " (estimate)" if install.ecosystem == "npm" else ""
    return f"{install.name}: about {count} packages, {total / MB:.0f} MB{est}" + (
        f"; largest: {largest}" if largest else ""
    )


def private_scopes(cwd: str) -> set[str]:
    """npm scopes mapped to a registry in .npmrc / bunfig.toml (cwd and up to 3 levels above): not public."""
    scopes: set[str] = set()
    folder = Path(cwd or ".").resolve()
    for d in [folder, *folder.parents][:4]:
        for fname in (".npmrc", "bunfig.toml"):
            try:
                text = (d / fname).read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            scopes |= {m.lower() for m in re.findall(r"""(@[\w.-]+)["']?\s*[:=]""", text)}
    return scopes


def declared(name: str, cwd: str) -> bool:
    """Is `name` already named in a pyproject.toml / package.json at cwd or up to 3 levels above?"""
    pattern = re.compile(rf"(?<![\w@/.-]){re.escape(name)}(?![\w.-])", re.IGNORECASE)
    folder = Path(cwd or ".").resolve()
    for d in [folder, *folder.parents][:4]:
        for manifest in MANIFESTS:
            try:
                if pattern.search((d / manifest).read_text(encoding="utf-8", errors="replace")):
                    return True
            except OSError:
                continue
    return False


def added_in_edit(tool_input: dict) -> list[Install]:
    """Packages an Edit/Write puts into a manifest that its file did not name before."""
    path = str(tool_input.get("file_path", ""))
    fname = PurePosixPath(path.replace("\\", "/")).name
    if fname == "package.json":
        ecosystem, patterns = "npm", [NPM_DEP]
    elif fname == "pyproject.toml":
        ecosystem, patterns = "pypi", [PY_DEP_SPEC, PY_DEP_BARE]
    elif re.fullmatch(r"requirements.*\.txt", fname):
        ecosystem, patterns = "pypi", [REQ_LINE]
    else:
        return []
    texts = [str(tool_input.get("content", "")), str(tool_input.get("new_string", ""))]
    texts += [str(e.get("new_string", "")) for e in tool_input.get("edits") or [] if isinstance(e, dict)]
    try:
        existing = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        existing = ""
    out: dict[str, Install] = {}
    for text in texts:
        for pattern in patterns:
            for m in pattern.finditer(text):
                name = normalise(m.group(1))
                if (
                    name in NOT_PACKAGES
                    or name in out
                    or re.search(rf"(?<![\w@/.-]){re.escape(m.group(1))}(?![\w.-])", existing)
                ):
                    continue
                out[name] = Install(ecosystem, name, None, name)
    return list(out.values())


def check(candidates: list[Install], cwd: str) -> list[str]:
    deadline = time.monotonic() + DEADLINE_S
    private = private_scopes(cwd)
    todo = [
        i for i in dict.fromkeys(candidates) if not declared(i.name, cwd) and i.name.split("/", 1)[0] not in private
    ]
    return [r for i in todo if (r := heavy_reason(i, deadline))]


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        return

    tool_input = data.get("tool_input") or {}
    if data.get("tool_name") == "Bash":
        candidates = installs(str(tool_input.get("command", "")))
    else:
        candidates = added_in_edit(tool_input)
    if not candidates:
        return

    reasons = check(candidates, str(data.get("cwd") or ""))
    if not reasons:
        return

    reason = (
        "Heavy dependency, please confirm: " + "; ".join(reasons) + ". "
        "Approve only if this is really needed; a smaller alternative or an existing dependency is usually enough."
    )
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "ask",
                    "permissionDecisionReason": reason,
                }
            }
        )
    )


if __name__ == "__main__":
    main()
