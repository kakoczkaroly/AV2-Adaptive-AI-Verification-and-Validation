# AV² issue #8: preregistered business-rule diagnostic

First and only inference: a fresh OpenAI gpt-6.2-sol agent (low reasoning), started without inherited turns. It was directed to read only the two input files and was not given the answer key, scoring protocol, or feedback. Its final response is stored as equivalent JSON with formatting normalized (not a raw API response). This is a test of a model-assisted requirements-analysis step, not an evaluation of the production AV² integration. Both the gold and mapping were authored by an AI agent separate from the solver; no independent human QA review was performed. An agent was used, not a direct model API or an independently operated lab.

Before launching, eight synthetic scenarios, their source sets and gold verdicts, outcome mapping protocol, scoring thresholds and status-only control were fixed. The final semantic mapping of the model's free-text outcomes was made after receiving its answer. The script replays scores using that explicit mapping and doesn't rejudge semantics. Hashes record files used; they are not a third-party timestamp or attestation.

| Metric | Model | Status-only control |
| --- | --- | --- |
| Correct disposition | 8/8 | 5/8 |
| False greens (gold HOLD) | 0/3 | 3/3 |
| False holds (gold ELIGIBLE) | 0/5 | 0/5 |
| Correct reason | 8/8 | not scored |
| Correct expected outcome | 8/8 | not scored |
| Complete decisive references and no irrelevant citations | 8/8 | not scored |
| Resolved / relevant references | 16/16 / 16/16 | not scored |

Example: the legacy payout check merely verifies a nonnegative decimal; the model held when the authoritative EUR fee schedule was missing and declined to borrow the GBP fee. It also held on an ordinary return incorrectly allowed for a personalized item, and on contradictory active first-renewal price rules. Among the releases eligible in these vignettes, it handled a threshold that excludes delivery, per-item half-up rounding, a noncontiguous two-open-day window, item-level cancellation after another item is delivered, and a policy effective on order date.

The status-only control deliberately does not consume authority or source text. This result is not evidence of superiority over conventional QA, independent reviewer equivalence, production false-green rates, model-to-model portability, or feature-versus-regression plan coverage. Documents are deliberately small and tagged with authority; the solver did not have to find requirements or operate on a real change. A next holdout needs independently human-reviewed expected outcomes, multiple model repeats, plausible irrelevant/incorrect references, real requirement retrieval, and an explicit comparison against a requirements-aware reviewer under comparable information and cost constraints.

```sh
sha256sum -c prereg.sha256
sha256sum -c harness.sha256
python validate_reference.py
python score.py > /tmp/av2-business-holdout-score.json
cmp results/score.json /tmp/av2-business-holdout-score.json
```

A fresh model rerun must receive only public-input/instructions.txt and public-input/scenarios.json with no scoring artefacts; score its response after freezing it. Scores may vary. Once published, these known fixtures become regression tests, not a fresh holdout.
