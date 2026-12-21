<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/banner-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/banner-light.svg">
    <img alt="ConductScience Lab Notebook, ConductScience Foundation" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/ConductScience-Foundation/lab-notebook/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ConductScience-Foundation/lab-notebook/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-4f46e5">
  <img alt="Next.js 15 + TypeScript 5" src="https://img.shields.io/badge/Next.js%2015-TypeScript%205-141345">
  <img alt="CLI & MCP Deps: 0" src="https://img.shields.io/badge/CLI%20%26%20MCP%20deps-0-0f6b4a">
  <a href="https://conductscience.org/notebook"><img alt="Hosted Cloud: conductscience.org/notebook" src="https://img.shields.io/badge/hosted%20cloud-conductscience.org%2Fnotebook-1e42a8"></a>
</p>

**ConductScience Lab Notebook** is an open-source (`Apache-2.0`) scientific manuscript studio, structured electronic lab notebook, multi-kernel publication figure engine, and `.labitem.zip` cryptographic provenance toolkit maintained by **ConductScience Foundation** (https://conductsciencefoundation.org) and **ConductScience** (https://conductscience.com).

Run it locally on your own laptop or lab server with local JSON files and your own OpenAI, Anthropic, Gemini, or local Ollama/vLLM models, or use the zero-install hosted cloud edition at https://conductscience.org/notebook for managed team sync, co-author witnessing, live **ConductGraph CiteGraph** citation polarity, daily **Grants.gov & SAM.gov** brief extraction, and the **36,651-Journal Style DNA + 7-Family GPU LoRA** writer.

---

## Interface Preview

<p align="center">
  <img alt="ConductScience Lab Notebook Manuscript and Writer Studio" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/studio-desktop.png" width="100%">
</p>

| CiteGraph Citing Evidence & PMC Links | Proposal Mode & Live Grants.gov / SAM.gov Briefs |
| --- | --- |
| <img alt="CiteGraph Evidence Panel" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/citegraph-evidence.png" width="100%"> | <img alt="Proposal Mode and Live Grants.gov Search" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/proposal-opportunities.png" width="100%"> |

---

## Open-Source Core vs. Hosted Cloud Architecture

<p align="center">
  <img alt="Open-Source Studio and ConductScience Hosted Cloud Architecture" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/architecture.svg" width="100%">
</p>

| Capability | Open-Source Self-Hosted (`Apache-2.0`, `$0`) | ConductScience Hosted Cloud |
| --- | --- | --- |
| **Manuscript & Proposal Studio** | Full 6-section IMRaD & Proposal editor, STROBE / PRISMA / ARRIVE 2.0 / CONSORT / TRIPOD+AI checklists, genuine `.docx`, `.tex`, `.md`, `.bib`, and `.ris` export | Same studio in browser, zero setup, automatic continuous sync with open-source releases |
| **Figures & Structured Tables** | Multi-kernel publication SVGs & 600-DPI PNGs (Raincloud, Forest, ROC, Kaplan-Meier, PRISMA, Scatter), Table 1 cohort builder, typed assay/materials/entity tables, EthoVision / ANY-maze / DeepLabCut CSV importer | Same engine + persistent cloud dataset & figure library |
| **Storage & Provenance** | Local `.labnotebook/` JSON vault, GitHub-style section/word diff history, Web Crypto SHA-256 revision seal chain, portable `.labitem.zip` archives | Managed Postgres cloud storage, co-author email invites, role permissions, collaborator witnessing, Box QR hardware lab leases |
| **AI Writing & Journal Formatting** | Bring-your-own `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or air-gapped local `Ollama` / `vLLM` endpoint + built-in open journal rules | Hosted 7-family Writer v2.3 GPU LoRA (100% numeric lock), curated 36,651-journal Style DNA corpus, cached restyle diffs |
| **Literature & Funding** | Live Crossref, Europe PMC, and Grants.gov public lookup | ConductGraph CiteGraph (supporting/refuting JATS sentences, patent, FDA, and clinical-trial edges) + daily Grants.gov & SAM.gov index |
| **CLI & Agent MCP Server** | Zero-dependency `lab-notebook` CLI (`pack`, `verify`, `inspect`) and `lab-notebook-mcp` stdio JSON-RPC server | Cloud Inbox (`add/1` & `.labitem.zip`) + direct `$0` submission to ConductScience Journal & JAMSA |

Hosted cloud workspace: https://conductscience.org/notebook

---

## Quick Start (Local or Docker)

### 1. Run Locally with Node.js 20+

```bash
git clone https://github.com/ConductScience-Foundation/lab-notebook.git
cd lab-notebook
cp .env.example .env.local
npm install --legacy-peer-deps
npm run dev
```

Open `http://127.0.0.1:3000/notebook`. Drafts save locally under `.labnotebook/documents/` with zero external account required.

### 2. Run with Docker Compose (1 Command)

```bash
docker compose up --build -d
```

Your persistent local vault mounts at `./notebook-data`. Set `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or `LOCAL_LLM_BASE_URL` (for Ollama / local vLLM) in `.env` to enable generative restyling, or set `CONDUCTSCIENCE_CLOUD_URL=https://conductscience.org` to connect to ConductScience Hosted Cloud.

---

## Zero-Dependency `.labitem.zip` CLI & MCP Server

The `bin/lab-notebook.mjs` CLI and `bin/lab-notebook-mcp.mjs` Model Context Protocol server use **only built-in Node.js modules** (`node:crypto`, `node:zlib`, `node:fs`) so pipelines and coding agents can package and verify experimental outputs without installing frontend packages.

### Package & Verify Research Outputs Offline

```bash
# Pack an analysis or instrument output directory into a SHA-256 manifested .labitem.zip
node bin/lab-notebook.mjs pack ./experiment-run -o ./cohort-run.labitem.zip --title "Maze Cohort Run 04"

# Cryptographically verify CRC-32, item.json contract, and SHA-256 attachment digests
node bin/lab-notebook.mjs verify ./cohort-run.labitem.zip

# List bundled JSON Schemas under contracts/lab-notebook/
node bin/lab-notebook.mjs contracts
```

### Connect Coding Agents via MCP (Claude Code, Codex, Cursor, Antigravity)

```json
{
  "mcpServers": {
    "conductscience-lab-notebook": {
      "command": "node",
      "args": ["/path/to/lab-notebook/bin/lab-notebook-mcp.mjs"]
    }
  }
}
```

Exposed MCP tools: `verify_labitem`, `pack_labitem`, `list_local_notebooks`, and `read_local_notebook`. Cryptographic human signing remains strictly human-gated.

---

## Continuous Open-Source Release Sync

This repository is automatically synchronized from ConductScience Publishing (`conductscience.org/notebook`) via `scripts/sync-open-source-notebook.mjs` and GitHub Actions whenever new UI components, figure kernels, structured table tools, or `.labitem.zip` importers ship upstream. Every sync passes automated zero-leakage hygiene checks, strict TypeScript verification, and the full Vitest contract suite before release. Current upstream sync metadata is recorded in `.publishing-sync.json`.

---

## Scope & Honest Limitations

- **Self-hosted AI & citations:** Without a BYOK API key or `LOCAL_LLM_BASE_URL`, writing tools run in deterministic offline mode; without `CONDUCTSCIENCE_CLOUD_URL`, CiteGraph uses public Europe PMC / Crossref counts rather than ConductGraph's full-text NLI polarity and patent/FDA/clinical-trial graph.
- **Multi-user real-time collaboration:** Self-hosted mode stores JSON documents on local disk for individual researchers or small shared lab containers. Managed multi-author invites, permissions, witnessing, and cloud backups are provided by https://conductscience.org/notebook.

---

## Citation & License

Licensed under the **Apache License, Version 2.0** (`LICENSE`). Machine-readable citation metadata is provided in `CITATION.cff`.

- Hosted Cloud Workspace: https://conductscience.org/notebook
- ConductScience Foundation: https://conductsciencefoundation.org
- ConductScience Instrumentation & Software: https://conductscience.com
- Principal Author: Shuhan He (https://github.com/ShuhanCS · ORCID: https://orcid.org/0000-0002-9902-5077)
