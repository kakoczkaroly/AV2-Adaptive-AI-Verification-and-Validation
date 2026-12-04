# Protected PR evidence: advisory pilot

A green check is not sufficient if a PR can supply its own evidence or approve its own criterion-to-test mapping. This optional verifier accepts the existing AV² PR evidence format only after checking independently signed CI and QA records against the operator's current candidate. It never writes a PR status, blocks a merge, approves a release or deploys.

```sh
node --test tests/protected-evidence.test.mjs
node framework/protected-evidence-cli.mjs policy.json proposal.json protected-trust.json protected-expected.json
```

The test generates temporary, separate Ed25519 keys and exercises the real verifier and CLI. It includes stale but correctly signed records, tampered evidence, an unreviewed model choice, and a valid current result. The CI job tests this boundary with local keys; it is **not** an Azure signing service, an organizational trust store or a new Azure pilot run.

## Four inputs

| File | Authority and contents |
| --- | --- |
| `policy.json` | QA-controlled [evidence policy](PR-EVIDENCE.md): requirement revision, scope, approved assertion and full execution bundle digest. Its digest is in both envelopes. |
| `proposal.json` | `{version:1, plan, receipt, approval}`. The unsigned AI plan is a proposal only. The CI and QA envelopes are verified separately. |
| `protected-trust.json` | Operator-controlled `{ci:{keyId,publicKey},qa:{keyId,publicKey,reviewer}}`. The public keys are SPKI PEM and must use distinct Ed25519 key pairs. Pin the authorized identities outside the PR. |
| `protected-expected.json` | Independent `{candidate,context}` snapshot fetched from the trusted control plane. Candidate: `pr, head, tested, artifact`. Context: `provider, project, repository, pipeline, runId, attempt, iteration, author, target`. Use stable provider IDs encoded as strings, numeric attempt and iteration, exact head/tested/target commits and the SHA-256 of tested bytes. Never fill gaps from the proposal. |

An envelope contains `{keyId,payload,signature}`. `payload` is unpadded base64url of the exact UTF-8 JSON bytes. `signature` is unpadded base64url of the 64-byte Ed25519 signature. Sign the result of `signatureInput(role, payloadBytes)` exported by the module, using role `ci` or `qa`.

- CI payload: `{version:1, candidate, context, conclusion, policySha256, changes, run}`. The `changes` and `run` fields use the PR evidence schema; `run.id` must be the current native run ID. The conclusion is `succeeded` or `failed`. Failed native runs stay HOLD even if selected tests are green. Incomplete runs or scope do not count.
- QA payload: `{version:1, decision:"APPROVED", reviewer, reference, policySha256, receiptSha256}`. `receiptSha256` hashes the decoded CI payload bytes, not its envelope. The approved policy identifies the actual requirement-to-assertion mapping. The approval reference must point to a real reviewer decision. An ordinary PR merge vote is not this approval.

The verifier binds signatures to bytes, not to truth. A signer still needs to authenticate inputs, check provenance, and enforce author/reviewer separation. A normal runner executing PR code must never possess the signing key. Keep the signer, verifier, trusted input paths and CI credentials separate from candidate execution and from model-generated files. A forged or stale expected-candidate file defeats the check if the caller configures it as trusted. Re-resolve current PR identity and authoritative requirement revisions before publishing. Revoking or rotating an authorized key is the operator's responsibility.

### Read-only Azure metadata adapter

