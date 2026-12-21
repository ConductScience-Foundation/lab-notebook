# Lab Notebook contract

This folder defines the files that the ConductScience Lab Notebook reads and writes.
Teams building extensions (Data science, Sequence, Journal and Search) build against it.
The design is in [`docs/specs/2026-11-07-lab-notebook-design.md`](../../docs/specs/2026-11-07-lab-notebook-design.md), sections 4, 5 and 8.

- Record formats: version 1, ready to freeze: locked, and frozen when the lock says so.
- Test vectors: version 1.0.0.

## Format version 1 is ready to freeze

Every record names its format in a `format` field, for example `conductscience.lab-notebook.item/1`.
Version 1 of every file here is a draft until the Lab Notebook's release 0.3.0 ships. It is ready to freeze, and not frozen yet.
Until the freeze it can change, and each change is listed under [Changes to the draft](#changes-to-the-draft).
From the freeze on, version 1 is frozen.
A later addition keeps `/1`, so a reader must accept fields it does not know.
A change that would break an existing reader gets `/2`.

### Locking format version 1

`format-1.lock.json` holds the SHA-256 of every schema and of every part of every vector file: each case, and each list or value the cases share.
`version` in a vector file, `extensions.json` (a registry that grows) and `fixtures/` (samples) are not locked.
A part's hash is taken over its canonical JSON (RFC 8785), so line endings and spacing change nothing.
CI runs `node scripts/check-format-lock.mjs`, which names each locked part that changed or vanished. What it does then depends on the lock's `frozen`:

- While `frozen` is `false`, a change only warns, and still goes under Changes to the draft. `node scripts/check-format-lock.mjs --write` locks the changed parts again.
- Once `frozen` is `true`, the check fails. A case never changes: add a new case. A schema may gain an optional field and nothing else (design section 8). Then run `node scripts/check-format-lock.mjs --accept <schema> "<what it gained>"`, which locks the schema's new text and records it, with the date, in the lock's `changes`, and add a dated line to the change list below.
- A new part always passes: a new case, a new vector file, a new schema. `--write` locks it.

To freeze, after the server work and before anyone outside ConductScience signs a record, make one commit that sets `"frozen": true` in `format-1.lock.json`, changes this section's first paragraph and the first list item above to say version 1 is frozen, and adds a dated line to the change list. Run `node scripts/check-format-lock.mjs --write` first, so every part is locked.

## Reading a record file

Every reader of a record file turns its bytes into text in one of two ways: the Rust host, the TypeScript core, `check.html` and the browser demo's backend all do the same.

- A manifest, a day record and an item (`item.json`) must be UTF-8 as they stand. A file with bytes that are not UTF-8 is damaged, and a leading byte order mark (U+FEFF) is kept, which makes the text not JSON.
- Every other record file (a chain, receipts, timestamps, `keys.json`, `entry.json`, a draft and `.research/project.json`) is read with U+FFFD for each stretch of bytes that is not UTF-8, and a leading byte order mark kept. A line's hash is the hash of the text read, so every reader hashes the same text.

A damaged line in a chain, receipts or timestamps file is a problem on that line, and the other lines are still read.

## Files

| File | What it describes |
| --- | --- |
| `item.schema.json` | An item: a result an extension sends to a person's inbox (design section 8.1). |
| `extensions.json` | The registered extension names. An item's `type` starts with one of them and a dot. |
| `entry.schema.json` | `entry.json`, which holds an entry's id, title, work date, author, template and tags, and for an imported entry, where it came from. |
| `manifest.schema.json` | A manifest: the files of one signed version of an entry, with their sizes and SHA-256 hashes (design section 5.1). |
| `seal.schema.json` | A seal: one signature, stored as one line of a chain file (design section 5.2). Its kind is `sign`, `witness` or `import`. |
| `receipt.schema.json` | A receipt: ConductScience's signed record of when it received a seal (design section 5.3). It names the region whose receipt service issued it. |
| `keys.schema.json` | The public keys that sign receipts, each with its issuer. |
| `materials.schema.json` | A materials block: the JSON inside an entry's `lab-notebook-materials` code block, one line per material, each of which can link to an item in an outside inventory (design section 4). |
| `timestamp.schema.json` | A timestamp line: an RFC 3161 timestamp of one seal from an outside timestamp authority (design section 5.6). |
| `daily.schema.json` | A day record: the Merkle root of one region's receipts of one UTC day, its timestamp, and a proof for each of the notebook's receipts that day (design section 5.6). |
| `vectors/` | Test vectors: inputs, each with the exact answer an implementation must give. |
| `format-1.lock.json` | The lock of format version 1: the SHA-256 of every schema and vector part, and whether version 1 is frozen (see [Locking format version 1](#locking-format-version-1)). |

A schema cannot check every rule.
For example, an item's `type` must start with its `source.extension`.
When a schema leaves a rule out, its `description` says so, and the vectors test that rule.

## Items as files (`.labitem.zip`)

An extension can also give a person an item as a file, for example as a download when they work offline.
They import it into the desktop app's inbox (design section 8.2).
The file is a zip whose name ends in `.labitem.zip`, and it holds:

- `item.json`, at the root of the zip: the item in UTF-8, valid under `item.schema.json`.
- `files/<sha256>` for each of the item's files: that file's bytes, under the `sha256` the item gives it. When several files have the same bytes, put them in the zip once.

The zip's contents may come in any order, each stored or compressed with Deflate.
Zip64 is fine; encryption is not.

Each file keeps its `url`, an `https://` address as the schema requires, but the app never opens it: the bytes come from the zip.
The URL can point at your service's page for the file.
Do not use a link that carries a secret, such as a signed download link, since the zip may be passed around.

The app refuses the whole zip when:

- any name in it would leave the folder it is unzipped into, such as `../x`, an absolute path or a link, even a name the app does not use;
- `item.json` is missing, is not UTF-8 JSON, or is not a valid item;
- one of the item's files is missing from `files/`, or its size or SHA-256 is not what the item says;
- the inbox holds a different item with the same `id` (see [Sending an item again](#sending-an-item-again)).

It ignores every other name in the zip.

## Sending an item again

A producer gives one result one `id`, and a new `id` when its inputs change.
The Inbox keeps each `id` once, however the item arrives: sent to the Inbox address or imported from a `.labitem.zip`.
It compares the item with the one it holds field by field, and each file by its name, media type, size and SHA-256, never by its `url`.

- The same item again changes nothing, so sending again is safe. The Inbox address answers `200` with the item's `inboxId` and `status`, where a new item gets `201`. The item keeps how it first arrived: one sent and then imported still shows as sent.
- A different item under an `id` the Inbox holds is refused whole, and the item held stays. The Inbox address answers `409` with `{"error": {"code": "item_conflict", "message": "...", "field": "id"}}`, and an import says the inbox already holds a different item with this ID.
- An item that breaks the item rules gets `422` with `{"error": {"code": "...", "message": "...", "field": "..."}}`.

## Test vectors

| File | What each case gives |
| --- | --- |
| `vectors/canonical.json` | A JSON text and its canonical form (RFC 8785), or that it is rejected. |
| `vectors/manifest.json` | The fields of a manifest and its exact text and fingerprint, or the error. |
| `vectors/chain.json` | A chain file, the seals read from it, and the problem found on each line. |
| `vectors/receipt.json` | A receipt and the result of checking its signature. Its `keysDocuments` give a keys document and the keys read from it, or `wrong-format`; its `trustLists` give lists of keys and the keys trusted when they are merged; its `regionIds` give values and whether each is a region id. |
| `vectors/item.json` | An item, and either `valid: true` or the error code and field. An item that a strict JSON parser would refuse, one with a lone surrogate, is given instead as JSON text in `json`, to be read as JavaScript's `JSON.parse` reads it. |
| `vectors/check.json` | A whole notebook folder, what the check trusts (`trust`: receipt keys with their `source`, and timestamp roots), the time it runs at (`now`), what the receipt service says when the check is online (`online`, null when it is offline), and the full report of "Check signatures". |
| `vectors/materials.json` | The JSON text of a materials block, and either the exact text a writer gives for it (`written`) or the error code and field. A valid block is the parsed text, keys a reader does not know included. |
| `vectors/timestamp.json` | An RFC 3161 token, the imprint it should cover and the roots trusted, the result of checking it, and the claims a reader finds without checking it. Its `files` give a timestamp file, the lines read from it, and the problem found on each line. |
| `vectors/merkle.json` | A leaf, its audit path in a tree of a given size and root, and whether the path proves the leaf (RFC 9162, section 2.1). The file also gives the roots of the trees over its `leaves`. |
| `vectors/daily.json` | A day record, the notebook's receipts, the root the receipt service published (null when the check is offline), and the result of checking the day. |

Each file is `{ "version": "1.0.0", "cases": [...] }`. Some add the inputs their cases share, such as the trusted roots, or more lists of cases, such as `files`.
The Lab Notebook's TypeScript and Rust code must both pass every case, except `vectors/materials.json`: the desktop host reads no materials block yet, so only the TypeScript code passes it for now.
A team that writes its own code for items should also pass `vectors/item.json`, and one that writes materials blocks, such as an inventory extension, `vectors/materials.json`.

The files are pure ASCII.
Every other character is written as a `\u` escape, which leaves the parsed values unchanged.
This keeps a decomposed name like `Cafe` plus a combining accent visible in a review.

## Making and checking the vectors

The vectors come from `vectors/generate.mjs`.
It needs Node 22 or later and no packages.
It uses fixed ids and times, so every run writes the same bytes.

```bash
node contracts/lab-notebook/vectors/generate.mjs           # write the ten files
node contracts/lab-notebook/vectors/generate.mjs --check   # exit 1 if a committed file differs
```

To change a case, edit the module that holds it, run the generator, and commit the modules with the ten files.

| Module | What it holds |
| --- | --- |
| `vectors/records.mjs` | Canonical JSON, hashing, test keys and record builders. |
| `vectors/example-notebook.mjs` | The example notebook that most of the files describe. |
| `vectors/record-cases.mjs` | The cases of `canonical.json`, `manifest.json`, `chain.json`, `receipt.json` and `item.json`. |
| `vectors/check-cases.mjs` | The first cases of `check.json`: the scenarios that came with task A1 of the Lab Notebook plan. |
| `vectors/check-clause-cases.mjs` | The cases of `check.json` after those, each for one clause of the Check rules. |
| `vectors/check-addition-cases.mjs` | The last cases of `check.json`, for the Check rules that the format additions plan adds: outside timestamps, day records, import seals, where each receipt key came from, and the receipt service's facts. |
| `vectors/check-notebooks.mjs` | The states of the example notebook that the cases of `check.json` start from. |
| `vectors/check-report.mjs` | How a case of `check.json` writes its report, and the checks that each report agrees with itself. |
| `vectors/check-stamps.mjs` | The timestamp lines and day records that the cases of `check.json` hold, and an authority under a root that no case trusts. |
| `vectors/materials-cases.mjs` | The cases of `materials.json`, each written text and error by hand. |
| `vectors/proof-cases.mjs` | The cases of `timestamp.json`, `merkle.json` and `daily.json`. |
| `vectors/token-reading-cases.mjs` | The cases of `timestamp.json` that pin settled readings of the Token rules, after those of `proof-cases.mjs`, and their roots. |
| `vectors/token-claims.mjs` | The claims of each token case of `timestamp.json`, from the genTime and signer each token was built with, and the four cases whose claims are written by hand. |
| `vectors/test-pki.mjs` | The test certificates and timestamp tokens. |
| `vectors/proof-fixtures.mjs` | The DER of the certificate and six tokens whose ECDSA or RSA-PSS signatures change on every run, frozen, and a token captured from a commercial timestamp authority. |
| `vectors/der.mjs` | The DER writer that builds every certificate and token, the broken ones included. |
| `vectors/generate.mjs` | Writes the ten files, or checks them. |

The generator computes only hashes, signatures, certificates and tokens, and the `claims` of the token cases in `timestamp.json`.
It derives the claims from its own inputs, never from either core: the genTime and signer it built each token with, or those recorded beside the captured token.
Every status, file list, line problem, conflict, day and total in `check.json` was written by hand from the Check rules in [`docs/plans/2026-11-07-lab-notebook-plan.md`](../../docs/plans/2026-11-07-lab-notebook-plan.md), as the format additions plan amends them.
Every result in `timestamp.json`, `merkle.json` and `daily.json` was written by hand from the Token rules and Day rules in [`docs/plans/2026-11-07-lab-notebook-format-additions-plan.md`](../../docs/plans/2026-11-07-lab-notebook-format-additions-plan.md).
That way the answers do not come from a third implementation that could share a bug.

## Test keys

The receipts in the vectors are signed with two published test keys.
Their secret keys are tests 1 and 2 of RFC 8032, section 7.1, and their ids are `cs-labnotebook-test-1` and `cs-labnotebook-test-2`.
They are TEST ONLY.
Anyone can sign with them, so the app never trusts them.
The key list in `vectors/receipt.json` also names test key 2's public key under the id `cs-labnotebook-test-2-ed25519ph` and the algorithm `Ed25519ph`, which readers skip.
The test keys name the issuer `ConductScience test vectors (TEST ONLY)`, apart from those in cases about the issuer itself, and every receipt names the region `eu`.

## Test certificates and timestamp tokens

The timestamp tokens in the vectors come from a test certificate hierarchy built by `vectors/test-pki.mjs` from published test keys: those of RFC 9500, and for the Ed25519 authority, the first test key of RFC 8032.
They are TEST ONLY.
Their private keys are public, so the app never trusts the test root.

ECDSA and RSA-PSS signatures differ on every run, so the certificate and tokens that need them were made once and are kept in `vectors/proof-fixtures.mjs`.
Every run of the generator builds them again around their frozen signatures and stops if the bytes differ.
To make them again after a change that reaches them, run both commands, then commit `proof-fixtures.mjs` with the vector files:

```bash
node contracts/lab-notebook/vectors/test-pki.mjs --freeze
node contracts/lab-notebook/vectors/generate.mjs
```

`vectors/proof-fixtures.mjs` also keeps a token captured from DigiCert's timestamp service, with its root, which OpenSSL verified when it was captured.

Every token in `vectors/check.json` is the test RSA TSA's, under the test root its cases trust, except in the case of an authority the check does not trust: that authority's root is the test keys again, under names of their own.

## Changes to the draft

Newest first. Add a dated line for each change to a format version 1 file or to the vectors.

- 2026-12-14: `extensions.json` registers `conductvision` (ConductVision), behavioral video and microscopy analysis packages (`.labitem.zip` sideload and Inbox delivery), whose items are of type `conductvision.behavioral-analysis`. The registry grows and is not locked, and no schema or vector changed; the gateway's names and the app's Inbox labels take it.
- 2026-11-17: `extensions.json` registers `hosted-pipelines` (Hosted pipelines), the data-product lanes' Add to Lab Notebook, whose items are of type `hosted-pipelines.run`. The registry grows and is not locked, and no schema or vector changed; the gateway's names and the app's Inbox labels take it.
- 2026-11-17: [Sending an item again](#sending-an-item-again) is written down. The Inbox refuses a different item under an `id` it holds with `409` `item_conflict`, where before it took any item from the same extension as the one held and an import replaced it. No schema or vector changed.
- 2026-11-17: [Reading a record file](#reading-a-record-file) is written down. The Rust host and the TypeScript core already read this way; the browser demo's backend now does too (a manifest that is not UTF-8 is damaged, a byte order mark is kept in `project.json` and `item.json`, and a chain, receipts or timestamps file that holds bytes that are not UTF-8 is read lossily, not as empty). No schema or vector changed.
- 2026-11-17: `format-1.lock.json` is new, with `scripts/check-format-lock.mjs`: it locks every schema and every part of every vector file (420 parts) and is not frozen. No schema or vector changed.
- 2026-11-09: Three token cases follow the earlier 114 in `vectors/timestamp.json`, in `vectors/token-reading-cases.mjs`: "malformed: a subject key identifier sid that no certificate in the bag has", "malformed: a token with no certificates [0]" and "valid: the TSA certificate's subject with neither a commonName nor an organizationName, which gives an empty authority". The two malformed cases have claims with `authority: null`, and the valid one has `authority: ""`. No earlier case changed.
- 2026-11-09: Each token case in `timestamp.json` gives the claims a reader finds without checking the token: `claims` is null when Token rules 1 to 3 or rule 5's SignerInfo shape find the token `malformed`. Otherwise `time` is the genTime written the way [Token rule 11](../../docs/plans/2026-11-07-lab-notebook-format-additions-plan.md#token-rules) writes it, and `authority` comes from the first certificate in the bag that the SignerInfo's identifier names, read as rule 11 reads the signer certificate's name: its commonName, else its organizationName, else `""`. A token whose bag holds no certificate the identifier names, or that has no bag, gives `authority: null`.
- 2026-11-08: `.labitem.zip`, an item given as a file, is defined under [Items as files](#items-as-files-labitemzip): `item.json` at the root of the zip, and each file's bytes at `files/<sha256>`, once for each SHA-256. No vector changed.
- 2026-11-08: In `vectors/check.json`, each case's `trustedKeys` becomes `trust`: `keys`, each with its `source` (`"built-in"`, or the address of the list it came from), and `timestampRoots`, DER certificates in base64url. Each case also gains `now`, the time the check runs at, and `online`, the receipt service's facts, which is null for an offline check. Each report gains `online`, `days`, the totals `imported`, `waitingTimestamp` and `badTimestamp`, `service` and `endsBeforeService` on each chain, and `timestamp` and `receiptKey` on each seal. Every earlier case keeps its meaning: each seal with a receipt gains a token from the test RSA TSA, dated one second after its receipt, and every day of its receipts is `pending`. Seventeen cases follow the earlier 37, in `vectors/check-addition-cases.mjs`: "waiting for a timestamp", "a timestamp naming another seal", "a timestamp from an authority the check does not trust", "a receipt without its region (a wrong-format line; the seal waits for a receipt)", "an imported entry, which is listed as imported", "an imported entry with a witness", "an imported entry amended by a signed version 2", "an import seal of version 2, which is invalid-seal and counts for nothing else", "a day record that matches", "a receipt added after its day closed (missing-proof, and the seal is bad-receipt)", "a day proof that does not match", "a day timestamp made before the day ended", "a key from an added address, shown with its issuer and source", "two lists giving one key id, where the first list wins and the receipt, signed by the second list's key, is bad-receipt", "online: a chain that ends before the service's newest signature", "online: a chain the notebook lacks" and "online: a published root that differs".
- 2026-11-07: `vectors/timestamp.json` gains 26 cases after its 88, and 4 roots after its 2. No earlier case or root changed. Seventeen cases pin the readings of the Token rules that plan 0.1.4 settled: a commonName that starts with U+FEFF, as a BMPString and as a UTF8String; genTimes in the years 0050 and 0000 and on 0100-02-29, under a root valid from the year 1000; an INTEGER in place of the SignerInfo; how deep nested SETs may go in an unsigned attribute and in `crls`; private tags in `crls`; a critical TSTInfo extension with a bad genTime, a repeated extension and an empty one; a trusted root whose extensions are an empty SEQUENCE; a constructed subject key identifier sid; a second certs entry that is an INTEGER; and a search that stops at 1,000 steps after a path that failed only on time. Nine more come from comparing the TypeScript and Rust checks: a critical subjectKeyIdentifier in the TSA certificate and in an intermediate, and an unknown critical extension in the TSA certificate; an unsignedAttrs `[1]` that is primitive, and one that is empty; the trusted root as the 1,000th and as the 1,001st candidate; a P-256 key whose BIT STRING has an unused bit; and an extendedKeyUsage that lists timeStamping twice. A name repeated in a case's `roots` stands for that root repeated. The new cases are in `vectors/token-reading-cases.mjs`.
- 2026-11-07: Format version 1 gains four of the additions in design 0.2.0, section 8.6. Each key in a keys document names its `issuer`, and a reader treats an Ed25519 key without a non-empty one as `wrong-format`. Each receipt names its `region`, an id such as `eu`, and its number counts within that region; a receipt line without a region id is `wrong-format`. A seal's `kind` may be `import`, with its own meaning, for version 1 of a record brought in from another system, and that entry's `entry.json` says where the record came from in `imported`, written last. Two new records hold outside timestamps: a timestamp line for each seal (`timestamp.schema.json`) and a day record for each region's day of receipts (`daily.schema.json`). Every receipt in the vectors gains region `eu` and every key the issuer `ConductScience test vectors (TEST ONLY)`, so every receipt line and its signature changed, and no existing hash and no expected result did. `vectors/receipt.json` gains `keysDocuments`, `trustLists` and `regionIds`, `vectors/chain.json` gains "a valid desktop chain whose first seal is an import, then a witness of it", and `vectors/timestamp.json`, `vectors/merkle.json` and `vectors/daily.json` are new.
- 2026-11-07: `materials.schema.json` is new: the materials block of design section 4, with the inventory link of section 8.6 from the start. Only a line's `name` is required, and it may be empty while a person is typing it. A reader keeps every key it does not know, at every level, and a writer puts them after the known keys. `vectors/materials.json` is new, with 22 cases. Its error codes follow the item reader's (`wrong-format`, `missing`, `wrong-type` and `url`), with one more, `bad-json`, for text that is not JSON.
- 2026-11-07: A sign seal whose manifest file is intact and holds a valid manifest of another notebook, entry or version signs no version: it is `invalid-seal`, compares no entry folder and makes no conflict (Check rules 2, 4 and 6). When two files in an entry folder have paths that are one in NFC, the copy with the signed hash and size is the signed file, or, when none has them, the first by the UTF-16 order of its path before NFC; every other copy is listed with `expected` null, after the signed copy (rules 4 and 5). `vectors/check.json` gains four scenarios: "a sign seal of entry B that carries entry A's manifest", "that seal and a valid sign seal of entry B's version 1", "a second copy of a signed file under its NFD name, with other bytes" and "two copies under names one in NFC, neither with the signed bytes". An item's `data` must have a canonical form, with no fractions and every integer within plus or minus (2^53 - 1), as `item.schema.json` now says. `vectors/item.json` gains a case for that and one for each error code no case covered: `wrong-type`, `wrong-format`, `empty`, `out-of-range`, `unexpected`, `unknown-kind`, `not-an-image`, `not-canonical` and `too-large`. Its lone-surrogate case gives the item as JSON text in a new field, `json`, since a strict JSON parser refuses a file that holds a lone surrogate.
- 2026-11-07: The Check rules settle three cases. When two entry folders name one id, the first by path in UTF-16 order is used; when several usable receipts name one seq, the first by line is used; and a seal whose manifest file is intact but holds no valid manifest is `invalid-seal`, with no files listed. `vectors/check.json` gains a scenario for each: "two entry folders naming one id", "two usable receipts for one seq" and "an intact manifest file that holds no valid manifest". In `keys.schema.json`, `alg` may be any string: `"Ed25519"` is the only algorithm format version 1 uses, readers skip a key with another, and the 43-character `publicKey` pattern applies only to Ed25519 keys. `vectors/receipt.json` lists such a key and gains the case "a key of another algorithm is skipped".
- 2026-11-07: When two signed manifests share a version and the entry folder equals neither, the check compares the folder with each of them, and each seal lists its files against its own manifest (Check rule 4). Before, only the manifest whose fingerprint sorts first was compared. In `vectors/check.json`, "version conflict, folder equals neither version" now marks all three seals of version 2 as `changed-after-signing`: the web's sign seal and the laptop's sign and witness seals.
- 2026-11-07: `entry.json` gains `"format": "conductscience.lab-notebook.entry/1"` as its first key. Every vector that holds an `entry.json` changed with it, along with the hashes, manifests, seals and receipts built from it.
- 2026-11-07: Trimming a manifest's reason is defined. It removes leading and trailing characters that have the Unicode White_Space property, and U+FEFF. `vectors/manifest.json` gains two cases with U+0085 and U+FEFF.
