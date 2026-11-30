# AV² portable Jira/Xray exchange, offline pilot

This dependency-free Node.js 22+ example imports a local Jira Cloud issue capture into a provider-neutral requirement snapshot, checks an offline test report against a **separately supplied expected binding**, and previews an explicitly mapped Xray Cloud result-import payload. It has no provider client, credentials, network calls or live project writes. All checked-in inputs are synthetic.

## Try it

Run from the directory containing `cli.mjs`.

```sh
node cli.mjs jira-snapshot examples/jira-issue.json examples/scope.json > /tmp/av2-requirement.json
node cli.mjs requirement-ref /tmp/av2-requirement.json
node cli.mjs inspect examples/binding.json examples/report-pass.json
node cli.mjs inspect examples/binding.json examples/report-wrong-artifact.json
node cli.mjs xray-preview examples/binding.json examples/report-pass.json examples/xray-mapping.json
node --test tests/*.test.mjs
```

| Example | Counterpart |
| --- | --- |
| `requirement-ref` | Prints `{id, revisionSha256}` after a snapshot-integrity check. Also accepts the neutral envelope from a separately implemented offline adapter. |
| Matching green report | `BOUND_PASS_OBSERVATION` (exit 0). Exact candidate, requirements and suite matched; required checks report PASS. **No release decision**. |
| Stale or wrong artifact | `HOLD / CANDIDATE_MISMATCH` (exit 2). A reused green receipt cannot satisfy a different artifact binding. |
| Failed required check | `HOLD / REQUIRED_CHECK_NOT_PASS` (exit 2). |
| Xray preview | Local JSON with `inspection` and `payload`. Only the latter is shaped like Xray; preserve the sidecar separately. A verified identity with failed checks can be previewed as `FAILED`, but retains HOLD and exit 2. A skipped/errored result or missing required result is not exported. |

Exit 1 is usage error. Malformed/unreadable data, unsupported schema, duplicate check/revision IDs, mismatched suite or requirement revisions, and missing/non-passing required checks hold instead of creating a green observation. The CLI reports a controlled error code rather than echoing files.

## Contract v1

- **Requirement snapshot** `av2.requirement-snapshot/v1`: `id`, `source`, `content`, `revisionSha256`. Identity must be scoped by source and tenant namespace. `source.system` names the supplying system and `source.revisionKind` is `selected-content-sha256` for this pilot. `content` carries a nonempty `title`, a `format` label and a string or JSON-object `body`. The top-level hash is computed over the other fields. This is a digest of decoded JSON values under the bundled canonicalization, not a byte-exact REST response digest or a provider revision identifier. Object keys sort by JavaScript string ordering, while array order is significant; consumers may use the bundled `digest` function rather than a different serialization protocol. A hash comparison detects a content mismatch; it does not verify origin or correctness.
- **Expected binding** `av2.report-binding/v1`: `candidate` has an `id` and lowercase-hex `artifactSha256`; `suiteRevision` is a nonempty ID; `requirementRevisions` is a nonempty exact set of unique `{id,revisionSha256}`; `requiredCheckIds` is a nonempty list of unique IDs. Supply this independently from reviewed snapshots, tested-byte identity and a known required-check inventory. Do **not** create it by copying the report's claims.
- **Portable report** `av2.portable-report/v1`: repeats candidate, suite and requirement revision references and adds `runId` and unique `results` with `{checkId,status}`. Recognized statuses are `PASS`, `FAIL`, `SKIP`, and `ERROR`. Report rows with additional check IDs are allowed; only independently enumerated required checks determine the local observation. Changing requirement order does not affect set equality. No signer, freshness lookup, wall-clock attestation, authority status or proof of run is inferred. A claimed result can be false. `provenanceVerified` and `deployAuthorised` are always false.
- **Xray map** `av2.xray-output-map/v1`: the caller supplies the target existing `testExecutionKey` and one unique existing `testKeys` entry for every report row. The CLI does not verify those issues exist or have the proposed types. `PASS` and `FAIL` become built-in-style Xray `PASSED` and `FAILED`; confirm permitted status names/configuration in the target project before any further integration. The payload deliberately carries no credentials or deployment semantics. Submitting the preview separately to an external API would be a different, potentially updating action and is **not part of this pilot**. Artifact lineage remains in the local receipt/report, not attested by Xray.

## What the optional Jira mapper reads

It uses local JSON shaped like Jira Cloud REST v3 Get Issue with top-level `id` and `key`, plus `fields.summary`, `fields.updated` and nonempty `fields.description` in ADF v1. The source namespace comes from operator input; mutable display key is captured, not used as stable identity. The reported updated timestamp is included in the conservative snapshot digest along with the key/title/ADF; a changed timestamp alone can cause HOLD even when the prose did not change. The tool preserves the included ADF rather than flattening partially understood formatting and does not implement full ADF schema validation. Null descriptions, plain legacy strings and unknown/missing required shapes fail closed. Included data only: comments, links, approval state, changelog, custom fields and tenant access are not fetched or inferred. Check all source approvals and revision supersession independently.

References: [Jira Cloud Get Issue, REST v3](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get), [Atlassian Document Format](https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/), [Xray Cloud REST v2 Import Execution Results](https://getxraydocs.atlassian.net/wiki/spaces/XRAYCLOUD/pages/44577176/Import%2BExecution%2BResults%2B-%2BREST%2Bv2), and [Xray JSON import format](https://getxraydocs.atlassian.net/wiki/spaces/XRAYCLOUD/pages/44565311/Using%2BXray%2BJSON%2Bformat%2Bto%2Bimport%2Bexecution%2Bresults).

Next acceptance test: an authorized non-production Jira/Xray project, independently capture a real issue revision and run record, confirm access, target mapping, status configuration and exact artifact identity, then separately approve any write-path trial. This example does not validate Jira Data Center, Xray Server/Data Center, tenants, import success, permissions, idempotency, source authentication or production readiness.

## CI entry point

The same CLI can be invoked in an advisory Azure Pipelines, GitHub Actions or other job with Node.js 22+. Archive the JSON as advisory evidence. Use exit 0 only for the bound observation, exit 2 for HOLD, and exit 1 for a caller error. Do not pipe this unsigned result directly into a release decision. A CI adapter must take the expected binding from protected configuration, not from the untrusted candidate or its report.
