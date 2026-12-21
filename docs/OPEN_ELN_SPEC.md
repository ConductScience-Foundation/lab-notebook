# ConductScience Notebook v1 Specification

- **Version:** `1.2.0`
- **Date:** `2026-12-21`
- **Canonical Route:** `https://conductscience.org/notebook` (permanent `308` redirect from legacy `/lab-notebook`)
- **License:** `Apache-2.0` (open-source core) + hosted cloud (`https://conductscience.org/notebook`)
- **Open-Source Repository:** https://github.com/ConductScience-Foundation/lab-notebook
- **Design Authority:** `DESIGN.md` (`1.3.1`), ConductScience Family Style Guide (`1.1.0`)
- **Contract Authority:** `contracts/lab-notebook/` (`format-1.lock.json`)

---

## 1. Purpose and Canonical Naming

**ConductScience Notebook** lives canonically at `/notebook` (`https://conductscience.org/notebook`, `/notebook/add`, `/notebook/migrate`, `/notebook/inventory/<CODE>`) and exposes `/api/notebook/*` HTTP endpoints and the `notebook` CLI command. Legacy `/lab-notebook` URLs issue permanent `308` redirects to `/notebook`, while `/api/lab-notebook/*`, the `lab-notebook` CLI alias, and locked `format-1` JSON Schema constants (`conductscience.lab-notebook.*/1` and `.labitem.zip`) remain supported so `format-1.lock.json` SHA-256 digests and external senders never break.

Version `0.1.x` ships a 6-section manuscript and grant proposal studio, a browser statistical compiler with 13 figure types, structured tables, and behavioral CSV import. It also includes Web Crypto Ed25519 + SHA-256 seal primitives (`lib/labNotebook/cryptoSeal.ts`) and zero-dependency `.labitem.zip` CLI and MCP binaries.

To replace eLabFTW, Chemotion, openBIS, RSpace, or Benchling as a daily Electronic Lab Notebook (ELN), v1.0 adds seven bench systems built on `contracts/lab-notebook/`:

1. **Chronological experiment entries and runnable protocols** upstream of manuscripts (`conductscience.lab-notebook.entry/1` and `protocol/1`).
2. **Content-addressed binary file vault** (`blobs/<sha2>/<sha256>`) with inline viewers for raw lab files.
3. **Multi-user accounts, project roles, and two-person witnessing** (`sign` and `witness` seals enforced on the server).
4. **External RFC 3161 trusted timestamps** (`conductscience.lab-notebook.timestamp/1`) proving when a seal hash existed without sending entry text off-machine.
5. **Lab-wide sample, reagent, equipment, and cryobox registry** with parent-to-child lineage and printable SVG QR tube labels.
6. **Bidirectional `.eln` Consortium archive (`application/vnd.eln+zip` / RO-Crate 1.1) support** for direct migration from eLabFTW, Chemotion, RSpace, Kadi4Mat, and Benchling.
7. **Lazy-loaded molecular biology and chemistry blocks** for plasmid maps, `.ab1` Sanger traces, 2D chemical structures, and reaction stoichiometry tables.

This document specifies the competitor comparison matrix, on-disk vault, SQL index, `/api/notebook/*` and `notebook` CLI/MCP interfaces, three-column quiet UI rules, open-core boundary, and six-phase release plan.

### 1.1 Competitor Capability Matrix

| Capability | eLabFTW (`AGPLv3`) | Chemotion ELN (`AGPLv3`) | openBIS (`Apache-2.0`) | SciNote (`MPL-2.0` core) | Benchling (`Proprietary SaaS`) | ConductScience Notebook (`v1.0`, `Apache-2.0`) |
| --- | --- | --- | --- | --- | --- | --- |
| **Permissive Open-Source License** | AGPLv3 copyleft | AGPLv3 copyleft | Apache-2.0 (Java/PostgreSQL heavy stack) | Core MPL-2.0; Part 11 & add-ons commercial | Proprietary closed SaaS | **Apache-2.0** (plain `.notebook/` files + SQLite FTS5 or PostgreSQL) |
| **Chronological Entries & Runnable SOPs** | Yes (experiments + templates) | Reaction/sample-centric | Collection/object hierarchy | Task/step workflow cards | Entries + protocols | **Yes** (`entry/1` + `protocol/1` batch reagent scaling, timers, deviations) |
| **Ed25519 Hash-Chained Seals & Two-Person Witnessing** | Timestamped PDF/ZIP | Server DB audit log | Server audit log | Paid 21 CFR Part 11 tier | Paid enterprise tier | **Built into Apache-2.0 core** (`manifest/1` + Ed25519 `seal/1` + `HTTP 409` lock + `witness !== author`) |
| **Zero-Leakage RFC 3161 Trusted Timestamps** | Yes (DigiCert / FreeTSA) | Optional | Plugin | Paid tier | No external RFC 3161 token export | **Built into Apache-2.0 core** (`timestamp/1` ASN.1 DER over 32-byte `sealHash` only) |
| **Sample, Cryobox & Physical-mm QR Labels** | Database items + QR | Sample hierarchy + QR | Full LIMS storage | Inventory tables | Schemas, boxes, barcodes | **Yes** (`SAMP-`/`PLAS-`/`MICE-`/`CHEM-`/`EQUP-`, lineage DAG, slot lock, SVG cryovial QR sheets, mobile `/notebook/inventory/<CODE>`) |
| **Molecular Biology & Reaction Stoichiometry** | External plugins | Strong organic chemistry (`Ketcher`, reactions, spectra) | Generic metadata | Basic/add-on | Strong molecular biology (`.gb`, `.ab1`, digests); weak synthesis | **Both built in** (`SequenceBlock` GenBank/FASTA/ABIF `.ab1` + 18 NEB digests AND `ReactionBlock` SMILES/Molfile V2000 + molar stoichiometry) |
| **`.eln` Consortium (RO-Crate 1.1) Interchange** | Founding member (export/import) | Founding member (export/import) | Partial RO-Crate | Custom export | Proprietary lock-in (HTML/PDF/CSV ZIP) | **Bidirectional `.eln` RO-Crate 1.1 export & import + Benchling ZIP migration** |
| **Bench-to-Manuscript Studio & Publication Figures** | None (export HTML/PDF) | ChemRxiv/repo export only | None | SciNote Manuscript add-on | None | **Native 1-click promotion** (`derivedFrom` SHA-256 provenance into IMRaD/Proposal Studio, 13 publication SVG/600-DPI figures, Table 1, 36,651 journal styles) |
| **Zero-Dependency CLI & Agent MCP Server** | Python API library | REST API | Python `pyBIS` | REST API | Paid API / webhooks | **Built-in 0-dep `notebook` CLI & `notebook-mcp` stdio server** (human-only signing guard) |

