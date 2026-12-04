# AV² Live QA · preview 0.3

**A runnable, AI-assisted QA loop for a Git checkout, not a prompt-only demo.** The AI analyses requirements, CI configuration and changed files; the runtime owns test execution, evidence and HOLD. Start at Round 1. Round number is independent of commit and CI run IDs. No installation of a production gate or deployment action is included.

## Start in your AI coding tool

1. Download and unzip the package. Use Python **3.11+** and **Git**. On Windows, run the commands in a terminal with `py -3` in place of `python3`.
2. Open the extracted `av2-live` folder alongside an authorised local Git checkout in a coding agent that can read files and run terminal commands. Ask: **“Read SKILL.md. Start AV² independent QA on this checkout. Discover first; ask me only for missing requirements or access. Do not change the pipeline or deploy.”** If your agent supports installed skills, load the entire folder (not just SKILL.md). No agent-specific extension is required.
3. The host uses discovery and a structured request/response. For unattended local analysis, run the worker with an **explicitly approved, installed local model** (Ollama or llama.cpp) instead. Without a model or connected host, discovery still lists files and missing information; it cannot do AI review. A host may send evidence to its provider under its own permissions; do not choose a cloud host for material you cannot share.

## Configure once

Use two folders outside the checkout: a state folder (one per checkout) and a separate, human-managed policy file. This safe policy starts with no authorised excerpts or commands:

```json
{"version":"av2.live/v1","trustedCheckout":false,"share":[],"tests":[]}
```

Set `share` to specific requirements, pipeline and source globs only after review, and optionally add answers such as which environment or data is permitted. Filename exclusions are a backup, not secret scanning. The runtime never logs raw test output; the receipt keeps outcome, exit status and stdout/stderr digest. Do not put credentials in configuration, inputs or test arguments.

Use `artifact` for the **actual built file** relative to checkout, and add approved `tests` with `id`, `argv` (absolute executable plus exact arguments), `phases` and optional timeout in seconds. Commands are run without a shell only if an operator explicitly sets `trustedCheckout:true`. This is a permission flag, **not a sandbox**: tests execute repository code and can access resources available to that account. Use a disposable, isolated runner without secrets, repo-write tokens, signing keys or deploy rights; no execution for unknown forks. The AI cannot add commands or change this policy. The generated JSON checks are data, not executable model-written scripts. Unsupported symlinks/submodules or oversized snapshots fail closed.

## Quick start with a real local checkout

```sh
python3 example/setup.py ../av2-pilot
python3 av2.py --repo ../av2-pilot/checkout --state ../av2-pilot/state --policy ../av2-pilot/policy.json discover
python3 av2.py --repo ../av2-pilot/checkout --state ../av2-pilot/state view
```

Open **http://127.0.0.1:4173**. In another terminal use the discovered request with the AI host below, or run the local model watcher. The example creates a new Git repository and produces an actual JSON checkout artifact from code. Its business scenario is deliberately synthetic; it never calls a payment system or publishes anything.

### Model bridge

Use the same `--repo … --state … --policy …` arguments for each command (before the subcommand). `discover` writes `request.json`. It maps common pipeline and test locations, lists report candidates (never auto-trusts those reports) and retrieves approved excerpts by change/path relevance, with file hashes, prior receipts and active regressions. `accessQuestions` are gaps to resolve; do not invent details. Retrieval is lexical and scoped, not a repository-wide semantic index. The host should explain where build, test and deployment are defined, and ask for targeted read access if outside this checkout. Remote CI and ticket access are not granted automatically.

The AI reads the request and writes this JSON shape to a file outside the checkout. Use the exact `requestId` you received. The sample values are illustrative, not a response for every run.

```json
{
  "version":"av2.live/v1",
  "requestId":"COPY_THE_REQUEST_ID",
  "summary":"The existing test checks the total but not the displayed shipping.",
  "sources":["docs/checkout.md"],
  "questions":[],
  "proposals":[{"id":"checkout-shipping","path":["order","shippingHuf"],"equals":1990,"reason":"The acceptance contract requires a separate shipping value.","source":"docs/checkout.md"}]
}
```

