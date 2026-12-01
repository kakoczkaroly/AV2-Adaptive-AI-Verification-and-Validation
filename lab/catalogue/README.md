# AV² near-production GitHub experiment

> Test requirement: GET /products/{sku} must return the exact requested product SKU.

This isolated branch hosts a real Node HTTP service. Independent test logic is taken from the base branch, not the incoming PR. GitHub Actions starts the actual application from each exact revision and makes loopback HTTP requests. It verifies Git ancestry, fingerprints the served source bytes and records whether the unrelated change kept byte-identical app content or reintroduced the wrong SKU. The fixture approval is an explicit simulation, not external sign-off. The experiment neither deploys nor changes merge protection. Test status checks verify the lab expectations, even where AV² correctly reports HOLD.

A documentation-only change leaves the served artifact byte-for-byte identical.
