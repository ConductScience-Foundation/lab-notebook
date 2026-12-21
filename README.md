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

**ConductScience Lab Notebook** is an open-source (`Apache-2.0`) scientific writing studio and electronic lab notebook maintained by **ConductScience Foundation** (https://conductsciencefoundation.org) and **ConductScience** (https://conductscience.com).

Run it locally on your own laptop or lab server with local JSON files and your own OpenAI, Anthropic, Gemini, or local Ollama model, or use the hosted cloud edition at https://conductscience.org/notebook for team sync, co-author witnessing, **ConductScience Library** citation checks (seeing which later papers support or contradict a result, with the exact sentence they wrote, retraction alerts, and linked clinical trials, patents, and FDA filings), active **Grants.gov and SAM.gov** funding search, and **formatting across 36,651 indexed journals**.

---

## Interface Preview

<p align="center">
  <img alt="ConductScience Lab Notebook Manuscript and Writer Studio" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/studio-desktop.png" width="100%">
</p>

| Supporting & Contradicting Citations (PMC & DOI Quotes) | Proposal Mode & Open Grants.gov / SAM.gov Calls |
| --- | --- |
| <img alt="Supporting and contradicting citations with PMC links" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/citegraph-evidence.png" width="100%"> | <img alt="Proposal Mode and open Grants.gov search" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/proposal-opportunities.png" width="100%"> |

---

## Self-Hosted vs. Hosted Cloud

<p align="center">
  <img alt="Self-Hosted Studio and ConductScience Hosted Cloud Architecture" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/architecture.svg" width="100%">
</p>

| Capability | Open-Source Self-Hosted (`Apache-2.0`, `$0`) | ConductScience Hosted Cloud |
| --- | --- | --- |
| **Papers & Grant Proposals** | 6-section IMRaD and Proposal editor, STROBE / PRISMA / ARRIVE 2.0 / CONSORT / TRIPOD+AI checklists, Word `.docx`, LaTeX `.tex`, Markdown `.md`, `.bib`, and `.ris` export | Same editor in the browser with zero setup |
| **Figures & Assay Tables** | Publication SVGs and 600-DPI PNGs (Raincloud, Forest, ROC, Kaplan-Meier, PRISMA, Scatter, schematics), Table 1 cohort summary, typed assay/materials/entity tables, EthoVision / ANY-maze / DeepLabCut CSV importer | Same figure and table tools with cloud dataset storage |
| **Storage & Audit Trail** | Local `.notebook/` JSON folder, section and word diff history, SHA-256 revision seals, portable `.labitem.zip` archives | Managed Postgres storage, co-author email invites, role permissions, collaborator witnessing, hardware Box QR lab leases |
| **AI Writing & Journal Rules** | Use your own `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or local `Ollama` server with built-in journal formatting rules | Hosted ConductScience Journal Writer across 36,651 indexed journals (keeps numbers, equations, and citations intact) |
| **Literature & Funding** | Public Crossref, Europe PMC, and Grants.gov lookup | ConductScience Library citing sentences (supporting vs. contradicting quotes, retractions, clinical trials, patents, FDA filings) + daily Grants.gov and SAM.gov calls |
| **CLI & Agent MCP Server** | Zero-dependency `notebook` (`lab-notebook`) CLI (`pack`, `verify`, `inspect`) and `notebook-mcp` stdio JSON-RPC server | Cloud Inbox (`add/1` and `.labitem.zip`) + free direct submission to ConductScience Journal and JAMSA |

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

Open `http://127.0.0.1:3000/notebook`. Drafts save locally under `.notebook/documents/` with no external account required (legacy `/lab-notebook` URLs redirect automatically to `/notebook`).

### 2. Run with Docker Compose (1 Command)

```bash
docker compose up --build -d
```

Your local drafts mount at `./notebook-data`. Set `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or `LOCAL_LLM_BASE_URL` (for Ollama) in `.env` to enable AI drafting, or set `CONDUCTSCIENCE_CLOUD_URL=https://conductscience.org` to connect to ConductScience Hosted Cloud.

---

## Zero-Dependency `.labitem.zip` CLI & MCP Server

The `bin/lab-notebook.mjs` CLI and `bin/lab-notebook-mcp.mjs` Model Context Protocol server use **only built-in Node.js modules** (`node:crypto`, `node:zlib`, `node:fs`) so pipelines and coding agents can package and verify experimental outputs without installing frontend packages.

### Package & Verify Research Outputs Offline

```bash
# Pack an analysis or instrument output directory into a SHA-256 manifested .labitem.zip
node bin/lab-notebook.mjs pack ./experiment-run -o ./cohort-run.labitem.zip --title "Maze Cohort Run 04"

# Verify CRC-32, item.json contract, and SHA-256 attachment digests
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

Exposed MCP tools: `verify_labitem`, `pack_labitem`, `list_local_notebooks`, and `read_local_notebook`. Human signing remains strictly human-gated.

---

## Continuous Open-Source Release Sync

This repository is automatically synchronized from ConductScience Publishing (`conductscience.org/notebook`) via GitHub Actions whenever new editor components, figure types, structured table tools, or `.labitem.zip` importers ship upstream. Every sync passes automated secret/path hygiene checks, strict TypeScript verification, and the full Vitest contract suite before release. Current upstream sync metadata is recorded in `.publishing-sync.json`.

---

## Scope & Limitations

- **Self-hosted AI & literature checks:** Without your own model API key or `LOCAL_LLM_BASE_URL`, writing tools run in deterministic offline mode; without `CONDUCTSCIENCE_CLOUD_URL`, paper checks use public Europe PMC and Crossref citation counts rather than ConductScience Library's full-text supporting/contradicting sentence quotes and trial/patent/FDA links.
- **Multi-user collaboration:** Self-hosted mode currently stores JSON documents on local disk for individual researchers or shared lab containers. Managed multi-author invites, permissions, witnessing, and cloud backups run at https://conductscience.org/notebook.
- **v1.0 Bench ELN Architecture & Roadmap:** The full specification for chronological bench entries, runnable protocols, content-addressed binary blobs, RFC 3161 trusted timestamps, sample/cryobox inventory, `.eln` (RO-Crate 1.1) interchange, and sequence/reaction blocks is documented in `docs/OPEN_ELN_SPEC.md` (https://github.com/ConductScience-Foundation/lab-notebook/blob/main/docs/OPEN_ELN_SPEC.md).

---

## Citation & License

Licensed under the **Apache License, Version 2.0** (`LICENSE`). Machine-readable citation metadata is provided in `CITATION.cff`.

- Hosted Cloud Workspace: https://conductscience.org/notebook
- ConductScience Foundation: https://conductsciencefoundation.org
- ConductScience Instrumentation & Software: https://conductscience.com
- Principal Author: Shuhan He (https://github.com/ShuhanCS · ORCID: https://orcid.org/0000-0002-9902-5077)
