# Direct-commit evidence (advisory)

Use this mode when a change went straight into Git and a maintainer shares their local test results. The reporter records the observations against exact commits, without manufacturing a PR, a CI run, or an artifact digest. It does not execute the tests, authenticate the reporter, check Git ancestry or decide whether to merge or release. The [PR evidence workflow](PR-EVIDENCE.md) and its verdicts are unchanged.

```sh
node framework/direct-commit-evidence-cli.mjs examples/direct-commit/packet.json --markdown
```

The example is fictional. Omit `--markdown` for JSON output. Exit 0 means the report rendered, even if an observation is `FAIL`. Invalid input exits 1.

## Evidence packet v1

| Field | What to provide |
| --- | --- |
| `version` | `1`. |
| `change` | `kind: "direct-commit"`, plus `introducedSha`, `baselineSha` and `candidateSha` as full lowercase Git object IDs. The introducing commit may differ from the actual candidate checkout. |
| `execution` | `source: "maintainer-reported-local"` and `reportedBy`. This is the only supported source in v1. The source and change type describe different things: a direct commit can have CI and a PR can have local tests. |
| `claims[]` | One scoped `claim` and unique `test` label, one `candidate` observation, and optional `baseline` observation. |
| Observation | `testedSha` must match that observation's checkout, `status` is `PASS`, `FAIL`, `SKIPPED` or `ERROR`, and `testSha256` is optional (lowercase hex). |

The test label does not prove that the two runs used identical test bytes. If a test was added only to a working tree, its identity is separate from the checked-out Git commit. Provide its digest only if known; the report displays it as reported and does not verify it. Omit a baseline when none was reported. Do not copy a current pass to a different commit.

A check against the configured limit can remain green when the limit is changed. A separate literal-boundary check records which number held in the tested version. Record the two as separate claims; an observed number is not necessarily a permanent requirement.
