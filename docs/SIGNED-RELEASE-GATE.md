# Signed AV² release evidence pilot

This is a fixture-tested, provider-neutral verifier, tracked in [#13](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/13). It grants no release permissions. A pass returns **ELIGIBLE** and **INDEPENDENT_OWNER_APPROVAL**, not a deployment command. A failed, absent, expired, incorrectly signed or mismatched receipt returns **HOLD**.

```sh
node --test tests/release-gate.test.mjs
node framework/release-gate-cli.mjs policy.json target.json candidate.bin qa-receipt.json qa-receipt.sig
```

The first command creates ephemeral test keys and runs locally without external services or credentials. The CLI expects:

- **Policy**: the existing `contract`, `suite`, `source` and `expected` checks, plus a policy `id`, `maxAgeSeconds` and Ed25519 `publicKeyPem`. Provision it separately from the PR. The `policyDigest` in evidence is the SHA-256 of the UTF-8 bytes of `JSON.stringify(policy)`, so the signer and verifier must preserve policy key order in this pilot.
- **Target**: the exact tested Git revision (full lowercase commit SHA) and the expected SHA-256 digest of the candidate file. The release controller must choose both, independently of the receipt.
- **Candidate**: the actual bytes considered for release. The gate recomputes the hash. This pilot reads the input file into memory.
- **Receipt**: the existing `candidate`, `artifact`, `contract`, `suite`, `source` and `results`, plus `schema: "av2-release-evidence/v1"`, `runId`, `issuedAtMs` (UTC epoch in milliseconds), and `policyDigest`. The signature is a raw 64-byte detached Ed25519 signature over the exact receipt bytes. A new revision or policy requires newly bound evidence. A valid signature proves the pinned key signed the receipt; it does not prove the test plan was complete or the issuer configured correctly.

Exit 0 means eligible for separate approval. Exit 2 means HOLD, including unreadable inputs. Do not reuse an eligibility receipt as a deploy credential.

## CI adoption

The [GitHub fixture workflow](../.github/workflows/av2-release-gate-lab.yml) and [Azure fixture template](../examples/azure/release-gate-lab.yml) run the same test suite. The former has read-only permissions; neither carries deployment credentials or a real signing key. These fixtures test the verifier, not the security of an installed production workflow.

1. Put the verifier, policy, and candidate selection in separately controlled configuration. Run application tests and other PR code without signer keys, deployment credentials, or configuration write permissions. A trusted independent QA job must validate the results before signing.
2. Run first in advisory mode in an authorized lab. Test a known-good candidate and failed, stale, missing and mismatched evidence; verify no held candidate can reach the approval step. Exercise the native GitHub or Azure gate independently.
3. Put the accountable owner approval and deployment permissions outside AV². Recheck the exact candidate after approval and before promotion. Capture a post-deploy check for that same version. Prefer disabling the pilot or rolling back to the known-good revision over weakening required checks to force a pass.

See [GitHub branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) and [Azure environment checks](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals?view=azure-devops). Hosted signer provisioning, production enforcement, key rotation, operator overrides and live deployment verification are not part of this sample.
