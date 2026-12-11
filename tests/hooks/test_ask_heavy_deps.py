"""Tests for the ask-heavy-deps PreToolUse hook (no network: registry access is stubbed)."""

import importlib.util
import json
import subprocess
import sys
import time
from pathlib import Path

import pytest

HOOKS = Path(__file__).resolve().parents[2] / "hooks"
sys.path.insert(0, str(HOOKS))
spec = importlib.util.spec_from_file_location("ask_heavy_deps", HOOKS / "ask-heavy-deps.py")
assert spec and spec.loader
hook = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hook)

MB = hook.MB


@pytest.fixture
def pypi(monkeypatch: pytest.MonkeyPatch):
    """Stub a PyPI tree: set `.tree = [(name, mb), ...]` (None: resolution fails); records the specs resolved."""

    class Stub:
        tree: list[tuple[str, int]] | None = [("tiny", 1)]
        resolved: list[str] = []

    stub = Stub()
    stub.resolved = []

    def resolve(spec: str, timeout: float):
        stub.resolved.append(spec)
        return None if stub.tree is None else [(n, "1.0") for n, _ in stub.tree]

    monkeypatch.setattr(hook, "pypi_resolve", resolve)
    monkeypatch.setattr(hook, "pypi_artifact_size", lambda name, version: dict(stub.tree or [])[name] * MB)
    return stub


def check(command: str, cwd: str = "/nonexistent") -> list[str]:
    return hook.check(hook.installs(command), cwd)


def test_small_python_tree_is_quiet(pypi) -> None:
    pypi.tree = [(f"p{i}", 2) for i in range(10)]
    assert check("uv add fastapi") == []


def test_many_packages_asks(pypi) -> None:
    pypi.tree = [(f"p{i}", 1) for i in range(hook.MAX_PACKAGES + 1)]
    (reason,) = check("uv add chatty")
    assert reason.startswith("chatty: about 31 packages")


def test_big_download_asks_and_names_the_largest(pypi) -> None:
    pypi.tree = [("fat", 400), ("small", 1)]
    (reason,) = check("pip install fat")
    assert "400 MB" in reason and "largest: fat 400 MB" in reason


def test_unresolvable_package_is_silent(pypi) -> None:
    pypi.tree = None
    assert check("uv add nonsense") == []


def test_pinned_version_is_resolved_as_typed(pypi) -> None:
    check("uv add 'fat==2.0'")
    assert pypi.resolved == ["fat==2.0"]


@pytest.mark.parametrize("command", ["uv add torch", "uv pip install nvidia-cudnn-cu12", "bun add electron"])
def test_static_giants_ask_without_network(command: str, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hook, "fetch_json", lambda url: pytest.fail("no network for the static list"))
    monkeypatch.setattr(hook, "pypi_resolve", lambda spec, timeout: pytest.fail("no resolve for the static list"))
    assert len(check(command)) == 1


def test_internal_packages_never_leave_the_machine(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hook, "fetch_json", lambda url: pytest.fail("internal names must not be looked up"))
    monkeypatch.setattr(hook, "pypi_resolve", lambda spec, timeout: pytest.fail("internal names must not be looked up"))
    assert check("uv add bmsdna-devtools pgdevkit") == []
    assert check("bun add @bmsuisse/ui") == []


def test_already_declared_dependency_is_not_asked_again(tmp_path: Path, pypi) -> None:
    pypi.tree = [("fat", 400)]
    (tmp_path / "pyproject.toml").write_text('[project]\ndependencies = ["fat>=1"]\n')
    sub = tmp_path / "svc"
    sub.mkdir()
    assert check("uv add fat", cwd=str(sub)) == []
    assert len(check("uv add fat", cwd="/nonexistent")) == 1


def test_npm_scope_with_a_configured_registry_is_not_looked_up(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hook, "fetch_json", lambda url: pytest.fail("private scope must not be looked up"))
    (tmp_path / ".npmrc").write_text("@acme:registry=https://npm.example.com/\n")
    assert check("bun add @acme/secret", cwd=str(tmp_path)) == []
    (tmp_path / "bunfig.toml").write_text('[install.scopes]\n"@corp" = { url = "https://x" }\n')
    assert check("bun add @corp/secret", cwd=str(tmp_path)) == []