---

## 2. File and Index Storage

Research teams reject opaque database blobs that trap records if a server container breaks. Unindexed folders alone cannot run sub-second lab search, enforce freezer slot locks, or manage witness queues.

ConductScience Notebook v1.0 combines both models. Plain files on disk hold the canonical signed records, while an embedded SQLite database (or PostgreSQL in multi-node deployments) indexes search, permissions, witness queues, and freezer slots.

### 2.1 On-Disk Vault Layout

`NOTEBOOK_DATA_DIR` defaults to `.notebook/` (automatically reading an existing legacy `.labnotebook/` directory if present):

```text
.notebook/
  projects/
    <project-slug>/
      project.json                         # Project metadata, witness policy, retention settings
      entries/
        <YYYY>/
          <MM>/
            <YYYY-MM-DD>-<entry-slug>/
              entry.json                   # conductscience.lab-notebook.entry/1 (ULID, workDate, author, tags)
              entry.md                     # Narrative, protocol steps, materials, assay tables, @-mentions
              tables/
                <table-code>.json          # Typed structured assay, results, or stoichiometry tables
      protocols/
        <protocol-slug>.protocol.json      # conductscience.lab-notebook.protocol/1
      manuscripts/
        <manuscript-id>.json               # 6-section paper or proposal with derivedFrom entry pointers
  registry/
    entities/
      <ENTITY-CODE>.json                   # conductscience.lab-notebook.registry-entity/1 (e.g. PLAS-0014.json)
    locations/
      <BOX-CODE>.json                      # conductscience.lab-notebook.storage-box/1 (freezer/shelf/rack/grid)
  blobs/
    <first-2-hex>/
      <sha256-64-hex>                      # Immutable raw files (TIFF, PNG, PDF, CSV, AB1, GB, MOL)
  .research/
    lab-notebook/                          # Path preserved from locked format-1 contract vectors
      keys.json                            # conductscience.lab-notebook.keys/1 (public signing keys)
      manifests/
        <entry-ulid>/
          v1.json                          # conductscience.lab-notebook.manifest/1 (byte sizes & SHA-256)
          v2.json                          # Amendment manifest with amends: { version: 1, manifest: "<sha256>" }
      chains/
        <chain-id>.jsonl                   # conductscience.lab-notebook.seal/1 (hash-chained Ed25519 seals)
      timestamps/
        <chain-id>.jsonl                   # conductscience.lab-notebook.timestamp/1 (RFC 3161 DER tokens)
    index.sqlite                           # Rebuildable relational + FTS5 index + user/session/RBAC tables
```

**Index Recovery:** Running `notebook reindex` scans `projects/`, `registry/`, `blobs/`, and `.research/lab-notebook/`. It verifies every SHA-256 digest and seal chain, then rebuilds `index.sqlite` from disk.

### 2.2 Relational Index Schema

