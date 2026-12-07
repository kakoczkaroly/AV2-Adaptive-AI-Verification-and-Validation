# Azure Pipelines observer template

The manually triggered [example](advisory.example.yml) calls the [provider adapter](../provider-adapters/README.md) using the existing pipeline job's read-scoped token. Use a **protected observer branch**, install Node.js 22+ on the runner, and independently supply the config and verified proof file before the task. The example deliberately does not attempt to reach into another project's artifact store or invent trusted inputs. Keep the token and proof outside the candidate's control and do not log raw provider records.

A valid observation must match the current PR identity, Azure build and pipeline, the exact Test Run job and attempt, the exact reviewed Boards field and revision, the artifact digest, and the terminal test result. Project processes that store requirements in the Description field use an explicit reviewed field selection; there is no silent fallback. The adapter emits a `run` input for the existing AV² evaluator, **not** release authority. No trigger or branch policy is installed by this sample.

The private Azure observer included a successful hosted pilot for one Boards condition. The generic CLI and this specific public YAML template are validated locally with API-shaped fixtures, not a claim that the template was deployed to that organization. See [sanitized validation](../../docs/INTEGRATION-VALIDATION.md).

### Tests maintained in another Git repository

The [optional two-repository CLI](../../docs/MULTI-REPO-EVIDENCE.md) is separate from this Azure observer template. No Azure run with separate Git checkouts is claimed here; the CryptPad browser validation was local.
