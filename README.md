# AV² · Adaptive AI Verification & Validation

**One-page overview:** [English](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/en/) · [Magyar](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/hu/)

![AV² synthetic example: 8 of 8 tests pass, only 4 of 5 required business conditions are verified, and the advisory verdict is HOLD.](demos/av2-pr-evidence-at-a-glance.svg)

**[Try the pilot](docs/PILOT-QUICKSTART.md)** · [Download v1.1.0](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/releases/tag/v1.1.0) · [Where AV² fits](docs/PILOT-RELATED-APPROACHES.md) · [Release notes](docs/PILOT-RELEASE.md)

**Make every change traceable, including code written with AI.** Keep your existing CI and local test tools. Record the expected behavior, the assertion, the tested revision and where the result came from. AV² is both a QA methodology and a public reference implementation. Its independent QA strand runs beside delivery and checks not only the change, but also whether changes to QA itself leave important protections intact.

| Use AV² to… | What you get |
| --- | --- |
| Explain a PR decision | See which business conditions were verified, remain unproven, or are out of scope. A skipped or unrelated test is not a pass. |
| Trace a versioned evidence chain | Follow the [requirement → reviewed assertion → CI run → tested build](docs/PR-EVIDENCE.md#versioned-evidence-chains). See exactly which link is missing when CI is green but the criterion is still on HOLD. |
| Review a change without a PR | The [direct-commit report](docs/DIRECT-COMMIT-EVIDENCE.md) keeps the change commit, exact old and new test revisions, and maintainer-reported local results together. Available on main; advisory only. |
| Improve the QA suite safely | Evaluate a proposed test against known faults and look for lost regression protection before adopting it. |
| Put AI to work without handing it the keys | Use AI proposals and test authoring alongside independent review. The pilot makes advisory decisions; it cannot approve deployment. |

**The graphic is a runnable synthetic example, not a production result.** Try it with Node.js 22+: `node examples/pr-evidence.mjs --markdown all-green`. Use the [pilot quickstart](docs/PILOT-QUICKSTART.md) for a first run and the [study](docs/AV2-STUDY.md#4-what-we-tested) for the private lab evidence and its limits.

**[Optional mutation-testing pilot](experiments/mutation-testing/README.md)** · [Magyar kipróbálás](experiments/mutation-testing/QUICKSTART-HU.md). See a green suite miss a six-person booking boundary and a new test catch it. StrykerJS is separately installed, adds advisory information only, and is not required by AV².

**[Persistent AI-authored regression tests](experiments/refund-regression/README.md)** · The refund pilot generates 31 mutants, checks survivors independently, validates an AI-authored test and saves it for later runs. With the saved test the next run catches 31/31 with zero model calls. A separate self-check kills six targeted mutants of the AV² evaluator itself.

**Architecture:** [Animated double helix (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/architecture-hu.html) · [Static system diagram (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/rendszerabra-hu.html) · [Code-level design (EN)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-en.html#code-architecture) · [Kódszintű műszaki terv (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-hu.html#code-architecture). The low-level view covers the Node.js evaluator, Git version bindings and provider boundaries; the existing CI runner still executes tests.

**Integration previews:** [GitHub Actions](integrations/github-actions/README.md) · [Azure DevOps](integrations/azure-pipelines/README.md) · [Jira/Xray](integrations/provider-adapters/README.md) · [Hosted pilot evidence and limits](docs/INTEGRATION-VALIDATION.md). These are advisory examples: GitHub and Azure were exercised on hosted runners in private pilots; Jira/Xray is only fixture-tested.

### New in v1.1.0: A green test is not a current requirement

Use one stable requirement ID and one canonical contract. AV² binds the independently reviewed assertion to the exact contract bytes and tested checkout. The real local decoder replay shows green-but-weak and green-but-old evidence held separately. [Try the replay and integration guide](docs/REQUIREMENT-TRACE.md).

### On main: Evidence from separate app and test repositories

[Use the optional two-checkout CLI](docs/MULTI-REPO-EVIDENCE.md) to record the application commit actually tested and the exact Git checkout that supplied the assertions. A green run from a different test checkout is held even if the assertion file is unchanged. No existing CI runner needs replacing; the current templates do not automatically collect this evidence.

**Real browser replay:** on the old CryptPad build, the preview opened but the Next arrow did not switch files. On the fixed PR, the same Playwright test observed **A → B → A**. Selecting only the green preview-open check still yielded **HOLD**. This was our local replay on two public CryptPad revisions, not a CryptPad CI run or maintainer validation. [Run it yourself](examples/cryptpad/README.md) · [Results and build identities](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/pull/38).

## What would make you trust a green build?

A patch fixes duplicate quote requests. The new test passes. The next patch stops counting legitimate requests, but CI still looks green because the QA suite silently dropped the check that could have caught it. **Who should be allowed to change the evidence that approves a release?**

**[Read the AV² study](docs/AV2-STUDY.md)** · [What works today](docs/AV2-STUDY.md#capability-map) · [Compare QA approaches](docs/AV2-STUDY.md#qa-comparison)

**[Join the debate: what must independent QA own? →](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/2)**  
Bring one counterexample, one missing signal or one reason the model would fail in your pipeline.

AV² is an **assurance layer for the delivery tools you already use**, whether the code is human-written, AI-generated or both. The same signal starts two strands: delivery proposes and implements a change; independent QA challenges it, checks its behaviour, and gathers evidence for the exact candidate. QA evolves too: a revised suite must catch new faults **without losing protection against old ones**.

![AV² double helix with independent delivery and QA strands, one release per turn and overlapping production observation](demos/av2-double-helix.svg)

**Protected evidence preview:** an [Azure DevOps advisory observer](docs/PROTECTED-EVIDENCE.md#observed-azure-smoke-run) ran manually in a private pilot and published `HOLD` when it could not establish the exact validation job attempt. The observer completed successfully; that did not make the candidate eligible. It reports only, does not run on every PR, and cannot approve a merge or deployment.

## Where it fits beside other tools

| If your need is… | An established approach | The AV² question on top |
| --- | --- | --- |
| Select fewer relevant tests | [Develocity Predictive Test Selection](https://docs.develocity.ai/2026.3/guides/predictive-test-selection/) | Was every affected business condition actually proved, including where execution was skipped? |
| Tie evidence to a build | [SLSA build provenance](https://slsa.dev/spec/v1.2/build-provenance) and [CDEvents artifact identity](https://github.com/cdevents/spec/discussions/348) | Is this evidence from the right artifact, and is the assertion suitable for the business rule? |
| Ask for current specification-linked evidence | [Spec Kit Verify Review Ship](https://github.com/cadugevaerd/spec-kit-verify-review-ship) | Can the PR explain the difference between latest-green, verified, unproven and out of scope, and can QA evolve without dropping regression protection? |

This compares documented roles, not whole products. No head-to-head benchmark or claim that alternatives cannot do the same via policy, plugins or configuration. [See the detailed comparison and evidence limits.](docs/PILOT-RELATED-APPROACHES.md)

## Try the prototype in one command

From a local copy, with Node.js 22+ and no dependencies:

```sh
node examples/quote-assurance.mjs
```

It runs a fictional quote-counting example: current evidence for the correct version is **eligible**; an injected functional defect and stale green evidence both **hold**. It also replays four QA suites on the same fixed product variants. Adding one good test while quietly removing a critical regression check fails the suite review.

### Post-v1.0.0 pilot: PR evidence summary

Run `node examples/pr-evidence.mjs` to see why a green parse test does not prove a formatting rule, why an irrelevant profile test may stay skipped, and why old green evidence holds. The [PR evidence guide](docs/PR-EVIDENCE.md) explains the JSON and Markdown interface for your existing CI. This advisory extension is newer than the v1.0.0 tag.

### Post-v1.0.0 pilot: regression continuity

Run `node examples/regression-continuity.mjs`: a weak test stays green even when a different product opens. A separately reviewed identity check fails before the fix, passes it, and catches the issue again on a later fixture PR. [Run both outcomes and adopt the check](docs/REGRESSION-CONTINUITY.md).

| Where to start | What you'll find |
| --- | --- |
| [Framework](framework/README.md) | Local CLI, policy, report format and reproducible commands |
| [Docs](docs/README.md) | Model, adoption playbook, integration design and related work |
| [Visual demos](demos/README.md) | Six release rounds or a detailed view inside one turn |
| [Examples](examples/) · [Tests](tests/) | Versioned Change Unit example, runnable fixture and verification |

**What works now:** local report evaluation with a policy and versioned evidence, plus deterministic QA-suite replay.  
**What the private lab demonstrated:** a revision-bound PR verdict, one reviewed AI-authored test reused on a later PR, focused regression selection, a 12-hour hosted continuity trial and an advisory Azure DevOps feature PR. [Results and limits](docs/AV2-STUDY.md#4-what-we-tested).  
**What comes next:** a protected production CI integration, followed by scoped adapters for the tracker, test runners and observability. AV² should take on routine QA work, not grant itself release authority, approve critical policy changes or replace accountable human review.

[Propose your first integration](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/2) · [Explore related communities](docs/INTEGRATIONS.md#candidate-integration-points-not-affiliations) · [Original v0.1 discussion](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/discussions/1)

*Methodology and public reference implementation by Károly Kakocz. v1.1.0 is a tagged pilot; the two-checkout extension is newer and available on main. No production connectors, managed AI service or deployment authority is shipped.*
