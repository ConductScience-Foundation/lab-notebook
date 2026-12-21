'use client';

import React, { useMemo, useState } from 'react';
import styles from './elnWorkspace.module.css';
import type { BenchSequenceBlock } from '@/lib/labNotebook/elnDomain';
import {
  COMMON_RESTRICTION_ENZYMES,
  computeSequenceMetrics,
  computeVirtualDigestBands,
  findRestrictionSites,
  parseSequenceText,
  renderChromatogramSvg,
  renderPlasmidMapSvg,
} from '@/lib/labNotebook/sequenceEngine';

interface SequenceBlockProps {
  block: BenchSequenceBlock;
  readOnly: boolean;
  onChange: (updated: BenchSequenceBlock) => void;
  onRemove?: () => void;
}

export default function SequenceBlock({ block, readOnly, onChange, onRemove }: SequenceBlockProps) {
  const [selectedEnzyme, setSelectedEnzyme] = useState<string>('ALL');
  const [traceStart, setTraceStart] = useState<number>(0);
  const [showRawInput, setShowRawInput] = useState<boolean>(block.sequence.length === 0);

  const metrics = useMemo(() => computeSequenceMetrics(block.sequence), [block.sequence]);
  const allCuts = useMemo(
    () => findRestrictionSites(block.sequence, block.topology),
    [block.sequence, block.topology]
  );
  const filteredCuts = useMemo(
    () => (selectedEnzyme === 'ALL' ? allCuts : allCuts.filter((c) => c.enzyme === selectedEnzyme)),
    [allCuts, selectedEnzyme]
  );
  const digestBands = useMemo(
    () => computeVirtualDigestBands(metrics.lengthBp, block.topology, filteredCuts),
    [metrics.lengthBp, block.topology, filteredCuts]
  );

  const mapSvg = useMemo(
    () => renderPlasmidMapSvg(block, filteredCuts),
    [block, filteredCuts]
  );

  const chromSvg = useMemo(
    () => (block.chromatogram ? renderChromatogramSvg(block, traceStart, 45) : ''),
    [block, traceStart]
  );

  return (
    <section className={styles.docBlock} aria-label={`Sequence construct ${block.name}`}>
      <div className={styles.blockHeader}>
        <h2 className={styles.blockH2}>
          {block.name} ({metrics.lengthBp.toLocaleString()} bp · {block.topology})
        </h2>
        <div className={styles.elnTopbarRight}>
          <div className={styles.segmentedTabs} role='group' aria-label='Sequence topology'>
            <button
              type='button'
              className={`${styles.segTab} ${block.topology === 'circular' ? styles.segTabActive : ''}`}
              disabled={readOnly}
              onClick={() => onChange({ ...block, topology: 'circular' })}
            >
              Circular
            </button>
            <button
              type='button'
              className={`${styles.segTab} ${block.topology === 'linear' ? styles.segTabActive : ''}`}
              disabled={readOnly}
              onClick={() => onChange({ ...block, topology: 'linear' })}
            >
              Linear
            </button>
          </div>
          {!readOnly && (
            <button
              type='button'
              className={styles.btnNeutral}
              onClick={() => setShowRawInput((v) => !v)}
            >
              {showRawInput ? 'Hide sequence text' : 'Edit FASTA / GenBank'}
            </button>
          )}
          {!readOnly && onRemove && (
            <button type='button' className={styles.btnNeutral} onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      </div>

      <div className={styles.metaSubline}>
        <span>GC {metrics.gcPercent}%</span>
        <span>·</span>
        <span>dsDNA {(metrics.dsDnaDaltons / 1000).toFixed(1)} kDa</span>
        <span>·</span>
        <span>Tm {metrics.meltingTempC} C</span>
        <span>·</span>
        <span>{allCuts.length} restriction site(s)</span>
      </div>

      {showRawInput && !readOnly && (
        <div style={{ marginTop: 12 }}>
          <label className={styles.stateText} htmlFor={`seq-raw-${block.id}`}>
            Paste GenBank (.gb), FASTA, or raw nucleotide sequence:
          </label>
          <textarea
            id={`seq-raw-${block.id}`}
            className={styles.proseTextarea}
            rows={5}
            defaultValue={block.sequence}
            placeholder='LOCUS pAAV_EGFP ... or >Construct_1\nATGGTGAGCAAGGGCGAGGAG...'
            onBlur={(e) => {
              const parsed = parseSequenceText(e.target.value, block.name);
              onChange({
                ...block,
                name: parsed.name || block.name,
                topology: parsed.features.length > 0 ? parsed.topology : block.topology,
                sequence: parsed.sequence,
                features: parsed.features.length > 0 ? parsed.features : block.features,
              });
            }}
          />
        </div>
      )}

      {metrics.lengthBp > 0 && (
        <div style={{ marginTop: 14 }}>
          <div
            style={{ maxWidth: block.topology === 'circular' ? 520 : 680, margin: '0 auto' }}
            dangerouslySetInnerHTML={{ __html: mapSvg }}
          />

          <div className={styles.filterBar} style={{ marginTop: 12 }}>
            <label className={styles.stateText}>
              Virtual restriction digest:{' '}
              <select
                className={styles.inlineDateInput}
                value={selectedEnzyme}
                onChange={(e) => setSelectedEnzyme(e.target.value)}
              >
                <option value='ALL'>All detected NEB enzymes ({allCuts.length})</option>
                {COMMON_RESTRICTION_ENZYMES.map((enz) => (
                  <option key={enz.name} value={enz.name}>
                    {enz.name} ({enz.site})
                  </option>
                ))}
              </select>
            </label>
            <span className={styles.stateText}>
              Expected gel fragments: {digestBands.map((b) => `${b.toLocaleString()} bp`).join(', ')}
            </span>
          </div>
        </div>
      )}

      {block.chromatogram && (
        <div style={{ marginTop: 14 }}>
          <div className={styles.filterBar}>
            <span className={styles.crumbText}>Sanger Chromatogram (.ab1)</span>
            <label className={styles.stateText}>
              Window offset:{' '}
              <input
                type='range'
                min={0}
                max={Math.max(0, block.chromatogram.calledBases.length - 20)}
                value={traceStart}
                onChange={(e) => setTraceStart(Number(e.target.value))}
              />
            </label>
          </div>
          <div dangerouslySetInnerHTML={{ __html: chromSvg }} />
        </div>
      )}
    </section>
  );
}
