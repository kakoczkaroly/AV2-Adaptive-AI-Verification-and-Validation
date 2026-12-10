# PR evidence summary: a skipped test is not a pass

For a change committed without a PR, use [direct-commit evidence](DIRECT-COMMIT-EVIDENCE.md) to record maintainer-reported local outcomes. It does not issue the PR/CI verdicts described below.

AV² consumes the output of the CI and QA tools you already use. Its advisory report answers, **for each business criterion affected by a pull request**, whether the selected assertion is independently reviewed for that criterion and passed on the exact candidate. It keeps test selection, actual execution, and the evidence decision separate.

![Three evidence paths: a reviewed assertion that passes, a justified out-of-scope test, and a reasoned hold](../demos/av2-pr-evidence.svg)

| What happened | What the report says |
| --- | --- |
| The reviewed assertion passed on the current candidate | **VERIFIED** for this criterion |
| The complete change set does not touch the independently maintained scope | **NOT_APPLICABLE**, not **PASS**; the usual CI is unchanged |
| A green parser checks valid JSON but not the required compact format | **HOLD** on the selection; show a reviewed current alternative if the full run contains one |
| A relevant check was explicitly skipped, was not reported, failed, or used different assertion bytes | **HOLD** with the corresponding reason |
| The only report is for a different PR head, tested merge commit, artifact or policy | **HOLD** on stale evidence; do not display the old result as a current pass |
| The change set is incomplete, mismatched or touches an unmapped path | **HOLD**. Do not silently drop potentially affected criteria |

An actual CI failure is preserved even if it is outside the nominated tests. A completely empty, trusted change set yields **NO_APPLICABLE_CRITERIA**, not a green verdict. **EVIDENCE_COMPLETE** means only that the supplied, reviewed criteria and matching observations passed this advisory check; it is not overall code approval.

The header reports two different denominators: **current test observations** (reported passes/failures/skips/errors), and **verified / known applicable business criteria**. Independently mapped out-of-scope and unknown-impact criteria are shown separately. Unknown impact still causes HOLD, even if all known applicable criteria are verified. No valid current run means counts are unavailable, not zero. Each HOLD includes a suggested next action; JSON includes the reviewed and observed selected assertion digests where available. A passing alternative is an invitation to correct the nomination, not automatic approval.

## Reproduce the report

Node.js 22+, no packages, no account, no network:

```sh
node examples/pr-evidence.mjs
node examples/pr-evidence.mjs --markdown all-green
node --test tests/pr-evidence.test.mjs
```