| Table | Primary Key | Key Columns & Constraints |
| --- | --- | --- |
| `users` | `id` (ULID) | `email` (UNIQUE), `display_name`, `orcid`, `password_hash` (scrypt, nullable for OIDC/SSO), `status`, `created_at` |
| `user_signing_keys` | `key_id` (ULID) | `user_id` (FK), `public_key_b64u` (Ed25519 32B), `encrypted_private_key` (optional PBKDF2/AES-GCM key, or null for client WebCrypto), `created_at`, `revoked_at` |
| `projects` | `id` (ULID) | `slug` (UNIQUE), `title`, `require_witness` (boolean), `default_tsa_url`, `created_at` |
| `project_members` | `(project_id, user_id)` | `role` (`admin` \| `researcher` \| `witness` \| `viewer`), `added_at` |
| `entries` | `id` (ULID) | `project_id` (FK), `slug`, `title`, `work_date` (`YYYY-MM-DD`), `author_id` (FK), `protocol_id` (nullable FK), `current_version` (int), `state` (`draft` \| `signed` \| `witnessed`), `latest_manifest_sha256`, `latest_seal_sha256`, `updated_at` |
| `entry_versions` | `(entry_id, version)` | `manifest_sha256` (UNIQUE), `sign_seal_sha256`, `witness_seal_sha256` (nullable), `tsa_token_sha256` (nullable), `amend_reason` (nullable), `signed_at`, `witnessed_at` |
| `witness_requests` | `id` (ULID) | `entry_id` (FK), `version` (int), `requested_by` (FK), `witness_user_id` (FK, CHECK `witness_user_id <> requested_by`), `status` (`pending` \| `completed` \| `declined`), `note`, `created_at`, `resolved_at` |
| `blobs` | `sha256` (64-hex) | `byte_size` (bigint), `media_type`, `original_filename`, `storage_backend` (`local` \| `s3`), `uploaded_by`, `created_at` |
| `entry_blobs` | `(entry_id, version, sha256, path)` | Maps attachment paths in `manifest/1` to `blobs.sha256` |
| `protocols` | `id` (ULID) | `project_id` (FK), `slug`, `title`, `version` (int), `schema_json`, `updated_at` |
| `registry_entities` | `id` (ULID) | `code` (UNIQUE, e.g. `PLAS-0014`), `entity_type` (`sample` \| `plasmid` \| `cell_line` \| `animal` \| `antibody` \| `chemical` \| `equipment`), `name`, `rrid`, `cas_number`, `catalog_sku`, `supplier`, `lot_number`, `expires_on`, `quantity_value`, `quantity_unit`, `metadata_json`, `created_by`, `updated_at` |
| `entity_lineage` | `(parent_id, child_id)` | `relationship` (`derived_from` \| `aliquot_of` \| `transfected_with` \| `bred_from`), `entry_id` (nullable FK) |
| `storage_boxes` | `id` (ULID) | `code` (UNIQUE, e.g. `BOX-F2-B4`), `facility`, `freezer_name`, `shelf_rack`, `rows` (int), `cols` (int), `temperature_c` (numeric) |
| `storage_slots` | `(box_id, row_idx, col_idx)` | `entity_id` (FK, nullable), `tube_label`, `placed_by`, `placed_at` (UNIQUE constraint prevents double-booking) |
| `entry_mentions` | `(entry_id, target_kind, target_id)` | Tracks `@`-references from entries to `registry_entities`, `protocols`, `blobs`, or `entries` |
| `entries_fts` | `entry_id` | SQLite FTS5 / Postgres `tsvector` index over `title`, `tags`, `entry.md`, table cells, and sample codes |

---

## 3. Core Bench Systems

### 3.1 Entries, Protocols, and Papers

1. **Daily Experiment Entry (`conductscience.lab-notebook.entry/1`)**:
   - Each bench run creates a ULID-identified entry at `/notebook/entries/<id>` with `workDate` (`YYYY-MM-DD`), `title`, `author`, `template`, and `tags`.
   - `entry.md` stores CommonMark prose alongside fenced typed blocks (`lab-notebook-materials`, `lab-notebook-protocol-run`, `lab-notebook-table`, `lab-notebook-sequence`, `lab-notebook-reaction`, and `lab-notebook-plate`).
2. **Runnable Protocol Templates (`conductscience.lab-notebook.protocol/1`)**:
   - A protocol defines numbered steps (`stepNumber`, `instruction`, `durationSeconds`, `warning`), scalable reagent lines (`baseAmount`, `unit`, `scalable`), and expected result tables.
   - Clicking **Start protocol run** (for example at `8.8x` batch scale for `8` samples plus `10%` overage) creates today's `Entry` with scaled reagent amounts.
   - Each step renders a checkbox, an elapsed timer, and a `Deviation note` toggle so any departure from the SOP is recorded before signing.
3. **Entry-to-Paper Promotion (`derivedFrom` Provenance)**:
   - Manuscripts and grant proposals (`manuscripts/<id>.json`) pull directly from signed entries.
   - Selecting signed entries and clicking **Add to paper** copies protocol steps, reagent lot numbers, and RRIDs into **Methods**, and copies assay tables and `ConductViz` figures into **Results & Figures**.
   - Every promoted table, figure, and manuscript commit stores `derivedFrom` (`{ entryId, workDate, version, manifestSha256, sealSha256 }`). Auditors inspecting a `.labitem.zip` or `.eln` archive can trace any published figure back to the exact signed bench runs.

### 3.2 Binary File Vault

1. **Streaming Content-Addressed Store (`POST /api/notebook/blobs`)**:
   - Streams uploads to a temporary file while computing SHA-256, verifies `X-Content-SHA256` when supplied, and moves the file atomically to `blobs/<sha2>/<sha256>` (or an S3 bucket when `S3_BUCKET` is set).
   - Identical files across revisions store one physical copy. Deleting an attachment in a draft removes only the link; blobs referenced by signed manifests are never deleted.
