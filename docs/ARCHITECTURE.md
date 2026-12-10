# AV² v0.4 · Concurrent agents and assurance

> **Target versus current implementation.** The event router, admission service and release controller below are design targets. For the shipped advisory path, see [Code-level design (EN)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-en.html#code-architecture) · [Kódszintű műszaki terv (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-hu.html#code-architecture). The diagrams show JavaScript ESM on Node.js 22+, Git-backed trace compilation, provider adapters and JSON/Markdown output. Existing CI runs tests; AV² does not grant release authority.

Use a persistent event router with independent producer and assurance workers. There is no global BUILD → QA transition. A unit is a graph of artifacts and obligations, not a single status that makes QA wait for a handoff.

| Component | Trigger and result | Authority boundary |
|---|---|---|
| Observer / analyst | Observation event → traceable signal, competing explanations and proposal. | Read-only telemetry; cannot promote code. |
| Partition planner | Proposal draft or accepted QA finding → independent units, dependency edges, explicit contract versions. | Proposes spec; cannot certify its own acceptance evidence. |
| Delivery worker | Unit revision assigned → progressive deltas, symbols affected, build/fixture inputs. | May write on its branch and write developer tests; cannot change protected criteria, reference fixtures or policies. |
| Independent QA: contract and oracle worker | Observes the same proposal/contract events immediately → static findings and independent acceptance plan. | Separate credentials and review path for protected expectations; writes no product code. |
| Independent QA: delta evaluator | New delta, context change or invalidation → selects affected rules and fixtures, runs exact checks, returns evidence or an actionable counterexample. | Read-only candidate; no production access. Deterministic checks first; probabilistic checks use fixed rubrics, repeated trials and human anchors if needed. |
| Evidence ledger + admission service | Evidence or dependency changed → compute coverage and freshness for exact candidate revision. | Enforced by code. AI text and aggregate confidence cannot waive a missing obligation. |
| Release controller + monitor | Bounded admission → canary, health comparison, stop or rollback. Signals feed the router continuously. | Human-owned policy, expiring/revocable mandate, exposure limits and kill switch. New risks or scope escalation require review. Deployment actuator is not exposed to general-purpose agents. |

## Release cadence and overlap

Assign each release round its own ID, baseline release ID, accepted unit revisions, candidate, mandate and telemetry correlation keys. Fan out the initiating event to delivery and assurance together, without waiting for one to finish. The release rendezvous is one admission transaction that binds the exact candidate and the independent evidence to an authorised scope; the two streams do not have to finish their individual checks at the same wall-clock instant. Update the released baseline only after an actual exposure event, and re-check in-flight work affected by that baseline change. In-flight events are scoped by those identities, not a global stage. An exposed round keeps a monitoring window while subsequent rounds perform QA or release. Keep correlation, cohort attribution and rollback independence; serialize only where shared boundaries or safety policies require it. Freshness and regression holds stop exposure for the affected candidate without stopping unrelated discovery.

## Admission is independent of the proposer

Subscribe assurance to proposal.drafted and to changes in the protected requirements and work-in-flight registry. A separate policy service records proposal.admitted, proposal.blocked or proposal.reviewRequired for the exact proposal revision and dependency snapshot. The delivery queue requires a current admission for the affected unit; other units are not stalled. If admission evidence changes in flight, pause only the affected action and rerun the impacted checks. This is a machine-enforced entitlement to start work, not release approval. [Decision rules](PROPOSAL-CHALLENGE.md).

## Minimum event contract

Every event carries event ID, unit ID, artifact kind/ID/revision, parent evidence links, policy version and time; immutable producer metadata allows audit. Example event kinds: observation.recorded, proposal.drafted, unit.versioned, qa.plan.pinned, delta.pushed, evidence.recorded, finding.opened, evidence.invalidated, candidate.admitted and monitor.signal. Never turn untrusted prose in observations into agent instructions or deploy commands.

- **Parallel fan-out.** On unit.versioned, start delivery and assurance independently. QA authoring can also start on the proposal, and must produce its initial evidence plan independently, before reading candidate outputs when practical. Early deltas can arrive while QA plans; buffer obligations and check current slices as soon as an oracle is available.
- **Incremental evidence.** Model coverage as a mapping from obligations to dependencies. A delta invalidates affected evidence; an unrelated delta may reuse evidence only if its dependencies are unchanged and the reuse is recorded. A passed result for revision A must never certify revision B by accident. Stale async results are recorded but cannot satisfy the current gate.
- **Risk lanes.** Per-delta fast lane for scope, static diffs, contracts and executable slices. Parallel deeper lane for cross-unit impact, AI behaviour or long-running tests; mandatory pending results mean HOLD for the affected candidate. A slow check does not freeze the system.
- **Regression obligations.** Resolve changed symbols, interfaces and contracts against a versioned impact graph. Rerun the defect's exact counterexample plus previously accepted behaviour likely to be affected. Record confirmation and regression verdicts separately. If independent QA reports a regression, send a finding back to the precise builder/revision and require new evidence after repair. Common policies and contracts can widen the impacted set across units.
- **Targeted feedback.** Findings identify the producer, artifact revision, violated obligation, counterexample and retest scope. Route specification errors back to planning, not to a supposedly smarter code generator. Context or evaluator changes are themselves versioned; the delivery worker cannot update them to green a candidate.
- **Bounded continuity.** Deduplicate ingested events, record causation, rate-limit, cap retries and stop conflicts on shared mutable interfaces. Freeze the affected rollout, not discovery. For a low-risk pilot, the owner authorises real exposure at a named boundary; a valid, specifically bounded standing policy may automate qualifying actions. No automatic inheritance of new production authority.

## Advisory PR evidence view

The [PR summary](PR-EVIDENCE.md) is a concrete read-only view over the target evidence ledger. It reconciles change scope, independently reviewed criterion-to-assertion mappings and current CI execution. An out-of-scope criterion remains neutral; a green but irrelevant test is still inadequate evidence. Unknown scope or stale inputs require review. The view does not implement the admission service, infer the dependency graph or authorize a release.

## Advisory direct-commit report

When a maintainer shares local observations for a direct Git commit, the [separate reporter](DIRECT-COMMIT-EVIDENCE.md) associates each claim and named test with the actual baseline or candidate revision, the outcome and the reported source. The introducing commit is recorded separately. This makes AI-assisted and human-written changes equally reviewable even when there is no PR or CI run.

```mermaid
flowchart LR
  Local["Maintainer-reported local observations<br/>Claim, test, exact revision, result"] --> Packet["Direct-commit packet<br/>Introducing SHA, baseline SHA, candidate SHA"]
  Packet --> CLI["Direct-commit reporter<br/>Validate fields and stated checkout consistency"]
  CLI --> Report["Advisory report: JSON or Markdown<br/>Per-claim outcomes, source and gaps"]
  Report --> Review["Human review<br/>No automatic merge or release"]
```

This route does not feed the PR evidence verdict. It does not execute tests, verify a claimed test digest, authenticate the maintainer, assert independent approval, or authorize release.

## QA evolution and implementation status

The QA strand consumes its own signals (missed faults, false holds, flaky checks and requirement changes). It proposes versioned suite changes and replays them on pinned product variants before review. Protect critical expectations, the current approved suite and the external holdout from the test writer. See [methodology](METHODOLOGY.md) and [integration design](INTEGRATIONS.md). This section describes the target QA-evolution architecture. The current [core](../framework/README.md) implements evidence evaluation and QA replay; the separate [read-only adapter previews](INTEGRATION-VALIDATION.md) do not implement a production orchestrator, autonomous release authority or deployment.

## Regression continuity

The [regression-continuity adapter](REGRESSION-CONTINUITY.md) correlates independently supplied candidate identities, a policy-bound approval and three isolated PR evidence receipts. It is an offline consistency check. It does not replace authenticated CI receipts or the release decision.


### Versioned trace for advisory PR evidence

The [PR evidence chain](PR-EVIDENCE.md#versioned-evidence-chains) is a deterministic projection of the QA-owned policy and candidate-bound CI packet. It follows requirement revision → reviewed assertion → current run → tested commit and artifact digest. An unmatched link stays visible as a gap; a green raw result does not fill it. This is a lightweight KAG-inspired relationship view, separate from optional AI-assisted retrieval. It does not authenticate the evidence producer or grant merge authority.

## Optional mutation evidence

An isolated runner produces a local report; a reviewed requirement-to-source mapping connects one mutation to an advisory observation. It does not alter the evidence classifier, default dependencies or authority boundary. [Run the example](../experiments/mutation-testing/README.md).

## Provider adapters and human decision boundary

[GitHub Actions](../integrations/github-actions/README.md) resolves the exact merge checkout and consumes existing test evidence. [Azure and Jira/Xray](../integrations/provider-adapters/README.md) read selected native provider records and build a run observation without assuming a green status is proof. The verified policy, exact candidate and reviewed assertion still meet in the core. The report remains advisory and a human retains release authority. See the [interactive architecture](../demos/av2-architecture-hu.html) and the [evidence levels](INTEGRATION-VALIDATION.md).
