"""Render the Copier templates in ./templates and check the generated projects.

The fast tests only render (tasks skipped) and lint. The `slow` tests also run the post-generation tasks and the
generated project's own checks, which needs uv, bun and network access.
"""

import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

import copier
import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ["python-webapp", "python-cli"]


def _git(cwd: Path, *args: str) -> None:
    subprocess.run(
        ["git", "-c", "user.name=test", "-c", "user.email=test@example.com", *args],
        cwd=cwd,
        check=True,
        capture_output=True,
    )


def _snapshot_template(dst: Path) -> Path:
    """Copy the working tree's templates into a fresh git repo, so Copier sees a clean tagged template."""
    dst.mkdir(parents=True)
    shutil.copy(REPO_ROOT / "copier.yml", dst / "copier.yml")
    shutil.copytree(REPO_ROOT / "templates", dst / "templates")
    _git(dst, "init", "-q")
    _git(dst, "add", "-A", "-f")
    _git(dst, "commit", "-q", "-m", "snapshot")
    _git(dst, "tag", "v0.0.1")
    return dst


@pytest.fixture(scope="session")
def template_repo(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return _snapshot_template(tmp_path_factory.mktemp("src") / "skills")


def render(template_repo: Path, dst: Path, template: str, *, skip_tasks: bool = True, **data: object) -> Path:
    copier.run_copy(
        str(template_repo),
        dst,
        data={"template": template, "project_description": "A test project", **data},
        defaults=True,
        overwrite=True,
        unsafe=True,
        skip_tasks=skip_tasks,
        quiet=True,
    )
    return dst


@pytest.fixture(scope="session", params=TEMPLATES)
def rendered(request: pytest.FixtureRequest, template_repo: Path, tmp_path_factory: pytest.TempPathFactory) -> Path:
    return render(template_repo, tmp_path_factory.mktemp(request.param) / "demo-project", request.param)


def test_no_leftover_template_markup(rendered: Path) -> None:
    for path in rendered.rglob("*"):
        assert "{{" not in path.name, path
        assert not path.name.endswith(".jinja"), path
        if not path.is_file() or "node_modules" in path.parts:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        assert "{%" not in text, path
        # `{{args}}` in a justfile is just syntax, nothing else may contain a `{{ variable }}`
        if path.name != "justfile":
            assert "{{ project_name" not in text, path


def test_answers_file_is_written(rendered: Path) -> None:
    answers = yaml.safe_load((rendered / ".copier-answers.yml").read_text(encoding="utf-8"))
    assert answers["project_name"] == "demo-project"
    assert answers["template"] in TEMPLATES


def test_project_name_is_used(rendered: Path) -> None:
    assert 'name = "demo-project"' in (rendered / "pyproject.toml").read_text(encoding="utf-8")


def test_generated_python_is_ruff_clean(rendered: Path) -> None:
    for args in (["check"], ["format", "--check"]):
        result = subprocess.run(
            [sys.executable, "-m", "ruff", *args], cwd=rendered, capture_output=True, text=True, check=False
        )
        assert result.returncode == 0, result.stdout + result.stderr


def test_webapp_ports_are_stable_and_distinct(template_repo: Path, tmp_path: Path) -> None:
    def ports(name: str, run: str) -> tuple[int, int]:
        out = render(template_repo, tmp_path / run / name, "python-webapp")
        answers = yaml.safe_load((out / ".copier-answers.yml").read_text(encoding="utf-8"))
        return answers["frontend_port"], answers["backend_port"]

    first = ports("order-tracker", "a")
    assert first == ports("order-tracker", "b")
    assert first != ports("invoice-hub", "c")
    frontend, backend = first
    assert frontend != backend
    assert all(10000 <= port <= 60000 for port in first)
    scripts = (tmp_path / "a" / "order-tracker" / "backend" / "scripts.py").read_text(encoding="utf-8")
    assert f'"{backend}"' in scripts


def test_cli_package_name_is_importable(template_repo: Path, tmp_path: Path) -> None:
    out = render(template_repo, tmp_path / "order-tracker", "python-cli")
    assert (out / "src" / "order_tracker" / "cli.py").is_file()
    assert 'order-tracker = "order_tracker.cli:app"' in (out / "pyproject.toml").read_text(encoding="utf-8")


@pytest.mark.parametrize("name", ["Order_Tracker", "1app", "app-", "a--b"])
def test_invalid_project_names_are_rejected(template_repo: Path, tmp_path: Path, name: str) -> None:
    with pytest.raises(ValueError, match="lowercase"):
        render(template_repo, tmp_path / "x", "python-cli", project_name=name)


@pytest.mark.parametrize("name", ["con", "nul", "com1"])
def test_windows_reserved_project_names_are_rejected(template_repo: Path, tmp_path: Path, name: str) -> None:
    with pytest.raises(ValueError, match="reserved"):
        render(template_repo, tmp_path / "x", "python-cli", project_name=name)


@pytest.mark.parametrize("template", TEMPLATES)
def test_awkward_description_is_escaped(template_repo: Path, tmp_path: Path, template: str) -> None:
    description = 'Tool for "quotes", back\\slash and """ triple quotes'
    out = render(template_repo, tmp_path / "demo-project", template, project_description=description)
    assert tomllib.loads((out / "pyproject.toml").read_text(encoding="utf-8"))["project"]["description"] == description
    if template == "python-cli":
        compile((out / "src" / "demo_project" / "cli.py").read_text(encoding="utf-8"), "cli.py", "exec")


def test_copier_update_merges_template_changes(template_repo: Path, tmp_path: Path) -> None:
    src = _snapshot_template(tmp_path / "tpl")
    project = render(src, tmp_path / "demo-project", "python-cli")
    _git(project, "init", "-q")
    _git(project, "add", "-A")
    _git(project, "commit", "-q", "-m", "generated")

    readme = src / "templates" / "python-cli" / "README.md.jinja"
    readme.write_text(readme.read_text(encoding="utf-8") + "\nAdded by a later template release.\n", encoding="utf-8")
    _git(src, "commit", "-q", "-am", "template change")
    _git(src, "tag", "v0.0.2")

    copier.run_update(project, defaults=True, overwrite=True, unsafe=True, skip_tasks=True, quiet=True)

    assert "Added by a later template release." in (project / "README.md").read_text(encoding="utf-8")
    answers = yaml.safe_load((project / ".copier-answers.yml").read_text(encoding="utf-8"))
    assert answers["_commit"] == "v0.0.2"
    assert answers["template"] == "python-cli"


def _run(cmd: list[str], cwd: Path) -> None:
    result = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, check=False)
    assert result.returncode == 0, f"{' '.join(cmd)}\n{result.stdout}\n{result.stderr}"


@pytest.mark.slow
def test_python_cli_works_end_to_end(template_repo: Path, tmp_path: Path) -> None:
    out = render(template_repo, tmp_path / "demo-cli", "python-cli", skip_tasks=False)
    _run(["uv", "run", "ruff", "check"], out)
    _run(["uv", "run", "ty", "check"], out)
    _run(["uv", "run", "pytest", "-q"], out)
    _run(["uv", "run", "demo-cli", "hello", "World"], out)


@pytest.mark.slow
def test_python_webapp_builds_end_to_end(template_repo: Path, tmp_path: Path) -> None:
    out = render(template_repo, tmp_path / "demo-app", "python-webapp", skip_tasks=False)
    _run(["uv", "run", "ruff", "check"], out)
    _run(["uv", "run", "ty", "check"], out)
    _run(["bunx", "biome", "check", "."], out / "frontend")
    _run(["uv", "run", "python", "-m", "backend.dump_openapi"], out)
    _run(["bun", "run", "generate-api"], out / "frontend")
    _run(["bun", "run", "build"], out / "frontend")
