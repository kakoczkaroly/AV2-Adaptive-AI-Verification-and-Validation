# AV² v0.4 · Implementation plan

## One turn is one release round

A turn is the unit of cadence, not one stage on a project timeline. Candidate A can be live and monitored while candidate B is being challenged and C is undergoing its regression checks. Both strands start together for that turn: delivery assesses and builds from the last released baseline; independent QA challenges the same evidence and prepares its own checks. The five exchanges repeat for each turn, and a single link can fire repeatedly during rework. At one marked rendezvous, the candidate and fresh independent evidence must refer to the same revision and applicable contract, fixtures and policy. Only then can a valid mandate permit exposure. Actual promotion updates the baseline for later work; in-flight work rebases or invalidates evidence when its assumptions are affected. The six-turn overview illustrates six successful, distinct rounds. A blocked attempt does not count as a deployment. Monitor and discovery are continuously active, not final phases.

## Unit of change

A **Change Unit** is the smallest independently checkable, traceable change; it should be separately reversible where practical. Its versioned contract gives agents the objective and provenance, in/out-of-scope components, machine-readable invariants, examples, dependencies, acceptance/evidence requirements and rollout constraints. If two changes cannot preserve the invariant independently, bundle them or use a compatibility contract. Human-readable stories may be generated as views; they are not the execution interface. See the [example](../examples/change-unit.json). IDs and hashes in that file are illustrative.

## Proposal challenge before affected implementation

The human or AI acting for the business proposes; independent QA checks the proposal against the Outcome Contract, the live portfolio of planned changes, and applicable versioned requirements. Verified conflicts or breaches block the affected work; uncertainty is escalated. Narrow or resequence the proposal and repeat the check. Discovery and unrelated work remain concurrent. [Decision rules and example](PROPOSAL-CHALLENGE.md).

## Artifact-level checks

| Artifact or event | Verification | Validation | What happens on failure |
|---|---|---|---|
| Observation | Check event identity, source, time window, cohort and deduplication. | Check that the signal reflects an actual problem, not tracking drift or a misleading comparison. | Reject signal or request more data; no change proposed as fact. |
| Proposal | Check provenance, assumptions, constraints and alternatives. | Test the proposed mechanism on counterexamples and representative scenarios; record what would disprove it. | Return to the hypothesis with a concrete counterexample. |
| Unit contract | Statically check schema, links, dependency graph, scope, testability and conflicting rules. | Check that exact examples capture user need, including negative cases. | Revise the contract; affected downstream evidence becomes stale. |
| QA plan and fixture | Trace each critical invariant to independent expectations. Check corpus version, determinism and ownership. | Known-good slice passes and deliberately faulty fixture fails for the intended reason; a weak assertion must not pass review. | Fix the test or escalate the oracle; never relabel missing evidence as not applicable. |
| Working delta | Scope-aware line/diff checks for precise static rules; symbol/module checks for semantics and interfaces. Run focused contract/property checks when the slice is executable. | Validate the relevant scenario against the smallest meaningful executable slice. Whole-journey claims wait until integration; unknown is not a pass. | Report against the exact revision and replay impacted checks on next delta. |
| Integrated candidate | Reconcile hashes for artifact, contract, checker and fixtures; test cross-unit interactions. | Check system journeys, nonfunctional thresholds and likely user impact, at the appropriate granularity. | Hold only affected units or dependency closures; unrelated work proceeds. |
| Limited exposure and production | Verify mandate, health, telemetry and event integrity. | Compare the right outcome to a control where feasible; differentiate safety from effectiveness. | Roll back on guardrail breach; send signal to discovery, not directly to deploy. |

## Pilot timeline: one minute-scale feedback example

**Fictional quote form.** A telemetry discrepancy suggests retries are counted as new conversions. QA checks event provenance while the analyst writes a proposal. QA then pins its own acceptance rule: a valid submission followed by the same request ID counts once; two distinct valid IDs count twice. A separate unit for dashboard copy can proceed, but a dashboard metric change depends on the invariant if it reads this event stream.

