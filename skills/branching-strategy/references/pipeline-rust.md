# Pipeline for Rust workspaces (Azure Pipelines)

Rust only. For the branch model, plan stage and deploy stage read `pipeline.md` first; this file replaces its
`uv`/pytest test stages with a Rust build and adds what makes a Rust pipeline fast. Compile time dominates: a
cold workspace build is tens of minutes, so almost everything below is about not paying for it twice.

## Contents
- Job layout
- The validation job template
- Cache keys
- Release binaries and images
- Checks before relying on it

## Job layout

Run the concerns as **parallel jobs of one `Test` stage**, one per concern, all from the same job template:

| Job | Runs | Why separate |
|---|---|---|
| `rust` | `cargo nextest run --locked --workspace` (plus the project's gate script) | slowest, needs services (e.g. a cache server) |
| `rust_lint` | `cargo fmt --check`, `cargo clippy --locked --workspace --all-targets -- -D warnings`, layout checks | fails fast; no linker needed (`installMold: false`) |
| `rust_openapi` | generate the OpenAPI/contract file and fail when it differs from the committed one | needs a build, not the tests |

The stage then takes as long as its slowest job, not the sum, and a red lint job does not hide a green test run.
Frontend or Python sub-projects that live in the same repo (`bun run test`, `uv run --frozen pytest`) get their own
small jobs next to these.

- `cargo ... --locked` everywhere: a CI build must not update `Cargo.lock`.
- Pin the compiler in `rust-toolchain.toml` (`channel = "1.100.0"`, `components = ["rustfmt", "clippy"]`,
  `profile = "minimal"`), and read it in the pipeline instead of repeating the version:
  `sed -n 's/^channel *= *"\(.*\)"/\1/p' rust-toolchain.toml`.
- Set `CARGO_INCREMENTAL=0` (incremental artifacts are useless on a fresh agent and poison the cache),
  `CARGO_PROFILE_DEV_DEBUG=0` and `CARGO_PROFILE_TEST_DEBUG=0` (much smaller artifacts and faster linking), and
  `--timings` on the cargo build/test calls (Cargo has no env switch for it; a gate script can map a variable such as
  `CARGO_BUILD_TIMINGS=1` to the flag, and nextest needs it passed through), then publish `target/cargo-timings` as an
  artifact (`condition: succeededOrFailed()`), so a slow build can be analysed afterwards without reproducing it.

## The validation job template

`templates/rust-validation-job.yml`; the stage calls it once per job with a `cacheScope`.

```yaml
parameters:
  - name: jobName
    type: string
  - name: cacheScope              # one sccache partition per job, so jobs never evict each other
    type: string
    values: [lint, test, openapi]
  - name: command
    type: string
  - name: sccacheCacheSize
    type: string
    default: 4G
  - name: installNextest
    type: boolean
    default: false
  - name: installMold
    type: boolean
    default: true
  - name: timeoutInMinutes
    type: number
    default: 60

jobs:
  - job: ${{ parameters.jobName }}
    timeoutInMinutes: ${{ parameters.timeoutInMinutes }}
    variables:
      CARGO_HOME: $(Pipeline.Workspace)/cargo
      SCCACHE_DIR: $(Pipeline.Workspace)/sccache
      SCCACHE_CACHE_SIZE: ${{ parameters.sccacheCacheSize }}
      RustcWrapper: ""
      SccacheReady: "false"
      RustLinker: "ld"
      NextestReady: "false"
    steps:
      - checkout: self
      - template: reclaim-rust-build-disk.yml
      - template: install-sccache.yml            # sets RustcWrapper / SccacheReady
      - ${{ if eq(parameters.installNextest, true) }}:
          - template: install-nextest.yml        # sets NextestReady
      - ${{ if eq(parameters.installMold, true) }}:
          - template: install-mold.yml           # sets RustLinker=mold only after a probe link works
      - task: Cache@2
        displayName: "Restore Cargo dependencies"
        inputs:
          key: 'cargo-registry-v1 | "$(Agent.OS)" | Cargo.lock'
          restoreKeys: |
            cargo-registry-v1 | "$(Agent.OS)"
          path: $(CARGO_HOME)/registry/cache
      - task: Cache@2
        displayName: "Restore Rust compiler cache (${{ parameters.cacheScope }})"
        condition: and(succeeded(), eq(variables.SccacheReady, 'true'))
        inputs:
          key: '"sccache-v1-${{ parameters.cacheScope }}" | "$(Agent.OS)" | "$(RustLinker)" | rust-toolchain.toml | .cargo/config.toml | Cargo.lock | "$(Build.SourceVersion)"'
          restoreKeys: |
            "sccache-v1-${{ parameters.cacheScope }}" | "$(Agent.OS)" | "$(RustLinker)" | rust-toolchain.toml | .cargo/config.toml | Cargo.lock
            "sccache-v1-${{ parameters.cacheScope }}" | "$(Agent.OS)" | "$(RustLinker)" | rust-toolchain.toml | .cargo/config.toml
          path: $(SCCACHE_DIR)
          cacheHitVar: SccacheRestore
      - bash: |
          set -euo pipefail
          if [ "$COMPILER_CACHE_READY" = true ]; then
            "$COMPILER_CACHE_WRAPPER" --start-server </dev/null
            export RUSTC_WRAPPER="$COMPILER_CACHE_WRAPPER"
            trap '"$RUSTC_WRAPPER" --show-stats || true; "$RUSTC_WRAPPER" --stop-server >/dev/null || true' EXIT
          fi
          if [ "$RUST_LINKER" = mold ]; then
            export CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUSTFLAGS="-C link-arg=-fuse-ld=mold"
          fi
          ${{ parameters.command }}
        displayName: ${{ parameters.jobName }}
        env:
          COMPILER_CACHE_READY: $(SccacheReady)
          COMPILER_CACHE_WRAPPER: $(RustcWrapper)
          RUST_LINKER: $(RustLinker)
          CARGO_INCREMENTAL: "0"
          CARGO_PROFILE_DEV_DEBUG: "0"
          CARGO_PROFILE_TEST_DEBUG: "0"
          CARGO_BUILD_TIMINGS: "1"              # read by the project's gate script, which adds `--timings`
          SCCACHE_IDLE_TIMEOUT: "0"
```

Principles behind it:

- **Every accelerator is optional and falls back with a warning.** sccache, nextest and mold are installed by small
  templates that end in `##vso[task.logissue type=warning]` and leave the ready-variable `false` when the download,
  the checksum or a probe fails. A tool outage then makes the build slower, not red.
- **Pin each downloaded tool by version and sha256** (`printf '%s  %s\n' "$checksum" "$file" | sha256sum -c -`,
  with `# pragma: allowlist nextline secret` above the hash line if detect-secrets is on). Never `curl | sh` a
  compiler wrapper.
- **mold is probed**: link a one-line C program with `-fuse-ld=mold` before switching `RustLinker`, so a broken install
  falls back to the default linker instead of failing every link.
- **Start the sccache server explicitly** with `</dev/null`, stop it in a `trap` and print `--show-stats` there; with
  `SCCACHE_IDLE_TIMEOUT=0` the server does not exit between cargo invocations of one job. The stats show whether a
  slow build was a cache miss.
- **nextest** over `cargo test`: parallel, per-test timings, flaky detection. Keep the fallback to `cargo test` for when
  the download fails (set an env flag, e.g. `GATE_USE_NEXTEST=1`, only when the binary is ready).
- **Reclaim disk first** on a hosted agent when `target/` plus caches get large (`df -h /` before/after):
  `sudo rm -rf /usr/local/lib/android/sdk` and `/usr/local/.ghcup` in parallel, `wait` for both, fail if one fails. It
  costs a minute or two and prevents "no space left on device" halfway through a link.
- **Install system packages conditionally** (`command -v valkey-server || sudo apt-get install ...`); apt mirrors
  fail, so a failed `apt-get update` for an optional tool (mold) is a warning, for a required one (a test dependency)
  an error.

`install-sccache.yml`, the shape of the three installers (nextest and mold follow it; they only differ in the asset,
the hash and the probe):

```yaml
steps:
  - bash: |
      set -euo pipefail
      release=sccache-v<version>-x86_64-unknown-linux-musl
      tools=$(mktemp -d "$AGENT_TEMPDIRECTORY/sccache.XXXXXXXX")
      checksum=<sha256 of the release tarball>   # pragma: allowlist secret
      if curl -fsSL --retry 2 --max-time 30 \
          "https://github.com/mozilla/sccache/releases/download/v<version>/$release.tar.gz" -o "$tools/sccache.tar.gz" \
        && printf '%s  %s\n' "$checksum" "$tools/sccache.tar.gz" | sha256sum -c - \
        && tar -xzf "$tools/sccache.tar.gz" -C "$tools" "$release/sccache" \
        && "$tools/$release/sccache" --version; then
        echo "##vso[task.setvariable variable=RustcWrapper]$tools/$release/sccache"
        echo "##vso[task.setvariable variable=SccacheReady]true"
      else
        echo "##vso[task.logissue type=warning]sccache is unavailable. Running Rust checks without it."
      fi
    displayName: "Install verified sccache"
```

## Cache keys

Two caches per job with different lifetimes:

| Cache | Key | Restore keys |
|---|---|---|
| Cargo registry (`$CARGO_HOME/registry/cache`) | `cargo-registry-v1 \| OS \| Cargo.lock` | `... \| OS` |
| sccache (`$SCCACHE_DIR`) | `sccache-vN-<scope> \| OS \| linker \| rust-toolchain.toml \| .cargo/config.toml \| Cargo.lock \| $(Build.SourceVersion)` | drop `SourceVersion`, then drop `Cargo.lock` |

- The exact key ends in the commit, so every new commit saves a new cache (a rerun of the same commit hits the exact
  key and saves nothing: caches are immutable per key); the restore keys fall back to the newest cache
  for the same lockfile, then the same toolchain. That fallback is what keeps a changed `Cargo.lock` from starting cold.
- A bumped `vN` in the key is the reset button for a poisoned cache; say so in a comment next to it.
- One partition per job (`<scope>`), sized (`SCCACHE_CACHE_SIZE`) for what that job compiles: a shared partition lets
  the job with the biggest output evict the others (a "saturated compiler cache" shows as a low hit rate in `--show-stats`).
- Pipeline caches expire after 7 days without use; the nightly on `dev` keeps them warm.

## Release binaries and images

Compiling inside `docker build` (or `az acr build`) gives no sccache and no layer reuse across commits. Two ways to
avoid it, both of which keep the image identical in layout:

1. **Compile on the agent, in the image the Dockerfile uses**, then copy the binaries. Run
   `docker run --rm -v "$PWD:/app" -w /app rust:<toolchain from rust-toolchain.toml>-trixie cargo build --release --locked ...`
   (same libc as the runtime stage, same `/app` path if the build bakes a repo root in) with sccache's directory and the
   cargo registry mounted from the pipeline caches. Collect the outputs into `.native-bin/` and build the image with
   `--build-arg BIN_SOURCE=prebuilt`, whose stage is `COPY .native-bin/ ...`. `chown` the mounted directories back to the
   agent user in a `trap`, or the next step cannot write them.
2. **BuildKit registry cache** for the dependency layers (`cargo chef cook`):
   `docker buildx build --cache-from type=registry,ref=<acr>/<image>-buildcache:<tag> --cache-to type=registry,ref=...,mode=max,image-manifest=true,oci-mediatypes=true,ignore-error=true`
   with a `docker-container` builder. `ignore-error=true` keeps a cache export failure from failing the release.

Keep a switch parameter (`useRegistryCache`) that falls back to plain `az acr build`, and test it once in a while: a
cold run is the worst case and the one that decides whether the pipeline can recover from a wiped cache. A manual run
of the pipeline with caches off is the measurement (one real workspace: ~84 minutes for the API image alone).

`az acr build` fails on a `COPY .native-bin/` that its build reaches when the directory is missing (the classic builder
may build the `prebuilt` stage even if the final target does not need it): create `.native-bin/` (even empty) in the context first.
Digest handling, unique tags and the release manifest are in `release-artifacts.md` (added by a separate PR).

## Checks before relying on it

- **Cold and warm run side by side** in the build log: restore result (`true` exact / `inexact` / `false`), sccache hit
  rate, and wall time per job. If the warm run is not clearly faster, a cache key is wrong.
- **No `target/` in the cache** (only the registry and sccache): `target/` is multiple GB, restores slowly and goes stale.
- **`--locked`** in every cargo call; `cargo fetch --locked` once is enough to warm the registry cache.
- A job's `timeoutInMinutes` is explicit (the default 60 is easy to hit on a cold run; image builds need 75-105).
- The lint job runs the same `cargo clippy ... -D warnings` command as the pre-push hook (`prek` skill, Step 4b), not a
  copy of its own, or local and CI results drift.