Run the collector in the protected job with a project-scoped read-only job identity. Pass a protected configuration containing an `organization` name, `project` and `repository` UUIDs, numeric `pr`, `build`, and `pipeline` IDs, and the exact evidence `job` identifier from the native timeline. Map the [Azure job token](https://learn.microsoft.com/en-us/azure/devops/pipelines/build/variables?view=azure-devops) to `SYSTEM_ACCESSTOKEN` in that step only; never give it to the PR or model.

```sh
node framework/azure-native-evidence-cli.mjs protected-config.json protected-artifact.json > native.json
```

The collector reads PR, [iterations](https://learn.microsoft.com/en-us/rest/api/azure/devops/git/pull-request-iterations/list?view=azure-devops-rest-7.1), source/target refs, build and [timeline](https://learn.microsoft.com/en-us/rest/api/azure/devops/build/timeline/get?view=azure-devops-rest-7.0) twice. It uses only GET on `dev.azure.com` and refuses redirects. The output is `BOUND` with an `expected` object for the verifier, or `HOLD` without one. A `BOUND` result is metadata binding, not a QA verdict. The adapter only supports an active, non-draft same-repository Azure Repos PR validation build.

`protected-artifact.json` must be obtained independently by the job responsible for retrieving and hashing the exact artifact for that build and job attempt. It holds `{build, jobId, attempt, sha256}`. The adapter checks these identifiers, not the artifact bytes or the authority of the file itself. Keep that input outside candidate control. The CLI intentionally does not download artifacts, obtain test results, create or store signing keys, or perform review. Native metadata and read failures are covered with REST-shaped fixtures. The manual smoke run below is separate from signed CI and QA acceptance in an ordinary PR.

## Observed Azure smoke run

A standalone, manually triggered pipeline ran the read-only adapter in a private Azure DevOps project against a previously exercised PR validation run. The observer job succeeded and published one JSON report. The report returned `HOLD / NATIVE_JOB_ATTEMPT_UNPROVEN` and `deploymentAuthorized: false`. The collector stopped at the native timeline check, before checking artifact provenance. This does not identify which timeline field failed, show that the artifact was missing, or establish that a specific test attempt produced it.

This is a way to flag evidence gaps alongside existing CI without changing branch policies: a green observer job means the report was generated, not that the candidate passed QA. This smoke run did not rerun tests or AI, create signed CI or QA records, approve a merge, or deploy. The live log is private; the public fixtures exercise the collector's decisions.

## Azure next ordinary PR protocol

1. A separate QA-controlled job with read-only access checks the [current PR](https://learn.microsoft.com/en-us/rest/api/azure/devops/git/pull-requests/get-pull-request?view=azure-devops-rest-7.1) and the [exact build](https://learn.microsoft.com/en-us/rest/api/azure/devops/build/builds/get?view=azure-devops-rest-7.2). Confirm linked Boards item revisions, source/target, PR iteration, build definition, tested commit, actual attempt and artifact identity. Do not equate the PR head with an Azure validation merge commit. First identify exactly one completed `Job` record by its stable native timeline `identifier`, not its display name. Check its job ID, positive attempt and conclusive result before inspecting the artifact. If an authoritative field cannot be retrieved or paths are truncated, report HOLD. Independently collect test outcomes and digest the exact test bundle and application artifact.
2. Run the existing AI planner against pinned input, without reviewer answers. Report each changed condition, chosen tests, skipped tests and a reason; retain any proposed new assertion separately. The source of a requirement, what a selected test truly asserts, and whether that test ran and passed are separate facts.
3. Give the independent reviewer the pinned requirement, diff and tests without the model verdict. For any proposed new test, qualify it against a known faulty behavior and the fix; compare the specific assertion that failed rather than the process exit alone. Record genuine review of the mapping. Until review is attached to the signed native receipt, retain HOLD. Do not issue both signatures under the PR author's authority.
4. On a distinct later ordinary PR, replay the unchanged reviewed assertion against the new candidate. Report continued protection separately from actual recurrence detection. If no qualifying PR exists, do not manufacture a release round or count an old run as new.

The private Azure feature trial had eight passing tests but only four of five conditions correctly matched by the AI. This verifier would not prove semantic correctness on its own. The full combined trial needs a new ordinary PR and independent sign-off, and remains unverified. Keep native branch policies unchanged.

## Follow-up hosted Azure observation

A later, manually initiated private observer verified the independently measured package bytes, publishing job and job attempt. A separate advisory step joined one reviewed Boards rule to its matching native test result and reported **EVIDENCE_COMPLETE for that one rule**. It did not establish full PR coverage, signed production trust, or automatic release enforcement. The result complements, rather than replaces, the earlier HOLD sample above. [Sanitized method and limits](INTEGRATION-VALIDATION.md).