2. **Inline Local File Viewers**:
   - **Microscopy and Gel Images (`.png`, `.jpg`, `.webp`, `.svg`, 8/16-bit `.tiff`)**: client-side UTIF/Canvas renderer with non-destructive histogram contrast stretch and scale-bar overlay, leaving raw `.tiff` bytes untouched.
   - **Chromatograms and Sequences (`.ab1`, `.gb`, `.gbk`, `.fasta`, `.dna`)**: pure TypeScript ABIF parser drawing 4-channel (`A/C/G/T`) SVG fluorescence traces and Phred quality bars.
   - **Plate Reader and Behavioral Data (`.csv`, `.tsv`, `.xlsx`)**: `96`-well (`8x12`) and `384`-well (`16x24`) plate heatmaps plus EthoVision, ANY-maze, and DeepLabCut trial tables feeding straight into `ConductViz`.
   - **PDF Documents (`.pdf`)**: inline page reader with page-number anchors.

### 3.3 Accounts, Roles, and Witnessing

1. **Self-Hosted Auth and OIDC**:
   - When `NOTEBOOK_AUTH_MODE=required`, an empty `users` table prompts `/notebook/setup` to create the initial `Admin / PI` account (`crypto.scrypt` password hash with 16-byte random salt and HTTP-only `SameSite=Lax` cookie).
   - Setting `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, and `OIDC_CLIENT_SECRET` enables OpenID Connect login (Keycloak, Okta, Microsoft Entra, or Google Workspace).
   - Hosted `https://conductscience.org/notebook` uses ConductScience SSO (`auth.conductscience.com`).
2. **Immutability and Two-Person Witnessing**:
   - **Sign (`kind: "sign"`)**: The author signs the canonical RFC 8785 `manifest/1` covering `entry.json`, `entry.md`, table files, and all attached blob SHA-256 hashes. The server appends `seal/1` to `.research/lab-notebook/chains/<chain>.jsonl`, requests an RFC 3161 timestamp, and locks the version row.
   - **Write Lock**: Any `PUT` or `DELETE` against a signed entry version returns `HTTP 409` (`ENTRY_VERSION_LOCKED`).
   - **Witness (`kind: "witness"`)**: The author requests review from a colleague (`witness_user_id != author_id` with role `admin`, `researcher`, or `witness`). The colleague inspects the read-only entry and clicks **Witness entry**, appending a `witness` seal over the `v1` `manifestHash`.
   - **Amend (`v2`)**: Clicking **Amend (v2)** requires a plain-text reason (`>= 8` characters), clones `v1` into a `v2` draft with `amends: { version: 1, manifest: "<v1-sha256>" }`, and preserves `v1` in history.

### 3.4 RFC 3161 Trusted Timestamps

1. **Zero-Leakage Timestamp Query (`lib/labNotebook/rfc3161.ts`)**:
   - Takes only the 32-byte SHA-256 `sealHash` of the canonical `seal/1` line.
   - Encodes an ASN.1 DER `TimeStampReq` (`version = 1`, `id-sha256` imprint, 64-bit random `nonce`, `certReq = TRUE`) and `POST`s `application/timestamp-query` to `NOTEBOOK_TSA_URL` (`https://freetsa.org/tsr` by default, or DFN, Sectigo, or DigiCert). No prose, author names, or filenames leave the server.
2. **Verification and Offline Queue**:
   - Parses the DER `TimeStampResp`, checks `PKIStatus` (`0` or `1`), confirms imprint and nonce equality, and verifies the CMS `SignedData` certificate chain against `contracts/lab-notebook/tsa-roots.pem`.
   - Appends one canonical `conductscience.lab-notebook.timestamp/1` JSON line containing the base64url DER `token` to `.research/lab-notebook/timestamps/<chain>.jsonl`. If the host is offline at signing time, a background queue stamps the seal once network access returns.

### 3.5 Lab Inventory and Cryoboxes

1. **Workspace Registry (`registry/entities/<CODE>.json`)**:
   - Assigns typed prefixes (`SAMP-`, `PLAS-`, `CELL-`, `MICE-`, `ANTB-`, `CHEM-`, `EQUP-`) with monotonic 4-digit counters.
   - Typing `@` in `entry.md` or any table cell searches the registry by code, name, lot, RRID, or CAS number. Selecting `@PLAS-0014` inserts a linked chip, writes an `entry_mentions` row, and fills the entry's `conductscience.lab-notebook.materials/1` block.
   - Recording a consumed volume (`-25 uL`) in a signed materials block appends an auditable stock deduction on that entity.
2. **Parent-to-Child Lineage**:
   - Registering a derivative sample (`SAMP-0120`, RNA prep) under `Parent: @MICE-0042` writes a directed `entity_lineage` edge. Each entity page lists upstream parents, downstream aliquots/derivatives, and every signed entry referencing `@SAMP-0120`.
3. **Freezer Boxes and QR Tube Labels (`storage_boxes` + `storage_slots`)**:
   - Models `Facility -> Freezer/Cabinet -> Rack/Shelf -> Box (8x12, 9x9, 10x10) -> Well (A1..J10)`.
   - Renders zero-dependency SVG/PDF label sheets (`12.7 mm` cryovial cap QR dots and `25.4 x 12.7 mm` side strips) encoding `https://<host>/notebook/inventory/<CODE>`.

