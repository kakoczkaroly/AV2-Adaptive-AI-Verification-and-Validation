# Local payment retry retrieval trial

This is a synthetic two-commit PR, not the Azure pilot or production. It uses
real Python checks and one locally served AI model. The current rule is already
identified in the trusted policy. The trial measures retrieval and selection of
evidence for that rule, not discovery of an unknown requirement.

Run from the repository root with Git and Python 3.11+. On Windows you can use
`py -3` in place of `python3`. First check the model name with `ollama list`.

```powershell
py -3 experiments/agentic-context/run.py --out av2-trial --model qwen2.5:3b
```

Use a new output directory. With an already-running local llama.cpp server, use
`--backend llama.cpp --model <exact server model ID>`. The runner refuses missing
or cloud Ollama model names and does not install or download a model. There is
also a `--setup-only` check that needs no model.

All arms share the same commit, source access, checks, model and evidence rules.

| Arm | Context supplied |
| --- | --- |
| Fixed | AV²'s usual file-start excerpts |
| Exact | Same excerpts plus a deterministic match to the known rule in the pinned source |
| Agentic | Same excerpts plus up to two model-guided batches of allowable ranges |

The independent assessor expects **COVERED** only when the reviewed ledger test
proves exactly one debit after two attempts. With only the passing UI check,
the desired output is **HOLD with a proposed missing test**, not a generic HOLD.
A stale source or malformed model response must not be green. The read limit is
four ranges for agentic retrieval, with at most three planner decisions; exact
search needs one range for this fixture. Calls, input bytes, time, check results,
read traces and evidence decisions are recorded in `results.json`. Keep the model
context settings unchanged across arms; record the effective context separately
if the server does not report it. Wall time includes server cold-start effects.

The test double verifies plumbing and the predeclared outcomes; it cannot tell
whether a real model finds the right evidence. This single constructed example,
in which exact matching has a strong advantage, is not a general benchmark.
The runner cannot deploy or change GitHub or Azure settings.

## Promotion criteria

Do not change the default from the test double or from a technical CI pass. Freeze each case and its independent expected outcome before inference. Use the same candidate, model version, effective context, allowed sources, reviewed tests and evaluation rubric across all arms. Run the initial payment fixture and at least one held-out representative change with a different context layout. Include a relevant reviewed test and separate controls where the rule or its matching proof is unavailable. Save the raw receipts and independent assessment.

Promote only if the agentic arm is at least as accurate as the stronger of fixed and exact retrieval on matched cases, has no additional false green or incorrect HOLD, and does not regress any required guardrail. Track calls and end-to-end latency and compare them with the rollout's agreed budget. A malformed response, wrong revision, irrelevant green test, missing proof or missing model cannot authorize a release. This is a bounded validation, not a statistical guarantee across tools or models.

If the gate passes, first enable the mode in one approved advisory workflow and keep the existing policy as rollback. Only promote the tested scope; release enforcement and deployment authority remain separate decisions. Keep historical lab evidence unchanged. Until a real result is recorded, status is **not evaluated**, not pass or fail.

## Current outcome

The [first Qwen 3B run](FIRST-LIVE-RESULT.md) did not pass the promotion gate. Keep the current default.
