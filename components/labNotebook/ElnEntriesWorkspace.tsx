'use client';

import dynamic from 'next/dynamic';
import React, { useEffect, useRef, useState } from 'react';
import styles from './elnWorkspace.module.css';
import AttachmentPreviewBlock from './AttachmentPreviewBlock';
import ElnVerifyProofDrawer from './ElnVerifyProofDrawer';
import {
  extractFigureFromText,
  renderFigureSvg,
  type FigureDataRow,
  type FigureKind,
} from './figureEngine';
import { sha256Hex } from '@/lib/labNotebook/cryptoSeal';
import { detectAttachmentPreviewKind } from '@/lib/labNotebook/blobPreviewEngine';
import type {
  BenchAssayTable,
  BenchBlobAttachment,
  BenchEntry,
  MaterialLine,
  RegistryEntity,
} from '@/lib/labNotebook/elnDomain';
import { computeMolecularWeight } from '@/lib/labNotebook/reactionEngine';
import { parseAb1Chromatogram, parseSequenceText } from '@/lib/labNotebook/sequenceEngine';

const SequenceBlock = dynamic(() => import('./SequenceBlock'), { ssr: false });
const ReactionBlock = dynamic(() => import('./ReactionBlock'), { ssr: false });

interface ElnEntriesWorkspaceProps {
  entry: BenchEntry;
  allEntries: ReadonlyArray<BenchEntry>;
  registryEntities: ReadonlyArray<RegistryEntity>;
  blobBytesCache: ReadonlyMap<string, Uint8Array>;
  showAllLedger: boolean;
  onToggleAllLedger: (open: boolean) => void;
  onSelectEntry: (id: string) => void;
  onUpdateEntry: (updated: BenchEntry) => void;
  onStoreBlobBytes: (sha256: string, bytes: Uint8Array, fileName: string, mediaType: string) => Promise<void>;
  onSignEntry: () => Promise<void>;
  onWitnessEntry: (witnessName: string, witnessEmail: string) => Promise<void>;
  onAmendEntry: (reason: string) => void;
  onPromoteToPaper: (entries: ReadonlyArray<BenchEntry>) => void;
  onExportEln: () => void;
  onImportElnFile: (file: File) => Promise<void>;
  onToggleMobileRail: () => void;
}