The example executes small assertions against fictional, hashed fixture bundles. Expected outcomes are **HOLD** (wrong-test), **EVIDENCE_COMPLETE** (ready), **HOLD** (stale) and **HOLD** (regression). In wrong-test both parser and formatting checks physically pass; only the parser was selected. In regression the parser stays green but the formatting assertion fails. The profile test is explicitly skipped in all four cases. The new report is informed by the [private Azure pilot's published aggregate](AV2-STUDY.md#follow-up-e-independent-review-of-a-positive-azure-feature-change), not a rerun or publication of that private material.

In the separately runnable `all-green` fixture, eight assertions actually execute and pass; the reviewed test for compact bytes passes too. But the deliberately unsuitable nomination checks only that the body parses, so just **4 of 5 known applicable business criteria are verified** and the decision is **HOLD**. An unrelated profile criterion is out of scope. The numbers echo the pilot aggregate for illustration; the bundle and nominations are synthetic, with no Azure connection, AI inference or reviewer in the fixture.

## Code-level flow

[Code-level design (EN)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-en.html#code-architecture) · [Kódszintű műszaki terv (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-hu.html#code-architecture) shows the CLI entry point, where Git and provider records enter, how the deterministic evaluator produces HOLD reasons, and where the human decision remains.

## Versioned evidence chains

The JSON report includes a `rows[].evidenceChain` (version 1) per business condition. Markdown presents the same links with shortened hashes; use the full JSON values for comparisons.

| Link | What AV² shows |
| --- | --- |
| Requirement | Criterion ID, approved revision, source location and SHA-256 from the independent QA policy. |
| Selected assertion | Test ID, whether QA reviewed it **for this requirement**, and the reviewed test digest when one exists. |
| CI observation | Run ID, collector and suite, raw outcome and observed test digest. The reviewed and executed test digests can differ even when CI says PASS. |
| Tested build | Tested commit and artifact SHA-256 for the current observation. The report's `candidate` separately identifies the target build. |
| Assurance | The current criterion verdict, the reason and any identity mismatch. Missing, stale and out-of-scope evidence never become a pass. |

```sh
node examples/pr-evidence.mjs --chain all-green
node examples/pr-evidence.mjs --chain ready
node examples/pr-evidence.mjs --chain stale
```

In `all-green`, the parser has a real passing result on the target artifact, but no reviewed link to the compact-JSON rule. In `ready`, the reviewed compact-bytes assertion and its execution match. In `stale`, the report still names the target candidate but leaves the current run and tested-build link empty; it does not display the old green as a current observation. This is additive: the input contract and advisory decisions are unchanged.

**Why KAG-inspired?** The report makes the relationships explicit instead of inferring them from similar wording. It is a small, portable JSON trace, not an OpenSPG integration, a graph database or automated reasoning over arbitrary business rules ([KAG research](https://arxiv.org/abs/2409.13731)). An AI using [RAG](https://arxiv.org/abs/2005.11401) can propose sources or tests; the independent policy and collected CI evidence still decide which links count. [CAG](https://arxiv.org/abs/2412.15605) is a possible cache optimization for stable model context and is not included. No model or network is needed for the evidence-chain report.

## Attach to an existing CI run

```sh
node examples/pr-evidence.mjs --policy all-green > policy.json
node examples/pr-evidence.mjs --packet all-green > evidence.json
node framework/pr-evidence-cli.mjs policy.json evidence.json
node framework/pr-evidence-cli.mjs policy.json evidence.json --markdown > summary.md
```

The same CLI works with prepared files from any CI platform. In GitHub Actions, a trusted, optional step can append Markdown to its own job summary. In Azure Pipelines, publish `summary.md` and the JSON as run artifacts, or use that platform's summary uploader. Do not mark the advisory workflow required, grant it merge permissions, or replace existing tests and branch rules.

```sh
# In an existing trusted QA workflow, after collecting independent inputs:
node framework/pr-evidence-cli.mjs "$AV2_POLICY" "$AV2_PACKET" --markdown >> "$GITHUB_STEP_SUMMARY"
```

The CLI exits 0 for a valid advisory report, including HOLD; 1 for invalid invocation, file/JSON or invalid root policy/candidate; add `--fail-on-hold` for exit 2 on HOLD in a local experiment. Check the actual JSON decision, not just the successful rendering step. Configure your runner to emit the report even when its existing test step fails without suppressing that failure.

### Version 1 input contract

- **Policy**: `version: 1`, trusted `source` and `suite` IDs, and a `criteria` array. Each criterion has `id`, `revision`, `clause`, `source`, `sourceSha256`, `scope`, `scopeReason` and reviewed `{test, assertion, testSha256}` mappings. Use exact repository-relative paths or directory prefixes ending in `/`. A `*` entry marks a global criterion but does not make other paths mapped. Review dependencies, shared code, CI/config changes and both paths of a rename. If scope is uncertain, set `complete: false` and widen or review the run; don't guess a narrow dependency list.
- **Packet**: `version: 1`, `candidate: {pr, head, tested, artifact}` (PR ID, source-head commit, actual tested commit, immutable artifact SHA-256), `changes: {candidate, complete, paths}`, `plan: {candidate, policySha256, choices}`, and `run: {candidate, policySha256, id, source, suite, results}`. Each choice is `{criterion, test, reason}`; `test: null` preserves an explicit gap. Each result is `{test, testSha256, status}`, with `PASS`, `FAIL`, `SKIPPED` or `ERROR`. Omit an unknown observation rather than inventing a skip. Resolve retries in the trusted collector and supply only one final observation per test. The tests inventory reports selected, reviewed and observed IDs separately.
- **Trust**: independently establish the active requirement revision (including its source bytes), the changed-path set, and the test implementation and dependencies covered by each assertion digest. Compute the policy digest with the public `policyDigest` helper (sorted object keys, preserved array order); have your runner record candidate, policy and actual test identities where work occurs. Do not retrofit IDs onto a generic green job, accept PR-controlled mappings or parse free-form AI text as a command. A hash binds supplied values; it does not authenticate the producer. This summary does not discover dependencies, run or skip tests, prove assertion semantics itself, or sign provenance. There is no live tracker, automatic PR comment or custom gate.

## Test the value on your own PR

Compare native CI and your strongest existing reviewer workflow with the advisory summary. Use matching real evidence, an irrelevant omission, an incorrect assertion, and stale evidence. Record time to reach the right decision, unsupported green decisions, and unnecessary holds. Start with one change per consenting team and use only anonymised evidence. This evaluates decision quality, not CI time savings. See [related tools](PILOT-RELATED-APPROACHES.md).

## Regression continuity

The single-PR report checks one candidate. For independent fail-before/pass-after qualification and unchanged replay on a later PR, see [Regression continuity](REGRESSION-CONTINUITY.md).

## Optional mutation signal

The booking example adds a TEST_GAP or DETECTED_BY_SUITE observation next to the unchanged core report. A bad or absent report cannot certify a criterion. [Run the example](../experiments/mutation-testing/README.md).

## Optional: compile current requirement revisions from Git

[Versioned requirement evidence (v1.1.0)](REQUIREMENT-TRACE.md) adds a canonical contract, stable assertion marker and independently approved content digests. The legacy policy format remains supported.