- QA authors the fixtures before the delivery agent emits the first delta. The first delta still double-counts; the independent contract check fails while the builder is working, before any full UI flow is available.
- A corrected delta passes static and focused dynamic checks. A test that checks only for a success toast still fails the seeded-fault challenge. A cross-component check later validates the reporting path.
- A small bounded exposure may proceed after policy and approval checks. Meanwhile, monitor signals can open or reprioritise another unit. Batching and backpressure keep noise from triggering unbounded work.

## Regression is a continuous obligation

For a changed candidate, distinguish **confirmation testing** (did the reported defect disappear?) from **regression testing** (did pre-existing, unrelated correct behaviour survive the change?). For each relevant delta, rerun the defect reproducer and a dependency-selected regression set in the fast lane. Widen the set on shared interface or context changes; keep broader integration or end-to-end checks running independently. Do not release an affected candidate if required regression evidence is missing, stale or red. Record cases selected and skipped, reasons, artifact SHA and test-set version. Where the impact cannot be bounded, widen coverage or hold.

Example: R1 counts A,A as 2 (fail). R2 returns 1 for all non-empty requests: it passes the duplicate retest, but A,B incorrectly returns 1 (regression). R3 counts unique valid request IDs: A,A → 1 and A,B → 2. The demo executes both checks independently on each revision.

## Prove that this adds value

1. Run offline scenarios for malformed contract, wrong invariant, weakened tests, stale evidence, conflicting units and rollback. Compare to a baseline that runs CI only after integration.
2. In staging, instrument detection latency (delta to useful finding), false blocks, missed seeded defects, independent critical evidence coverage and checks per delta. Verify dependency invalidation and reproducible rerun.
3. Compare observed latency and failure detection before choosing a cadence. Small static or focused checks can run on each meaningful delta; UI/system or qualitative checks can run asynchronously. High speed is a target and has not yet been measured.
4. Start any production pilot only under explicit bounded release authority, with control and stop conditions. Use genuine user outcomes and record uncertainty; no automatic rewriting of the approval or QA policy.

## Pilot a changing QA suite

In shadow mode, compare approved and proposed QA on identical product versions and the same approved contract. Test both false greens and false holds. Retain prior critical regression checks, reject missing fixtures, and require a separate review before evidence from a proposed suite can count. Run the [offline scenario](../framework/README.md) before connecting any external tooling.

1. **Pin the comparison.** Record the trigger, product bytes, approved contract, active and proposed QA versions (including relevant test, evaluator or prompt revisions), corpus version and reviewer-owned expected verdicts. Include known-good releases, earlier critical regressions, an example of the target gap and an independent holdout. For nondeterministic evaluators, repeat identical inputs and report disagreement.
2. **Compare without changing authority.** Log false greens (bad cases allowed), false holds (good cases held), critical regressions, indeterminate results, and detection latency. Shadow output cannot count as release evidence and cannot release anything. Missing labels or missing evidence cannot be treated as passing.
3. **Advance only on evidence.** Show a meaningful improvement against the active QA revision with no loss of critical protection and no increase beyond the pre-agreed false-hold tolerance. Require accountable review for promotion; changes to policy or mandatory checks require separate approval. Version the decision and retain the previous revision for rollback. Re-evaluate affected release evidence after promotion.

**Runnable baseline check:** `node examples/quote-assurance.mjs`. In this fixed synthetic corpus, the baseline catches 1/3 faulty variants and misses the cross-account deduplication bug. The full suite catches 3/3 and neither suite blocks the single known-good reference. The suite that catches the new bug but loses existing coverage is rejected. These are offline replay results, not production error rates or a live promotion. In the separate [CDEvents experiment](CDEVENTS-RELATION-EXPERIMENT.md), CDviz-style name-only input is an added regression case, not a newly discovered weakness in the existing gate.
