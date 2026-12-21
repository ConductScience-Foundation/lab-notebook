# Contributing to ConductScience Lab Notebook

Thank you for contributing to **ConductScience Lab Notebook** (`https://github.com/ConductScience-Foundation/lab-notebook`).

## Architecture & Upstream Sync

The core studio components (`components/labNotebook/`), scientific data/figure/crypto engines (`lib/labNotebook/`), and `.labitem.zip` contracts (`contracts/lab-notebook/`) power both this self-hosted open-source edition and the hosted cloud workspace at https://conductscience.org/notebook.

1. Keep `components/labNotebook/` and `lib/labNotebook/` free of server-only Node `fs` imports so they run identically in browser, self-hosted Next.js, and desktop environments.
2. Preserve strict numeric faithfulness in any writing or formatting helper: never alter sample sizes, effect estimates, confidence intervals, p-values, or bracketed citation numbers `[n]`.
3. Never commit secrets, API keys, personal workstation paths, or internal hostnames.

## Local Verification Before Opening a Pull Request

```bash
npm install --legacy-peer-deps
npm run hygiene
npm run typecheck
npm test
```

All contributions are licensed under the Apache License, Version 2.0 (`LICENSE`).
