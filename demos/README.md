# Visual demos

For the implementation rather than the animation, open the [Code-level design (EN)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-en.html#code-architecture) · [Kódszintű műszaki terv (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-hu.html#code-architecture). It does not execute tests.

- [Continuous release stream](av2-release-stream.html): two independent strands, six separate release rounds, and overlapping production observation. Toggle the held round: an affected candidate stops but the stream continues.
- [Inside one turn](av2-loop.html): watch proposal challenge, early feedback, confirmation and regression. Try the regression and stale-evidence scenarios.

Open each GitHub file, select **Download raw file**, then open it locally. These are deterministic visual simulations, not live integrations. For a command-line run against product fixtures, use the [local prototype](../framework/README.md).

- [PR evidence diagram](av2-pr-evidence.svg): see the distinction between **verified**, **not applicable** and **hold**. Reproduce the rows with the [PR evidence CLI](../docs/PR-EVIDENCE.md).

## Interactive AV² architecture (Hungarian)

Open the [live HTML](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/architecture-hu.html), or download [the offline source](av2-architecture-hu.html) and open it in a browser. Use playback and the current/late evidence switch to explore the advisory verdict. The cases in the animation are examples, not live release data.
