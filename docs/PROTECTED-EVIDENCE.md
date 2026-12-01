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

## Azure next ordinary PR protocol

1. A separate QA-controlled job with read-only access checks the [current PR](https://learn.microsoft.com/en-us/rest/api/azure/devops/git/pull-requests/get-pull-request?view=azure-devops-rest-7.1) and the [exact build](https://learn.microsoft.com/en-us/rest/api/azure/devops/build/builds/get?view=azure-devops-rest-7.2). Confirm linked Boards item revisions, source/target, PR iteration, build definition, tested commit, actual attempt and artifact identity. Do not equate the PR head with an Azure validation merge commit. If an authoritative field cannot be retrieved or paths are truncated, report HOLD. Independently collect test outcomes and digest the exact test bundle and application artifact.
2. Run the existing AI planner against pinned input, without reviewer answers. Report each changed condition, chosen tests, skipped tests and a reason; retain any proposed new assertion separately. The source of a requirement, what a selected test truly asserts, and whether that test ran and passed are separate facts.
3. Give the independent reviewer the pinned requirement, diff and tests without the model verdict. For any proposed new test, qualify it against a known faulty behavior and the fix; compare the specific assertion that failed rather than the process exit alone. Record genuine review of the mapping. Until review is attached to the signed native receipt, retain HOLD. Do not issue both signatures under the PR author's authority.
4. On a distinct later ordinary PR, replay the unchanged reviewed assertion against the new candidate. Report continued protection separately from actual recurrence detection. If no qualifying PR exists, do not manufacture a release round or count an old run as new.

The private Azure feature trial had eight passing tests but only four of five conditions correctly matched by the AI. This verifier would not prove semantic correctness on its own. The full combined trial needs a new ordinary PR and independent sign-off, and remains unverified. Keep native branch policies unchanged.
