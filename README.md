<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/banner-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/banner-light.svg">
    <img alt="ConductScience Notebook, ConductScience Foundation" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/ConductScience-Foundation/lab-notebook/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ConductScience-Foundation/lab-notebook/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Release: v1.0.0" src="https://img.shields.io/badge/release-v1.0.0-0f6b4a">
  <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-4f46e5">
  <img alt="Next.js 15 + TypeScript 5" src="https://img.shields.io/badge/Next.js%2015-TypeScript%205-141345">
  <img alt="CLI & MCP Deps: 0" src="https://img.shields.io/badge/CLI%20%26%20MCP%20deps-0-0f6b4a">
  <a href="https://conductscience.org/notebook"><img alt="Hosted Cloud: conductscience.org/notebook" src="https://img.shields.io/badge/hosted%20cloud-conductscience.org%2Fnotebook-1e42a8"></a>
</p>

**ConductScience Notebook** (`v1.0.0`) is an open-source (`Apache-2.0`) electronic lab notebook and scientific manuscript studio maintained by **ConductScience Foundation** (https://conductsciencefoundation.org) and **ConductScience** (https://conductscience.com).

Record daily bench experiments, scale reusable SOP protocols, manage freezer cryoboxes and QR-labeled samples, sign and witness immutable revisions with Ed25519 + SHA-256 manifests and RFC 3161 trusted timestamps, interchange `.eln` (RO-Crate 1.1) archives with eLabFTW, Chemotion, Kadi4Mat, RSpace, and Benchling, and promote verified runs straight into publication-ready papers and grant proposals.

Run it locally on your laptop or lab server over plain `.notebook/` Markdown, JSON, and SQLite FTS5 files, or use the hosted cloud edition at https://conductscience.org/notebook for managed team sync, **ConductScience Library** citation checks (seeing which later papers support or contradict a result with exact sentence quotes, retraction alerts, clinical trials, patents, and FDA filings), active **Grants.gov and SAM.gov** calls, and **formatting across 36,651 indexed journals**.

---

## Interface Preview

<p align="center">
  <img alt="ConductScience Notebook Workspace" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/studio-desktop.png" width="100%">
</p>

| Supporting & Contradicting Citations (PMC & DOI Quotes) | Proposal Mode & Open Grants.gov / SAM.gov Calls |
| --- | --- |
| <img alt="Supporting and contradicting citations with PMC links" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/citegraph-evidence.png" width="100%"> | <img alt="Proposal Mode and open Grants.gov search" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/proposal-opportunities.png" width="100%"> |

---

## What Ships in v1.0

1. **Four-Mode Bench-to-Paper Workspace (`Entries | Protocols | Inventory | Papers`):** Chronological dated experiment entries (`conductscience.lab-notebook.entry/1`), reusable SOP templates (`protocol/1`) with batch reagent scaling (`N samples + % overage`), live step countdown timers, and deviation logs, plus 1-click **Add to paper** carrying `derivedFrom` manifest SHA-256 hashes directly into Manuscript `Methods` and `Results & Figures`.
2. **Cryptographic Signing, Two-Person Witnessing & RFC 3161 Timestamps:** Ed25519 + SHA-256 `manifest/1` and `seal/1` hash chains lock signed versions (`HTTP 409 ENTRY_VERSION_LOCKED`), enforce independent colleague witnessing (`witness !== author`), require stated amendment reasons to branch `v2` (`amends.manifest`), and query external RFC 3161 timestamp authorities (`timestamp/1`) with only the 32-byte `sealHash` so zero experimental text leaves your server.
3. **Sample, Plasmid & Freezer Cryobox Registry + Printable QR Labels:** Typed lab entities (`SAMP-`, `PLAS-`, `CELL-`, `MICE-`, `ANTB-`, `CHEM-`, `EQUP-`) with automatic `@CODE` stock deductions on entry signing, parent-to-child lineage DAGs, unique cryobox well occupancy locks, physical-millimeter ISO/IEC 18004 SVG cryovial label sheets (`12.7 mm` cap dots + `25.4 x 12.7 mm` side strips), and mobile freezer QR scanning (`/notebook/inventory/<CODE>`).
4. **Content-Addressed Binary Vault & Instrument Previews:** Raw binary files store once under `blobs/<sha2>/<sha256>` with inline browser decoders for 8-bit and 16-bit grayscale/RGB `.tiff` microscopy and gel images (non-destructive percentile contrast windowing), `.ab1` Sanger chromatograms, and `96`-well / `384`-well plate reader CSV heatmaps.
5. **Molecular Biology & Organic Chemistry Blocks:** Lazy-loaded `SequenceBlock` (GenBank `.gb`, FASTA, circular/linear SVG plasmid maps, 18 NEB restriction enzymes with virtual digest bands, and 4-channel `.ab1` trace scrubbing) and `ReactionBlock` (IUPAC formula weights, 2D SMILES / MDL Molfile V2000 skeletal SVG reaction schemes, and live limiting-reactant molar stoichiometry and `% yield` tables).
6. **Bidirectional `.eln` Consortium (RO-Crate 1.1) & Benchling Migration:** Export any project to a standards-compliant `.eln` (`application/vnd.eln+zip`) archive with `ro-crate-metadata.json` (`1.1`) and `.research/lab-notebook/` cryptographic proofs, or import `.eln` archives from eLabFTW, Chemotion, Kadi4Mat, and RSpace plus Benchling HTML/CSV/GenBank export ZIPs under `kind: "import"` seals.
7. **Manuscripts, Proposals & Publication Figures:** 6-section IMRaD and grant proposal studio, STROBE / PRISMA / ARRIVE 2.0 / CONSORT / TRIPOD+AI checklists, 13 publication SVG and 600-DPI PNG figure types (Raincloud, Forest, ROC, Kaplan-Meier, PRISMA, Scatter, 3D Simplex, schematics), Table 1 cohort compiler, and Word `.docx`, double-blind `.docx`, LaTeX `.tex`, Markdown `.md`, `.bib`, and `.ris` export.

---

## Self-Hosted vs. Hosted Cloud

<p align="center">
  <img alt="Self-Hosted Studio and ConductScience Hosted Cloud Architecture" src="https://raw.githubusercontent.com/ConductScience-Foundation/lab-notebook/main/assets/architecture.svg" width="100%">
</p>

| Capability | Open-Source Self-Hosted (`Apache-2.0`, `$0`) | ConductScience Hosted Cloud |
| --- | --- | --- |
| **Bench Entries, SOPs & Inventory** | Full `Entries`, `Protocols`, `Inventory`, cryobox grids, QR label sheets, sequence maps, reaction stoichiometry, and 16-bit `.tiff` / `.ab1` / plate viewers | Same bench ELN workspace in the browser with managed backups |
| **Storage, Index & Auth** | Plain `.notebook/` Markdown + JSON files, content-addressed `blobs/`, rebuildable `node:sqlite` FTS5 index, local `scrypt` & OIDC team roles (`admin`, `researcher`, `witness`, `viewer`) | Managed PostgreSQL + S3 blob vault, ConductScience SSO, co-author email invites, hardware Box QR lab leases |
| **Signing, Witnessing & `.eln`** | Ed25519 + SHA-256 `manifest/1` & `seal/1`, two-person witnessing, zero-leakage RFC 3161 TSA timestamps, `.eln` RO-Crate 1.1 & `.labitem.zip` import/export | Managed witness routing, automated cloud audit trails, and instant manuscript handoff |
| **AI Writing & Journal Rules** | Bring your own `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or local `Ollama` server with built-in journal formatting rules | Hosted ConductScience Journal Writer across 36,651 indexed journals (preserving numbers, equations, and citations) |
| **Literature & Funding** | Public Crossref, Europe PMC, and Grants.gov lookup | ConductScience Library citing sentences (supporting vs. contradicting quotes, retractions, clinical trials, patents, FDA filings) + daily Grants.gov and SAM.gov calls |
| **CLI & Agent MCP Server** | Zero-dependency `notebook` CLI (`init`, `entry`, `reindex`, `export-eln`, `import-eln`, `verify`, `pack`) and `notebook-mcp` stdio server | Cloud Inbox (`add/1` and `.labitem.zip`) + `$0` direct submission to ConductScience Journal and JAMSA |

Hosted cloud workspace: https://conductscience.org/notebook

---

## Quick Start (Local or Docker)

### 1. Run Locally with Node.js 22+ (or Node.js 20+)

```bash
git clone https://github.com/ConductScience-Foundation/lab-notebook.git
cd lab-notebook
cp .env.example .env.local
npm install --legacy-peer-deps
npm run dev
```

Open `http://127.0.0.1:3000/notebook`. Entries, protocols, registry items, blobs, and manuscripts persist under `.notebook/` with an embedded `node:sqlite` FTS5 index at `.notebook/.research/index.sqlite` (rebuildable anytime from disk via `npx notebook reindex`).

### 2. Run with Docker Compose (1 Command)

```bash
docker compose up --build -d
```

Your vault mounts at `./notebook-data`. Set `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or `LOCAL_LLM_BASE_URL` (for Ollama) in `.env` to enable AI drafting, or set `CONDUCTSCIENCE_CLOUD_URL=https://conductscience.org` to connect to ConductScience Hosted Cloud.

---

## Zero-Dependency `notebook` CLI & MCP Server

Both `bin/lab-notebook.mjs` (`notebook`) and `bin/lab-notebook-mcp.mjs` (`notebook-mcp`) use **only built-in Node.js modules** (`node:crypto`, `node:zlib`, `node:fs`, `node:sqlite`) so lab pipelines and coding agents can create draft entries, verify Ed25519 seals and `.eln` archives, and query inventory without installing frontend dependencies.

```bash
# Initialize a local .notebook vault and create a dated experiment entry
node bin/lab-notebook.mjs init ./.notebook
node bin/lab-notebook.mjs entry new --title "CA1 Patch Clamp Run 01" --author "Dr. Alice Chen" --dir ./.notebook

# Sign and counter-witness an entry with Ed25519 + SHA-256 + RFC 3161 TSA
node bin/lab-notebook.mjs entry sign <ENTRY_ULID> --signer "Dr. Alice Chen" --email "alice@lab.org" --dir ./.notebook
node bin/lab-notebook.mjs entry witness <ENTRY_ULID> --signer "Dr. Marcus Vance" --email "marcus@lab.org" --dir ./.notebook

# Export to RO-Crate 1.1 .eln archive and verify offline
node bin/lab-notebook.mjs export-eln --dir ./.notebook -o ./study.eln
node bin/lab-notebook.mjs verify ./study.eln
```

### Connect Coding Agents via MCP (Claude Code, Codex, Cursor, Antigravity)

```json
{
  "mcpServers": {
    "conductscience-notebook": {
      "command": "node",
      "args": ["/path/to/lab-notebook/bin/lab-notebook-mcp.mjs"]
    }
  }
}
```

Exposed MCP read/verify tools: `verify_record`, `verify_labitem`, `pack_labitem`, `entries_search`, `entries_get`, `protocols_list`, `registry_lookup`, `registry_lineage`, `freezer_find_slot`, `list_local_notebooks`, and `read_local_notebook`. Draft creation (`entries_create_draft`, `registry_register_draft`) requires explicit `NOTEBOOK_MCP_ALLOW_WRITE=1`, and cryptographic signing/witnessing is permanently human-only.

---

## Architecture & Specification

Full technical specification, on-disk contract schemas (`contracts/lab-notebook/`), and design architecture:
- Specification (`v1.1.0`): https://github.com/ConductScience-Foundation/lab-notebook/blob/main/docs/OPEN_ELN_SPEC.md

---

## Citation & License

Licensed under the **Apache License, Version 2.0** (`LICENSE`). Machine-readable citation metadata is provided in `CITATION.cff`.

- Hosted Cloud Workspace: https://conductscience.org/notebook
- ConductScience Foundation: https://conductsciencefoundation.org
- ConductScience Instrumentation & Software: https://conductscience.com
- Principal Author: Shuhan He (https://github.com/ShuhanCS · ORCID: https://orcid.org/0000-0002-9902-5077)
