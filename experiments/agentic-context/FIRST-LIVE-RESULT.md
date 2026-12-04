# First live local-model run: promotion blocked

Date: 2026-12-04. One synthetic payment retry change, commit `f61bbd7324d3f1cd2135aa812a8d8861fc11e17a`. This is a feasibility pilot, not statistical evidence or a production evaluation.

- Model: Qwen2.5-3B-Instruct Q4_K_M GGUF, SHA-256 `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d`
- Runtime: llama.cpp b12992, CPU, context 8192, six threads, temperature 0.
- Runner: `9b0041408d4737bd5acf1bb605f8d47326b383c6`. [Raw trial receipts](results/qwen-3b-2026-12-04.json).

| Scenario | Fixed excerpts | Exact lookup | Agentic retrieval |
| --- | --- | --- | --- |
| Reviewed ledger check present | HOLD, invalid structured review | HOLD, did not select the passing ledger test | HOLD, no usable retrieval decision |
| Only unrelated green check approved | HOLD, source not in excerpts | HOLD, proposed the missing ledger test (**correct**) | HOLD, no usable retrieval decision |

Exact lookup matched the expected outcome in 1/2 cases; fixed and agentic matched 0/2. All checked test invocations passed; no release was authorized. The exact arm's failure on the positive case separates the remaining test-selection problem from source retrieval. The agentic trace recorded zero accepted supplemental reads in both cases. The experiment does not expose the specific reason the retrieval response was unusable; do not infer an exact error from that status. Each arm made one model call per case because both agentic attempts stopped during planning. This does not measure typical multi-round cost.

Default stays unchanged. Before repeating: distinguish response validation failures in the retrieval trace, and test whether a model can connect reviewed check IDs to their pinned test sources. Then rerun the six cells plus a held-out case. No Azure pilot, existing CI gate, or production workflow was changed.