### 3.6 Open `.eln` Archive Migration

1. **Export `.eln` (`application/vnd.eln+zip`)**:
   - Follows The ELN Consortium v1.1 layout: one root folder containing `ro-crate-metadata.json` (`https://w3id.org/ro/crate/1.1/context`) describing `Dataset` entries, `Person` authors with ORCID, and `File` parts with `contentSize`, `encodingFormat`, and `sha256`.
   - Includes standalone HTML (`entry.html`), raw Markdown (`entry.md`), attached binary blobs, and `.research/lab-notebook/` manifests, seal chains, and RFC 3161 `.tsr` tokens for lossless round-trip verification.
2. **Import `.eln` and Competitor Exports (`lib/labNotebook/elnArchiveBridge.ts`)**:
   - Imports `.eln` archives from eLabFTW, Chemotion, Kadi4Mat, and RSpace by reading `ro-crate-metadata.json`, converting HTML bodies via `markdownHtmlBridge.ts`, storing attachments in `blobs/`, and sealing version 1 with `kind: "import"` and `entry.json.imported` metadata.
   - Imports Benchling ZIP exports (HTML/PDF entries, CSV registry/assay tables, and `.gb` plasmid files) into native `Entries`, `Inventory` items, and `Sequence` blocks under `import` seals.

### 3.7 Sequences and Chemical Reactions

Both domain blocks load via `next/dynamic` (`ssr: false`) only when inserted, adding `0 KB` to the default `/notebook` bundle:

1. **Sequence and Plasmid Block (`components/labNotebook/SequenceBlock.tsx`)**:
   - Parses FASTA, GenBank (`.gb`/`.gbk`), SnapGene (`.dna`), and ABIF (`.ab1` chromatograms).
   - Renders circular and linear plasmid maps (`seqviz`, `Apache-2.0`), feature tracks, NEB restriction cut sites with virtual digest bands, GC% and primer Tm readout, and `.ab1` trace zoom.
2. **Chemical Reaction Block (`components/labNotebook/ReactionBlock.tsx`)**:
   - Uses `openchemlib` (`BSD-3-Clause`, `< 220 KB` gzipped, with optional `ketcher` `Apache-2.0` full-screen sketcher) to draw or paste reactants and products via SMILES, InChI, or Molfile.
   - Computes exact molecular weight and drives a live stoichiometry table (`Role`, `Compound`, `MW`, `Equiv`, `mmol`, `Mass`, `Density`, `Volume`, `Actual mass`, `Yield %`). Changing the limiting reactant updates all target masses and volumes in `tabular-nums`.

---

## 4. Workspace Layout and UI Rules

Adding seven wet-lab systems fails if `/notebook` turns into a crowded cockpit. Every view follows `DESIGN.md` (`1.3.1`) and five layout rules that keep bench work calm and readable.

### 4.1 Three-Column Layout Limit

Many ELNs fail on `13"` and `14"` lab laptops by stacking an icon rail, project tree, entry list, editor, and inspector into four or five columns, crushing the writing canvas below `500px`.

ConductScience Notebook renders **at most three columns at `>= 1024px`**:
- **Left Rail (`248px`, Alabaster `#FAFAFA`, `1px solid #ECEEF2` right border)**: holds a 4-segment mode bar (`Entries | Protocols | Inventory | Papers`), `Ctrl+K` search, and the active mode's list inside the same rail:
  - **`Entries`** (`/notebook` or `/notebook/entries`): `+ New entry`, project/tag `<select>`, chronological list (`This week`, `Earlier`) with short dates and `Signed`/`Witnessed` checks, plus `All entries ledger` to open a full-width searchable table.
  - **`Protocols`** (`/notebook/protocols`): `+ New protocol` and categorized SOP templates.
  - **`Inventory`** (`/notebook/inventory`): location tree (`All items`, `Freezer 1 (-80°C)`, `Freezer 2 (-20°C)`, `Bench`, `Equipment`).
  - **`Papers`** (`/notebook/papers` or `/notebook/<docId>`): manuscript sections, figures, tables, readiness meter, and `Exports & preprints`.
- **Center Sheet (`flex: 1`, `min-width: 680px`, Gallery Paper `#FFFFFF`)**: one clean document or hairline data table (`65ch` prose width; data tables, plate maps, plasmid maps, and stoichiometry grids expand up to `880px`).
- **Right Drawer (`380px to 440px`, closed until opened)**: shows one focused panel (`Verify proof`, `Witness request`, `Cryobox & lineage`, `Insert from entries`, `Find papers`, or `AI Assistant`).

