# Optional AV² mutation-testing pilot

This example adds a **separate advisory observation** to the AV² evidence report. It neither replaces the default evaluator nor blocks a merge or authorizes a deployment. The booking example is fictional, but the Node tests and StrykerJS mutations actually execute.

| Tests on the unchanged code | AV² decision | Optional StrykerJS observation |
| --- | --- | --- |
| 5 and 7 guests: 2/2 pass | HOLD: no reviewed assertion for the six-guest boundary | TEST_GAP: the mutation that rejects exactly six guests survived |
| Same tests plus 6 guests: 3/3 pass | EVIDENCE_COMPLETE | DETECTED_BY_SUITE: the boundary assertion fails on that mutation |

For each suite the AV² report is identical with the add-on enabled or disabled. A missing, mismatched, or inconclusive result is not a pass. These results concern one mapped mutation; a surviving mutation is not automatically a business defect, and a killed mutation is not evidence of full requirements coverage.

## Run locally

From the repository root, Node.js 22+:

```sh
node experiments/mutation-testing/run-pilot.mjs
```

For the optional run only, separately install the pinned StrykerJS package:

```sh
cd experiments/mutation-testing
npm ci --ignore-scripts --no-audit --no-fund
node run-pilot.mjs --with-stryker
```

In Windows PowerShell, use `npm.cmd ci --ignore-scripts --no-audit --no-fund` where `npm.ps1` is blocked. No credentials, account, or paid service are needed. StrykerJS is not bundled or loaded by AV². See the [upstream license](https://github.com/stryker-mutator/stryker-js/blob/master/LICENSE); this optional dependency does not alter AV²'s licensing.

The last line gives the run-specific output directory. Start with `weak.md` and `strong.md`; JSON includes the AV² report and advisory observation. The original Node test reports and, when enabled, the Stryker JSON reports are saved locally. **Do not publish raw mutation reports from private code**: they can contain source and machine paths.

To reproduce the verification tests after both invocations, set `AV2_VERIFY_WITHOUT` and `AV2_VERIFY_WITH` to the two printed directories, then run `node --test verify-pilot.test.mjs` from this folder. This checks full report equality, real mutation status, the specific failing boundary assertion, and negative controls for wrong inputs or damaged/inconclusive reports.

## Why this belongs in QA's improvement loop

1. A reviewer maps the business rule to the relevant source expression in `map.json`. This pilot does not ask AI to infer the mapping or author a test.
2. Run the normal unit tests. Separately execute fresh mutations only for the scoped source.
3. Record whether tests saw the meaningful change and propose a boundary test for independent review. The example recommendation is predetermined by the reviewed map.
4. Rerun, and compare the old and new suite on the same product code. Include previously known regressions when testing this on a real project.

The lab uses content hashes to bind the report to local inputs, not an authenticated CI producer or a real PR artifact. The Stryker command runner reports at suite level; the named assertion in this controlled example is verified against the actual failure output. The template is not yet a production CI integration or a generic importer for arbitrary reports.

The separate [refund regression pilot](../refund-regression/README.md) retains validated AI-authored cases and includes a targeted mutation check of the AV² evaluator.
