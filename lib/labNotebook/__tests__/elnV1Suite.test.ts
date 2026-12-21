import { describe, expect, it } from 'vitest';
import { buildZipArchive, utf8Bytes } from '@/components/labNotebook/exportEngine';
import { buildDocumentFromSeed } from '@/components/labNotebook/labNotebookData';
import { encodeBase64Url, sha256Hex, verifySealChain } from '@/lib/labNotebook/cryptoSeal';
import {
  decodeTiffToRgba,
  detectAttachmentPreviewKind,
  parsePlateCsv,
  renderPlateHeatmapSvg,
} from '@/lib/labNotebook/blobPreviewEngine';
import {
  exportProjectToElnZip,
  importElnOrCompetitorZip,
} from '@/lib/labNotebook/elnArchiveBridge';
import {
  STARTER_PROTOCOL_TEMPLATES,
  amendBenchEntry,
  applySignedEntryStockDeductions,
  buildDefaultRegistryEntities,
  buildDefaultStorageBoxes,
  generateUlid,
  getEntityLineageGraph,
  instantiateProtocolToEntry,
  isValidUlid,
  nextEntityCode,
  placeEntityInCryoboxSlot,
  promoteEntriesToManuscript,
  signBenchEntry,
  witnessBenchEntry,
} from '@/lib/labNotebook/elnDomain';
import {
  renderCryovialLabelSheetSvg,
  renderNotebookQrSvg,
} from '@/lib/labNotebook/qrSvg';
import {
  computeMolecularWeight,
  computeReactionStoichiometry,
  renderMoleculeSvg,
  renderReactionSchemeSvg,
} from '@/lib/labNotebook/reactionEngine';
import {
  TIMESTAMP_FORMAT,
  buildLocalAuthorityTimeStampRespDer,
  buildTimeStampReqDer,
  parseTimeStampRespOrTokenDer,
  serializeTimestampRecordLine,
  verifyTimestampRecord,
  type TimestampContractRecord,
} from '@/lib/labNotebook/rfc3161';
import {
  computeSequenceMetrics,
  computeVirtualDigestBands,
  findRestrictionSites,
  parseAb1Chromatogram,
  parseSequenceText,
  renderChromatogramSvg,
  renderPlasmidMapSvg,
} from '@/lib/labNotebook/sequenceEngine';

