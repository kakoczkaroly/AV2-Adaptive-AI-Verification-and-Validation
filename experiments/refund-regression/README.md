# Adaptive refund regression pilot

Run `node framework/cli.mjs mutation-refund` from the repository root with Node.js 22+. A clean checkout starts with six tests. To generate a fresh case, install and authenticate Codex CLI and provide network access. The pilot requests gpt-6.2-sol. AV2_CODEX_EXE can point to the executable. Model inputs are synthetic refund observations. The independent control checks payment status, number of calls and amounts on 30 fixed inputs.

On the first observed run, six tests caught 30 of 31 generated faults. The survivor capped approved payments. The control reported a discrepancy at 20,001 HUF. Codex generated a data-only test requiring exactly one payment of 20,001 HUF. Before saving, the pilot checks it against the control, the reference and the faulty candidate. It publishes one file per distinct test under `saved-tests/refund-positive-HUF-v2/` beside the runner. Preserve this directory between runs or CI jobs. Each file is named by its digest and installed atomically. Storage errors fail the run. Each restart reloads these cases before evaluating mutants.

With the saved test the next run caught 31/31 in its first round with zero model calls. The JSON summary includes loadedTests, modelCalls and held per round. cli-result.json contains the last successful standalone run. For a reproducible bridge replay, pipe a JSON test array per request to the same command with `--model-stdio`. A bridge replay uses its supplied answer.

Run `node experiments/refund-regression/self-check.mjs` to mutate the AV² evaluator itself. Six targeted mutants exercise artifact, suite and source checks, handling of missing and failed assertions, and the deployment-authority flag. Both exercises use controlled JavaScript fixtures. The counts apply to the generated fault sets.

## Magyarul

Az első futás a kontroll által megtalált hibából új tesztet kér, ellenőrzi és automatikusan elmenti. A következő futás már ezzel indul. A 20 000 Ft-os példán a mentett teszttel mind a 31 hibás változat fennakadt az első körben, modellhívás nélkül. A fenti második parancs az AV² értékelőjének hat célzott módosításával magát az értékelőt is próbára teszi. A pilot tanácsadó eredményt ad.
