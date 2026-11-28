# CDEvents experiment: a green run must match the release artifact

This second offline example tests the mapping suggested by [Chase Kubala in CDEvents #348](https://github.com/cdevents/spec/discussions/348?sort=latest#discussioncomment-19969188). It leaves the [original custom-extension experiment](CDEVENTS-EXPERIMENT.md) intact.

```sh
node examples/cdevents-relation-assurance.mjs
node --test tests/cdevents-relation.test.mjs
```

No dependencies, network calls or deployment credentials are needed. The candidate is build 18 in all cases; both synthetic builds pass the same local check, but their sample package bytes have different SHA-256 digests.

| Evidence presented for build 18 | Result | Why |
| --- | --- | --- |
| Green run points to build 18 | ELIGIBLE | Exact digest, approved QA suite and mandatory check match. |
| Green run points to build 17 | HOLD | The digest belongs to the older package. |
| No artifact relation | HOLD | We do not know which package was tested. |
| Relation points to an event not in the input | HOLD | We cannot resolve the claimed package. |
| CDviz-style green run carries only a package name in a producer extension | HOLD | No accepted artifact relation; no exact build is proven. |
| Standard relation resolves, but the packaged event contains only a package name | HOLD | The target exists but its identity is not pinned to a digest. |

The [relation](https://github.com/cdevents/spec/blob/v0.5.0/links.md#relation-link) points from the suite-finished event to the [packaged event](https://github.com/cdevents/spec/blob/v0.5.0/continuous-integration.md#artifact-packaged) by context ID, scoped here to an expected packager source. This demo uses `ARTIFACT` as its agreed link kind and a narrow digest-pinned OCI purl format. The suite ID and version come from [standard test-suite metadata](https://github.com/cdevents/spec/blob/v0.5.0/testing-events.md#testsuiterun-finished). The AV² contract and mandatory checks remain outside the events. The separate local QA record is matched to the finish event ID, run ID, source and digest; a suite-level `testOutput.published` mapping is deliberately out of scope.

These are synthetic inputs shaped to illustrate the mapping, not a full schema conformance test or a real producer capture. The source fields are checked as declared labels, not authenticated. ELIGIBLE means ready for review, never authorised to deploy.

## Real CI reference, local negative control

The [CDviz CI run](https://github.com/cdviz-dev/cdviz-collector/actions/runs/45015667206/job/137187317416#step:6:1) and [pinned workflow](https://github.com/cdviz-dev/cdviz-collector/blob/d25d3d0354bd6e329769a03404331307bf4fa359/.github/workflows/ci.yml#L56-L63) use `pkg:oci/cdviz-collector` for the JUnit step. The [collector mapping](https://github.com/cdviz-dev/cdviz-collector/blob/68bc73fa77c3740133acc473fd4b950fa82ff558/src/assets/send.base.toml#L377-L412) places this identifier in `customData.links` as `testedAgainst`; the local reconstruction is not a captured event or a standard `context.links` relation. The name can be the same for distinct builds. This proves neither a matching digest nor a mismatching digest. An authenticated public digest-pinned event pair was not supplied.

The existing evaluator already rejected unpinned artifacts. These two cases therefore strengthen regression coverage; they are **not** evidence that the QA policy learned. For that different question, see [the versioned QA replay](IMPLEMENTATION-PLAN.md#pilot-a-changing-qa-suite).
