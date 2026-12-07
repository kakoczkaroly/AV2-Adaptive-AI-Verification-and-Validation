# Evidence across an application repository and a test repository

When CI tests a build from one Git checkout with tests from another, a green result cannot be reused for a different pair. AV² can check this pair in report-only mode. It keeps the PR head separate from the application SHA actually tested; the test repository and its checkout SHA are separate again.

| Meaning | Field |
| --- | --- |
| The application PR head | `candidate.head` |
| The application commit that actually ran | `candidate.tested` |
| The build artifact fingerprint, defined by the collector | `candidate.artifact` |
| Two repository identifiers, plus the test commit that actually ran | `candidate.checkouts.applicationRepository`, `testRepository`, `testCheckout` |
| The current contract text and reviewed test source | Regular tracked Git blobs, hashed with SHA-256 |

**Availability:** on `main`, after the v1.1.0 pilot tag. Older release archives do not include this mode.

## Use it

Use `framework/pr-evidence-cli.mjs` with two already available, trusted Git checkouts:

```sh
node framework/pr-evidence-cli.mjs registry.json packet.json \
  --trace-root=/path/to/application --trace-test-root=/path/to/tests
```

- Start with the [version 1 registry and packet](REQUIREMENT-TRACE.md). Set the **registry** `version` to `2`, add `applicationRepository` and `testRepository` in `owner/repo` form, and mark every criterion's `contractRepository` as `application` or `tests`. Assertion paths are always relative to the test repo.
- The **packet** stays at version `1`. Its candidate and the candidates copied into `changes`, `plan`, and `run` must carry the same `checkouts` object (those repository identifiers plus the full `testCheckout` commit ID). A trusted collector records the actual SHAs and selected build. In JavaScript, obtain the matching policy with `compileMultiRepoTrace(registry, candidate, appRoot, testRoot).policy` and pass it to `policyDigest` for the plan and run.
- `changes.paths` covers the **application** diff. It does not implicitly include test paths from a different repository. This is for reviewing an application PR with an external test suite; it is not a test-repo PR impact analyzer.
- Source is read from regular tracked files at the named Git commits, not the current working tree. A stale test checkout yields `WRONG_TEST_CHECKOUT` even if the assertion file is byte-identical. An old application checkout is separately `WRONG_CANDIDATE`. A changed assertion still requires review. Reports cannot approve a merge or release.
- The CLI does not clone, fetch, run test code, or verify repository ownership or runner attestations. Configure both checkouts outside untrusted PR inputs. CI must capture the real build and test revisions, run known test commands on clean checkouts and protect the registry and receipts. The existing provider templates do not automatically collect this new two-repository evidence.

Use `--markdown` for a summary. Full SHA fields appear in JSON. The existing single-repo workflow and version 1 registry still work unchanged.

## Functional target: CryptPad Drive

[Issue #2402](https://github.com/cryptpad/cryptpad/issues/2402) and [PR #2403](https://github.com/cryptpad/cryptpad/pull/2403) describe a preview navigation regression. Two synthetic files, A and B, are enough: open A, click Next and see B, then click Previous and see A again. A test that simply sees the preview open does not prove that behavior. CryptPad maintains its [Playwright tests in a separate repository](https://github.com/cryptpad/e2e-test-suite). A locally authored replay using public code is not an upstream CI run, maintainer review, or evidence of adoption.

The recorded [local replay](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/pull/38) gave HOLD for the older application's failed navigation, EVIDENCE_COMPLETE for the fixed build with the reviewed navigation assertion, and HOLD for the fixed build when only the green preview-open check was selected.
