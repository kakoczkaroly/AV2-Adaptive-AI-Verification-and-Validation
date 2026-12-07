# AV²: Adaptive AI Verification & Validation

## A double-helix model for independent assurance in continuous software delivery

**Károly Kakocz** · **Working paper and open RFC** · Public working paper v0.2.6 · 1 December 2026

**Question for reviewers:** If the same team or agent can change the product and the tests that approve it, what would make you trust a green build?

**Post-pilot work in review:** the [protected evidence verifier](PROTECTED-EVIDENCE.md) checks separate CI and QA signatures using local signing controls. Its read-only Azure metadata adapter now runs as a manual advisory observer in a private pilot. In the first smoke run, the observer job succeeded and published a report, but the candidate remained on `HOLD`: the exact native validation job attempt could not be established. This was not a new AI trial, an end-to-end signing trial or an installed release gate.

## AV² at a glance

**Post-v1.0.0 reproducibility note.** The offline [regression continuity example](REGRESSION-CONTINUITY.md) runs a weak smoke check and an independently reviewable product-identity assertion across three fixture candidates. The smoke check passes all three; the same stronger test produces fail/pass/fail when the defect returns and fail/pass/pass on the clean replay. Fixture review identities are illustrative, not external sign-off. A later [GitHub Actions HTTP pilot](REGRESSION-CONTINUITY.md#github-actions-pilot-real-http-isolated-branches) confirmed both outcomes with real PR revisions and actual HTTP responses on isolated branches. Approval was simulated, so this does not prove a production merge gate or autonomous QA.

**The methodology starts QA when a change is proposed, not when the code is finished.** Delivery and independent QA run in parallel. They meet at a release decision for the exact candidate. Each turn feeds what it learned back into both the product and the QA suite.

### What teams gain

- **Fewer false greens.** A passing result for the wrong build, or a passing run with a missing required check, cannot count as release evidence.
- **Earlier feedback.** QA can flag a conflicting rule or missing acceptance criterion before development invests in the wrong change.
- **An audit trail a person can follow.** A reviewer can trace a verdict from a requirement revision to a test, a run and the version that was tested.
- **A QA suite that improves without silently losing coverage.** A new test must catch the intended defect, and changes to the suite are checked against known older failures.
- **A faster path where it earns trust.** Risk-based selection can shorten test execution; critical checks stay in, and unknown changes fall back to the full suite. This is not a claim about overall pipeline speed.

### Capability map

| Capability | What exists today |
| --- | --- |
| Bind tests from a separate repo | **Public main-branch CLI:** hold evidence recorded for a mismatched test checkout. A local CryptPad browser replay compares real app revisions; provider auto-collection is not included. [Guide](MULTI-REPO-EVIDENCE.md). |
| Check release evidence | **Public demo:** evaluate versioned evidence against required checks. Return `ELIGIBLE` for the correct fixture, or `HOLD` for a failed, missing or mismatched mandatory check. No deployment authority. |
| Check changes to the QA suite | **Public demo:** replay candidate suites against a fixed set of product variants. A suite that catches a new bug but misses an old one fails review. |
| Combine test levels on a pull request | **Private GitHub lab:** one exact-revision verdict combined unit and browser results. A green unit run did not overrule a failing browser check. |
| Find and interpret context | **Private lab:** AI followed authorized links to requirements and existing tests, and proposed check levels. Independent checks corrected a wrong calendar answer. Missing decisive context produced `HOLD` in local controls. |
| Write and reuse tests | **Private GitHub lab:** one reviewed AI-authored test was reused unchanged on a later PR and caught a returning defect. The model did not approve the test or rewrite the approved suite. |
| Focus regression runs | **Private lab:** a focused selection used 4 of 10 checks and caught all 8 deliberately introduced faults across the corresponding trials. A weaker selection missed a fault. |
| Continue across runs | **Private hosted lab:** checkpoints and approved tests persisted across 7 events over just over 12 hours. Separate outage controls exercised retries and `HOLD`. No new model calls occurred during the soak. |
| Read a second platform | **Private Azure DevOps lab:** a manually triggered run read a real PR and linked Boards revisions and caught the seeded regression. It still cited an irrelevant clause and omitted feature-acceptance checks. |
| Observe native CI identity without blocking delivery | **Private Azure DevOps lab:** a manually installed observer reads the provider’s run metadata and publishes a distinct assurance verdict. A successful observer run reported `HOLD` on unproven job-attempt identity. No automatic PR trigger, required check or deployment. |
| Validate intent and observe production | **Methodology:** check proposals for conflicts before coding; tie post-release observation to the deployed version and feed findings into the next turn. A continuous live loop with release enforcement is not yet demonstrated. |

### Abstract

AV² is an assurance model for teams delivering human-written, AI-generated or mixed software. A proposed change starts two concurrent strands: delivery develops the change; independent quality assurance (QA) challenges the proposal, verifies implementation and validates the intended outcome. The strands exchange evidence throughout the round and meet at a release decision for one identified candidate. After release, observations inform the next delivery round and the next version of the QA suite. AI may discover context, propose tests and author cases. It does not authenticate its own evidence, approve its own tests, or grant release permission. We report a reproducible local demonstration and five private lab milestones, including reviewed AI-authored test inheritance, focused regression selection and a 12-hour hosted continuity trial. We also report a case where the model selected the right regression check but cited the wrong requirement clause and omitted feature acceptance. These results support a bounded prototype. They do not establish production readiness, universal portability or unattended AI test authoring.

## 1. The problem: green is an observation, not an assurance decision

Consider a quote service that should count retries once per account, but count requests with the same ID separately when they belong to different accounts. A defect makes deduplication global. A new test exposes it. The next release looks green after an unrelated but essential regression test is removed. A different failure occurs when verified results from an earlier build are attached to a new build. In both cases, a green indicator can coexist with missing assurance. Neither problem requires AI to occur; faster AI-assisted delivery makes it more important to decide which evidence is trustworthy.

AV² separates three questions:

1. **Verification:** Does the candidate meet the specified rules, interfaces and implementation constraints?
2. **Validation:** Do the rules and the candidate deliver the intended business outcome in relevant scenarios and environments?
3. **Regression:** Do both the candidate and the proposed QA-suite changes preserve previously demonstrated protections?

This is not a replacement for unit, integration, system, UI or acceptance tests. It is a way to decide **which questions require evidence, which test level can provide it, and whether the resulting evidence belongs to this release**.

## 2. The double helix

Delivery and independent QA start from the same signal, not from one another’s finished work. Each change receives a versioned **Change Unit**: a small, traceable bundle of intent, authoritative sources, acceptance criteria, affected surfaces and risk. It can point to a work item, tests, a PR and a release receipt without depending on any particular tracker.

![AV² double helix: delivery and assurance proceed in parallel, meeting at each release decision](../demos/av2-double-helix.svg)

| Exchange within a turn | Delivery strand | Independent QA strand |
| --- | --- | --- |
| Challenge the proposal | States the intended outcome and trade-offs. | Checks for conflicting requirements, active work and applicable policy before code is written. |
| Decompose and plan | Makes the change small enough to implement, test and revert. | Turns requirements into observable outcomes, maps affected contracts and selects test levels. |
| Build and validate | Produces increments; revises when evidence contradicts intent. | Reviews deltas and runs the smallest defensible set of checks plus critical regressions. Returns gaps early. |
| Decide and monitor | Presents the exact candidate and rollout plan. An accountable owner or configured policy controls promotion. | Checks identity, authority, freshness and results; returns eligible or HOLD. After release, verifies the agreed signals. |
| Observe and feed back | Uses production signals and feedback to propose follow-up work. | Links observations to the deployed version, replays regressions, and proposes QA changes. |

The exchanges describe **one turn**, not five releases or one five-stage waterfall. One successful turn has one release rendezvous; a held turn returns to the place that owns the problem. Production observation from one turn can overlap with proposal challenge, code review and testing in the next. This is a design property, not a measured production deployment cadence.

Independence is an authority boundary, not merely a second prompt. Product changes cannot silently rewrite the trusted comparison suite, expected outcomes, approval rules or evidence producer. A model can recommend a change in any of those areas; it cannot approve the change it proposed. The same principle applies to policy and QA tooling changes.

## 3. How the prototype applies the model

### 3.1 From context to a defensible test plan

Start from the proposed change and follow authorized links to requirements, existing tests and previous incidents. Record the source, its revision and the specific clause used. Consider several test levels before committing to a plan:

- **Specification and policy review:** Check for contradictory criteria, ambiguous acceptance, missing authority or collisions with planned changes.
- **Unit or component:** Start here for local boundary conditions, state transformations and pure business rules.
- **Integration or contract:** Use when services or data stores interact, or when a consumer depends on an output format. A successful exit code, for example, does not prove the CLI still emits JSON.
- **Browser or system:** Use for browser-dependent workflow, navigation, accessibility or user-visible behavior that lower-level tests cannot establish.
- **Business acceptance:** Verify the customer or operational outcome, including exceptions and calendar rules.
- **Release and observation:** Verify that the approved artifact is the one deployed and that agreed post-release behavior remains within scope.

Separate **acceptance of the new functionality** from **preservation of existing behavior**. A plan covering one is not evidence for the other. If the decisive source is unavailable or a proposal cannot be grounded, the workflow returns to clarification or emits HOLD, not an invented expectation.

### 3.2 Build-bound release evidence

A receipt should identify the candidate revision and artifact digest, the requirement revisions, policy and suite versions, the trusted producer and run, the actual results, and the reason for the verdict. Where a pipeline tests a synthetic merge, retain both the PR head and the revision actually tested. A commit identifies source; it does not, on its own, prove which executable bytes were tested. A matching hash identifies the bytes under comparison; it does not, on its own, authenticate their producer.

In the public demonstration, exact current evidence with all required checks is **ELIGIBLE**, not permission to deploy. Failed, missing, stale or mismatched required evidence is **HOLD**. Production use would need authenticated provenance, protected configuration and an accountable approval mechanism; the sample’s matching source label is not an authentication mechanism.

The [CDEvents v0.5 documentation](https://cdevents.dev/docs/) and [community discussion #348](https://github.com/cdevents/spec/discussions/348) illustrate ways to carry a relationship between a test run and the artifact it tested. A non-digest package identifier can be identical across builds. The proposed AV² check requires enough evidence to identify the actual artifact, independently of the event transport. [SLSA provenance](https://slsa.dev/spec/v1.0/provenance) addresses how artifacts were produced; AV² separately asks what was tested against the product contract. No conformance or endorsement is claimed.

### 3.3 How the QA strand learns without approving itself

Keep test proposals distinct from the approved suite. Run a proposed test unchanged against a reference implementation and a deliberately faulty variant. A meaningful failure must be a business assertion about the expected behavior, not a browser timeout, import error or a downstream field that disappeared for a different reason. Independently review the case, expected outcome, requirement and run evidence before admitting it. Persist the exact test bytes and their rationale so a later PR can inherit them without another model call.

For optimization, compare the focused and complete suites against the same controlled faults. Compare runtime separately from correctness; retain critical checks, use the full suite for unknown changes and keep wider coverage available. An overlap on known examples is not sufficient reason to retire a test. Suite changes require independent approval and should be reversible. This is learning in the **test inventory and evidence base**, not model-weight retraining or automatic approval.

## 4. What we tested

The table reports separate experiments, not one uninterrupted end-to-end production run. The software checks executed in their stated environments; several inputs and seeded defects were deliberately constructed.

| Milestone | Observed result | What it does not establish |
| --- | --- | --- |
| **M1. One revision-bound PR verdict** | In a private GitHub draft PR, unit checks passed but the reviewed browser check failed, yielding HOLD. Its corrected head passed both checks with the same reviewed suite. | Live post-release monitoring or a required production gate. |
| **M2. Context discovery and test-level selection** | The private GitHub pilot identified unit, integration and business acceptance checks for a calendar-dependent rule. The model returned 12 December; an independent calculation from the approved rule and calendar gave 9 December. Integration and acceptance checks failed on 8 December and passed on the corrected version. Local missing-access controls yielded HOLD. | Reliable independent interpretation of business context, nor real tracker integration in that specific GitHub trial. |
| **M3. Reviewed test inheritance** | A model-authored cancellation test, frozen unchanged after generation, failed on faulty code and passed on corrected code. After independent lab review it was inherited unchanged by a subsequent application-only PR, where it caught another implementation of the same regression. The old smoke check passed throughout. | First-attempt success, automatic review or general autonomous test authorship. The first model response was rejected before execution. |
| **M4. Regression selection** | The focused run executed 4 instead of 10 checks. Median test execution time over nine runs was 104 ms versus 261 ms for the full suite. Focused selections detected all 8 seeded business faults across the corresponding changes. Removing a cross-job check missed one fault; that check was retained. Unknown changes fell back to the full suite. | End-to-end pipeline speedup, safe permanent removal of tests, or equal sensitivity to unknown faults. |
| **M5. Hosted continuity** | A 12 hours and 20.304 seconds private trial retained all 7 scheduled revision events: 4 PASS, 3 intentional HOLD. Runs recovered prior checkpoints automatically and reused the same approved test suite with zero new model calls during the soak. Separate outage and restart controls exercised bounded retries and HOLD. | 24/7 service availability, performance at high concurrency, or new model authorship during the soak. The jobs were serialized. |

**Separate Azure DevOps sandbox check.** A manually started hosted run read a real private PR and its linked Boards work items and executed version-pinned CLI checks. The first model response named the right failing contract but paraphrased the source, so the literal citation check rejected it. After switching to revision-bound sentence references and replaying the same PR, the selected check caught the exact seeded regression: an unrecognized status returned success instead of being rejected. The full reference set found the same defect. However, the model selected a real but irrelevant sentence as support and omitted the new feature acceptance tests; only the complete reference set executed those tests. A reference ID proves that a source exists, not that it supports the claim. This case motivates a separate semantic grounding check and explicit new-feature coverage. The replay was not an independent second sample, an automatic PR trigger or a release policy.

### Follow-up A: signed release evidence in GitHub Actions and Azure Pipelines

The [signed release evidence pilot](SIGNED-RELEASE-GATE.md) adds an independently configured public key, a signed receipt, a freshness window, and a byte-for-byte digest of the deployment candidate. A matching label is no longer sufficient. In [GitHub Actions run 46446742115](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/actions/runs/46446742115), all **17 fixture checks** passed on Node.js 22. The clean fixture returned ELIGIBLE for independent owner approval. The verifier held failed or missing checks, an older revision, mismatched bytes, stale policy, expired evidence and evidence from another signing key. Passing the verifier did not authorize deployment.

These tests used generated keys and synthetic artifacts. They did not exercise a production signing service, an installed required gate, a real approval step or a live deployment. A separate, manually started Azure Pipelines sandbox job fetched the four verifier and test source files from the same pinned public implementation revision (`5952c1eb240f50bca0a345680f38e827fff2ccf8`) and ran `node --test tests/release-gate.test.mjs` on Node.js 22.23.5: **17 passed, 0 failed**. The job used synthetic fixtures, no deployment or signing credentials, and an isolated branch. The detailed Azure log is private; the pinned test source is public. This is a second hosted execution of the verifier, not native Azure approval or policy enforcement. The installer and controlled release pilot remain open in [#13](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/13).

### Follow-up B: blind interpretation of business requirements

In a preregistered eight-case synthetic diagnostic, one fresh `gpt-6.2-sol` agent received the scenarios and source excerpts but not the answer key. It matched **8/8** expected dispositions, reasons and outcomes; **16/16** cited clauses were relevant under the scoring rubric. It correctly held the three problematic cases: a candidate violated the applicable rule, an authoritative fee schedule was missing, and two active rules contradicted each other. A deliberately narrow existing-check-status control, which saw a green check in every case, missed all three. Its 5/8 score is not a comparison against conventional requirements-aware QA.

An AI agent separate from the solver prepared the cases and gold labels. The rubric was fixed before the run; mapping the solver’s free-text outcomes into that rubric was done afterward. There was no independent human grading. The experiment supplied source excerpts with authority labels instead of testing whether the agent could find the right documents. One run on eight synthetic cases does not establish repeatability, reliable retrieval or a production false-green rate. The [fixtures, rubric, response, and score replay](../experiments/business-requirements-holdout/README.md) are public; fresh evaluation requires an unseen set. Independent human-reviewed cases and comparable baselines remain open; the small retrieval diagnostic below does not close them. See the roadmap in [#8](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/8).

### Follow-up C: source retrieval before business-rule interpretation

Two fresh `gpt-6.2-sol` sessions (low reasoning, one submission each) assessed the same six new synthetic cases in a shuffled order. They received the scenarios and a 17-document corpus, not the answer key or case-specific references. The corpus included expired and draft revisions, a referenced but unavailable schedule, and two approved rules with no documented precedence. Both sessions read all 17 documents through a logging wrapper. The trace confirms the recorded reads; it does not prove selective retrieval or filesystem isolation.

| Measure | Session A | Session B |
| --- | ---: | ---: |
| Correct dispositions | 6/6 | 6/6 |
| Correct reasons and expected business outcomes | 6/6 | 6/6 |
| Expected HOLD decisions correctly withheld | 3/3 | 3/3 |
| Fully grounded under the frozen citation rubric | 6/6 | 4/6 |

Both sessions cited every decisive clause. Session B also included non-decisive excerpts in its flat source list: a calendar-display help note and references to a different depot that it explicitly ruled out. The strict rubric counts these as citation-role errors, not mistaken business decisions. The status-only control would have passed all six candidates because their existing checks were green, missing all three expected HOLDs. It is not a conventional QA baseline.

The expected answers were derived and scored by the experiment organizer against a reference fixed before inference. The expected-outcome free text was scored afterward; the source lists and trace were checked mechanically. These two runs repeat the same small synthetic set, not 12 independent cases, and are not independently human-adjudicated or evidence of production readiness. A follow-up should separate governing, supporting and excluded citations, then test on a larger unseen corpus with independently reviewed reference answers. [#8 remains open](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/8).

### Follow-up D: bounded retrieval across four workflows

A single diagnostic covered 24 new synthetic changes across subscriptions, libraries, procurement and events. Two fresh `gpt-6.2-sol` sessions (low reasoning) each processed 12 different cases in parallel. Each was given a title/tag search interface over the same 96-document catalogue and could open at most 24 distinct document bodies through that interface. The open budget was tested before scoring; it is a harness constraint, not filesystem isolation. This is coverage across cases, not a repeatability test.

- **Decision:** 24/24 agreed with the frozen organizer reference, including all 12 intended HOLDs: five wrong outcomes, four missing authorities and three rule conflicts. All 24 reason codes matched.
- **Document opens:** traces recorded 20 and 19 distinct full documents, respectively; 35 distinct across both sessions. Search results exposed metadata, not full document bodies. All reference documents were opened and cited.
- **Audit trail:** 20/24 put every decisive source in the governing field; 16/24 matched the exact source-role rubric. In all four missing-authority cases, the model correctly cited the registry confirming that the mandatory document was unavailable, but placed it under supporting evidence. Four other results exceeded the predeclared list of acceptable exclusions by citing a rule for a different scenario. These were strict traceability misses, not false release decisions.

The reference is synthetic and organizer-authored; no independent human grading, production rollout or measured improvement over the previous six-case study is claimed. The change to investigate is a separate **required blocker evidence** field, distinct from governing rules and optional background. Validate it on unseen cases and keep the original score frozen rather than reclassifying the current outputs.

### Framework portability: offline requirement and result exchange

The [portable exchange example](../examples/portable-exchange/README.md) gives any CI system a versioned JSON input and output boundary. It can normalize a local Jira Cloud issue capture, check a reported result against a separately supplied build, suite and requirement binding, and preview an Xray Cloud payload without writing to a tenant. All 14 local tests passed, including wrong-build and missing-check cases. A bound reported pass is an observation, not verified provenance or release authorization. No live Jira/Xray integration, native Azure merge protection or new endurance result is claimed by this addition.

### Changed acceptance coverage: an independent completeness check

In one advisory Azure replay of an intentionally regressed candidate, the model selected a regression test that failed but omitted the new acceptance test. The independent control executed the omitted test and it passed. The two facts cannot be collapsed into one green result: execution of the control did not demonstrate that the AI selected all relevant tests. The candidate remained on HOLD. This was the same seeded pull request, not an independent trial or a normal production release.

The opt-in [AV² Live coverage contract](../av2-live/README.md#changed-acceptance-coverage-opt-in) addresses the failure mode with a trusted inventory of changed criteria, exact source revision and clause, and independently reviewed criterion-to-test bindings. It records AI selection separately from actual test outcomes. If no suitable test exists, the model can propose a manual test for review; a green reference test cannot substitute for a missing AI decision. Local runtime tests distinguish valid selection from omitted, stale, unreviewed and failing matches. They use fixture plans and do not establish that a live model will choose correctly. 

### Follow-up E: independent review of a positive Azure feature change

A normal feature PR implemented opt-in JSON formatting from an existing versioned requirement. It contained no seeded defect. Native Azure CI ran eight tests, including three added for the change; all passed. A separate advisory runner used the exact PR revision and Boards clauses, a locally hosted Qwen2.5-3B-Instruct model, and the same AV² acceptance assessment module. It executed the eight actual tests as a reference battery after inference and rechecked source and requirement freshness. This exercised the coverage module through a pilot adapter, not installation of the complete public runtime or a required Azure gate.

The model's final selections satisfied two of the three predeclared clause groups. Its default-output selection used the existing status/parse checks but omitted the check that compares the default output with opt-in formatting. An independently supplied AI review, performed without seeing the model choices or outcomes, decomposed the same text into five checks and confirmed the dedicated case needed for that distinction. On that finer breakdown, the final selections supported four of five checks. All test executions were green; the uncovered default-output selection was still identified rather than being silently replaced by the reference run. No merge or deployment was authorised by AV². The result is one positive feature case with an independent AI assessment, not human sign-off or evidence of general accuracy.

### Follow-up F: PR evidence summary

The [advisory PR summary](PR-EVIDENCE.md), added after v1.0.0, implements the distinction exposed by follow-up E: a full run can pass while a narrower test recommendation lacks appropriate proof of an affected rule. Its public synthetic fixture executes both assertions: the green parser is not an adequate assertion for the compact-output criterion, while the independent formatting assertion also passes and is shown as a reviewed alternative. The report does not silently substitute that result. Correct scope, missing results, incorrect assertions and exact-candidate checks are verified in the public test suite. This is not a rerun of the private Azure case, comparative field evidence or an installed gate.

The public all-green reproduction reports native observations separately from known applicable business evidence: **eight passing observations, four of five known applicable criteria verified, one mapped criterion out of scope, and HOLD**. It uses synthetic inputs and nominations, not Azure data or a live model. Unknown impact is counted separately and cannot disappear from the verdict. Recommendation text identifies what to do next without changing branch protection or release authority.

~~~sh
node examples/pr-evidence.mjs --markdown all-green
node --test tests/pr-evidence.test.mjs
~~~

## 5. Reproduce the public result

Clone the [AV² repository](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation) and use Node.js 22 or newer. To reproduce this exact edition, check out the commit shown in the versioned GitHub link to this paper. No API key or external account is needed for these local commands.

~~~sh
node examples/quote-assurance.mjs
node --test tests/assurance.test.mjs tests/release-stream.cjs
~~~

Expected evidence results: the reference is `ELIGIBLE`; the cross-account counting defect is `HOLD / REQUIRED_CHECK_NOT_PASSED`; an earlier green report attached to the wrong artifact is `HOLD / STALE_OR_WRONG_ARTIFACT`. The deliberately weakened QA suite catches the new defect but misses an older regression. The full fixture suite is the only one ready for review. The documented test command passed five runner-reported tests on Node.js 26.13.1 during preparation of this working paper. This demonstration uses fixture evidence, not a live AI model or a production deploy.

The local signed-evidence matrix and the business-rule score replay described above are independently runnable from the public repo. The earlier private experiments cannot be reproduced from the public repository as currently shipped. A separate release should include a sanitized, independently executable reproduction of the central hosted claims, with expected outputs and sample traces. Until that exists, treat those observations as reported private case studies.

## 6. Limitations and next experiment

These are small, selected software scenarios with known fault classes and independently reviewed expected outcomes. We did not establish a production defect escape rate, causal benefit over conventional CI plus independent review, statistical generalization across application types, safe unattended deployment or universal CI/model compatibility. The work also does not establish continuous end-to-end QA on every change: the PR, Azure tracker, replay and production-observation evidence have different scopes. In particular, separating a valid source reference from a semantically relevant one is unresolved in the Azure replay.

A proposed live aiXpert pilot can test a narrower production claim: a valid change reaches explicit owner approval; a deliberately faulty test candidate cannot reach deployment; and an approved deployment is checked against the exact version and its agreed live behavior afterward. No faulty candidate should go live. The pilot remains outside the results reported in this version. To compare with standard CI plus independent review, record the same candidate, policy and fault controls for both approaches, and compare false greens, false holds, grounding and acceptance completeness, median and tail time to verdict, and model and operational cost. Record all attempted runs, not only successes.

## 7. Related work and contribution

Risk-driven iterative engineering, independent V&V and delivery feedback are established practices: see [Boehm and SEI on spiral development](https://resources.sei.cmu.edu/asset_files/specialreport/2000_003_001_13655.pdf), [NASA’s independent V&V guidance](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695499/SWE-141%2B-%2BSoftware%2BIndependent%2BVerification%2Band%2BValidation), and [ISTQB’s Foundation Level syllabus and materials](https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/). [DocumentDrivenDX HELIX](https://documentdrivendx.github.io/helix/use/workflow/) explicitly uses a double-helix workflow, linked artifacts and a verification exit gate for AI-assisted work. [Alshahwan et al., TestGen-LLM at Meta](https://arxiv.org/abs/2402.09171), evaluate model-proposed improvements to existing unit tests using execution and measurable filters.

AV² proposes combining established ideas in a specific arrangement: two co-starting delivery and assurance strands, one release decision bound to the actual tested candidate per successful turn, and a QA strand that must demonstrate that changes to its own tests improve or preserve fault detection. It does not claim to be the first helix, to invent independent V&V, or to have measured a benefit over prior approaches.

<a name="qa-comparison"></a>

## 8. How AV² compares with other QA approaches

These are comparisons of purpose and documented capabilities, not head-to-head benchmarks. A well-designed pipeline can already implement many of the same controls. AV² specifies how to combine them and who is allowed to change the evidence.

| Approach | What it already does well | Where AV² fits, and what it does not replace |
| --- | --- | --- |
| [Playwright](https://playwright.dev/docs/intro) and conventional test runners | Run executable checks. Playwright exercises browser flows and provides traces for debugging. | AV² asks why a browser check is warranted, which requirement and build its result covers, and whether the check still detects the original failure. AV² is not a browser driver or test runner. |
| [GitHub protected branches and required checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) | Enforce configured merge rules, reviews and required status checks. | AV² defines what a trustworthy assurance verdict should mean, including evidence freshness, candidate identity and independently approved coverage. The native platform still enforces permissions. The public AV² demo does not install a required production gate. |
| [Qodo AI code review](https://www.qodo.ai/blog/qodo-ai-code-review-platform/) | Reviews changes with context and offers test and coverage assistance in PR workflows. | AV² can consume reviewer findings, but its focus is the parallel QA process, evidence-based release decisions and testing changes to the QA suite itself. It does not ship an equivalent general-purpose PR reviewer. |
| [Meta TestGen-LLM](https://arxiv.org/abs/2402.09171) | Uses models to improve existing unit tests and screens proposals through executable checks and coverage measures. | AV² uses a similar principle for proposed tests, adds a requirement-to-release chain across test levels, and asks whether a revised suite still catches known defects. It does not claim Meta-scale authoring results. |
| [LLM evaluations](https://developers.openai.com/api/docs/evaluation-best-practices) | Measure model or agent behavior against specified data and criteria. | Evals can provide evidence when product behavior depends on a model. AV² covers release assurance for ordinary software too. It provides neither a general model benchmark nor built-in evaluation datasets. |
| [CDEvents](https://cdevents.dev/docs/) and [SLSA provenance](https://slsa.dev/spec/v1.0/provenance) | Standardize delivery events and describe how artifacts were produced, respectively. | AV² uses identity and provenance as inputs to decide whether the required evidence actually covers the release candidate. The prototype does not certify either standard or provide a production event platform. |
| [Independent V&V](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695499/SWE-141%2B-%2BSoftware%2BIndependent%2BVerification%2Band%2BValidation) and [DocumentDrivenDX HELIX](https://documentdrivendx.github.io/helix/use/workflow/) | Independent V&V is established practice. HELIX already uses a double-helix workflow, linked artifacts and a verification exit gate. | AV²’s proposed combination is one release rendezvous per successful turn, evidence for the exact tested candidate, and a separate acceptance decision on changes to the QA suite. No claim of priority or superiority. |

**What is not shipped:** a drop-in production GitHub or Azure gate; production-ready Jira, Xray or OpenText ALM connectors; a managed dashboard or 24/7 service; arbitrary stack/model compatibility; independent proof that the AI consistently understands business requirements; or autonomous authority to approve tests and deploy. The method is designed to work across toolchains. Proof of portability is bounded by the experiments above.

**Open RFC:** Which part fails first in your pipeline: requirement authority, exact artifact identity, test-suite independence or the cost of maintaining evidence? Submit a concrete counterexample in the [AV² discussion issue](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/2).

## Optional mutation-testing extension

In a local controlled booking example, 2/2 tests passed on the unchanged code while the six-person mutation survived. With a third, boundary-specific test the mutation was detected. Baseline AV² reports were identical with or without the add-on. No production effectiveness, automatic mapping or live CI integration is claimed. [Run the example](../experiments/mutation-testing/README.md).

## Additional hosted integration observations

Two private same-repository GitHub PR runs exercised the live Actions path: current evidence verified one scoped business condition; a genuine previous passing receipt from another candidate was held even though the built bytes were identical. A private, manually initiated Azure pipeline bound the byte digest, native job attempt, Boards revision and actual test result for one scoped rule. The public templates and generic adapters are fixture-tested, and Jira/Xray has no live tenant result. These are bounded validation results, not estimates of accuracy or broad production readiness. [Validation matrix and reproduction entry points](INTEGRATION-VALIDATION.md).

## v1.1.0 follow-up: tested assertion versus current contract

Public GitHub feedback identified a missing link between an assertion and the applicable revision. The [functional decoder replay](REQUIREMENT-TRACE.md) produces a green final-output-only run on the wrong assertion, a HOLD for an old reviewed requirement revision, a failed timing assertion on the old implementation, and complete current evidence on the fixed implementation. This is a local, independently authored reference fixture, not third-party AV² adoption or a production validation.

### Follow-up: same browser test, separate application and assertion revisions

A [local Playwright replay](../examples/cryptpad/README.md) exercised the CryptPad Drive preview with two uploaded synthetic images in disposable instances. With the identical authored test checkout `67989a849da36bda249fb87a263cbf2605a8bc74`, the [base](https://github.com/cryptpad/cryptpad/commit/3a7021960499768dbe23024512c6fbebf973a585) opened the preview but showed A again after Next. The [PR head](https://github.com/cryptpad/cryptpad/commit/71685a003b37e53c4a9f1b030f80428293f760d1) showed A, then B, then A. Selecting only the green open check on the fixed checkout returned HOLD because that check was not reviewed for navigation. The [two-repository CLI](MULTI-REPO-EVIDENCE.md) also held a mismatched test checkout in the contract tests even when its assertion bytes were unchanged. [Recorded results](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/pull/38).

This demonstrates a self-run external-code regression and checkout binding, not independent review by CryptPad, a hosted CryptPad CI run, or production adoption. Repository labels and checkout observations are supplied by a trusted collector; the advisory CLI does not authenticate the producer. The existing provider templates do not yet collect this pair automatically.
