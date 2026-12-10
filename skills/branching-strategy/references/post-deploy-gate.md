# Post-deploy gate on the test environment

Pre-deploy tests run against mocks and fake identities, so a green build plus a successful test deploy still
ships breakage that only the real environment shows: a missing role assignment, a route the gateway does not
forward, an env var set on prod but never on test, a feature flag the built image cannot honour. A smoke test
that only reads `/health` and expects a 401 proves none of that.

The gate is one stage that calls the **deployed test environment** the way real callers do, and that the prod
deploy depends on. It does not replace unit or E2E tests; it checks what only a deployed environment can.

## Where it sits

```
Deploy to test ──▶ Post-deploy gate ──▶ Deploy to production (dependsOn the gate)
```

- After every deploy to `test`: the nightly (`dev` deployed to the `test` environment) and any `test` branch push.
- On a push to `main` no test deploy happens in that run, so the gate runs against the **live test environment**
  that produced the promotion. It then still fails the run before prod.
- One job, one step. A pipeline parameter that removes the stage exists for emergencies only (name it so:
  `skipE2eGate`, "emergency only"), and the prod stage drops its dependency with it.
- Everything the pipeline runs also runs locally (`uv run scripts/<check>.py` after `az login`), otherwise
  nobody can debug a red gate.

```yaml
- stage: PostDeployGate
  # test/nightly runs: after the test deploy. main pushes skip DeployTest, the gate then checks the live test environment.
  condition: and(not(failed()), not(canceled()), ne(variables['Build.Reason'], 'PullRequest'))
  dependsOn: [DeployTest]
  jobs:
    - job: gate
      steps:
        - checkout: self
        - task: AzureCLI@2
          displayName: "Gate (all checks run, any failure fails the stage)"
          inputs:
            azureSubscription: "<service connection>"
            scriptType: bash
            scriptLocation: inlineScript
            inlineScript: |
              set -uo pipefail        # no -e: run every check, report all failures
              rc=0
              uv run scripts/e2e_gate.py || rc=1
              uv run scripts/replay_traffic.py || rc=1
              python3 scripts/check_config_parity.py || rc=1
              exit $rc
          env:
            E2E_USER: $(E2eUser)
            E2E_PASSWORD: $(E2ePassword)     # secret variable, see "Identities"

- stage: DeployProd
  condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))   # production-bound runs only
  dependsOn: [PostDeployGate]
```

`not(failed())` instead of `succeeded()` on the gate is deliberate (as for the deploy stage in `pipeline.md`): on a `main`
push `DeployTest` is skipped, and a skipped dependency would skip the gate and with it the prod deploy. A `succeeded()`
condition on `DeployProd` still requires the gate itself to have passed.

Collecting every failure (no `set -e`, `|| rc=1`) is deliberate: one run lists everything that is wrong
instead of one failure per ~10-minute cycle.

## The checks

| Check | What it proves | Fails on |
|---|---|---|
| **Real identities** | Every route a *real* caller uses works for that caller. A corpus of read-only calls, one per route and per kind of caller, with a real token. | non-2xx; a missing role is reported as such, with the identity's object id |
| **Route replay from prod logs** | Every route prod actually served on a 2xx in the last N days is mounted on test. No hand-written list to forget a route. | a 404 with an **empty** body (route not mounted; an app's own "not found" has a body), 405, 5xx, or 401 with a valid token |
| **Config parity** | Prod and test apps carry the same env var **names**, and flags that need a build-time feature are not on without it. | an unexplained name on one side only; a truthy flag whose build feature is off |
| **Anonymous paths** | Each path has an expected status: `/health` and OAuth/OIDC metadata 200, protected endpoints 401, browser pages a redirect to sign-in. | any mismatch, including a 200/204 on a protected endpoint (auth bypass) and a 403/404 where a 401 or redirect is expected |

Rules that keep the checks useful:

- **A 403 is a policy answer, not a break.** Accept it only where the corpus says so (an app identity is no admin).
- **Replay reads, never writes.** Replay GET/HEAD, plus a POST only from an explicit allowlist of read-only POSTs with a
  minimal body. Replace ids, tokens and file names in the logged paths by stand-ins (normalise the path), and skip
  one-shot callbacks, internal hops and hashed build assets with a named skip list.
- **Config parity compares names, never values or secrets.** Every intended difference sits in the script with a reason
  next to it (`ONLY_IN_PROD = {"SCHEDULES_ENABLED": "test must not run the schedules"}`). A difference without a reason
  is drift. Flag-to-feature pairs are one line each, added when a flag that needs a build-time feature is introduced.
- **A new route is one entry in the corpus**, so adding the check costs less than skipping it. Put that sentence in
  the repo's docs.
- Print a per-check summary, not just an exit code: the pipeline log is where people look.

Sketch of the replay query (Azure App Service logs in Log Analytics; adapt it to the platform's request log):

```kusto
AppServiceHTTPLogs
| where TimeGenerated > ago(30d) and _ResourceId contains '<prod app>'     // name the production app or slot explicitly
| summarize n=count(), ok=countif(ScStatus between (200 .. 299)) by CsMethod, CsUriStem
| where ok > 0
| project CsMethod, CsUriStem, ok
```

## Identities and grants

Nothing grants these automatically; write them down next to the gate (`docs/E2E_GATE.md`) with the commands.

- **Service-to-service callers** (another app calling this API with an app token): use the pipeline's service
  principal, or better a **dedicated** `<app>-e2e` principal with its own federated service connection, assigned
  exactly the roles the real callers hold. App roles are defined on the target app, not per environment, so the same
  assignment may reach prod data too (check the identity's actual permissions on the data behind the API before
  granting it): do not widen the deploy identity for it.
- **Delegated callers** (anything that runs on the user's token, e.g. on-behalf-of calls to a data platform): an app token
  does not exercise that path. It needs a **dedicated cloud-only test user** with the capabilities real users have, no
  MFA prompt, credentials in the variable group as secrets. The gate signs in non-interactively (password grant on a
  public client); interactive consent cannot run in a pipeline, so pre-consent once.
- Missing credentials: **warn and skip** that phase by default, and fail it when a pipeline parameter says so
  (e.g. `--require-<phase>`), so the gate can be rolled out before the user exists.
- The log-reading identity needs read access on the log workspace (Log Analytics Reader), not just on the subscription's
  resources.

## Rolling it out

1. Start with the cheapest check that would have caught your last incident, usually route replay or config parity.
   Both need no new identity.
2. Add the real-identity corpus with the service principal, then the delegated user.
3. Only then make the prod stage depend on it. Keep the emergency parameter.
4. After an incident that got through, add the check that would have caught it: the gate is the place that grows.
