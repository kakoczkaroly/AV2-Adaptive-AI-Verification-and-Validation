# GitHub Actions advisory adapter

This is an opt-in, read-only consumer for a same-repository `pull_request` build. It checks out the **actual merge candidate**, validates its two parent commits against the GitHub event, reads the changed paths from Git, independently hashes the tested build bytes, and asks the core to classify the reviewed evidence. An earlier green run is not accepted for a different candidate, even if the build bytes match.

The [reusable workflow template](advisory.workflow.yml) is a starting point, not a workflow installed in your repo. Set the immutable AV² source revision and call it in a trusted workflow after your existing CI publishes one same-run artifact with `artifact.bin`, `policy.json`, `plan.json`, and `receipt.json`. These inputs follow the [PR evidence contract](../../docs/PR-EVIDENCE.md). The artifact must contain the bytes that were **actually tested**. Existing CI continues to build and run the tests; AV² does not generate proof from a successful GitHub badge.

Keep policy and reviewed mapping outside the PR author's authority. Use a protected collector and a pinned observer and, for production trust, [authenticate the evidence producer](../../docs/PROTECTED-EVIDENCE.md). The template does not run code from the candidate checkout, request a write token, post a comment, authorize a release, or require a check. It is not safe to treat arbitrary PR-authored bundles as trusted input. Use no secrets in fork workflows.

The template writes JSON and a job summary for advisory review, including when a result is `HOLD`. Verify input presence and authorization separately before considering any enforcement. Try the integration tests with `node --test integrations/github-actions/advisory.test.mjs`.

The published tests use fixtures. A separate private hosted pilot exercised actual current and replayed-green evidence; see the [sanitized results](../../docs/INTEGRATION-VALIDATION.md).

## Optional: requirement trace (v1.1.0)

Pass `--requirement-trace` to the advisory CLI to read the contract and mapped test blobs from the verified merge checkout. Use the [registry instructions](../../docs/REQUIREMENT-TRACE.md), a protected review registry and a trusted receipt collector. Do not enable this flag against the old policy JSON or take a registry from the PR. No workflow default or authorization changes.

### Tests maintained in another Git repository

The [optional CLI mode on main](../../docs/MULTI-REPO-EVIDENCE.md) can evaluate an application PR with test source from a separately checked-out repository. This template does not yet collect upstream test checkout identity automatically. Record both actual Git revisions in a trusted collector before using that mode; a green summary alone is not equivalent.
