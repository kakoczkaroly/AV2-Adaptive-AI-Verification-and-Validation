# Versioned requirement evidence (AV² v1.1.0)

A green run says that the code matched the test. AV² can now check separately whether the selected assertion was **independently reviewed for the exact contract in the tested commit**. An assertion with the right label can still test the wrong behaviour.

## Try it in under a minute

With Git and Node.js 22+:

```sh
node examples/requirement-trace/replay.mjs
node --test tests/requirement-trace.test.mjs
```

The replay builds a temporary Git repository and runs real Node tests against two independently authored decoder implementations. Inspired by public GitHub feedback about Caesura #8, it does not copy upstream source or claim that contributors ran AV².

| Observation | Expected AV² result |
| --- | --- |
| The final-output assertion passes under the original, final-output-only contract | EVIDENCE_COMPLETE for that historical contract |
| That same green result is submitted today with the old approved contract digest | HOLD: REQUIREMENT_REVISION_MISMATCH |
| Every executed test is green, but the selected final-output assertion was not reviewed for timing | HOLD: UNREVIEWED_SELECTION |
| The same-call assertion runs against the implementation that waits until flush | HOLD: TEST_FAIL |
| Current timing assertion passes; valid split prefix and flush controls pass | EVIDENCE_COMPLETE, advisory only |
| An older run is attached to the new candidate | HOLD: WRONG_CANDIDATE |

## Adopt on one PR

1. **One source of truth.** Give the requirement a stable ID such as `UTF8-STREAM-01`. Put its short wording in one tracked Markdown file with the heading `# UTF8-STREAM-01`. This preview uses one short UTF-8 file per criterion (maximum 1,000 characters after trimming). Do not duplicate the wording in the registry. The exact Git checkout and file SHA-256 identify what was reviewed; no manual revision counter. Any byte edit invalidates an old review, even cosmetic edits.
2. **Mark the assertion, not only the test name.** Put `// av2:UTF8-STREAM-01` on its own line immediately before the specific assertion. This preview recognizes the explicit JS-style line marker; it checks location and pins the whole tracked test file, not just the line. It does not parse the assertion or infer its meaning. Use distinct named tests if several assertions need distinct observations.
3. **Review independently.** A reviewer checks whether the assertion distinguishes correct from incorrect behaviour, preferably by observing it fail before the fix. Record the approved source hashes, path and one-based marker line in a protected registry **outside candidate control**. A new review is required when the contract or test bytes change. The workflow must not treat a PR author’s edits, an AI proposal, or a marker as review approval.
4. **Capture current CI evidence.** The PR head and tested checkout can differ; retain both, the artifact digest, and the named CI result containing the actually tested file hash. Compile the policy in the trusted collector against the tested commit, and bind the plan and run to its digest. Empty, skipped, failing, stale or unmapped evidence does not become green.

Registry JSON fields (hashes are shown as placeholders):

```json
{
  "version": 1,
  "source": "local-ci",
  "suite": "decoder",
  "criteria": [{
    "id": "UTF8-STREAM-01",
    "contract": "docs/decoder-contract.md",
    "scope": ["decoder.mjs"],
    "reviews": [{
      "test": "timing.test.mjs",
      "file": "timing.test.mjs",
      "markerLine": 6,
      "requirementSha256": "<64 lowercase hex characters>",
      "testSha256": "<64 lowercase hex characters>",
      "assertion": "The input call emits the replacement; flush adds nothing."
    }]
  }]
}
```

The registry's scope and CI issuance are operating assumptions, not facts proven by AV². The canonical contract and reviewed test paths are automatically included in the applicable paths. The trace reader consults regular blobs in the tested Git tree, not dirty or untracked working files. The portable CLI trusts the caller to identify the actual tested checkout and supply independently collected change scope and receipt:

```sh
node framework/pr-evidence-cli.mjs REGISTRY.json PACKET.json --trace-root=/path/to/checkout --markdown
```

A trusted collector can import `gitTraceReader`, `compileRequirementTrace` and the existing `policyDigest` to prepare a bound packet. For the existing [GitHub advisory template](../integrations/github-actions/README.md), pass `--requirement-trace` to its collector and supply the protected registry instead of the legacy policy. The observer retains its existing merge-parent and artifact checks. The option is off by default. Existing v1 policies work unchanged. The portable CLI can consume independently collected evidence from other CI systems; this preview does not certify hosted Azure or Jira/Xray wiring for this new feature.

This is report-only: no merge approval, deployment authorization, signature verification for this opt-in registry, or automated judgement of test adequacy. Keep the protected evidence workflow separate if signed CI/reviewer provenance is required. `EVIDENCE_COMPLETE` means the supplied, reviewed assertion and current evidence fit the particular scoped criterion; it is not universal test coverage or certification.

## Separate test repository

Use the [version 2 registry and separate checkout evidence](MULTI-REPO-EVIDENCE.md) when CI pulls browser tests from a different Git repository. The original single-repository mode is unchanged.
