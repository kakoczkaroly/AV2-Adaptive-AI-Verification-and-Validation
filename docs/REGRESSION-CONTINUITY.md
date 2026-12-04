# Regression continuity: prove the test survives the next PR

**The test suite can be green while the user gets the wrong product.** Opening any product page is not the same requirement as opening the product the user selected. A retry of the weak test does not close that gap.

The AV² PR report answers “does this run support the affected business criterion?” Regression continuity adds a second question: **did the independently reviewed assertion catch the original defect, pass the fix, and run unchanged on a distinct later PR?**

## Try it locally

Node.js 22+, no dependencies, account, model or network:

```sh
node examples/regression-continuity.mjs
node examples/regression-continuity.mjs --clean
node --test tests/regression-continuity.test.mjs tests/pr-evidence.test.mjs
```

The example executes two actual JavaScript assertions against three distinct fictional catalogue bundles. The rule is: **The detail page must show the exact product selected in the catalogue.**

| Candidate | Click → displayed product | Any detail opens | Exact product matches |
| --- | --- | --- | --- |
| Before the fix | lawnmower → microwave | PASS | FAIL |
| After the fix | lawnmower → lawnmower | PASS | PASS |
| Later PR, defect returns | lawnmower → microwave | PASS | FAIL |
| Alternative later PR, clean | lawnmower → lawnmower | PASS | PASS |

The returning defect yields `HOLD / REGRESSION_CAUGHT`. The clean replay yields `CONTINUITY_VERIFIED`, not merge approval. The fixtures model PR identities, reviewer approval and CI receipts; they do not represent real webshop PRs or AI-authored tests.

## Adopt with your existing CI

1. **Independent QA** identifies the controlling requirement and approves a specific assertion and the tested bytes of its bundle, including relevant support files and fixtures. Retain the approval reference from your protected review system. The implementation or test author must not be able to self-approve.
2. **Trusted CI** runs the unchanged assertion on the known faulty candidate and on the fixed candidate. An infrastructure error or an unexpectedly green baseline does not qualify as detection. A green run for an older revision cannot count for the fix.
3. **On a later PR**, run the same assertion against its exact checkout and artifact. Capture the PR head, tested commit, artifact digest and distinct run ID. From protected CI determine that this candidate includes the intended fix, for example by verifying the integrated fix commit is in the tested revision's ancestry, or recording reviewed equivalence for a squash or rebase. If this PR uses a changed rule, test or harness, qualify the new pairing separately.
4. **Read both results:** the continuity report shows whether the test held up across PRs; the ordinary PR report covers all criteria that apply. Keep the approved test in your maintained suite even when a model suggests a cheaper alternative.

The reusable export is `assessRegressionContinuity(policy, input)`. It consumes the [PR evidence packet](PR-EVIDENCE.md) for each stage, an independently established `expected` candidate for each stage, and an `approval` pinned to the policy digest, criterion ID, test ID and test digest. Each packet must use the same policy and source/suite. A later PR must be distinct; before and fixed may be revisions of the same PR. Head and tested commits must be distinct. Before and fixed artifact digests must differ; a fresh later PR can test byte-identical artifacts. Trusted CI also supplies a `lineage` record with `decision: FIX_INCLUDED`, `source`, `reference`, `method` (`GIT_ANCESTRY` or `VERIFIED_EQUIVALENCE`), and the exact `fixed` and `later` candidate objects. The adapter checks this binding, not Git itself. It also requires a mapped scope and does not infer a test is in scope simply because its name matches. For a trusted full fixture packet and a round trip:

```sh
node examples/regression-continuity.mjs --export regression > continuity.json
node examples/regression-continuity.mjs --evaluate continuity.json
```

A reviewed test pins a `failureCode` in the protected policy. The trusted runner emits it only for the matching business assertion, not a setup failure or an unrelated red. Missing or different failure codes still HOLD but do not establish recurrence. In the demo the runner checks the actual assertion error and mismatched SKU values before emitting `WRONG_PRODUCT_ID`.

Skipped, missing, substituted or rewritten checks do not prove continuity. A CI error on a different check still prevents an evidence-complete later candidate. The report always sets `deploymentAuthorized: false`; the demo CLI emits advisory JSON and does not set a failing exit code for a valid HOLD.

**Trust boundary:** IDs, digests, lineage and approval fields are consistency checks, not signatures. Resolve approval and identities outside the PR; do not allow PR authors to provide their own trusted inputs or infer approval from a username. The tool does not infer semantics, prove chronological lineage from Git history, or automatically generate or promote tests. There is no live production integration in this example.

## GitHub Actions pilot: real HTTP, isolated branches

[PR #25](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/pull/25) holds the fix. On each later PR, GitHub Actions verified the fix ancestry and started the catalogue service from the original, fixed and exact candidate revisions. Both runs used the same base-owned test code. Every smoke request returned HTTP 200; the identity check compared the requested SKU with the returned SKU.

| Later PR | Identity check (before / fixed / later) | AV² decision | Evidence |
| --- | --- | --- | --- |
| [#27: documentation-only](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/pull/27) | FAIL / PASS / PASS | `CONTINUITY_VERIFIED`; the served artifact is byte-identical to the fixed one | [Actions summary](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/actions/runs/46692415595) |
| [#26: deliberately reintroduced defect](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/pull/26) | FAIL / PASS / FAIL | `HOLD / REGRESSION_CAUGHT`; the service returned a microwave for a lawnmower request | [Actions summary](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/actions/runs/46692400238) |

GitHub marks both jobs green because the pilot verifies whether the observed decisions match the expected outcomes. This is not a green release verdict for #26. The pilot ran actual service code and verified Git ancestry. It used a simulated approval record, no model calls, no deployment, and no required merge check.

## Optional mutation example

Use mutations to supplement, not replace, known historical faults. The booking example reruns the same product code with two test suites. [Run the example](../experiments/mutation-testing/README.md).
