# Local evidence of the AV² QA loop

The operator created a disposable Git checkout containing a small checkout application, an independent acceptance spec and one existing unit test. The actual build produced JSON files from three real Git commits. No production repo, hosting platform, payment or personal data was used. The business data is illustrative; the commands and decisions below really ran.

1. **Round 1, development.** The OpenAI coding assistant read a generated discovery request containing the workflow, requirements and existing test. The assistant supplied a cited model response through the vendor-neutral host protocol. The existing unit test passed; an operator-approved check for the 8,970 HUF total was retained for later runs.
2. **Round 2, development.** The requirement added a separate 1,990 HUF shipping amount. The code displayed 199 HUF while the total was still correct. The same AI host read fresh excerpts, tracked the existing protection and proposed a new shipping check. The original checks both passed. On the final runtime replay, the new check failed in shadow against the candidate and paused development QA immediately. The operator reviewed and added the check; it did not become policy automatically.
3. **CI-equivalent local command.** All old checks passed; the added shipping check failed against the built bytes. AV² wrote a HOLD, returned exit 2, and blocked a retry until an explicit operator resume.
4. **Fixed commit.** A newly built artifact passed the existing test plus both regressions. The matching receipt verified. Appending one newline to the artifact made the same receipt stale and verification returned HOLD. The monitor command ran against the restored local bytes.

The AI author of the two plans was the assistant running this implementation, not a deployed unattended service. The host label is declarative. Ollama and hosted CI were not used in this proof. Automated tests use deterministic plan fixtures to exercise behavior separately; fixture results are not AI claims.


## Hosted GitHub Actions proof (0.2)

[Verified push-triggered Actions run](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/actions/runs/46268646488). On a hosted Linux runner, the script built the synthetic checkout, tested and fingerprinted its produced JSON, rejected the previous green evidence for a different Git commit and output, and captured a real exit 2 for the bad candidate. A second process refused to run until human resume. The overall proof was green because it explicitly expected and verified this HOLD. The run uploaded the PASS receipt, HOLD receipt and summary as `av2-hosted-proof`. No model ran in that hosted job; no deploy or merge requirement was enabled.

## Real local model proof (0.3)

The [machine-readable evidence](evidence/local-model-verified.json) came from a live Qwen2.5-3B-Instruct Q4_K_M model served on loopback by llama.cpp b12845, on a Linux CPU. The worker noticed both Git revisions while already running. No model reply was inserted by the test harness.

- Round 1: the model identified the missing currency check, cited the spec and proposed `order.currency = HUF`. Trial passed on the actual artifact; a pilot operator approved the check.
- Round 2: on the next Git revision, the existing total and approved currency checks both passed. The model selected the uncovered shipping key. It worded the expected output as text; AV² verified that the same value in the cited spec was explicitly declared as an integer, and ran the typed assertion. The candidate contained 199, not 1990, so the worker recorded HOLD.
- The worker was killed and restarted. The unresolved HOLD survived, without another QA round. After human promotion and explicit resume, a separate CI-mode process rejected the exact bad artifact. The fixed artifact then passed both approved regressions and the existing test, and changing one byte invalidated the good receipt.

Reproduce with an authorised local model (no model weights in the ZIP):

```sh
python3 ci/local_model_proof.py /new/empty-location --llama qwen25-qa
```

The alias must correspond to your actual localhost server. The bundled script is for a newly created synthetic project and simulates the operator's two approvals there only; do not point it at an existing checkout. The result establishes the two-round worker scenario, not general model quality, production release authority, or 24-hour availability on a user's computer.

The [Windows hosted proof](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/actions/runs/46269686416) additionally passed the native runtime tests and verified registering, actually starting and removing the Windows scheduled worker. Its model-outage case deliberately had no model and recorded no QA evidence.