```text
+---------------------------+---------------------------------------------------+-----------------------------+
| [Entries|Prot|Inv|Papers] | Neurobiology Lab / 2026-12-21          [Sign v1]  | Verify Proof            [x] |
| [Search...        Ctrl+K] |---------------------------------------------------|-----------------------------|
| [+ New entry]             | Hippocampal Slice Patch-Clamp Run 14              | [v] Content hashes (4/4)    |
|                           | 2026-12-21 · Shuhan He · #electrophysiology       | [v] Ed25519 author seal     |
| THIS WEEK                 |---------------------------------------------------| [v] RFC 3161 TSA receipt    |
| > Patch-Clamp Run 14      | Objective                                         |     2026-12-21 16:42:09 UTC |
|   12/21 · Draft           | Test AMPA current recovery using @PLAS-0014 in    | [v] Witnessed by M. McKeon  |
|   Western Blot Sgt2       | slices from @MICE-0042.                           |                             |
|   12/19 · Witnessed       |                                                   | Files in Manifest (v1)      |
|                           | Protocol: Whole-Cell Patch v2 (8.8x scale)        | entry.json         1.2 KB   |
| EARLIER                   | [x] 1. Prepare oxygenated ACSF (300 mOsm)  14:02  | entry.md           4.8 KB   |
|   Pho85 Kinase Assay 3    | [x] 2. Incubate slices at 34°C             30:00  | trace-014.ab1    184.0 KB   |
|   12/14 · Signed          |     Note: Held 32 min while calibrating pipette.  |                             |
|                           | [ ] 3. Record baseline EPSCs (-70 mV)   [Start]   | [Download .eln (RO-Crate)]  |
| All entries ledger ->     |                                                   | [Download .labitem.zip]     |
+---------------------------+---------------------------------------------------+-----------------------------+
```

**Context Separation Rules:**
- In **`Entries`**, **`Protocols`**, and **`Inventory`**, journal-publishing tools (`36,651 Journal Writers`, `Abstract word budgets`, `ConductStory`, `Submission Navigator`) stay completely off-screen.
- In **`Papers`**, bench timers, cryobox grids, and stoichiometry calculators never appear; authors pull bench results through the **`Insert from entries`** drawer.
- Active left-rail rows use Deep Slate Ink (`#111827`, weight `600`) on Hover Cloud (`#F0F2F5`) or a `1px solid #D1D5DB` neutral surface. Colored left-border or top-border accent stripes (`border-l-2`, `border-t-2`, inset bars) are prohibited.

### 4.2 Zero-Login Local Start

Account gates before the first keystroke block evaluation.
- On `https://conductscience.org/notebook` (guest session) and local single-user runs (`npm run dev` or `NOTEBOOK_AUTH_MODE=local-optional`), the studio opens straight into `/notebook` with no sign-in wall.
- Sign-in is requested only when identity is required: clicking **`Sign entry`**, **`Request witness`**, or **`Share`**, or when an admin sets `NOTEBOOK_AUTH_MODE=required` on a shared lab server.

### 4.3 Borderless Blocks and Read Lock

1. **No Nested Card Cages**:
   - Blocks inside `entry.md` sit directly on Gallery Paper (`#FFFFFF`) separated by `28px` vertical spacing and `1px solid #ECEEF2` hairlines. Tables and charts are never wrapped inside nested bordered gray cards.
   - Secondary block actions (`Export CSV`, `Linear / circular`, `Plot table`, `Collapse`) appear only on hover or keyboard focus.
2. **Slash Menu (`/`) and Direct Drop/Paste**:
   - No 30-icon toolbar sits above the page. Typing `/` (or clicking `+ Insert`) opens a task-grouped menu (`Protocol steps`, `Materials & lots`, `Assay table`, `96-well plate`, `Attach file`, `Plasmid / sequence`, `Chemical reaction`, `Figure`).
   - Dropping `.gb`, `.fasta`, `.ab1`, `.tiff`, `.csv`, `.xlsx`, `.mol`, `.pdf`, or `.eln` onto the sheet hashes the file into `blobs/` and renders its inline viewer.
   - Pasting Excel or TSV ranges into any table or inventory view creates rows and columns in place with `Ctrl+Z` undo.
3. **Clean Read-Only Lock Once Signed**:
   - Signing `v1` strips all editing placeholders (`+ Add row`, `+ Add tag`, `/ command` prompts, empty deviation fields, resize handles).
   - One `1px` hairline status bar appears below the title (`Signed by Shuhan He · 2026-12-21 16:42 UTC · Witnessed by M. McKeon`) with `Verify proof` and `Amend (v2)` actions.

### 4.4 Provenance Visual States

The UI distinguishes verified bench records, legacy imports, and AI drafts:
- **Verified seal and RFC 3161 timestamp**: Verification Emerald (`#15803D`) check icon with exact UTC time (`Signed & timestamped 2026-12-21 16:42 UTC`).
- **Imported external record (`kind: "import"`)**: Muted Graphite (`#6B7280`) archive icon with explicit source notice (`Imported 2026-12-21 from eLabFTW; original date 2024-05-11 reported by source file, not independently timestamped`).
- **AI-assisted draft edits**: Staged inside `ReviewableDiffCard` with numeric and `@CODE` lock checks requiring human **Accept**. AI cannot mutate numbers or lot codes silently and cannot sign or witness entries.

### 4.5 Inventory and Cryobox Drawer

