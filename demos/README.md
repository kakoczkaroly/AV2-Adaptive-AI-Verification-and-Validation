# Visual demos and architecture diagrams

The diagrams answer different questions. Blue identifies development, green independent QA, and gold an exchange, feedback route or decision point. A strand crossing is not an approval. A directed arrow identifies a sender and destination; an unarrowed rung marks a shared checkpoint.

| Visual | What it shows |
| --- | --- |
| [Static system diagram (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/rendszerabra-hu.html) | PR scope, protected QA mapping and CI evidence meet in the evaluator; the report goes to a human. |
| [Low-level design (EN)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-en.html#code-architecture) · [Műszaki terv (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-hu.html#code-architecture) | Direct policy input and optional Git compilation feed the same evaluator; the evaluator produces a report, not release authority. |
| [Interactive double helix (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/architecture-hu.html) · [Offline HTML](av2-architecture-hu.html) | Follow two fictional decoder changes. The active checkpoint routes weak evidence to QA, stale evidence to CI, a real regression to development, and adequate evidence to the release owner. |
| [Inside one turn](av2-loop.html) | Start paused and step through a proposal, a defect and its revision-bound feedback. Try the regression and stale-evidence scenarios. |
| [Continuous release stream](av2-release-stream.html) | Start paused and step through overlapping rounds; holding one round does not release it or block independent ones. |
| [Double-helix overview](av2-double-helix.svg) · [Adoption roadmap](av2-adoption-roadmap.svg) | Methodology and adoption, not a workflow installed by AV². Monitoring informs later work; it does not rewind or trigger an automatic release. |
| [PR evidence diagram](av2-pr-evidence.svg) · [At a glance](av2-pr-evidence-at-a-glance.svg) | Distinguish an observed test pass from an independently verified criterion, an out-of-scope criterion and a HOLD. |
| [v1.0.0 launch art](av2-pilot-launch.svg) | Historical promotional image, not an architecture diagram. |

To view a repository HTML file, use **Download raw file** and open it in a browser. The animations do not connect to CI or run live releases. To execute tests against fixtures, use the [local prototype](../framework/README.md) or the [PR evidence CLI](../docs/PR-EVIDENCE.md).