export default function ElnEntriesWorkspace({
  entry,
  allEntries,
  registryEntities,
  blobBytesCache,
  showAllLedger,
  onToggleAllLedger,
  onSelectEntry,
  onUpdateEntry,
  onStoreBlobBytes,
  onSignEntry,
  onWitnessEntry,
  onAmendEntry,
  onPromoteToPaper,
  onExportEln,
  onImportElnFile,
  onToggleMobileRail,
}: ElnEntriesWorkspaceProps) {
  const [proofOpen, setProofOpen] = useState<boolean>(false);
  const [inspectVersion, setInspectVersion] = useState<number>(entry.currentVersion);
  const [runningStepNumber, setRunningStepNumber] = useState<number | null>(null);
  const [signingBusy, setSigningBusy] = useState<boolean>(false);
  const [ledgerFilter, setLedgerFilter] = useState<string>('');
  const [selectedLedgerIds, setSelectedLedgerIds] = useState<Record<string, boolean>>({});
  const [newTagText, setNewTagText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setInspectVersion(entry.currentVersion);
    setRunningStepNumber(null);
  }, [entry.id, entry.currentVersion]);

  const isLocked = entry.state !== 'draft';
  const latestVer = entry.versions[entry.versions.length - 1];
  const viewingHistoricalSnapshot =
    isLocked &&
    entry.versions.length > 0 &&
    inspectVersion !== entry.currentVersion
      ? entry.versions.find((v) => v.version === inspectVersion)?.snapshot
      : null;

  const activeBody = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.bodyMarkdown : entry.bodyMarkdown;
  const activeProtocol = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.protocolRun : entry.protocolRun;
  const activeMaterials = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.materials : entry.materials;
  const activeTables = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.assayTables : entry.assayTables;
  const activeAttachments = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.attachments : entry.attachments;
  const activeSequences = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.sequences : entry.sequences;
  const activeReactions = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.reactions : entry.reactions;
  const activeFigures = viewingHistoricalSnapshot ? viewingHistoricalSnapshot.figures : entry.figures;

  // Live 1-second protocol step timer
  useEffect(() => {
    if (runningStepNumber === null || isLocked || !entry.protocolRun) return;
    const timer = window.setInterval(() => {
      if (!entry.protocolRun) return;
      const nextSteps = entry.protocolRun.steps.map((s) =>
        s.stepNumber === runningStepNumber ? { ...s, elapsedSeconds: s.elapsedSeconds + 1 } : s
      );
      onUpdateEntry({
        ...entry,
        protocolRun: { ...entry.protocolRun, steps: nextSteps },
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [runningStepNumber, isLocked, entry, onUpdateEntry]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.eln') || (lower.endsWith('.zip') && !lower.endsWith('.labitem.zip'))) {
        await onImportElnFile(file);
        continue;
      }
      if (isLocked) continue;

      const bytes = new Uint8Array(await file.arrayBuffer());
      const digest = await sha256Hex(bytes);
      await onStoreBlobBytes(digest, bytes, file.name, file.type || 'application/octet-stream');

      const previewKind = detectAttachmentPreviewKind(file.name, file.type);
      let inlineData: string | undefined;
      if (previewKind === 'plate' || previewKind === 'csv') {
        inlineData = new TextDecoder('utf-8').decode(bytes);
      } else if (previewKind === 'image' && bytes.byteLength < 1_500_000) {
        let bin = '';
        for (let i = 0; i < bytes.byteLength; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.byteLength, i + 0x8000)));
        }
        inlineData = `data:${file.type || 'image/png'};base64,${btoa(bin)}`;
      }

      const nextAttachments: BenchBlobAttachment[] = [
        ...entry.attachments.filter((a) => a.sha256 !== digest),
        {
          id: `att-${digest.slice(0, 10)}`,
          sha256: digest,
          name: file.name,
          mediaType: file.type || 'application/octet-stream',
          byteSize: bytes.byteLength,
          previewKind,
          uploadedAt: new Date().toISOString(),
          inlineData,
        },
      ];

      let nextSequences = [...entry.sequences];
      if (previewKind === 'ab1') {
        try {
          nextSequences = [...nextSequences, parseAb1Chromatogram(bytes, file.name)];
        } catch {
          // Keep as binary attachment
        }
      } else if (previewKind === 'sequence') {
        nextSequences = [
          ...nextSequences,
          parseSequenceText(new TextDecoder('utf-8').decode(bytes), file.name),
        ];
      }

      onUpdateEntry({
        ...entry,
        attachments: nextAttachments,
        sequences: nextSequences,
      });
    }
  };

  const handlePasteTable = (tableIdx: number, e: React.ClipboardEvent<HTMLTableElement>) => {
    if (isLocked) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\t') && !text.includes('\n')) return;
    e.preventDefault();
    const pastedRows = text
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((l) => l.split('\t').map((c) => c.trim()));
    if (pastedRows.length === 0) return;

    const target = entry.assayTables[tableIdx];
    const maxCols = Math.max(target.headers.length, ...pastedRows.map((r) => r.length));
    const nextHeaders = Array.from(
      { length: maxCols },
      (_, idx) => target.headers[idx] || `Col ${idx + 1}`
    );
    const nextTables = entry.assayTables.map((t, i) =>
      i === tableIdx ? { ...t, headers: nextHeaders, rows: pastedRows } : t
    );
    onUpdateEntry({ ...entry, assayTables: nextTables });
  };

  const plotTableToFigure = (tbl: BenchAssayTable) => {
    if (isLocked) return;
    const rows: FigureDataRow[] = [];
    for (let rIdx = 0; rIdx < tbl.rows.length; rIdx += 1) {
      const r = tbl.rows[rIdx];
      const label = String(r[0] ?? '').trim();
      const val = parseFloat(String(r[1] ?? ''));
      if (label && Number.isFinite(val)) {
        const sd = r[2] !== undefined ? parseFloat(String(r[2])) : NaN;
        rows.push({
          id: `plot-row-${rIdx + 1}`,
          label,
          value: val,
          ...(Number.isFinite(sd)
            ? { low: Number((val - sd).toFixed(4)), high: Number((val + sd).toFixed(4)) }
            : {}),
        });
      }
    }
    if (rows.length === 0) return;
    const figNum = entry.figures.length + 1;
    const base = extractFigureFromText({
      title: tbl.title,
      abstractText: '',
      resultsText: '',
      checklistName: 'ARRIVE',
      preferredKind: 'bar' as FigureKind,
      figureNumber: figNum,
    });
    onUpdateEntry({
      ...entry,
      figures: [
        ...entry.figures,
        {
          ...base,
          id: `entry-fig-${Date.now()}`,
          number: figNum,
          title: tbl.title,
          caption: `${tbl.title} (${entry.workDate}).`,
          rows,
        },
      ],
    });
  };

  if (showAllLedger) {
    const filtered = allEntries.filter(
      (e) =>
        !ledgerFilter.trim() ||
        e.title.toLowerCase().includes(ledgerFilter.toLowerCase()) ||
        e.workDate.includes(ledgerFilter) ||
        e.tags.some((t) => t.toLowerCase().includes(ledgerFilter.toLowerCase()))
    );
    const chosen = filtered.filter((e) => selectedLedgerIds[e.id]);

    return (
      <div className={styles.elnMainWrap}>
        <div className={styles.elnCenterCol}>
          <header className={styles.elnTopbar}>
            <div className={styles.elnTopbarLeft}>
              <button
                type='button'
                className={`${styles.btnNeutral} ${styles.mobileRailToggle}`}
                onClick={onToggleMobileRail}
              >
                Files
              </button>
              <span className={styles.crumbText}>All Experiment Entries ({allEntries.length})</span>
            </div>
            <div className={styles.elnTopbarRight}>
              {chosen.length > 0 && (
                <button
                  type='button'
                  className={styles.btnPrimary}
                  onClick={() => onPromoteToPaper(chosen)}
                >
                  Add {chosen.length} selected to paper
                </button>
              )}
              <button type='button' className={styles.btnNeutral} onClick={onExportEln}>
                Export .eln
              </button>
              <button
                type='button'
                className={styles.btnNeutral}
                onClick={() => onToggleAllLedger(false)}
              >
                Back to active entry
              </button>
            </div>
          </header>

          <div className={styles.sheetContainer}>
            <div className={styles.filterBar}>
              <input
                type='search'
                className={styles.searchInput}
                placeholder='Filter entries by title, date (YYYY-MM-DD), or tag...'
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value)}
              />
            </div>

            <div className={styles.tableScroll}>
              <table className={styles.hairlineTable}>
                <thead>
                  <tr>
                    <th>Select</th>
                    <th>Date</th>
                    <th>Entry title</th>
                    <th>Author</th>
                    <th>Status</th>
                    <th>Manifest SHA-256</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const ver = item.versions[item.versions.length - 1];
                    return (
                      <tr key={item.id}>
                        <td>
                          <input
                            type='checkbox'
                            className={styles.stepCheckbox}
                            aria-label={`Select ${item.title}`}
                            checked={Boolean(selectedLedgerIds[item.id])}
                            onChange={(e) =>
                              setSelectedLedgerIds((prev) => ({
                                ...prev,
                                [item.id]: e.target.checked,
                              }))
                            }
                          />
                        </td>
                        <td>{item.workDate}</td>
                        <td>
                          <button
                            type='button'
                            className={styles.mentionBtn}
                            onClick={() => {
                              onSelectEntry(item.id);
                              onToggleAllLedger(false);
                            }}
                          >
                            {item.title}
                          </button>
                        </td>
                        <td>{item.author.name}</td>
                        <td className={item.state !== 'draft' ? styles.verifiedText : ''}>
                          {item.state === 'witnessed'
                            ? `v${item.currentVersion} Witnessed`
                            : item.state === 'signed'
                              ? `v${item.currentVersion} Signed`
                              : `v${item.currentVersion} Draft`}
                        </td>
                        <td className={styles.hashMono}>
                          {ver ? `${ver.manifestHash.slice(0, 14)}...` : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={styles.elnMainWrap}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void handleFilesSelected(e.dataTransfer.files);
      }}
    >
      <div className={styles.elnCenterCol}>
        <header className={styles.elnTopbar}>
          <div className={styles.elnTopbarLeft}>
            <button
              type='button'
              className={`${styles.btnNeutral} ${styles.mobileRailToggle}`}
              onClick={onToggleMobileRail}
            >
              Files
            </button>
            <span className={styles.crumbText}>{entry.projectSlug}</span>
            <span className={isLocked ? styles.stateTextSigned : styles.stateText}>
              {entry.state === 'witnessed'
                ? `v${entry.currentVersion} Witnessed`
                : entry.state === 'signed'
                  ? `v${entry.currentVersion} Signed`
                  : `v${entry.currentVersion} Draft`}
            </span>
          </div>

          <div className={styles.elnTopbarRight}>
            <input
              ref={fileInputRef}
              type='file'
              multiple
              accept='image/*,.tif,.tiff,.ab1,.gb,.gbk,.fasta,.fa,.csv,.tsv,.xlsx,.pdf,.mol,.smi,.eln,.zip'
              hidden
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            {!isLocked && (
              <button
                type='button'
                className={styles.btnNeutral}
                onClick={() => fileInputRef.current?.click()}
              >
                Attach file
              </button>
            )}
            <button
              type='button'
              className={styles.btnNeutral}
              onClick={() => onPromoteToPaper([entry])}
            >
              Add to paper
            </button>
            <button
              type='button'
              className={styles.btnNeutral}
              onClick={() => setProofOpen((v) => !v)}
            >
              Verify proof
            </button>
            {!isLocked ? (
              <button
                type='button'
                className={styles.btnPrimary}
                disabled={signingBusy}
                onClick={async () => {
                  setSigningBusy(true);
                  try {
                    await onSignEntry();
                    setProofOpen(true);
                  } finally {
                    setSigningBusy(false);
                  }
                }}
              >
                {signingBusy ? 'Signing...' : `Sign entry (v${entry.currentVersion})`}
              </button>
            ) : (
              <button
                type='button'
                className={styles.btnPrimary}
                onClick={() => setProofOpen(true)}
              >
                {entry.state === 'signed' ? 'Witness / Amend' : 'Inspect proof'}
              </button>
            )}
          </div>
        </header>

        <div className={styles.sheetContainer}>
          {isLocked ? (
            <h1 className={styles.entryH1Static}>{entry.title}</h1>
          ) : (
            <input
              type='text'
              className={styles.entryH1Input}
              aria-label='Experiment entry title'
              value={entry.title}
              placeholder='Experiment entry title'
              onChange={(e) => onUpdateEntry({ ...entry, title: e.target.value })}
            />
          )}

          <div className={styles.metaSubline}>
            {isLocked ? (
              <span>{entry.workDate}</span>
            ) : (
              <input
                type='date'
                className={styles.inlineDateInput}
                aria-label='Experiment work date'
                value={entry.workDate}
                onChange={(e) => onUpdateEntry({ ...entry, workDate: e.target.value })}
              />
            )}
            <span>·</span>
            <span>{entry.author.name}</span>
            <span>·</span>
            <span>ID {entry.id}</span>
            {entry.tags.map((tag) => (
              <span
                key={tag}
                style={{
                  border: '1px solid #D1D5DB',
                  borderRadius: 6,
                  padding: '2px 8px',
                  fontSize: 13,
                  color: '#374151',
                }}
              >
                #{tag}
              </span>
            ))}
            {!isLocked && (
              <form
                style={{ display: 'inline-flex', gap: 4 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newTagText.trim().replace(/^#/, '');
                  if (clean && !entry.tags.includes(clean)) {
                    onUpdateEntry({ ...entry, tags: [...entry.tags, clean] });
                  }
                  setNewTagText('');
                }}
              >
                <input
                  type='text'
                  className={styles.inlineDateInput}
                  style={{ width: 110 }}
                  placeholder='+ Add tag'
                  value={newTagText}
                  onChange={(e) => setNewTagText(e.target.value)}
                />
              </form>
            )}
          </div>

          {/* Honest Provenance Strip */}
          {entry.imported && (
            <div className={styles.proofLedgerBar}>
              <span className={styles.proofImportedLabel}>
                Imported from {entry.imported.system} (original date {entry.imported.created.slice(0, 10)} comes from source file and is not independently timestamped).
              </span>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() => setProofOpen(true)}
              >
                Inspect import seal
              </button>
            </div>
          )}

          {isLocked && latestVer && !entry.imported && (
            <div className={styles.proofLedgerBar}>
              <span className={styles.proofSignedLabel}>
                Signed v{latestVer.version} by {latestVer.signEnvelope.seal.signer.name} ·{' '}
                {(latestVer.timestampGenTimeIso || latestVer.signEnvelope.seal.signedAt).replace('T', ' ').slice(0, 19)} UTC
                {latestVer.timestampRecord ? ' (RFC 3161 timestamp verified)' : ''}
                {latestVer.witnessEnvelope
                  ? ` · Witnessed by ${latestVer.witnessEnvelope.seal.signer.name}`
                  : ''}
              </span>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() => setProofOpen(true)}
              >
                Verify proof
              </button>
            </div>
          )}

          {/* Section 1: Observations & Narrative */}
          <section className={styles.docBlock} aria-label='Objective and bench notes'>
            <div className={styles.blockHeader}>
              <h2 className={styles.blockH2}>Objective &amp; Bench Notes</h2>
            </div>
            {isLocked ? (
              <div className={styles.proseReadonly}>{activeBody || 'No narrative recorded.'}</div>
            ) : (
              <>
                <textarea
                  className={styles.proseTextarea}
                  aria-label='Bench notes markdown'
                  value={activeBody}
                  placeholder='Record hypothesis, experimental conditions, observations, and @CODE sample references...'
                  onChange={(e) => onUpdateEntry({ ...entry, bodyMarkdown: e.target.value })}
                />
                {registryEntities.length > 0 && (
                  <div className={styles.mentionBar}>
                    <span className={styles.stateText}>Insert @inventory reference:</span>
                    {registryEntities.slice(0, 6).map((ent) => (
                      <button
                        key={ent.code}
                        type='button'
                        className={styles.mentionBtn}
                        onClick={() => {
                          const nextBody = `${entry.bodyMarkdown}${entry.bodyMarkdown.endsWith(' ') || !entry.bodyMarkdown ? '' : ' '}@${ent.code} `;
                          const alreadyInMat = entry.materials.some((m) => m.entityCode === ent.code);
                          const nextMat: MaterialLine[] = alreadyInMat
                            ? entry.materials
                            : [
                                ...entry.materials,
                                {
                                  id: `mat-${Date.now()}`,
                                  name: ent.name,
                                  supplier: ent.supplier,
                                  catalog: ent.catalogSku,
                                  lot: ent.lotNumber,
                                  rrid: ent.rrid,
                                  entityCode: ent.code,
                                  numericAmount: 1,
                                  unit: ent.quantityUnit,
                                  amount: `1 ${ent.quantityUnit}`,
                                },
                              ];
                          onUpdateEntry({ ...entry, bodyMarkdown: nextBody, materials: nextMat });
                        }}
                      >
                        @{ent.code} ({ent.name.slice(0, 18)})
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Section 2: Runnable Protocol Steps */}
          {activeProtocol && (
            <section className={styles.docBlock} aria-label='Protocol steps'>
              <div className={styles.blockHeader}>
                <h2 className={styles.blockH2}>
                  Protocol: {activeProtocol.protocolTitle} ({activeProtocol.scaleFactor}x batch scale)
                </h2>
              </div>
              <ul className={styles.stepList}>
                {activeProtocol.steps.map((step, idx) => {
                  const isRunning = runningStepNumber === step.stepNumber;
                  const mm = String(Math.floor(step.elapsedSeconds / 60)).padStart(2, '0');
                  const ss = String(step.elapsedSeconds % 60).padStart(2, '0');
                  return (
                    <li key={step.stepNumber} className={styles.stepItem}>
                      <div className={styles.stepMainRow}>
                        <label className={styles.stepCheckLabel}>
                          <input
                            type='checkbox'
                            className={styles.stepCheckbox}
                            disabled={isLocked}
                            checked={step.completed}
                            onChange={(e) => {
                              if (!entry.protocolRun) return;
                              const nextSteps = entry.protocolRun.steps.map((s, i) =>
                                i === idx
                                  ? {
                                      ...s,
                                      completed: e.target.checked,
                                      completedAt: e.target.checked ? new Date().toISOString() : undefined,
                                    }
                                  : s
                              );
                              if (isRunning && e.target.checked) setRunningStepNumber(null);
                              onUpdateEntry({
                                ...entry,
                                protocolRun: { ...entry.protocolRun, steps: nextSteps },
                              });
                            }}
                          />
                          <span className={step.completed ? styles.stepDoneText : ''}>
                            <strong>{step.stepNumber}.</strong> {step.instruction}
                          </span>
                        </label>
                        {!isLocked ? (
                          <button
                            type='button'
                            className={styles.stepTimerBtn}
                            onClick={() =>
                              setRunningStepNumber((curr) =>
                                curr === step.stepNumber ? null : step.stepNumber
                              )
                            }
                          >
                            {isRunning ? `Pause ${mm}:${ss}` : step.elapsedSeconds > 0 ? `${mm}:${ss}` : 'Start timer'}
                          </button>
                        ) : (
                          step.elapsedSeconds > 0 && (
                            <span className={styles.stateText}>
                              {mm}:{ss}
                            </span>
                          )
                        )}
                      </div>
                      {step.warning && (
                        <div style={{ color: '#B45309', fontSize: 13, paddingLeft: 30 }}>
                          Note: {step.warning}
                        </div>
                      )}
                      {(!isLocked || step.deviationNote.trim().length > 0) && (
                        <div style={{ paddingLeft: 30 }}>
                          {isLocked ? (
                            <div className={styles.stateText}>
                              Deviation recorded: {step.deviationNote}
                            </div>
                          ) : (
                            <input
                              type='text'
                              className={styles.deviationInput}
                              placeholder='Optional SOP deviation note...'
                              value={step.deviationNote}
                              onChange={(e) => {
                                if (!entry.protocolRun) return;
                                const nextSteps = entry.protocolRun.steps.map((s, i) =>
                                  i === idx ? { ...s, deviationNote: e.target.value } : s
                                );
                                onUpdateEntry({
                                  ...entry,
                                  protocolRun: { ...entry.protocolRun, steps: nextSteps },
                                });
                              }}
                            />
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Section 3: Materials & Stock Deductions */}
          {(activeMaterials.length > 0 || !isLocked) && activeMaterials.length > 0 && (
            <section className={styles.docBlock} aria-label='Materials and reagents'>
              <div className={styles.blockHeader}>
                <h2 className={styles.blockH2}>Materials, Reagents &amp; Lot Numbers</h2>
                {!isLocked && (
                  <button
                    type='button'
                    className={styles.btnNeutral}
                    onClick={() =>
                      onUpdateEntry({
                        ...entry,
                        materials: [
                          ...entry.materials,
                          { id: `mat-${Date.now()}`, name: '', amount: '' },
                        ],
                      })
                    }
                  >
                    + Add row
                  </button>
                )}
              </div>
              <div className={styles.tableScroll}>
                <table className={styles.hairlineTable}>
                  <thead>
                    <tr>
                      <th>Registry code</th>
                      <th>Material / reagent</th>
                      <th>Supplier</th>
                      <th>Catalog #</th>
                      <th>Lot #</th>
                      <th>Amount used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeMaterials.map((mat, idx) => (
                      <tr key={mat.id}>
                        <td>{mat.entityCode || '-'}</td>
                        <td>
                          {isLocked ? (
                            mat.name
                          ) : (
                            <input
                              type='text'
                              className={styles.cellInput}
                              value={mat.name}
                              placeholder='Reagent name'
                              onChange={(e) => {
                                const next = entry.materials.map((m, i) =>
                                  i === idx ? { ...m, name: e.target.value } : m
                                );
                                onUpdateEntry({ ...entry, materials: next });
                              }}
                            />
                          )}
                        </td>
                        <td>
                          {isLocked ? (
                            mat.supplier || '-'
                          ) : (
                            <input
                              type='text'
                              className={styles.cellInput}
                              value={mat.supplier || ''}
                              onChange={(e) => {
                                const next = entry.materials.map((m, i) =>
                                  i === idx ? { ...m, supplier: e.target.value } : m
                                );
                                onUpdateEntry({ ...entry, materials: next });
                              }}
                            />
                          )}
                        </td>
                        <td>
                          {isLocked ? (
                            mat.catalog || '-'
                          ) : (
                            <input
                              type='text'
                              className={styles.cellInput}
                              value={mat.catalog || ''}
                              onChange={(e) => {
                                const next = entry.materials.map((m, i) =>
                                  i === idx ? { ...m, catalog: e.target.value } : m
                                );
                                onUpdateEntry({ ...entry, materials: next });
                              }}
                            />
                          )}
                        </td>
                        <td>
                          {isLocked ? (
                            mat.lot || '-'
                          ) : (
                            <input
                              type='text'
                              className={styles.cellInput}
                              value={mat.lot || ''}
                              placeholder='Lot #'
                              onChange={(e) => {
                                const next = entry.materials.map((m, i) =>
                                  i === idx ? { ...m, lot: e.target.value } : m
                                );
                                onUpdateEntry({ ...entry, materials: next });
                              }}
                            />
                          )}
                        </td>
                        <td>
                          {isLocked ? (
                            mat.amount || '-'
                          ) : (
                            <input
                              type='text'
                              className={styles.cellInput}
                              value={mat.amount || ''}
                              placeholder='e.g. 25 uL'
                              onChange={(e) => {
                                const numMatch = /^([0-9]+(?:\.[0-9]+)?)/.exec(e.target.value.trim());
                                const next = entry.materials.map((m, i) =>
                                  i === idx
                                    ? {
                                        ...m,
                                        amount: e.target.value,
                                        numericAmount: numMatch ? parseFloat(numMatch[1]) : undefined,
                                      }
                                    : m
                                );
                                onUpdateEntry({ ...entry, materials: next });
                              }}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 4: Structured Assay Results Tables (Paste-Ready) */}
          {activeTables.map((tbl, tIdx) => (
            <section key={tbl.id} className={styles.docBlock} aria-label={tbl.title}>
              <div className={styles.blockHeader}>
                <h2 className={styles.blockH2}>
                  {tbl.title} ({tbl.code})
                </h2>
                {!isLocked && (
                  <div className={styles.elnTopbarRight}>
                    <button
                      type='button'
                      className={styles.btnNeutral}
                      onClick={() => plotTableToFigure(tbl)}
                    >
                      Plot table
                    </button>
                    <button
                      type='button'
                      className={styles.btnNeutral}
                      onClick={() => {
                        const nextTables = entry.assayTables.map((t, i) =>
                          i === tIdx
                            ? { ...t, rows: [...t.rows, t.headers.map(() => '')] }
                            : t
                        );
                        onUpdateEntry({ ...entry, assayTables: nextTables });
                      }}
                    >
                      + Row
                    </button>
                  </div>
                )}
              </div>
              <div className={styles.tableScroll}>
                <table
                  className={styles.hairlineTable}
                  onPaste={(e) => handlePasteTable(tIdx, e)}
                >
                  <thead>
                    <tr>
                      {tbl.headers.map((h, hIdx) => (
                        <th key={hIdx}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tbl.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {tbl.headers.map((_, cIdx) => (
                          <td key={cIdx}>
                            {isLocked ? (
                              row[cIdx] ?? ''
                            ) : (
                              <input
                                type='text'
                                className={styles.cellInput}
                                value={row[cIdx] ?? ''}
                                placeholder={cIdx === 0 ? 'Sample' : '0.0'}
                                onChange={(e) => {
                                  const nextTables = entry.assayTables.map((t, i) => {
                                    if (i !== tIdx) return t;
                                    const nextRows = t.rows.map((r, ri) => {
                                      if (ri !== rIdx) return r;
                                      const copy = [...r];
                                      copy[cIdx] = e.target.value;
                                      return copy;
                                    });
                                    return { ...t, rows: nextRows };
                                  });
                                  onUpdateEntry({ ...entry, assayTables: nextTables });
                                }}
                              />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          {/* Section 5: Lazy-Loaded Molecular Biology Sequence Blocks */}
          {activeSequences.map((seq, sIdx) => (
            <SequenceBlock
              key={seq.id}
              block={seq}
              readOnly={isLocked}
              onChange={(updated) => {
                const next = entry.sequences.map((item, i) => (i === sIdx ? updated : item));
                onUpdateEntry({ ...entry, sequences: next });
              }}
              onRemove={() =>
                onUpdateEntry({
                  ...entry,
                  sequences: entry.sequences.filter((_, i) => i !== sIdx),
                })
              }
            />
          ))}

          {/* Section 6: Lazy-Loaded Chemical Reaction & Stoichiometry Blocks */}
          {activeReactions.map((rxn, rIdx) => (
            <ReactionBlock
              key={rxn.id}
              reaction={rxn}
              readOnly={isLocked}
              onChange={(updated) => {
                const next = entry.reactions.map((item, i) => (i === rIdx ? updated : item));
                onUpdateEntry({ ...entry, reactions: next });
              }}
              onRemove={() =>
                onUpdateEntry({
                  ...entry,
                  reactions: entry.reactions.filter((_, i) => i !== rIdx),
                })
              }
            />
          ))}

          {/* Section 7: Compiled Figures */}
          {activeFigures.map((fig) => (
            <section key={fig.id} className={styles.docBlock} aria-label={fig.title}>
              <div className={styles.blockHeader}>
                <h2 className={styles.blockH2}>
                  Figure {fig.number}: {fig.title}
                </h2>
              </div>
              <div
                style={{ maxWidth: 640 }}
                dangerouslySetInnerHTML={{ __html: renderFigureSvg(fig) }}
              />
            </section>
          ))}

          {/* Section 8: Raw Attachments & Inline Viewers */}
          <AttachmentPreviewBlock
            attachments={activeAttachments}
            blobBytesCache={blobBytesCache}
            readOnly={isLocked}
            onRemoveAttachment={(attId) =>
              onUpdateEntry({
                ...entry,
                attachments: entry.attachments.filter((a) => a.id !== attId),
              })
            }
          />

          {/* Progressive Block Insertion Bar (Draft Only) */}
          {!isLocked && (
            <div className={styles.insertBar} aria-label='Insert bench block'>
              <span className={styles.stateText}>Insert block:</span>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() =>
                  onUpdateEntry({
                    ...entry,
                    materials:
                      entry.materials.length > 0
                        ? [...entry.materials, { id: `mat-${Date.now()}`, name: '', amount: '' }]
                        : [{ id: `mat-${Date.now()}`, name: 'Reagent 1', amount: '10 uL' }],
                  })
                }
              >
                + Materials &amp; lots
              </button>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() =>
                  onUpdateEntry({
                    ...entry,
                    assayTables: [
                      ...entry.assayTables,
                      {
                        id: `tbl-${Date.now()}`,
                        code: `ASSAY-${entry.assayTables.length + 1}`,
                        title: `Assay Results ${entry.assayTables.length + 1}`,
                        headers: ['Group / Sample', 'Mean', 'SD', 'N'],
                        rows: [
                          ['Control', '1.00', '0.12', '6'],
                          ['Treated', '2.45', '0.18', '6'],
                        ],
                      },
                    ],
                  })
                }
              >
                + Assay table (paste Excel)
              </button>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() =>
                  onUpdateEntry({
                    ...entry,
                    sequences: [
                      ...entry.sequences,
                      {
                        id: `seq-${Date.now()}`,
                        name: 'pAAV-CaMKIIa-EGFP',
                        topology: 'circular',
                        sequence:
                          'GAATTCATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGGCGACGTAAACGGCCACAAGTTCAGCGTGTCCGGCGAGGGCGAGGGCGATGCCACCTACGGCAAGCTGACCCTGAAGTTCATCTGCACCACCGGCAAGCTGCCCGTGCCCTGGCCCACCCTCGTGACCACCCTGACCTACGGCGTGCAGTGCTTCAGCCGCTACCCCGACCACATGAAGCAGCACGACTTCTTCAAGTCCGCCATGCCCGAAGGCTACGTCCAGGAGCGCACCATCTTCTTCAAGGACGACGGCAACTACAAGACCCGCGCCGAGGTGAAGTTCGAGGGCGACACCCTGGTGAACCGCATCGAGCTGAAGGGCATCGACTTCAAGGAGGACGGCAACATCCTGGGGCACAAGCTGGAGTACAACTACAACAGCCACAACGTCTATATCATGGCCGACAAGCAGAAGAACGGCATCAAGGTGAACTTCAAGATCCGCCACAACATCGAGGACGGCAGCGTGCAGCTCGCCGACCACTACCAGCAGAACACCCCCATCGGCGACGGCCCCGTGCTGCTGCCCGACAACCACTACCTGAGCACCCAGTCCGCCCTGAGCAAAGACCCCAACGAGAAGCGCGATCACATGGTCCTGCTGGAGTTCGTGACCGCCGCCGGGATCACTCTCGGCATGGACGAGCTGTACAAGTAAGGATCCAAGCTT',
                        features: [
                          { name: 'CaMKIIa Promoter', type: 'promoter', start: 1, end: 180, strand: 1 },
                          { name: 'EGFP CDS', type: 'CDS', start: 185, end: 680, strand: 1 },
                          { name: 'WPRE', type: 'misc_feature', start: 685, end: 740, strand: 1 },
                        ],
                      },
                    ],
                  })
                }
              >
                + Plasmid / sequence
              </button>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() =>
                  onUpdateEntry({
                    ...entry,
                    reactions: [
                      ...entry.reactions,
                      {
                        id: `rxn-${Date.now()}`,
                        title: 'Amide Coupling Synthesis',
                        conditions: 'DMF, 22 C, 4 h',
                        temperatureC: '22 C',
                        durationHours: '4 h',
                        components: [
                          {
                            id: 'c1',
                            role: 'limiting_reactant',
                            name: 'Benzoic Acid',
                            formula: 'C7H6O2',
                            smiles: 'O=C(O)c1ccccc1',
                            mw: computeMolecularWeight('C7H6O2'),
                            equiv: 1.0,
                            massMg: 122.12,
                          },
                          {
                            id: 'c2',
                            role: 'reactant',
                            name: 'Benzylamine',
                            formula: 'C7H9N',
                            smiles: 'NCc1ccccc1',
                            mw: computeMolecularWeight('C7H9N'),
                            equiv: 1.1,
                            massMg: 0,
                            densityGPerMl: 0.981,
                          },
                          {
                            id: 'c3',
                            role: 'product',
                            name: 'N-Benzylbenzamide',
                            formula: 'C14H13NO',
                            smiles: 'O=C(NCc1ccccc1)c2ccccc2',
                            mw: computeMolecularWeight('C14H13NO'),
                            equiv: 1.0,
                            massMg: 0,
                            actualMassMg: 194.5,
                          },
                        ],
                      },
                    ],
                  })
                }
              >
                + Chemical reaction
              </button>
              <button
                type='button'
                className={styles.mentionBtn}
                onClick={() => fileInputRef.current?.click()}
              >
                + File (.tiff, .ab1, .eln)
              </button>
            </div>
          )}
        </div>
      </div>

      {proofOpen && (
        <ElnVerifyProofDrawer
          entry={entry}
          selectedVersionNumber={inspectVersion}
          onSelectVersionNumber={setInspectVersion}
          onClose={() => setProofOpen(false)}
          onWitness={onWitnessEntry}
          onAmend={onAmendEntry}
          onExportEln={onExportEln}
        />
      )}
    </div>
  );
}
