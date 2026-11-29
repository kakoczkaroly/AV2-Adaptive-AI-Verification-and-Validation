# Local evidence of the AV² QA loop

The operator created a disposable Git checkout containing a small checkout application, an independent acceptance spec and one existing unit test. The actual build produced JSON files from three real Git commits. No production repo, hosting platform, payment or personal data was used. The business data is illustrative; the commands and decisions below really ran.

1. **Round 1, development.** The OpenAI coding assistant read a generated discovery request containing the workflow, requirements and existing test. The assistant supplied a cited model response through the vendor-neutral host protocol. The existing unit test passed; an operator-approved check for the 8,970 HUF total was retained for later runs.
2. **Round 2, development.** The requirement added a separate 1,990 HUF shipping amount. The code displayed 199 HUF while the total was still correct. The same AI host read fresh excerpts, tracked the existing protection and proposed a new shipping check. The original checks both passed. On the final runtime replay, the new check failed in shadow against the candidate and paused development QA immediately. The operator reviewed and added the check; it did not become policy automatically.
3. **CI-equivalent local command.** All old checks passed; the added shipping check failed against the built bytes. AV² wrote a HOLD, returned exit 2, and blocked a retry until an explicit operator resume.
4. **Fixed commit.** A newly built artifact passed the existing test plus both regressions. The matching receipt verified. Appending one newline to the artifact made the same receipt stale and verification returned HOLD. The monitor command ran against the restored local bytes.

The AI author of the two plans was the assistant running this implementation, not a deployed unattended service. The host label is declarative. Ollama and hosted CI were not used in this proof. Automated tests use deterministic plan fixtures to exercise behavior separately; fixture results are not AI claims.


## Hosted GitHub Actions proof (0.2)

[Verified push-triggered Actions run](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/actions/runs/46268646488). On a hosted Linux runner, the script built the synthetic checkout, tested and fingerprinted its produced JSON, rejected the previous green evidence for a different Git commit and output, and captured a real exit 2 for the bad candidate. A second process refused to run until human resume. The overall proof was green because it explicitly expected and verified this HOLD. The run uploaded the PASS receipt, HOLD receipt and summary as `av2-hosted-proof`. No model ran in that hosted job; no deploy or merge requirement was enabled.