function buildSynthetic16BitGrayscaleTiff(width: number, height: number): Uint8Array {
  // Minimal valid little-endian ("II", 42) uncompressed 16-bit grayscale TIFF
  const numTags = 9;
  const ifdOffset = 8;
  const ifdBytes = 2 + numTags * 12 + 4;
  const pixelOffset = ifdOffset + ifdBytes;
  const pixelBytes = width * height * 2;
  const buf = new Uint8Array(pixelOffset + pixelBytes);
  const view = new DataView(buf.buffer);

  // Header: 'I', 'I', 42, ifdOffset=8
  buf[0] = 0x49;
  buf[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  view.setUint16(ifdOffset, numTags, true);
  const writeTag = (idx: number, tag: number, type: number, count: number, value: number) => {
    const pos = ifdOffset + 2 + idx * 12;
    view.setUint16(pos, tag, true);
    view.setUint16(pos + 2, type, true);
    view.setUint32(pos + 4, count, true);
    if (type === 3) {
      view.setUint16(pos + 8, value, true);
    } else {
      view.setUint32(pos + 8, value, true);
    }
  };

  writeTag(0, 256, 3, 1, width); // ImageWidth
  writeTag(1, 257, 3, 1, height); // ImageLength
  writeTag(2, 258, 3, 1, 16); // BitsPerSample = 16
  writeTag(3, 259, 3, 1, 1); // Compression = Uncompressed
  writeTag(4, 262, 3, 1, 1); // PhotometricInterpretation = BlackIsZero
  writeTag(5, 273, 4, 1, pixelOffset); // StripOffsets
  writeTag(6, 277, 3, 1, 1); // SamplesPerPixel = 1
  writeTag(7, 278, 3, 1, height); // RowsPerStrip
  writeTag(8, 279, 4, 1, pixelBytes); // StripByteCounts
  view.setUint32(ifdOffset + 2 + numTags * 12, 0, true);

  // Populate 16-bit ramp across 1200..48000 ADU (typical sCMOS dynamic range)
  const totalPx = width * height;
  for (let i = 0; i < totalPx; i += 1) {
    const val16 = Math.round(1200 + (i / Math.max(1, totalPx - 1)) * 46800);
    view.setUint16(pixelOffset + i * 2, val16, true);
  }
  return buf;
}

function buildSyntheticAb1Bytes(): Uint8Array {
  // Minimal valid ABIF binary chromatogram with PBAS:1, PCON:1, PLOC:1, FWO_:1, DATA:9..12
  const bases = 'GAATTCGGATCC';
  const numBases = bases.length;
  const numSamples = numBases * 10;
  const numDirs = 8;
  const dirOffset = 128;
  const dataStart = dirOffset + numDirs * 28;

  const pbasLen = numBases;
  const pconLen = numBases;
  const plocLen = numBases * 2;
  const chanLen = numSamples * 2;
  const totalSize = dataStart + pbasLen + pconLen + plocLen + chanLen * 4 + 32;

  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);
  // Magic 'ABIF' + version 101
  buf.set([0x41, 0x42, 0x49, 0x46], 0);
  view.setInt16(4, 101, false);
  // Root DirEntry at offset 6: numElements at 18, dataOffset at 26
  view.setInt32(18, numDirs, false);
  view.setInt32(26, dirOffset, false);

  let cursor = dataStart;
  const writeDir = (
    idx: number,
    tag: string,
    tagNum: number,
    elemType: number,
    elemSize: number,
    payload: Uint8Array
  ) => {
    const pos = dirOffset + idx * 28;
    for (let c = 0; c < 4; c += 1) buf[pos + c] = tag.charCodeAt(c);
    view.setInt32(pos + 4, tagNum, false);
    view.setInt16(pos + 8, elemType, false);
    view.setInt16(pos + 10, elemSize, false);
    view.setInt32(pos + 12, Math.floor(payload.byteLength / elemSize), false);
    view.setInt32(pos + 16, payload.byteLength, false);
    if (payload.byteLength <= 4) {
      buf.set(payload, pos + 20);
    } else {
      view.setInt32(pos + 20, cursor, false);
      buf.set(payload, cursor);
      cursor += payload.byteLength;
    }
  };

  writeDir(0, 'FWO_', 1, 2, 1, new TextEncoder().encode('GATC'));
  writeDir(1, 'PBAS', 1, 2, 1, new TextEncoder().encode(bases));

  const quals = new Uint8Array(numBases).fill(48);
  writeDir(2, 'PCON', 1, 1, 1, quals);

  const ploc = new Uint8Array(plocLen);
  const plocView = new DataView(ploc.buffer);
  for (let i = 0; i < numBases; i += 1) {
    plocView.setInt16(i * 2, i * 10 + 5, false);
  }
  writeDir(3, 'PLOC', 1, 4, 2, ploc);

  const order = ['G', 'A', 'T', 'C'] as const;
  order.forEach((ch, cIdx) => {
    const traceBytes = new Uint8Array(chanLen);
    const tv = new DataView(traceBytes.buffer);
    for (let b = 0; b < numBases; b += 1) {
      const peakSample = b * 10 + 5;
      const amp = bases[b] === ch ? 1100 : 40;
      tv.setInt16(peakSample * 2, amp, false);
    }
    writeDir(4 + cIdx, 'DATA', 9 + cIdx, 4, 2, traceBytes);
  });

  return buf;
}

