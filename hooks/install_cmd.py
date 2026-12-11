"""Shared by the dependency hooks: find which packages a shell command installs.

Not a hook itself. `installs("cd x && uv add torch")` returns the registry packages that command would add or run
(`uv add`, `uv pip install`, `uv run --with`, `pip install`, `bun|npm|pnpm|yarn add|install`, `bunx|npx <pkg>`).
Local paths, URLs and git specs are skipped: they are not registry packages.
"""

import re
import shlex
from dataclasses import dataclass
from pathlib import PurePosixPath

ASSIGNMENT = re.compile(r"[A-Za-z_]\w*=")
WRAPPERS = {"nohup", "setsid", "time", "command", "exec", "env", "sudo", "timeout", "xargs", "builtin"}
KEYWORDS = {"if", "then", "else", "elif", "do", "while", "until", "!", "{", "}"}
SHELL_PUNCT = set(";&|()\n")
PKG_NAME = re.compile(r"^(@[^/@\s]+/[^@=<>~!\[\s]+|[^@=<>~!\[\s]+)")
PY_PIN = re.compile(r"==\s*([\w.+!-]+)\s*$")
NPM_PIN = re.compile(r"^@(\d+\.\d+\.\d+[\w.+-]*)$")


@dataclass(frozen=True)
class Install:
    ecosystem: str  # "pypi" or "npm"
    name: str  # normalised, see normalise()
    version: str | None  # exact pin, if the spec had one
    spec: str  # as typed


def normalise(name: str) -> str:
    """Python names compare with `-`/`_`/`.` equal; npm scoped names only lowercase."""
    return name.lower() if name.startswith("@") else re.sub(r"[-_.]+", "-", name.lower())


def split_simple_commands(command: str) -> list[list[str]]:
    """Split a command line into simple commands, respecting quotes and line continuations.

    Heredoc bodies are not stripped: parsing them without a real shell is error-prone, and for these hooks a stray
    match in a heredoc is cheaper than a missed install.
    """
    command = command.replace("\\\n", "")
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    try:
        tokens = list(lexer)
    except ValueError:
        tokens = command.split()
    out: list[list[str]] = [[]]
    for tok in tokens:
        if tok and set(tok) <= SHELL_PUNCT:
            out.append([])
        else:
            out[-1].append(tok)
    return out


def _with_values(args: list[str]) -> list[str]:
    """Values of `--with X` / `--with=X` (uv run, uvx)."""
    out: list[str] = []
    for i, tok in enumerate(args):
        if tok == "--with" and i + 1 < len(args):
            out.append(args[i + 1])
        elif tok.startswith("--with="):
            out.append(tok.removeprefix("--with="))
    return out


def _specs(tokens: list[str]) -> tuple[str, list[str]]:
    """(ecosystem, package specs) a simple command would install or run; ("", []) if it is not an install."""
    while tokens and (ASSIGNMENT.match(tokens[0]) or tokens[0] in KEYWORDS):
        tokens = tokens[1:]
    if tokens and tokens[0] in WRAPPERS:
        tokens = tokens[1:]
        while tokens and (ASSIGNMENT.match(tokens[0]) or tokens[0].startswith("-")):
            tokens = tokens[1:]
    if not tokens:
        return "", []
    prog = PurePosixPath(tokens[0]).name
    args = tokens[1:]
    if re.fullmatch(r"python[\d.]*", prog) and args[:2] == ["-m", "pip"]:
        prog, args = "pip", args[2:]
    if re.fullmatch(r"pip[\d.]*", prog):
        return "pypi", args[1:] if args[:1] == ["install"] else []
    if prog == "uv":
        if args[:1] == ["add"]:
            return "pypi", args[1:]
        if args[:2] == ["pip", "install"]:
            return "pypi", args[2:]
        return "pypi", _with_values(args) if args[:1] == ["run"] else []
    if prog == "uvx":
        return "pypi", _with_values(args)
    if prog in ("bunx", "npx", "pnpx"):
        return "npm", [a for a in args if not a.startswith("-")][:1]
    if prog in ("bun", "npm", "pnpm", "yarn"):
        if args[:1] in (["add"], ["install"], ["i"]):
            return "npm", args[1:]
        if prog == "bun" and args[:1] == ["x"]:
            return "npm", [a for a in args[1:] if not a.startswith("-")][:1]
    return "", []


def _is_registry_spec(spec: str) -> bool:
    if spec.startswith(("-", ".", "/", "~")) or "://" in spec or "@git+" in spec:
        return False
    if "/" in spec and not spec.startswith("@"):  # `user/repo`, `./dir/pkg`, `dir/pkg.whl`
        return False
    return not spec.endswith((".whl", ".tgz", ".tar.gz", ".zip"))


def parse_spec(ecosystem: str, spec: str) -> Install | None:
    if not _is_registry_spec(spec) or not (m := PKG_NAME.match(spec)):
        return None
    name = m.group(1)
    rest = spec[len(name) :]
    pin = PY_PIN.search(rest) if ecosystem == "pypi" else NPM_PIN.match(rest)
    return Install(ecosystem, normalise(name), pin.group(1) if pin else None, spec)


def installs(command: str) -> list[Install]:
    out: list[Install] = []
    for tokens in split_simple_commands(command):
        ecosystem, specs = _specs(tokens)
        out += [i for s in specs if (i := parse_spec(ecosystem, s))]
    return out
