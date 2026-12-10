# AV² documentation

**Architecture in code:** [Code-level design (EN)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-en.html#code-architecture) · [Kódszintű műszaki terv (HU)](https://kakoczkaroly.github.io/AV2-Adaptive-AI-Verification-and-Validation/low-level-design-hu.html#code-architecture). See [target architecture](ARCHITECTURE.md) for the broader methodology and planned parts.

- [Methodology](METHODOLOGY.md): the double helix, exact release rendezvous and assurance feedback loop.
- [Adoption guide](ADOPTION-GUIDE.md): start with one reversible flow and your current tools.
- [Integration and permissions](INTEGRATIONS.md): context, tool adapters, responsibilities and connections to practitioner communities.
- [Architecture](ARCHITECTURE.md): proposed services, events, revision identity and authority.
- [Implementation plan](IMPLEMENTATION-PLAN.md): the detailed verification and validation matrix.
- [Proposal challenge](PROPOSAL-CHALLENGE.md): catch business, work-in-flight and policy conflicts before affected code.
- [Related work](RELATED-WORK.md): precedents and what AV² proposes to combine.

- [CDEvents experiment](CDEVENTS-EXPERIMENT.md): run an offline event-to-evidence example.

- [Direct-commit evidence](DIRECT-COMMIT-EVIDENCE.md): record maintainer-reported local tests against exact commits.
- [PR evidence summary](PR-EVIDENCE.md): explain relevant passes, justified omissions, and missing, inappropriate or stale evidence in existing CI.
- [Regression continuity](REGRESSION-CONTINUITY.md): qualify a reviewed test on a before/fixed pair and replay it on a later PR.

## Optional mutation-testing pilot

Runnable test-of-tests example, setup and limits [Run the example](../experiments/mutation-testing/README.md).

## Integration previews and validation

[GitHub Actions, Azure DevOps and Jira/Xray](INTEGRATION-VALIDATION.md) distinguishes hosted observations from locally tested templates.

- [Versioned requirement evidence (v1.1.0)](REQUIREMENT-TRACE.md): prevent a green run against the wrong requirement revision from counting as evidence.

- [Multi-repository evidence](MULTI-REPO-EVIDENCE.md): bind the app build and independently checked-out test suite to the same report.