describe('ConductScience Notebook Open-Source ELN v1.0 Engine Suite', () => {
  it('generates monotonic 26-char Crockford ULIDs, scales SOP protocols, signs, enforces two-person witnessing, amends to v2, and promotes to manuscript with SHA-256 provenance', async () => {
    const id1 = generateUlid(1766340000000);
    const id2 = generateUlid(1766340000000);
    expect(isValidUlid(id1)).toBe(true);
    expect(isValidUlid(id2)).toBe(true);
    expect(id2 > id1).toBe(true);

    // Instantiate Patch-Clamp SOP at 8.8x batch scale (8 samples + 10% overage)
    const entry = instantiateProtocolToEntry({
      protocol: STARTER_PROTOCOL_TEMPLATES[0],
      scaleFactor: 8.8,
      author: { account: 'author@conductscience.org', name: 'Dr. Alice Chen' },
      projectSlug: 'ca1-synaptic-plasticity',
      workDate: '2026-12-21',
    });
    expect(entry.protocolRun?.scaleFactor).toBe(8.8);
    // Base ACSF is 250 mL -> 250 * 8.8 = 2200 mL
    expect(entry.materials[0].numericAmount).toBe(2200);
    entry.assayTables[0].rows = [
      ['Cell-1', '192.4', '14.1', '12.2', 'Yes'],
      ['Cell-2', '208.6', '15.8', '11.8', 'Yes'],
    ];

    // Sign v1
    const { entry: signedV1, versionRecord } = await signBenchEntry({
      entry,
      signer: { account: 'author@conductscience.org', name: 'Dr. Alice Chen' },
    });
    expect(signedV1.state).toBe('signed');
    const sealVerify = await verifySealChain([versionRecord.signEnvelope]);
    expect(sealVerify.valid).toBe(true);

    // Stock deduction from @CHEM-0001 (2000 mL initial - 2200 mL clamps cleanly to 0 with history record)
    const entitiesAfterSign = applySignedEntryStockDeductions(
      signedV1,
      1,
      buildDefaultRegistryEntities()
    );
    const chem = entitiesAfterSign.find((e) => e.code === 'CHEM-0001')!;
    expect(chem.quantityValue).toBe(0);
    expect(chem.stockHistory).toHaveLength(1);
    expect(chem.stockHistory[0].delta).toBe(2200);

    // Two-person witnessing: self-witnessing MUST be rejected
    await expect(
      witnessBenchEntry({
        entry: signedV1,
        witness: { account: 'author@conductscience.org', name: 'Dr. Alice Chen' },
      })
    ).rejects.toThrow(/independent colleague/i);

    // Independent colleague witness succeeds
    const { entry: witnessedV1, witnessEnvelope } = await witnessBenchEntry({
      entry: signedV1,
      witness: { account: 'witness@conductscience.org', name: 'Dr. Marcus Vance' },
    });
    expect(witnessedV1.state).toBe('witnessed');
    const witnessCheck = await verifySealChain([
      versionRecord.signEnvelope,
      witnessEnvelope,
    ]);
    expect(witnessCheck.valid).toBe(true);

    // Amendment requires >= 8 char reason and links v2 amends.manifest to v1 manifestHash
    expect(() => amendBenchEntry(witnessedV1, 'fix')).toThrow(/at least 8 characters/i);
    const draftV2 = amendBenchEntry(
      witnessedV1,
      'Appended post-hoc series resistance temperature correction note.'
    );
    expect(draftV2.state).toBe('draft');
    expect(draftV2.currentVersion).toBe(2);
    expect(draftV2.amends).toEqual({
      version: 1,
      manifest: versionRecord.manifestHash,
    });

    // Promote witnessed entry to Manuscript Methods & Results with derivedFrom SHA-256 provenance
    const blankPaper = buildDocumentFromSeed({
      source: 'blank',
      posterCode: '',
      title: 'Hippocampal AMPA Plasticity',
      track: 'Neuroscience',
      authors: 'Alice Chen',
      school: 'ConductScience',
      checklistName: 'ARRIVE',
      checklistFocus: [],
      journalSlug: 'conductscience-journal',
      doi: '',
      claimToken: '',
      background: '',
      methods: '',
      results: '',
      conclusions: '',
      structuredAbstract: '',
      question: '',
      specialty: '',
      datasetName: '',
      isSignedIn: false,
    });
    const promoted = promoteEntriesToManuscript({
      entries: [witnessedV1],
      manuscript: blankPaper,
    });
    expect(promoted.provenance).toHaveLength(1);
    expect(promoted.provenance[0].manifestSha256).toBe(versionRecord.manifestHash);
    expect(promoted.manuscript.sections.methods).toContain(versionRecord.manifestHash.slice(0, 12));
    expect(promoted.manuscript.tables.length).toBeGreaterThanOrEqual(1);
    expect(promoted.manuscript.figures.length).toBeGreaterThanOrEqual(1);
  });

  it('encodes and verifies zero-leakage ASN.1 DER RFC 3161 TimeStampReq and TSTInfo tokens offline', async () => {
    const sealHash = await sha256Hex(new TextEncoder().encode('conductscience-seal-line-1'));
    const { der, nonceHex } = buildTimeStampReqDer(sealHash);
    expect(der[0]).toBe(0x30); // ASN.1 SEQUENCE
    expect(der.byteLength).toBeLessThan(120); // Strictly 32-byte digest + OID + nonce, zero experiment text

    const respDer = buildLocalAuthorityTimeStampRespDer({
      sealHashHex: sealHash,
      nonceHex,
      genTime: new Date('2026-12-21T18:30:00Z'),
      serialHex: '0102030405',
    });
    const parsed = parseTimeStampRespOrTokenDer(respDer);
    expect(parsed.status).toBe(0);
    expect(parsed.sealHashHex).toBe(sealHash);
    expect(parsed.genTimeIso).toBe('2026-12-21T18:30:00Z');

    const record: TimestampContractRecord = {
      format: TIMESTAMP_FORMAT,
      chain: 'web',
      seq: 1,
      seal: sealHash,
      token: encodeBase64Url(parsed.timeStampTokenDer),
    };
    expect(verifyTimestampRecord(record, sealHash, nonceHex).valid).toBe(true);
    expect(serializeTimestampRecordLine(record)).toContain('"format":"conductscience.lab-notebook.timestamp/1"');

    // Reject tampered seal hash or nonce
    const wrongHash = await sha256Hex(new TextEncoder().encode('tampered-seal'));
    expect(verifyTimestampRecord(record, wrongHash, nonceHex).valid).toBe(false);
    expect(verifyTimestampRecord(record, sealHash, 'deadbeef01').valid).toBe(false);
  });

  it('enforces cryobox unique well occupancy, resolves parent-to-child lineage DAGs, and renders physical-mm ISO 18004 QR sheets', () => {
    const entities = buildDefaultRegistryEntities();
    const boxes = buildDefaultStorageBoxes();
    expect(nextEntityCode('plasmid', entities)).toBe('PLAS-0002');

    // Slot A1 (0, 0) in BOX-F1-A1 is occupied by PLAS-0001 -> placing ANTB-0001 there MUST throw
    const antb = entities.find((e) => e.code === 'ANTB-0001')!;
    expect(() =>
      placeEntityInCryoboxSlot({
        box: boxes[0],
        entity: antb,
        rowIdx: 0,
        colIdx: 0,
        placedBy: 'Unit Test',
      })
    ).toThrow(/already occupied/i);

    // Slot A3 (0, 2) is empty -> succeeds and updates boxCode + slotLabel
    const placed = placeEntityInCryoboxSlot({
      box: boxes[0],
      entity: antb,
      rowIdx: 0,
      colIdx: 2,
      placedBy: 'Unit Test',
    });
    expect(placed.entity.boxCode).toBe('BOX-F1-A1');
    expect(placed.entity.slotLabel).toBe('A3');

    // Lineage DAG: SAMP-0001 derives from MICE-0001 and PLAS-0001
    const dag = getEntityLineageGraph({
      code: 'SAMP-0001',
      entities,
      entries: [],
    });
    expect(dag.parents.map((p) => p.code).sort()).toEqual(['MICE-0001', 'PLAS-0001']);

    // Physical-mm QR label sheet
    const qrSingle = renderNotebookQrSvg('https://conductscience.org/notebook/inventory/SAMP-0001');
    expect(qrSingle).toContain('<svg');
    expect(qrSingle).toContain('<path d="M');

    const sheet = renderCryovialLabelSheetSvg([
      {
        code: 'SAMP-0001',
        name: 'Right Dorsal CA1 Hippocampal Slice Prep',
        locationText: 'BOX-F1-A1 A2',
        lotOrDate: '2026-12-21',
        targetUrl: 'https://conductscience.org/notebook/inventory/SAMP-0001',
      },
    ]);
    expect(sheet).toContain('width="92mm"');
    expect(sheet).toContain('r="6.35"'); // 12.7 mm diameter cap dot
    expect(sheet).toContain('height="12.7"'); // 12.7 mm side strip
  });

  it('round-trips RO-Crate 1.1 .eln archives losslessly and migrates Benchling HTML/CSV/GenBank export ZIPs under import seals', async () => {
    const baseEntry = instantiateProtocolToEntry({
      protocol: STARTER_PROTOCOL_TEMPLATES[1],
      scaleFactor: 4,
      author: { account: 'pi@lab.org', name: 'Dr. Elena Rostova' },
      projectSlug: 'pcr-validation',
      workDate: '2026-12-21',
    });
    const { entry: signedEntry } = await signBenchEntry({
      entry: baseEntry,
      signer: { account: 'pi@lab.org', name: 'Dr. Elena Rostova' },
    });

    const exported = await exportProjectToElnZip({
      projectSlug: 'pcr-validation',
      projectTitle: 'Q5 PCR Validation Study',
      entries: [signedEntry],
      entities: buildDefaultRegistryEntities().slice(0, 2),
    });
    expect(exported.fileName).toMatch(/\.eln$/);
    expect(exported.roCrateJson['@context']).toBe('https://w3id.org/ro/crate/1.1/context');

    const reimported = await importElnOrCompetitorZip({
      zipBytes: exported.zipBytes,
      archiveName: exported.fileName,
      importer: { account: 'importer@lab.org', name: 'Lab Archivist' },
    });
    expect(reimported.entries).toHaveLength(1);
    expect(reimported.entities).toHaveLength(2);
    expect(reimported.entries[0].imported?.system).toContain('ConductScience');
    expect(reimported.entries[0].versions[0].signEnvelope.seal.kind).toBe('import');

    // Synthetic Benchling ZIP export (HTML entry + CSV inventory + GenBank plasmid)
    const benchlingZip = buildZipArchive([
      {
        name: 'Entries/Lentiviral_Titration_Run.html',
        data: utf8Bytes('<h1>Lentiviral Titration</h1><p>MOI 5.0 achieved 94% EGFP+ cells at 72 h.</p>'),
      },
      {
        name: 'Registry/plasmids_inventory.csv',
        data: utf8Bytes('Name,Schema\npLenti-CMV-Puro,Plasmid\nHEK293T-Clone4,Cell Line\n'),
      },
      {
        name: 'Sequences/pMiniVector.gb',
        data: utf8Bytes(
          'LOCUS       pMiniVec                  24 bp    DNA     circular SYN\nORIGIN\n        1 gaattcggat ccaagcttgc ggcc\n//\n'
        ),
      },
    ]);
    const migrated = await importElnOrCompetitorZip({
      zipBytes: benchlingZip,
      archiveName: 'benchling-export.zip',
      importer: { account: 'importer@lab.org', name: 'Lab Archivist' },
    });
    expect(migrated.entries).toHaveLength(1);
    expect(migrated.entries[0].bodyMarkdown).toContain('Lentiviral Titration');
    expect(migrated.entities.length).toBe(3); // 2 CSV entities + 1 .gb plasmid
  });

  it('parses GenBank, FASTA, and binary ABIF .ab1 chromatograms, computes restriction digest bands, and renders plasmid & trace SVGs', () => {
    const gbText = [
      'LOCUS       pCS_Reporter              36 bp    DNA     circular SYN 21-DEC-2026',
      'FEATURES             Location/Qualifiers',
      '     promoter        1..12',
      '                     /label="CMV_mini"',
      '     CDS             13..30',
      '                     /gene="EGFP_tag"',
      'ORIGIN',
      '        1 gaattcaaaa aaggatccaa aaaagaattc aaaaaa',
      '//',
    ].join('\n');

    const seqBlock = parseSequenceText(gbText);
    expect(seqBlock.name).toBe('pCS_Reporter');
    expect(seqBlock.topology).toBe('circular');
    expect(seqBlock.sequence).toHaveLength(36);
    expect(seqBlock.features).toHaveLength(2);

    const metrics = computeSequenceMetrics(seqBlock.sequence);
    expect(metrics.lengthBp).toBe(36);
    expect(metrics.dsDnaDaltons).toBeGreaterThan(20000);

    const cuts = findRestrictionSites(seqBlock.sequence, 'circular');
    const ecoCuts = cuts.filter((c) => c.enzyme === 'EcoRI');
    expect(ecoCuts).toHaveLength(2);
    // Circular plasmid with 2 EcoRI sites yields 2 bands summing to 36 bp
    const circularBands = computeVirtualDigestBands(36, 'circular', ecoCuts);
    expect(circularBands).toHaveLength(2);
    expect(circularBands[0] + circularBands[1]).toBe(36);

    const mapSvg = renderPlasmidMapSvg(seqBlock, cuts);
    expect(mapSvg).toContain('Circular plasmid map pCS_Reporter');
    expect(mapSvg).toContain('CMV_mini');

    // Binary .ab1 Sanger chromatogram
    const ab1Bytes = buildSyntheticAb1Bytes();
    const ab1Block = parseAb1Chromatogram(ab1Bytes, 'clone_04_F.ab1');
    expect(ab1Block.sequence).toBe('GAATTCGGATCC');
    expect(ab1Block.chromatogram?.qualityScores[0]).toBe(48);
    const traceSvg = renderChromatogramSvg(ab1Block, 0, 12);
    expect(traceSvg).toContain('<polyline');
    expect(traceSvg).toContain('Bases 1 to 12 of 12');
  });

  it('computes IUPAC molecular weights, reaction stoichiometry, percent yields, and 2D skeletal chemical SVGs', () => {
    expect(computeMolecularWeight('C8H9NO2')).toBeCloseTo(151.165, 2); // Acetaminophen
    expect(computeMolecularWeight('Ca(OH)2')).toBeCloseTo(74.092, 2);
    expect(computeMolecularWeight('CuSO4.5H2O')).toBeCloseTo(249.677, 2);

    const stoich = computeReactionStoichiometry([
      {
        id: 'r1',
        role: 'limiting_reactant',
        name: 'Benzoic Acid',
        formula: 'C7H6O2',
        smiles: 'O=C(O)c1ccccc1',
        mw: 0,
        equiv: 1.0,
        massMg: 122.12, // ~1.00 mmol
      },
      {
        id: 'r2',
        role: 'reactant',
        name: 'Aniline',
        formula: 'C6H7N',
        smiles: 'Nc1ccccc1',
        mw: 0,
        equiv: 1.1,
        massMg: 0,
        densityGPerMl: 1.022,
      },
      {
        id: 'p1',
        role: 'product',
        name: 'Benzanilide',
        formula: 'C13H11NO',
        smiles: 'O=C(Nc1ccccc1)c1ccccc1',
        mw: 0,
        equiv: 1.0,
        massMg: 0,
        actualMassMg: 177.5,
      },
    ]);

    expect(stoich.limitingMmol).toBeCloseTo(1.0, 2);
    // Aniline: 1.1 mmol * 93.128 mg/mmol = ~102.44 mg -> / 1.022 g/mL = ~100.2 uL
    expect(stoich.rows[1].targetMassMg).toBeCloseTo(102.44, 1);
    expect(stoich.rows[1].targetVolumeUl).toBeCloseTo(100.2, 0);
    // Benzanilide theoretical ~197.237 mg -> 177.5 mg isolated = ~90.0% yield
    expect(stoich.rows[2].percentYield).toBeCloseTo(90.0, 0);

    const molSvg = renderMoleculeSvg({ smiles: 'O=C(O)c1ccccc1', label: 'Benzoic Acid' });
    expect(molSvg).toContain('<svg');
    expect(molSvg).toContain('<line');

    const schemeSvg = renderReactionSchemeSvg({
      id: 'rxn-1',
      title: 'Amide Coupling',
      conditions: 'HATU, DIPEA, DMF',
      temperatureC: '22 C',
      durationHours: '4 h',
      components: stoich.rows,
    });
    expect(schemeSvg).toContain('Reaction scheme Amide Coupling');
    expect(schemeSvg).toContain('Benzanilide');
  });

  it('decodes 16-bit grayscale microscopy/gel TIFFs non-destructively and renders 96-well plate heatmaps', async () => {
    expect(detectAttachmentPreviewKind('blot_16bit.tiff')).toBe('tiff');
    expect(detectAttachmentPreviewKind('clone4_F.ab1')).toBe('ab1');
    expect(detectAttachmentPreviewKind('elisa_96well_od450.csv')).toBe('plate');

    const tiffBytes = buildSynthetic16BitGrayscaleTiff(16, 16);
    const originalSha = await sha256Hex(tiffBytes);
    const decoded = decodeTiffToRgba(tiffBytes);
    expect(decoded.width).toBe(16);
    expect(decoded.height).toBe(16);
    expect(decoded.bitsPerSample).toBe(16);
    expect(decoded.minRaw).toBe(1200);
    expect(decoded.maxRaw).toBe(48000);
    expect(decoded.rgba[0]).toBeLessThan(10);
    expect(decoded.rgba[(16 * 16 - 1) * 4]).toBeGreaterThan(245);
    // Confirm raw binary bytes were never mutated by contrast windowing
    expect(await sha256Hex(tiffBytes)).toBe(originalSha);

    const plateCsv = [
      ',1,2,3,4,5,6,7,8,9,10,11,12',
      'A,0.08,0.12,0.24,0.48,0.91,1.42,1.88,2.14,2.29,2.35,0.05,0.06',
      'B,0.09,0.11,0.25,0.49,0.89,1.39,1.85,2.11,2.26,2.31,0.05,0.05',
    ].join('\n');
    const plate = parsePlateCsv(plateCsv);
    expect(plate.rows).toBe(8);
    expect(plate.cols).toBe(12);
    expect(plate.values[0][9]).toBeCloseTo(2.35, 2);

    const heatmapSvg = renderPlateHeatmapSvg(plate, 'ELISA OD450');
    expect(heatmapSvg).toContain('ELISA OD450');
    expect(heatmapSvg).toContain('<circle');
  });
});
