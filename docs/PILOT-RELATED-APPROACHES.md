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

