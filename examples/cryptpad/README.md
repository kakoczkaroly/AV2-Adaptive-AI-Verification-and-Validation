# CryptPad preview regression replay

Run only on disposable local instances. This example creates synthetic users and images. Do not direct it at a live server or use a real profile.

1. Fetch CryptPad PR #2403 and check out the pinned base `3a7021960499768dbe23024512c6fbebf973a585` and head `71685a003b37e53c4a9f1b030f80428293f760d1` in separate directories. Install each checkout's locked dependencies with `npm ci` and `npm run install:components`. Run each server separately (`node server.js`, default localhost ports 3000/3001).
2. Use a committed checkout of this AV² example as the separate test repo. Install Playwright in a disposable tools directory and its Chromium, then run the test below. Set `PLAYWRIGHT_MODULE` to the absolute path to the installed Playwright module if it is outside AV², and optionally set `CHROMIUM_EXECUTABLE` to a compatible binary. `CRYPTPAD_URL` defaults to `http://localhost:3000`.
3. Replay the browser results as a report on each app checkout. The script checks tracked source against the local server and records both checkout SHAs. The report binds the receipt to that pair and records the source archive digest. It does not authenticate a remote runner.

```sh
node examples/cryptpad/drive-preview.mjs /path/to/cryptpad > observation.json
node examples/cryptpad/report.mjs /path/to/cryptpad . observation.json
node examples/cryptpad/report.mjs /path/to/cryptpad . observation.json opened
```

The last command selects the weaker preview-only check on purpose. It cannot verify the contract even if the browser reports it as passing. This is a locally authored Playwright test executing the real application, not a result produced by the CryptPad maintainers or their test repository. The pilot treats its own test source as the separate checkout.
