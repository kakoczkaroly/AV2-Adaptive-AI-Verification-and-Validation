# AV² read-only provider adapters (validation lab)

**Status:** the standalone CLI and generic adapter are validated using mocked responses. An equivalent Azure-specific observer ran against a real, private Boards requirement and native test result. Jira/Xray has not been validated against a live tenant. They read provider records and produce an AV²-shaped `run` observation. They do not publish statuses, update tickets, change merge policies, approve a release, or provision credentials. The exact GitHub Actions reference lab is documented [here](../github-actions/README.md).

## Local verification

With Node.js 22+:

```sh
node --test integrations/provider-adapters/adapters.test.mjs
AV2_CORE_DIR=/path/to/av2 node --test integrations/provider-adapters/adapters.test.mjs
```

The second command also routes both adapter outputs through the real AV² classifier. The tested AV² source is [d593c3a](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/tree/d593c3ac911362019148a2e754eabcf699b779f2).

## What the operator must supply

An **independent QA/CI producer** must provide the protected input below, outside the PR checkout. Do not copy hashes out of a candidate-controlled payload and label them trusted. This example validates bindings, not the authenticity of arbitrary JSON. Use a protected storage path or the published AV² signed-evidence approach for deployment-grade trust.

All adapters accept a config `candidate` with `{pr, head, tested, artifact}` (exact PR ID, PR-head SHA, tested-commit SHA, independently measured artifact SHA-256). Common protected fields: the same `candidate`, `policySha256`, reviewed `testSha256`, `requirementSha256`, `test`, `suite`. The requirement hashes are computed by the exported `jiraRequirementDigest` and `boardsRequirementDigest` functions on provider records captured and reviewed by that producer. Never commit tokens, raw private responses, or customer data. Set tokens through your runner's secret store, not via a GitHub discussion or a chat message.

- **Jira Cloud + Xray Cloud config:** `jiraOrigin` (an exact tenant HTTPS origin), `xrayOrigin` (global or US endpoint), `issueKey`, `testIssueId`, `executionIssueId` (the two Xray IDs as decimal strings). Protected proof also needs the exact `xrayRunId` and `xrayLastModified` observed when the matching run/artifact was recorded. Environment: `AV2_JIRA_BASIC` = base64 of the service account's email and token, `AV2_XRAY_TOKEN` = a read-authorized Xray bearer token. No credential generation is performed. The GraphQL HTTP POST is a fixed `query`, not a mutation. Server/Data Center and other Xray regions are outside the currently configured scope.
- **Azure DevOps config:** `native` is the [published native adapter configuration](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/blob/d593c3ac911362019148a2e754eabcf699b779f2/docs/PROTECTED-EVIDENCE.md) with organization, project, repository, PR, build, pipeline and stable job identifier. Add numeric `workItemId`, `testRunId`, `testResultId`. To read an issue in a Basic-process project, set `workItemField` to `System.Description` in both configuration and protected proof; the default is `Microsoft.VSTS.Common.AcceptanceCriteria`. There is no automatic fallback. Protected proof also needs the independently measured `artifact` ({build, jobId, attempt, sha256}), the test run and result IDs, `resultRevision`, `resultJobId`, `resultJobAttempt` and `automatedTestName`. A run's build reference alone does not establish a job attempt. Environment: `AV2_AZURE_BEARER` with read access to Repos, Builds, Boards and Test results. The native module is supplied from the pinned AV² checkout.

```sh
node integrations/provider-adapters/read.mjs jira-xray jira-config.json protected-proof.json
node integrations/provider-adapters/read.mjs azure azure-config.json protected-proof.json /path/to/av2
```

If `state` is `OBSERVED`, pass `run` into the normal AV² evidence packet alongside the protected `policy`, current `candidate`, complete `changes` and separately reviewed `plan`. Use policy source `jira-xray` or `azure-devops`, matching the adapter, and the same suite. An emitted result may be PASS or FAIL; it is not the final AV² decision or a merge authorization. `HOLD` returns no usable result. The command can still exit successfully when HOLD is reported, so consume JSON state, not just the shell code.

## First live check

Use one non-sensitive lab requirement, one reviewed test and one completed run. Prove the current inputs produce an observation and that an older result, wrong job attempt and missing independent artifact evidence each stop safely. Keep all workflows advisory. This is a bounded integration preview, not production-scale tenant support or an end-to-end live CI attestation.

References: [Jira issue reads](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get), [Xray exact Test Run query](https://us.xray.cloud.getxray.app/doc/graphql/gettestrun.doc.html), [Azure Test Run](https://learn.microsoft.com/en-us/rest/api/azure/devops/test/runs/get-test-run-by-id?view=azure-devops-rest-7.1), [Azure Test Result](https://learn.microsoft.com/en-us/rest/api/azure/devops/test/results/get?view=azure-devops-rest-7.1).
