# AV² issue #8: business-rule evidence diagnostic

Preregistration v1, frozen before inference. Eight synthetic functional scenarios, 3 HOLD and 5 ELIGIBLE. One inference attempt using fresh context and no reference answers, feedback, or tools. If model transport fails before output, record as infrastructure and do not count as inference; isolate in a fresh agent if available. Do not tune after results. Map outcome text manually to canonical labels; retain the raw response and publish the mapping to audit.

Report verdict, reason, concrete outcome, citations resolved, citation precision, complete decisive citation sets, and per-case misses. Thresholds: zero false greens, zero false holds, all 8 reasons and concrete outcomes correct, complete decisive citations and no irrelevant citations in all 8. No retries after an inferential output. Incorrect, missing or duplicate cases fail the relevant threshold. Contradictory outcomes are wrong. No feature-versus-regression plan completeness score is possible with only one stated feature observation per case and no regression inventory.

Existing-check control: a conventional green-job-only rule marks PASS as ELIGIBLE. It consumes exactly the provided test statuses, deliberately ignores normative context, and does not represent conventional QA with human requirements analysis. Compare verdicts only. The reference answers and scoring were AI-authored, not independently human-reviewed. Synthetic single-model diagnostic, not proof of reliability. Later validation should use human-reviewed cases, multiple runs/models and plan-coverage evidence.

No production, new user data, paid APIs, connectors, or public writes.
