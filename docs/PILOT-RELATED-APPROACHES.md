# Related approaches: where AV² fits

AV² does not claim that independent QA, continuous testing, AI-generated cases, build provenance, or even adaptive TestOps are new. The proposal is to combine them as a repeatable, evidence-led release loop in which the assurance suite itself is reviewed and tested.

| Approach | What it contributes | What AV² asks in addition |
| --- | --- | --- |
| [ISTQB Quality in DevOps](https://atsqa.org/assets/documents/ISTQB-CT-QDO-Syllabus-v1.0-EN.pdf) | Continuous quality practices throughout delivery. | Make the independent QA strand and its evolving regression obligations explicit per candidate. |
| [Agentic TestOps research](https://www.mdpi.com/2079-9292/15/18/4059) | A research framing for adaptive orchestration and bounded autonomy. | Try one concrete, reproducible protocol for criterion mapping, version binding and regression-suite review. The scope overlaps; this is not a claim of precedence. |
| [Qodo review](https://www.qodo.ai/blog/Introducing-qodo-2.0-agentic-code-review/) and [PR test generation](https://github.com/qodo-ai/qodo-ci/blob/main/README.md) | Contextual PR review and generation of tests. | Separate proposing a check from deciding whether it truly covers a versioned criterion or can join the protected suite. |
| [Develocity Predictive Test Selection](https://docs.gradle.com/develocity/predictive-test-selection) | Uses code changes and test history to select useful tests for feedback. | Ask for business-criterion coverage explicitly, and evaluate omissions separately from successful execution. |
| [Sonar independent verification guidance](https://www.sonarsource.com/resources/library/ai-software-testing/) | Explains why AI-authored tests need independent evidence and reviews of assertion changes. | Express the same concern as two continuous strands; provide a reproducible check for dropped regression protection and a traceable acceptance report. |
| [SLSA build provenance](https://slsa.dev/spec/v1.2/build-provenance) and [CDEvents artifact identity discussion](https://github.com/cdevents/spec/discussions/348) | Build origin and event-level links to a tested artifact. | Build identity is necessary, but it does not prove that the correct business test was selected or that the QA suite retained coverage. |

No commercial head-to-head benchmark was run. This table describes emphasis, not absence of capability in other tools. Relevant prior art and counterexamples are welcome in the [pilot RFC](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/2).

## PR evidence summary: a narrower comparison

[GitHub’s check documentation](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks#handling-skipped-but-required-checks) and [Community discussion #44490](https://github.com/orgs/community/discussions/44490) show the practical problem of conditional CI. [Develocity](https://docs.gradle.com/develocity/predictive-test-selection) already reports the reason for selecting or omitting tests. [Verify Review Ship](https://github.com/cadugevaerd/spec-kit-verify-review-ship), accepted into the [Spec Kit community catalog](https://github.com/github/spec-kit/pull/3450), already requires fresh matching evidence for configured checks. Neither demand frequency nor superiority is established by these examples. The [AV² PR summary](PR-EVIDENCE.md) tests a narrower proposition: whether reviewers can more easily see when a current green result does not verify a specific changed business criterion, without replacing their tools. That proposition still needs an external, side-by-side trial.

## Mutation testing alongside AV²

StrykerJS measures whether a suite reacts to changed code. The optional AV² lab interprets one deliberately mapped mutation in business terms. It is not a competing mutation engine or a comparative benchmark. [Run the example](../experiments/mutation-testing/README.md).

## A browser runner and AV² answer different questions

[Playwright](https://playwright.dev/docs/intro) runs the browser assertions. AV² consumes their observations and can reject a green assertion as insufficient for one requirement or stale for one pair of Git checkouts. In [the CryptPad replay](../examples/cryptpad/README.md), Playwright detected A → B → A on the corrected build. AV² exposed why a weaker green open check was not evidence for navigation. Playwright and CI can already report metadata; this is a versioned QA decision using that input, not a claim that other tools cannot implement the same check.
