# AV² · Adaptive AI Verification & Validation

![AV² v1.0.0 Pilot: A green build is not a QA verdict.](demos/av2-pilot-launch.svg)

**[Try the v1.0.0 Pilot](docs/PILOT-QUICKSTART.md)** · [Where AV² fits](docs/PILOT-RELATED-APPROACHES.md) · [Release notes](docs/PILOT-RELEASE.md)

## What would make you trust a green build?

A patch fixes duplicate quote requests. The new test passes. The next patch stops counting legitimate requests, but CI still looks green because the QA suite silently dropped the check that could have caught it. **Who should be allowed to change the evidence that approves a release?**

**[Read the AV² study](docs/AV2-STUDY.md)** · [What works today](docs/AV2-STUDY.md#capability-map) · [Compare QA approaches](docs/AV2-STUDY.md#qa-comparison)

**[Join the debate: what must independent QA own? →](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/2)**  
Bring one counterexample, one missing signal or one reason the model would fail in your pipeline.

AV² is an **assurance layer for the delivery tools you already use**, whether the code is human-written, AI-generated or both. The same signal starts two strands: delivery proposes and implements a change; independent QA challenges it, checks its behaviour, and gathers evidence for the exact candidate. QA evolves too: a revised suite must catch new faults **without losing protection against old ones**.

![AV² double helix with independent delivery and QA strands, one release per turn and overlapping production observation](demos/av2-double-helix.svg)

**Protected evidence preview:** an [Azure DevOps advisory observer](docs/PROTECTED-EVIDENCE.md#observed-azure-smoke-run) ran manually in a private pilot and published `HOLD` when it could not establish the exact validation job attempt. The observer completed successfully; that did not make the candidate eligible. It reports only, does not run on every PR, and cannot approve a merge or deployment.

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

*Version 1.0.0 Pilot of the methodology and reference implementation by Károly Kakocz. No production connectors, managed AI service or deployment authority is shipped.*