def test_pypi_resolution_ignores_configured_indexes(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("UV_INDEX_PRIVATE_PASSWORD", "x")
    monkeypatch.setenv("UV_DEFAULT_INDEX", "https://private.example.com/simple")
    monkeypatch.setenv("PIP_EXTRA_INDEX_URL", "https://private.example.com/simple")
    monkeypatch.setenv("UV_CACHE_DIR", "/tmp/cache")
    env = hook.public_index_env()
    assert env["UV_CACHE_DIR"] == "/tmp/cache"
    assert not [k for k in env if "INDEX" in k]


def test_pypi_sizes_after_the_deadline_count_as_zero(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hook, "pypi_resolve", lambda spec, timeout: [("a", "1")])
    monkeypatch.setattr(hook, "pypi_artifact_size", lambda n, v: pytest.fail("deadline passed"))
    assert hook.pypi_tree(hook.installs("uv add a")[0], deadline=time.monotonic() - 1) == [("a", 0)]


def fake_registry(monkeypatch: pytest.MonkeyPatch, tree: dict[str, dict]) -> list[str]:
    calls: list[str] = []

    def fetch(url: str):
        name = url.removeprefix("https://registry.npmjs.org/").rsplit("/", 1)[0].replace("%2F", "/")
        calls.append(name)
        return tree.get(name)

    monkeypatch.setattr(hook, "fetch_json", fetch)
    return calls


def pkg(deps: list[str], mb: int = 1) -> dict:
    return {"dist": {"unpackedSize": mb * MB}, "dependencies": {d: "^1" for d in deps}}


def test_npm_tree_counts_transitive_dependencies(monkeypatch: pytest.MonkeyPatch) -> None:
    children = [f"c{i}" for i in range(hook.MAX_PACKAGES)]
    tree = {"app": pkg(children), **{c: pkg([]) for c in children}}
    fake_registry(monkeypatch, tree)
    (reason,) = check("bun add app")
    assert "31" in reason and "(estimate)" in reason


def test_npm_walk_stops_once_over_the_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    layers = {f"l{i}": pkg([f"l{i + 1}a", f"l{i + 1}b"]) for i in range(1, 40)}
    tree = {"app": pkg(["l1"]), "l1": pkg(["l2a", "l2b"])}
    for i in range(2, 40):
        for suffix in "ab":
            tree[f"l{i}{suffix}"] = pkg([f"l{i + 1}a", f"l{i + 1}b"])
    calls = fake_registry(monkeypatch, tree | layers)
    assert check("bun add app")
    assert len(calls) < 120


def test_small_npm_tree_is_quiet(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_registry(monkeypatch, {"app": pkg(["a", "b"]), "a": pkg([]), "b": pkg([])})
    assert check("bun add app") == []


def test_unknown_npm_package_is_silent(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_registry(monkeypatch, {})
    assert check("bun add nothing-here") == []


def test_expired_deadline_gives_up_quietly(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_registry(monkeypatch, {"app": pkg([])})
    assert hook.npm_tree(hook.installs("bun add app")[0], deadline=time.monotonic() - 1) == []


def test_manifest_edits_name_only_new_packages(tmp_path: Path, pypi) -> None:
    pypi.tree = [("fat", 400)]
    manifest = tmp_path / "pyproject.toml"
    manifest.write_text('[project]\nname = "app"\nrequires-python = ">=3.11"\ndependencies = [\n  "old>=1",\n]\n')
    new = 'dependencies = [\n  "old>=1",\n  "fat>=2",\n  "bare",\n]'
    added = hook.added_in_edit({"file_path": str(manifest), "new_string": new})
    assert [i.name for i in added] == ["fat", "bare"]
    assert hook.added_in_edit({"file_path": str(tmp_path / "README.md"), "new_string": new}) == []


def test_package_json_edit_skips_version_and_engines(tmp_path: Path) -> None:
    text = (
        '{"version": "1.0.0", "engines": {"node": ">=18"}, '
        '"dependencies": {"left-pad": "^1.3.0", "@scope/x": "latest"}}'
    )
    added = hook.added_in_edit({"file_path": str(tmp_path / "package.json"), "content": text})
    assert [i.name for i in added] == ["left-pad", "@scope/x"]


def run_script(tool_name: str, tool_input: dict, cwd: str = "/nonexistent") -> dict | None:
    payload = json.dumps({"tool_name": tool_name, "cwd": cwd, "tool_input": tool_input})
    result = subprocess.run(
        [sys.executable, str(HOOKS / "ask-heavy-deps.py")], input=payload, capture_output=True, text=True, timeout=30
    )
    return json.loads(result.stdout) if result.stdout.strip() else None


def test_script_answers_ask_for_a_static_giant() -> None:
    out = run_script("Bash", {"command": "uv add torch"})["hookSpecificOutput"]
    assert out["hookEventName"] == "PreToolUse" and out["permissionDecision"] == "ask"
    assert "torch" in out["permissionDecisionReason"]


def test_script_is_silent_for_other_commands_and_garbage() -> None:
    assert run_script("Bash", {"command": "uv sync && git status"}) is None
    result = subprocess.run(
        [sys.executable, str(HOOKS / "ask-heavy-deps.py")], input="nope", capture_output=True, text=True, timeout=10
    )
    assert result.returncode == 0 and not result.stdout.strip()
