# Repeat live local-model run: promotion still blocked

Date: 2026-12-04. Same synthetic payment-retry fixture content, Qwen2.5-3B-Instruct Q4_K_M (SHA-256 `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d`), llama.cpp b12992, context 8192, six CPU threads. Runner and implementation: `f272ef31687ebfe055077eeb8ae3a730575d49c6`. [Raw receipts](results/qwen-3b-retest-2026-12-04.json).

The repeat adds allowlisted test-source mappings, constrained planner responses and explicit retrieval failure reasons. The fixture was freshly recreated; its source and artifact hashes match the first run. This comparison repeats only the original synthetic fixture, not an independent holdout.

| Scenario | Arm | Expected outcome matched? | Reason or status |
| --- | --- | --- | --- |
| reviewed | Fixed excerpts | No | ValueError |
| reviewed | Exact match | No | ValueError |
| reviewed | Agentic | No | REPEATED_RANGE |
| missing-check | Fixed excerpts | No | SOURCE_MISSING_OR_STALE |
| missing-check | Exact match | Yes | PROPOSED_GAP_TEST_NEEDS_REVIEW |
| missing-check | Agentic | No | REPEATED_RANGE |

No false green or deployment authorization. The current agentic candidate again did not exceed the simple baseline. Do not change the default. The diagnostics now show where retrieval stopped; do not infer a deeper model or provider failure from the diagnostic alone. A follow-up should compare offering the model only new, approved range choices, without weakening version checks or the independent test decision.