- **Center Sheet (`/notebook/inventory`)**: displays one filter bar (`Search code, name, lot, RRID, or CAS...`, segmented type filter, and `+ Register item`). Below it sits a borderless `1px` hairline-ruled table showing `tabular-nums` stock, expiry, and location (`Freezer 2 · Box B4 · C7`).
- **Right Drawer (`420px` on item or box selection)**:
  - **Box Grid**: interactive SVG `9x9` or `10x10` cryobox (`A1..I9`) with Indigo (`#4F46E5`) occupied-well dots and 1-click `Place tube here`.
  - **Lineage**: top-to-bottom SVG graph (`MICE-0042 -> SAMP-0119 -> SAMP-0120`) and every signed entry mentioning `@SAMP-0120`.
  - **Labels**: live SVG preview of `12.7 mm` cap QR dots and `25 x 13 mm` side strips with `Print label sheet`.

### 4.6 Tablet and Freezer Views

- **Desktop (`>= 1024px`)**: 3-column layout with keyboard shortcuts (`Ctrl/Cmd+K` jump, `Ctrl/Cmd+Shift+E` new entry, `Ctrl/Cmd+Enter` complete protocol step, `@` link entity, `/` insert block).
- **Bench Tablet (`768px to 1023px`)**: Left and right rails default closed as slide-over drawers (`Files` button top-left). Step checkboxes, timers, and well cells maintain `>= 44px x 44px` touch targets for gloved hands, and `Attach file` supports tablet camera capture (`accept="image/*"`).
- **Freezer Phone (`375px to 767px`)**: Scanning a tube QR opens `/notebook/inventory/<CODE>` in a single-column mobile view. It displays sample identity, remaining volume, box slot highlight, and `>= 44px` `Log aliquot` and `Move slot` buttons with zero horizontal scroll.

### 4.7 Type, Motion, and Verification

- **Typography**: `Inter` across UI, tables, and prose (`font-variant-numeric: tabular-nums` on all masses, concentrations, timers, coordinates, and versions); `IBM Plex Mono` restricted to nucleotide sequences (`ATCG`) and hashes inside `Verify proof`. Body sizes lock to `18px` headings, `15px` prose, `14px` controls, and `13px` dense table cells.
- **Motion**: Explicit `background-color`, `border-color`, `color`, `opacity`, and `transform` transitions (`150ms cubic-bezier(0.22, 1, 0.36, 1)`), never `transition: all`, honoring `@media (prefers-reduced-motion: reduce)`.
- **Design Verification**: Generate screens in Google Stitch against `DESIGN.md` before coding each new mode (`Entries`, `Protocols`, `Inventory`, `Verify Proof`). Every release must pass `audit-frontend-source.py` (`0` errors) and headless Chromium checks (`verify-page.py --mode dashboard`) at `1440x900`, `768x1024`, `390x844`, and `375x812`.

---

## 5. API, CLI, and MCP

### 5.1 HTTP Routes

Canonical endpoints mount under `/api/notebook/*` (with `/api/lab-notebook/*` preserved as an internal rewrite alias for backward compatibility):

- `POST /api/notebook/auth/setup` | `login` | `logout` | `oidc/callback`
- `GET/POST /api/notebook/entries` & `GET/PUT /api/notebook/entries/[id]` (returns `409` if version is signed)
- `POST /api/notebook/entries/[id]/sign` (validates `manifest/1` and `seal/1`, stamps RFC 3161 TSA, locks version)
- `POST /api/notebook/entries/[id]/witness` (enforces `witness_user_id != author_id`, appends `witness` seal)
- `POST /api/notebook/entries/[id]/amend` (requires `reason`, creates `v(N+1)` draft with `amends` pointer)
- `POST /api/notebook/blobs` & `GET /api/notebook/blobs/[sha256]` (content-addressed blob store)
- `GET/POST /api/notebook/protocols` & `POST /api/notebook/protocols/[id]/instantiate`
- `GET/POST /api/notebook/registry/entities`, `GET /api/notebook/registry/entities/[code]/lineage`, `GET/POST /api/notebook/registry/boxes`
- `POST /api/notebook/archive/export-eln` & `POST /api/notebook/archive/import-eln`

### 5.2 Command-Line Interface

`package.json` exposes `notebook` as the primary CLI command (keeping `lab-notebook` as an alias):

```bash
# Vault initialization and SQLite index recovery
notebook init [dir]
notebook reindex [dir]

# Entries, Ed25519 signing, witnessing, and RFC 3161 timestamping
notebook entry new --title "Patch-Clamp Run 14" --protocol patch-clamp-v2
notebook entry sign <entry-id> --key ~/.notebook/ed25519.pem --tsa https://freetsa.org/tsr
notebook entry witness <entry-id> --key ~/.notebook/witness.pem
notebook verify <path-to-vault | archive.eln | bundle.labitem.zip>

# Open .eln (RO-Crate 1.1) interchange and competitor migration
notebook export-eln --project neuro-lab --out neuro-lab-2026.eln
notebook import-eln <elabftw-export.eln | benchling-export.zip>
```

### 5.3 Local MCP Tools

