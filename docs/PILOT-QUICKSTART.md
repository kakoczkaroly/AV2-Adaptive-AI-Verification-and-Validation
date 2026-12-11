# AV² pilot quickstart: Start with one change

**Audience:** QA leads, platform engineers and teams shipping AI-assisted or human-written code.  
**Time:** about ten minutes for the offline demo, then one real PR for an advisory trial.

## 1. Run the demonstration

Unpack the GitHub release source archive. In its root (Node.js 22+, no installation of packages):

```sh
node examples/quote-assurance.mjs
node examples/cdevents-relation-assurance.mjs
```

Look for three different outcomes: exact candidate evidence eligible for review, evidence for the wrong candidate held, and a failure reproduced. The examples use fictional data. “Eligible” is not deployment approval.

On a checkout containing the PR evidence extension (not the v1.0.0 archive), also try `node examples/pr-evidence.mjs`. The [PR evidence guide](PR-EVIDENCE.md) shows a green run with an incorrect test choice, a justified omission and an older build’s result. Try the advisory report without changing your CI selection.

## 2. Try a single real change without touching your gate

1. **Freeze the scope.** Record the PR revision, governing requirements, changed acceptance criteria and relevant regressions. Use a disposable, approved runner.
2. **Ask independent QA to select.** For every changed criterion, record a test and why it exercises the expected behaviour. If nothing fits, record the gap and a proposed test instead.
3. **Run and compare.** Execute approved checks against the exact candidate. Keep AI selections, physical test execution and the QA verdict in separate fields. Include a reference suite or human review so the AI does not grade its own omissions.
4. **Review before promotion.** A reviewer decides which new tests enter the suite, and checks that old failures still get caught. People retain merge and release authority. Start in advisory mode; do not make a pilot result a required gate.

[AV² Live runtime and local setup](../av2-live/README.md) · [Adoption guide](ADOPTION-GUIDE.md) · [Research and limitations](AV2-STUDY.md)

## 3. Report one result

In [the open pilot RFC](https://github.com/kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation/issues/2), share only anonymised evidence: platform/runtime version, one change, one criterion, test selected, actual execution, and `expected vs observed`. Include how you would verify the mapping independently. Do not upload private requirement text, credentials, or customer data. Negative or ambiguous results are welcome.

## What this release is not

Not a production-ready gate or managed 24/7 service. Jira/Xray examples are offline. The Azure result came from a scoped adapter in a private pilot, not automatic installation into arbitrary pipelines. The workflow compares evidence; it does not guarantee business understanding, testing completeness, security or regulatory compliance.

## Optional: check whether a test catches the fault

The main-branch mutation pilot runs with or without StrykerJS; it is not included in the older v1.0.0 tag. [Run the example](../experiments/mutation-testing/README.md).

## Optional provider integration on main

The [integration previews](INTEGRATION-VALIDATION.md) and their public fixture tests are available on main, not in older release archives. Start with one rule. Running the standard AV² example still needs no provider account or integration.

## Optional v1.1.0 example

Run `node examples/requirement-trace/replay.mjs` to see an actual test run distinguish stale, weak, failing and current evidence. See [the traceability guide](REQUIREMENT-TRACE.md). The original pilot remains available at v1.0.0.

## Optional: real browser replay with a separate test checkout

Use a **main** checkout and [the CryptPad instructions](../examples/cryptpad/README.md). Unlike the dependency-free fixtures above, this replay installs CryptPad and Playwright and starts a disposable local server. No CryptPad account on a live instance or special AV² API key is needed. See [the two-repository input contract](MULTI-REPO-EVIDENCE.md).

## Persistent mutation pilot

Run `node framework/cli.mjs mutation-refund` for the refund example and `node experiments/refund-regression/self-check.mjs` for evaluator mutation checks. See [setup, persistence and results](../experiments/refund-regression/README.md).
