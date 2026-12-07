# Integrations: what is verified and what is not

| Platform | Public starting point | Evidence and limits |
| --- | --- | --- |
| GitHub Actions | [Advisory adapter and workflow template](../integrations/github-actions/README.md) | Two real Actions runs in an owner-controlled private repo. Current evidence verified one scoped business condition; a genuine prior green receipt with identical build bytes returned HOLD for the wrong candidate. The published adapter and template are the portable form, not a copy of the owner's pipeline. |
| Azure DevOps | [Observer template](../integrations/azure-pipelines/README.md) and [read adapter](../integrations/provider-adapters/README.md) | A manually initiated hosted observer bound the exact build, native job attempt and independently hashed package. A follow-up used a real Boards revision plus its matching Azure Test Run and result to verify **1/1 scoped condition**. It did not grade the full PR, run automatically on every PR, or approve merge/deploy. |
| Jira Cloud / Xray Cloud | [Read adapter and fixtures](../integrations/provider-adapters/README.md) | Local API-shaped tests, including wrong candidate, changed requirement and non-terminal result. No live tenant has been verified. Server/Data Center is not covered. |

## App and test code from two Git checkouts

The optional [two-repository CLI](MULTI-REPO-EVIDENCE.md) reads the application and test Git revisions as separate inputs to an advisory evaluation. The [local CryptPad example](../examples/cryptpad/README.md) uses real Playwright observations and checks the application and test revisions separately. The public provider templates above do **not** yet gather the two-repository receipt automatically. No new hosted Azure, Jira or CryptPad deployment is implied.

## The end-to-end question

Does a passing test result actually prove the requirement for the version about to be released?

1. Maintain the requirement revision and independently reviewed relation to an assertion.
2. Keep the usual CI runner and test suite. Record the PR head **and** the actual tested commit, the job/run attempt, and the digest of the bytes the tests used.
3. Pull the provider records with read-only access. Reject missing, stale or incomplete bindings rather than assuming success.
4. Render the AV² evidence report. An observer job may succeed while the report says HOLD. A human with existing release authority still decides what is released.

The private pilot inputs, access details and raw logs are intentionally not published. These observed results are not external customer validation, an independent security audit or an assurance of production readiness. Use the same-repo examples and the dependency-free public [integration tests](../.github/workflows/av2-provider-adapters.yml) for public reproduction.
