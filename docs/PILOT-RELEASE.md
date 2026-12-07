# AV² v1.0.0 Pilot: A green build is not a QA verdict

**Adaptive AI Verification & Validation (AV²)** is a methodology and runnable reference implementation for independent QA alongside continuous delivery. Start with one change, one requirement and one deliberately missing proof. Keep your existing CI and your existing release authority.

- **Two strands, one candidate:** delivery implements the change while independent QA challenges it. At each release decision, requirements, candidate identity and observed test results must agree.
- **A green test is not a coverage claim:** a reference test that ran successfully cannot hide an acceptance criterion the AI failed to select.
- **QA evolves without approving itself:** proposed tests become regression protection only after independent review; preserve earlier failure detection.

**Evidence:** in one ordinary feature PR, Azure executed **8/8 passing tests**, while the model's final selections covered **4/5 checks** identified in a blind review by a separate AI. AV² reported the incomplete selection. This is a pilot result, not a general accuracy claim or human sign-off.

**Try it:** unpack the source archive, then run `node examples/quote-assurance.mjs` (Node.js 22+, no dependencies). See the [pilot quickstart](PILOT-QUICKSTART.md) and [working paper](AV2-STUDY.md).

**Bring one counterexample.** What green result would your pipeline accept that AV² should hold? Report one anonymised case, the expected result and what actually happened.

This is the first major **methodology pilot**, not a production-ready gate, a managed service, a live Jira/Xray connector or authorization to deploy. No license change is part of this release.

## Main-branch addition after v1.0.0

The optional StrykerJS pilot is separate from the existing release and does not change its version or adoption requirements. [Run the example](../experiments/mutation-testing/README.md).

## Integration previews after v1.0.0

The [public integration previews and validation notes](INTEGRATION-VALIDATION.md) describe subsequent work on main. The older v1.0.0 tag was not republished.

## v1.1.0 follow-up

[Release scope and runnable verification](REQUIREMENT-TRACE.md): optional versioned requirement evidence and a functional decoder regression replay. The v1.0.0 pilot tag and results are unchanged.

## Main branch after v1.1.0

[Two-repository evidence](MULTI-REPO-EVIDENCE.md) is available on main, not in the v1.1.0 release archive. The [CryptPad replay](../examples/cryptpad/README.md) exercises the real browser flow on two app revisions with a separately versioned test checkout. This does not change the existing release tags or install a provider gate.
