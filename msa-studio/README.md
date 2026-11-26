# MSA Studio (bundle)

A DeepSeek Harness bundle that adds a **MSA Studio** sidebar panel with live
multiple-sequence alignment and optional ANARCI CDR annotation.

- `src/core.js` — pure alignment/FASTA/numbering functions (unit-tested).
- `src/ui.js` — React panel, authored without JSX and inlined into `client.js`.
- `client.js` — generated single-file browser bundle; do not edit by hand.
- `index.js` — Host half: two web routes (`/msa-studio/api/status`,
  `/msa-studio/api/anarci`) plus ANARCI detection and result caching. The routes
  are exact **handler** routes, not resource routes: resource routes only answer
  GET/HEAD over HTTP, so a POST would be rejected before the handler runs.
- `anarci-runner.py` — Python bridge executed by the Host; emits JSON only.
- `test/core.test.mjs` — alignment, FASTA and numbering-view unit tests.

Build and test the browser bundle with the running Electron runtime:

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
& $env:DSH_NODE_EXECUTABLE scripts/build.mjs
& $env:DSH_NODE_EXECUTABLE scripts/smoke.mjs
& $env:DSH_NODE_EXECUTABLE scripts/render-smoke.mjs
& $env:DSH_NODE_EXECUTABLE scripts/host-smoke.mjs
& $env:DSH_NODE_EXECUTABLE test\core.test.mjs
```

Install the directory through **Plugins → Add plugin** (or `plugin_manager`
`install_bundle` with this absolute directory). Configuration keys:
`pythonPath`, `hmmerPath` (one or more `;`-separated directories containing
`hmmscan`), `scheme` (`imgt` | `kabat` | `chothia` | `martin`, default
`kabat`), `timeoutMs`.
The Host auto-detects a user-scoped Python install and common Cygwin/MSYS2
HMMER directories.

ANARCI is optional: without it the panel still aligns and edits sequences.
