'use client';

import React, { useState } from 'react';
import styles from './elnWorkspace.module.css';
import {
  PROTOCOL_FORMAT,
  generateUlid,
  slugifyEntryTitle,
  type ProtocolTemplate,
} from '@/lib/labNotebook/elnDomain';

interface ElnProtocolsWorkspaceProps {
  protocol: ProtocolTemplate;
  onStartRun: (protocol: ProtocolTemplate, scaleFactor: number) => void;
  onSaveNewProtocol: (created: ProtocolTemplate) => void;
  onToggleMobileRail: () => void;
}

export default function ElnProtocolsWorkspace({
  protocol,
  onStartRun,
  onSaveNewProtocol,
  onToggleMobileRail,
}: ElnProtocolsWorkspaceProps) {
  const [sampleCount, setSampleCount] = useState<number>(8);
  const [overagePct, setOveragePct] = useState<number>(10);
  const [creatingNew, setCreatingNew] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftSummary, setDraftSummary] = useState<string>('');
  const [draftStepsText, setDraftStepsText] = useState<string>('');

  const scaleFactor = Number((sampleCount * (1 + overagePct / 100)).toFixed(2));

  if (creatingNew) {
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
              <span className={styles.crumbText}>New Reusable Protocol (SOP)</span>
            </div>
            <div className={styles.elnTopbarRight}>
              <button
                type='button'
                className={styles.btnNeutral}
                onClick={() => setCreatingNew(false)}
              >
                Cancel
              </button>
              <button
                type='button'
                className={styles.btnPrimary}
                disabled={!draftTitle.trim()}
                onClick={() => {
                  const steps = draftStepsText
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((line, idx) => ({
                      stepNumber: idx + 1,
                      instruction: line.replace(/^\d+[.)]\s*/, ''),
                      durationSeconds: 600,
                    }));
                  const created: ProtocolTemplate = {
                    format: PROTOCOL_FORMAT,
                    id: generateUlid(),
                    slug: slugifyEntryTitle(draftTitle),
                    title: draftTitle.trim(),
                    category: 'Molecular Biology',
                    version: 1,
                    summary: draftSummary.trim() || 'Standard operating procedure.',
                    steps:
                      steps.length > 0
                        ? steps
                        : [{ stepNumber: 1, instruction: 'Prepare reagents and execute run.' }],
                    reagents: [],
                    defaultAssayHeaders: ['Sample', 'Value', 'Notes'],
                    updatedAt: new Date().toISOString(),
                  };
                  onSaveNewProtocol(created);
                  setCreatingNew(false);
                  setDraftTitle('');
                  setDraftSummary('');
                  setDraftStepsText('');
                }}
              >
                Save protocol
              </button>
            </div>
          </header>

          <div className={styles.sheetContainer}>
            <input
              type='text'
              className={styles.entryH1Input}
              placeholder='Protocol title (e.g. Lentiviral Transduction SOP v1)'
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
            />
            <div className={styles.docBlock}>
              <h2 className={styles.blockH2}>Scope &amp; Summary</h2>
              <input
                type='text'
                className={styles.deviationInput}
                style={{ marginTop: 8 }}
                placeholder='One-sentence summary of protocol scope and safety requirements...'
                value={draftSummary}
                onChange={(e) => setDraftSummary(e.target.value)}
              />
            </div>
            <div className={styles.docBlock}>
              <h2 className={styles.blockH2}>Ordered Steps (one step per line)</h2>
              <textarea
                className={styles.proseTextarea}
                style={{ marginTop: 8 }}
                placeholder={'1. Thaw viral aliquots on ice.\n2. Add polybrene (8 ug/mL final).\n3. Spinoculate at 800 x g for 60 min at 32 C.'}
                value={draftStepsText}
                onChange={(e) => setDraftStepsText(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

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
            <span className={styles.crumbText}>{protocol.category}</span>
            <span className={styles.stateText}>SOP v{protocol.version}</span>
          </div>
          <div className={styles.elnTopbarRight}>
            <button
              type='button'
              className={styles.btnNeutral}
              onClick={() => setCreatingNew(true)}
            >
              + New protocol
            </button>
            <button
              type='button'
              className={styles.btnPrimary}
              onClick={() => onStartRun(protocol, scaleFactor)}
            >
              Start protocol run ({scaleFactor}x)
            </button>
          </div>
        </header>

        <div className={styles.sheetContainer}>
          <h1 className={styles.entryH1Static}>{protocol.title}</h1>
          <div className={styles.metaSubline}>
            <span>{protocol.steps.length} steps</span>
            <span>·</span>
            <span>{protocol.reagents.length} parameterized reagents</span>
          </div>
          <p className={styles.proseReadonly} style={{ marginTop: 14 }}>
            {protocol.summary}
          </p>

          <section className={styles.docBlock} aria-label='Batch reagent calculator'>
            <div className={styles.blockHeader}>
              <h2 className={styles.blockH2}>Batch Reagent Calculator ({scaleFactor}x)</h2>
              <div className={styles.elnTopbarRight}>
                <label className={styles.stateText}>
                  Samples (N):{' '}
                  <input
                    type='number'
                    min={1}
                    max={384}
                    className={styles.inlineDateInput}
                    style={{ width: 68 }}
                    value={sampleCount}
                    onChange={(e) => setSampleCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  />
                </label>
                <label className={styles.stateText}>
                  Overage (%):{' '}
                  <input
                    type='number'
                    min={0}
                    max={50}
                    className={styles.inlineDateInput}
                    style={{ width: 64 }}
                    value={overagePct}
                    onChange={(e) => setOveragePct(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  />
                </label>
              </div>
            </div>

            {protocol.reagents.length > 0 && (
              <div className={styles.tableScroll}>
                <table className={styles.hairlineTable}>
                  <thead>
                    <tr>
                      <th>Reagent / equipment</th>
                      <th>Supplier &amp; Cat#</th>
                      <th>1x Base</th>
                      <th>Scaled Batch ({scaleFactor}x)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {protocol.reagents.map((r, idx) => {
                      const scaled = r.scalable
                        ? Number((r.baseAmount * scaleFactor).toFixed(2))
                        : r.baseAmount;
                      return (
                        <tr key={idx}>
                          <td>
                            {r.name} {r.entityCode ? `(@${r.entityCode})` : ''}
                          </td>
                          <td>{[r.supplier, r.catalog].filter(Boolean).join(' · ') || '-'}</td>
                          <td>
                            {r.baseAmount} {r.unit}
                          </td>
                          <td>
                            <strong>
                              {scaled} {r.unit}
                            </strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={styles.docBlock} aria-label='Standard operating steps'>
            <div className={styles.blockHeader}>
              <h2 className={styles.blockH2}>Procedure Steps</h2>
            </div>
            <ul className={styles.stepList}>
              {protocol.steps.map((s) => (
                <li key={s.stepNumber} className={styles.stepItem}>
                  <div className={styles.stepMainRow}>
                    <span style={{ fontSize: 15, color: '#111827', lineHeight: 1.55 }}>
                      <strong>{s.stepNumber}.</strong> {s.instruction}
                    </span>
                    {s.durationSeconds && (
                      <span className={styles.stateText}>
                        {Math.round(s.durationSeconds / 60)} min
                      </span>
                    )}
                  </div>
                  {s.warning && (
                    <div style={{ color: '#B45309', fontSize: 13 }}>Note: {s.warning}</div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