Run `submit /path/to/response.json --host "my AI coding tool"`. The label identifies the submitting host by declaration, not authentication. The runtime rejects expired/context-changed plans and unknown citations. It uses approval-scoped commands for the phase, not commands emitted by the model. To invoke an installed local Ollama model directly, use `ai --ollama YOUR_LOCAL_MODEL`. See [Ollama's local JSON output contract](https://docs.ollama.com/capabilities/structured-outputs). For a [local llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) bound to `127.0.0.1:8080`, use `ai --llama MODEL_ALIAS` or `watch --llama MODEL_ALIAS`. Use your own verified binaries/model; none are bundled. The recorded real-model proof used [Qwen2.5-3B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF) via llama.cpp and is included in [PROOF.md](PROOF.md). Connect only to the intended local service, not a cloud proxy. This preview provides no provider accounts, keys or hosted inference.


### Changed acceptance coverage (opt-in)

Add a non-empty `coverage` list to the **trusted policy outside the checkout**. The PR adapter or a QA reviewer supplies the full changed-criterion inventory. Do not have the same model quietly decide which criteria it must account for. Example (replace the digest placeholders with the actual SHA-256 values):

```json
{
  "coverage": [{
    "id": "total-huf", "revision": "checkout:1",
    "source": "docs/checkout.md", "sourceSha256": "<64 lowercase hex characters>",
    "clause": "The generated JSON has an order.totalHuf integer.",
    "reviewedChecks": {"existing-checkout": {"test_order.py": "<64 lowercase hex characters>"}}
  }]
}
```

The acceptance clause must be visible in an authorised excerpt with the same digest. The independent reviewer records the exact criterion-to-check relationship and pins the behavior-defining test inputs (include helper and fixture files where they affect the assertion, not the application code under test). An empty `reviewedChecks` object records an uncovered criterion. An approved command, by itself, is not a reviewed match for every criterion.

In addition to the normal plan, AI hosts submit `coverage` rows in this form:

```json
{"coverage":[{"id":"total-huf","revision":"checkout:1","check":"existing-checkout",
 "source":"docs/checkout.md","clause":"The generated JSON has an order.totalHuf integer.",
 "reason":"The check reads the built artifact and asserts the exact expected total.","gapTest":null}]}
```

If no check is appropriate, submit `"check":null` with `"gapTest":{"steps":["Build the candidate","Read order.totalHuf"],"expected":"The field is the integer 8970"}`. This is a draft manual test, not an approved command. The existing assertion-proposal flow is still available. Local model providers request coverage separately and make at most one retry when the answer omits a criterion or cites an unsupported mapping. Hosted AI bridges author the same response shape using `discover` and `submit` in the same phase.

The receipt and local viewer show the selected check, its observed result, separately executed reviewed controls, source revision and the reason for any gap. A passing control does **not** fill a missing AI selection. A citation mismatch, changed reviewed test input, missing model decision or failed selected check prevents coverage. A bare `check` without a plan cannot pass with coverage enabled; use `--phase ci discover` then `--phase ci submit`, or `--phase ci ai` with a configured model. This neither asserts full product coverage nor authorises deploys. It checks all criteria declared in the trusted scope; generating that scope from a live tracker is a separate integration.

Reproduce the positive and negative paths locally with `python3 -m unittest discover -s tests -v` from `av2-live`. The coverage cases run real fixture tests against a built local artifact and use injected plans for consistent verification. They do not measure a model's test-selection accuracy.

### Agentic context retrieval (opt-in)

Add `"agenticContext": true` alongside the independently reviewed `coverage`
policy. Use the existing local `ai --ollama MODEL` or `ai --llama MODEL` entry
point in the phase you want to review; the local model watcher uses the same
retrieval. The bare `check` and the current external `discover/submit` bridge
do not run this loop and cannot pass this policy.

1. AV² supplies its normal excerpts and a bounded catalog of enabled checkout
   paths. The selected model can ask for more exact file ranges after seeing
   a result, stop with sufficient context for review, or report missing context.
2. The runtime verifies each requested path and the file SHA-256 against the
   snapshot. Of at most three planning calls, the first two can each request up to
   two ranges; the last is reserved for a decision on the retrieved material.
   Each range has at most 40 lines and 2,400 characters. Keep `share` narrow.
   There is no model-driven network access, shell access, policy edit, or
   escalation. Repository text is evidence, not instructions.
3. The normal model review and independent acceptance evaluator still decide
   whether a pinned, reviewed test actually establishes the changed condition
   on this candidate. An AI-ready signal is not a PASS. Missing, invalid or
   exhausted context produces HOLD. The receipt includes status and exact
   path, start line and SHA-256 for each additional read without embedding its
   contents in the trace. The verifier re-reads those ranges on the candidate
   and checks their identity; it cannot authenticate a receipt on its own.

The checked-out repository is the only retrieval source in this version. Use
a read-only connector that supplies reviewed material to the checkout if an
authority lives elsewhere. No Jira, Azure Boards or web connector is enabled
here. Two local HTTP protocol doubles exercise the adapter, the real build and
test, and refusal paths. A run with a live model still needs separate validation;
these tests do not establish that a real model consistently retrieves or
interprets the right source.


The model sees reviewed check IDs next to their allowed, pinned file paths. Planner
responses use a bounded schema and the runtime still checks every read. Failed
retrieval records a fixed reason code and round, not raw model output. These
changes do not authorize any additional sources, tests or release actions.

### Work in parallel with development

- **Proposal:** use `--phase proposal discover`, then `--phase proposal submit …` to review business expectations before implementation; the configured proposal checks should not need a built artifact.
- **Development:** `watch --ollama YOUR_LOCAL_MODEL` reacts to changes in the scoped local working tree, built file, policy or active suite while running. Leave it running independently of your coding session. Without `--ollama`, `watch` writes new requests and depends on a host that actually polls and submits. A closed chat is not a background worker. See [Background operation](#background-operation) for startup, restart and health. The operator/build process still produces the artifact; AV² does not run arbitrary build commands.
- **QA evolution:** candidate assertions are executed in shadow against the built file. A failed candidate pauses for review, separately from failures in approved regressions; passing candidates do not silently enter the active suite. Review the requirement and the expected failure/pass on equivalent known-bad and known-good builds, then use `promote ROUND CHECK_ID --reason "…"`. Existing checks cannot be replaced by model proposals. Export the approved suite with `export-suite /path/to/suite.json` to version it independently for CI. Re-run after promotion; prior evidence does not automatically cover the new suite.
- **CI:** run `--phase ci --expected-commit SHA --output /outside/checkout/receipt.json check` after building. Exit **2** means HOLD (never treat a missing receipt, skipped test, tool error or nonzero exit as pass). `--suite PATH` loads the reviewed baseline on an isolated runner. Optionally provide `--development-receipt PATH` to require a trusted, matching PASS from a model-backed development round before CI tests start. The receipt must be supplied by the independent owner, not read blindly from a PR.
- **HOLD:** a failed test, missing preliminary input or invalid evidence cannot become green on the same run. The active worker waits; inspect the receipt and then explicitly `resume --reason "…"` to allow new runs. Resuming does not turn the original receipt green. Fresh CI jobs need a protected, external manual approval/retry process; a local pause file does not travel automatically to another runner.
- **Monitor:** `--phase monitor check` runs approved checks against a locally available artifact. With an authorised evidence feed, use `--phase monitor ai --ollama YOUR_LOCAL_MODEL` or submit a host review to make observed issues candidates for the next round. There is no production telemetry connector included.

### CI/CD portability and evidence

The runtime is invoked the same way from any pipeline that can run Python on Git and supply the correct artifact and independent policy. [GitHub Actions](ci/github-actions.yml) and [Azure Pipelines](ci/azure-pipelines.yml) are inert templates; provision the isolated worker, trusted inputs and the build step first. For secure rollout see [GitHub's secure-use guidance](https://docs.github.com/en/actions/reference/security/secure-use) and [Azure pipeline conditions](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/conditions). Do not use privileged execution on unreviewed branches. Downloading the ZIP does not enable a workflow. The AV² pilot branch additionally runs an isolated [hosted proof](ci/hosted_proof.py) after a push; the proof deliberately uses a synthetic app and a reviewed suite without AI, credentials or deploy.

The receipt records actual Git SHA, working-tree digest, SHA-256 of the file supplied to tests, test results, phase, review, policy and suite SHA. GitHub/Azure run IDs and source SHA, when present, are metadata; for PR integration keep the source head and actual checked-out merge SHA separate. Use `--phase ci verify PATH_TO_RECEIPT` on the exact candidate in a trusted job: it refuses stale commits, artifact bytes or policy/suite. **This checks identity, not authenticity.** Transport receipts via an authenticated, independent CI channel. A generic command may ignore the file path AV² supplies; put at least one mandatory artifact-level assertion in the suite and ensure other test runners actually consume the specified bytes. No provenance attestation, signed receipt, remote CI adapter, production monitor or semantic vector search is bundled. Dashboard/API is local/read-only (`GET /runs.json`); never proxy it to a network or publish private receipts. Review contents before attaching receipts to a public CI run.

### Background operation

Use a continuously powered machine that you administer. Start the model separately, then use the same repo, policy and state arguments from the quick start:

```sh
python3 av2.py --repo /absolute/checkout --state /absolute/state --policy /absolute/policy.json watch --ollama YOUR_LOCAL_MODEL
python3 av2.py --repo /absolute/checkout --state /absolute/state status
```

Keep the state directory private, persistent and separate from the checkout. One watcher owns it at a time. A completed unchanged snapshot is not rerun merely because the worker restarts. Failed models are retried with backoff; no PASS is created while inference is unavailable. A prior HOLD survives restart and requires a separate human `resume`. The dashboard and `GET /status.json` distinguish waiting for a host, waiting for a human, degraded inference, and a stale offline heartbeat. A checkout is polled, so several edits between samples can collapse into one snapshot; it is not a durable queue of every local edit.

- **Windows:** review `ops/windows-worker.ps1`. Run it with explicit `-Repo`, `-State`, `-Policy` and `-Model` paths/values after testing in a terminal. Use `-Backend Llama` for a separately running llama.cpp backend. It registers only a current-user at-logon task. It does not keep a machine awake or run before login. Remove it with `-Remove` (and the same `-TaskName` if specified). See [Task Scheduler settings](https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/new-scheduledtasksettingsset).
- **Linux:** review `ops/av2-worker.service`, replace the paths/model (and change to `--llama` if using llama.cpp), install it in the dedicated user's systemd configuration and enable it with `systemctl --user enable --now av2-worker.service`. Login-independent startup must be deliberately configured by the machine owner. No OS service is installed by opening the ZIP.
- **Hosted pipeline:** only the dispatched/pushed CI job runs in the hosted runner. The local watcher and hosted runner are not a shared service; for a controlled pilot pass a reviewed suite and development receipt through a trusted channel. Central shared state, autonomous hosted inference, issue/telemetry subscriptions and production release enforcement are not included.

## Verification

```sh
python3 -m unittest discover -s tests -v
```

See [local proof](PROOF.md) for the live AI-host review and separately executed Git/build/test steps, the exact rejection, and what has not been verified.

### Optional PR evidence summary

The [PR evidence CLI](../docs/PR-EVIDENCE.md) is a separate, read-only view alongside AV² Live. Use a protected collector to normalize a live receipt and add the trusted PR change set, policy and actual test identities required by the packet. It does not directly consume arbitrary live receipts or replace the acceptance evaluator.
