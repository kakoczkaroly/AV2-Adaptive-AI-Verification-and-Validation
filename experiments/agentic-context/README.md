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
