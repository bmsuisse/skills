# Release artifacts: build once, deploy by digest

What gets deployed must be exactly what was tested, and the pipeline must be able to prove it. The pattern below is
for container images in a registry (Azure Container Registry in the examples); it applies to any immutable artifact.

## Contents
- Rules
- Build: unique tag, digest in a second task
- Pin what resolves late
- Release manifest and the "tested = packaged" check
- Deploy by digest

## Rules

1. **Unique tag per attempt.** A rerun of a stage or job must not overwrite a tag that something already points at:
   `build$(Build.BuildId)-s$(System.StageAttempt)-j$(System.JobAttempt)-<role>`.
2. **Deploy a digest, never a tag.** Tags move; `registry/app@sha256:...` does not. The tag exists to find the build.
3. **Resolve the digest in its own task with a fresh login.** A long image build (a cold Rust build took over an hour)
   can outlive the token of the Azure login that started it, and a resolve step in the same task then fails after the
   build. Split it: build and push in task 1, log in again (a second `AzureCLI@2` task) and read the digest in task 2.
4. **Validate what you read.** The digest must match `^sha256:[0-9a-f]{64}$` before it goes into an output variable;
   an empty string deploys "latest" by accident in some tools.
5. **Pin every input that resolves to a moving ref at checkout or build time.** A submodule that tracks a branch, a base
   image tag, a tool downloaded without a checksum: resolve it once in an early stage, publish the commit/digest as a
   stage output, and have every later job use that exact value. Otherwise the tests ran on one input and the package
   contains another. The example below pins a submodule; a base image is pinned the same way, by digest.
6. **One manifest records the release**, and the pipeline fails if the tested and the packaged inputs differ.

## Build: unique tag, digest in a second task

```yaml
- task: AzureCLI@2
  displayName: "Build api image"
  inputs:
    azureSubscription: "<service connection>"
    scriptType: bash
    scriptLocation: inlineScript
    inlineScript: |
      set -euo pipefail
      image_tag="build$(Build.BuildId)-s$(System.StageAttempt)-j$(System.JobAttempt)-api"
      registry=myregistry                       # the ACR name
      az acr build --registry "$registry" --image "app-api:$image_tag" -f containers/api/Dockerfile .
      echo "##vso[task.setvariable variable=ApiImageTag]$image_tag"

- task: AzureCLI@2
  displayName: "Resolve api image digest with a fresh Azure login"
  name: apiCandidate                  # downstream stages read apiCandidate.image / .imageTag / .source
  inputs:
    azureSubscription: "<service connection>"
    scriptType: bash
    scriptLocation: inlineScript
    inlineScript: |
      set -euo pipefail
      registry=myregistry
      digest=$(az acr repository show --name "$registry" --image "app-api:$API_IMAGE_TAG" --query digest -o tsv)
      [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
      echo "##vso[task.setvariable variable=image;isOutput=true]$registry.azurecr.io/app-api@$digest"
      echo "##vso[task.setvariable variable=imageTag;isOutput=true]$API_IMAGE_TAG"
      echo "##vso[task.setvariable variable=source;isOutput=true]$(git rev-parse HEAD)"
  env:
    API_IMAGE_TAG: $(ApiImageTag)
```

Add `test "$(git rev-parse HEAD)" = "$BUILD_SOURCEVERSION"` as the first line of any job that builds or tests, so a
job that checked out something else fails immediately.

## Pin what resolves late

An early stage resolves the moving input once and publishes it; every test and packaging job re-checks it out by SHA:

```yaml
- stage: Resolve
  jobs:
    - job: resolve
      steps:
        - checkout: self
          submodules: true
        - bash: |
            sha=$(git -C vendor-data rev-parse HEAD)
            echo "##vso[task.setvariable variable=sha;isOutput=true]$sha"
          name: dataVersion

- stage: Test
  dependsOn: Resolve
  variables:
    DataCommit: $[ stageDependencies.Resolve.resolve.outputs['dataVersion.sha'] ]
  jobs:
    - job: unit
      steps:
        - checkout: self
          submodules: true
        - bash: |
            set -euo pipefail
            [[ "$DATA_COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "Missing or invalid resolved SHA" >&2; exit 1; }
            git -C vendor-data fetch --no-tags origin "$DATA_COMMIT"
            git -C vendor-data checkout --detach "$DATA_COMMIT"
          displayName: "Use the pinned data commit"
          env:
            DATA_COMMIT: $(DataCommit)
    # the packaging job runs the same step before it builds the image
```

The check on a pinned SHA fails loudly on an empty or malformed value (`pinned` mode with no commit must be an
error, not a fallback to the branch tip).

## Release manifest and the "tested = packaged" check

After the build stages, a small job collects the stage outputs and refuses to continue when they disagree; then it
publishes a manifest as a pipeline artifact:

```python
source = os.environ["BUILD_SOURCEVERSION"]
if any(os.environ[k] != source for k in ("TESTED_SOURCE", "API_SOURCE", "EDGE_SOURCE")):
    raise SystemExit("Validated and packaged source revisions differ")
if os.environ["TESTED_PINNED"] != os.environ["API_PINNED"]:
    raise SystemExit("Validated and packaged pinned inputs differ")
for role, image in images.items():
    if not re.fullmatch(rf"myregistry\.azurecr\.io/app-{role}@sha256:[0-9a-f]{{64}}", image):
        raise SystemExit(f"Invalid {role} image")
manifest = {"source_commit": source, "source_ref": os.environ["BUILD_SOURCEBRANCH"],
            "pinned_inputs": ..., "pipeline_run_id": run, "images": images, "build_tags": tags}
```

Why a manifest: after an incident "what exactly is running in prod" is one file (source commit, pinned inputs, image
digests, the run id), and not a search through build logs.

## Deploy by digest

The deploy stage reads the image variables from the stage outputs (or the manifest) and passes them through
unchanged; it never rebuilds and never looks a tag up. Its `dependsOn` lists the build stages and the manifest stage;
if the repo has a post-deploy check on the test environment, the prod deploy also depends on that stage.

```yaml
- stage: DeployTest
  dependsOn: [BuildApi, PublishRelease]
  variables:
    ApiImage: $[ stageDependencies.BuildApi.buildApi.outputs['apiCandidate.image'] ]
```

Limit to be aware of: a push to `main` runs the pipeline again and builds its own images, so prod gets the same
*source* that was on `test`, not the same image bytes. If you need the identical artifact, build only on `dev`/`test`
and have the `main` run re-tag (`az acr import` / `docker buildx imagetools create`) the digest recorded by the
`test` run. Where that is too much, keep the post-deploy gate: it checks the deployed environment instead of the bytes.