`notebook-mcp` (`bin/lab-notebook-mcp.mjs`) exposes deterministic JSON-RPC 2.0 stdio tools for local coding and research agents:
- **Read tools (on by default):** `entries_search`, `entries_get`, `protocols_list`, `registry_lookup`, `registry_lineage`, `freezer_find_slot`, `verify_record`.
- **Draft write tools (`NOTEBOOK_MCP_ALLOW_WRITE=1`):** `entries_create_draft`, `entries_append_table`, `protocols_instantiate`, `registry_register_draft`, `manuscript_promote_entries`.
- **Signing boundary:** The MCP server never exposes `entry_sign` or `entry_witness`. Legal attestations require an authenticated human action in the UI or local CLI passphrase confirmation.

---

## 6. Open-Source and Cloud Scope

Limiting self-hosted seats or blocking `.eln` export stalls adoption in academic and biotech labs. The Apache-2.0 open-source core includes the complete single-server ELN; ConductScience Cloud monetizes managed storage scale, enterprise compliance, and live literature and journal intelligence.

| Capability | Open-Source Self-Hosted (`Apache-2.0`) | ConductScience Cloud |
| --- | --- | --- |
| **Entries, Protocols, Figures, Table 1, Papers** | Full, unlimited | Full, unlimited on Pro and Lab plans |
| **Sequences (`SeqBlock`) & Chemistry (`ChemBlock`)** | Included (`Apache-2.0` / `BSD-3-Clause`) | Included |
| **Storage & Backups** | Self-managed disk or S3 + SQLite/Postgres | Managed multi-region object storage and daily backups |
| **Accounts & Witnessing** | Local auth + standard OIDC, unlimited seats | Managed team workspaces, external collaborator invites, ConductScience SSO |
| **Seals & RFC 3161 Timestamps** | Ed25519 + FreeTSA or custom TSA URL | Managed dual commercial TSAs (DigiCert + Sectigo), daily RFC 9162 Merkle roots, 21 CFR Part 11 validation pack |
| **`.eln` & `.labitem.zip` Import/Export** | Full CLI + UI import and export | Full import and export + 1-click Crossref dataset DOI minting |
| **Literature & Citation Checks** | Public Crossref and Europe PMC DOI lookup | Full ConductScience Library supporting/contradicting sentence quotes, retraction alerts, clinical trials, patents, and FDA filings |
| **AI Writing & Preflight** | Bring-your-own-key (OpenAI, Anthropic, Gemini, local Ollama) | Managed ConductScience Journal Writer across 36,651 journal rulebooks + submission preflight |
| **Instrument & App Auto-Ingestion** | Manual file drop, `.labitem.zip`, localhost MCP | Automatic cloud Inbox sync from ConductVision, Conductor OS, ConductColony, and Box QR hardware leases |

Surface links:
- Canonical hosted workspace: https://conductscience.org/notebook
- Open-source repository: https://github.com/ConductScience-Foundation/lab-notebook
- Dataset DOI repository: https://conductscience.org/data

---

## 7. Six-Phase Delivery Roadmap

Each phase ships with unit and integration tests, passes Ubuntu and Windows CI, and passes multi-viewport Chromium layout audits:

1. **Phase 1: Folder + SQLite Storage, Entries Mode & Protocols (`v0.2.0`)**
   - Ship canonical `entry/1` disk storage under `.notebook/`, SQLite FTS5 index, `notebook reindex`, the 4-mode left rail (`Entries | Protocols | Inventory | Papers`), slash-command block menu, `protocol/1` runner with scaled reagents and timers, and `Add to paper` (`derivedFrom` links).
2. **Phase 2: Content-Addressed Blob Vault & Inline Viewers (`v0.3.0`)**
   - Ship streaming SHA-256 `blobs/<sha2>/<sha256>` (local disk + optional S3) at `/api/notebook/blobs` and inline viewers for `.tiff` images, PDFs, `96`/`384`-well plate CSVs, and `.ab1` chromatograms.
3. **Phase 3: Multi-User Auth, Roles, Witnessing & RFC 3161 Timestamps (`v0.4.0`)**
   - Ship local scrypt + OIDC login at `/notebook/setup`, 4 project roles, `409 ENTRY_VERSION_LOCKED` immutability, two-person `Witness` queue, `Amend (v2)`, ASN.1 DER RFC 3161 TSA client (`timestamp/1`), and the `Verify proof` drawer + CLI verifier.
4. **Phase 4: Lab Inventory, Sample Lineage & Cryobox QR Labels (`v0.5.0`)**
   - Ship `/notebook/inventory`, `registry_entities`, `entity_lineage`, `storage_boxes`/`storage_slots`, cross-entry `@CODE` autocomplete and stock deductions, interactive SVG cryobox picker, mobile QR freezer route (`/notebook/inventory/<CODE>`), and SVG/PDF label sheets.
5. **Phase 5: Bidirectional `.eln` (RO-Crate 1.1) & Competitor Importers (`v0.6.0`)**
   - Ship lossless `.eln` export and import (`eLabFTW`, `Chemotion`, `Kadi4Mat`, `RSpace`) plus Benchling ZIP migration in `/notebook` and `notebook import-eln`.
6. **Phase 6: Lazy-Loaded Sequences (`SeqBlock`) & Chemistry (`ChemBlock`) (`v1.0.0`)**
   - Ship dynamic-imported plasmid/sequence maps with virtual restriction digests and 2D chemical reaction structures with live stoichiometry tables.
