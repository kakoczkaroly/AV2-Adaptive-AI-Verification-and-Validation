# AV² adoption guide

This guide has moved to [docs/ADOPTION-GUIDE.md](docs/ADOPTION-GUIDE.md).

## Add a mutation observation only if it helps

Try one reviewed critical criterion and one clean run as an optional observation. Do not equate aggregate mutation score with business proof or make it a merge gate during the pilot. [Run the example](experiments/mutation-testing/README.md).

## Try one provider in report-only mode

Start with one requirement and one real PR. Keep the existing CI and approval paths. Use the [integration matrix](docs/INTEGRATION-VALIDATION.md) to choose a GitHub Actions or Azure observation before adding new service permissions. Verify a known current and deliberately stale result. Do not make the advisory job a required check during this experiment.
