'use client';

import React, { useMemo } from 'react';
import styles from './elnWorkspace.module.css';
import type {
  BenchReactionBlock,
  ReactionComponentRow,
  ReactionRole,
} from '@/lib/labNotebook/elnDomain';
import {
  computeMolecularWeight,
  computeReactionStoichiometry,
  renderReactionSchemeSvg,
} from '@/lib/labNotebook/reactionEngine';

interface ReactionBlockProps {
  reaction: BenchReactionBlock;
  readOnly: boolean;
  onChange: (updated: BenchReactionBlock) => void;
  onRemove?: () => void;
}

const ROLE_LABELS: Record<ReactionRole, string> = {
  limiting_reactant: 'Limiting reactant',
  reactant: 'Reactant',
  reagent: 'Reagent / catalyst',
  solvent: 'Solvent',
  product: 'Product',
};

export default function ReactionBlock({ reaction, readOnly, onChange, onRemove }: ReactionBlockProps) {
  const { rows, limitingMmol } = useMemo(
    () => computeReactionStoichiometry(reaction.components),
    [reaction.components]
  );

  const schemeSvg = useMemo(() => renderReactionSchemeSvg(reaction), [reaction]);

  const updateRow = (idx: number, patch: Partial<ReactionComponentRow>) => {
    const next = reaction.components.map((row, i) => {
      if (i !== idx) return row;
      const merged = { ...row, ...patch };
      if (patch.formula !== undefined) {
        const autoMw = computeMolecularWeight(patch.formula);
        if (autoMw > 0) merged.mw = autoMw;
      }
      return merged;
    });
    onChange({ ...reaction, components: next });
  };

  const addComponent = (role: ReactionRole) => {
    const nextRow: ReactionComponentRow = {
      id: `rxn-c-${Date.now()}`,
      role,
      name: role === 'product' ? 'Target Product' : 'Reagent',
      formula: 'C7H6O2',
      smiles: 'O=C(O)c1ccccc1',
      mw: computeMolecularWeight('C7H6O2'),
      equiv: 1.0,
      massMg: role === 'limiting_reactant' ? 122.12 : 0,
    };
    onChange({ ...reaction, components: [...reaction.components, nextRow] });
  };

  return (
    <section className={styles.docBlock} aria-label={`Chemical reaction ${reaction.title}`}>
      <div className={styles.blockHeader}>
        <h2 className={styles.blockH2}>
          {reaction.title} ({limitingMmol} mmol scale)
        </h2>
        <div className={styles.elnTopbarRight}>
          {!readOnly && (
            <>
              <button
                type='button'
                className={styles.btnNeutral}
                onClick={() => addComponent('reactant')}
              >
                + Reactant
              </button>
              <button
                type='button'
                className={styles.btnNeutral}
                onClick={() => addComponent('product')}
              >
                + Product
              </button>
            </>
          )}
          {!readOnly && onRemove && (
            <button type='button' className={styles.btnNeutral} onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      </div>

      <div style={{ overflowX: 'auto', padding: '4px 0 12px' }}>
        <div style={{ minWidth: 460 }} dangerouslySetInnerHTML={{ __html: schemeSvg }} />
      </div>

      <div className={styles.tableScroll}>
        <table className={styles.hairlineTable}>
          <thead>
            <tr>
              <th>Role</th>
              <th>Compound</th>
              <th>Formula</th>
              <th>SMILES</th>
              <th>MW (g/mol)</th>
              <th>Equiv</th>
              <th>mmol</th>
              <th>Mass (mg)</th>
              <th>Vol (uL)</th>
              <th>Actual (mg) / Yield</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={r.id}>
                <td>
                  {readOnly ? (
                    ROLE_LABELS[r.role]
                  ) : (
                    <select
                      className={styles.cellInput}
                      value={r.role}
                      onChange={(e) => updateRow(idx, { role: e.target.value as ReactionRole })}
                    >
                      {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td>
                  {readOnly ? (
                    r.name
                  ) : (
                    <input
                      type='text'
                      className={styles.cellInput}
                      value={r.name}
                      onChange={(e) => updateRow(idx, { name: e.target.value })}
                    />
                  )}
                </td>
                <td>
                  {readOnly ? (
                    r.formula
                  ) : (
                    <input
                      type='text'
                      className={styles.cellInput}
                      value={r.formula}
                      onChange={(e) => updateRow(idx, { formula: e.target.value })}
                    />
                  )}
                </td>
                <td>
                  {readOnly ? (
                    r.smiles || ''
                  ) : (
                    <input
                      type='text'
                      className={styles.cellInput}
                      value={r.smiles || ''}
                      placeholder='SMILES'
                      onChange={(e) => updateRow(idx, { smiles: e.target.value })}
                    />
                  )}
                </td>
                <td>{r.mw.toFixed(2)}</td>
                <td>
                  {readOnly ? (
                    r.equiv.toFixed(2)
                  ) : (
                    <input
                      type='number'
                      step='0.05'
                      className={styles.cellInput}
                      value={r.equiv}
                      onChange={(e) => updateRow(idx, { equiv: parseFloat(e.target.value) || 0 })}
                    />
                  )}
                </td>
                <td>{r.computedMmol.toFixed(3)}</td>
                <td>
                  {!readOnly && (r.role === 'limiting_reactant' || r.role === 'solvent') ? (
                    <input
                      type='number'
                      step='1'
                      className={styles.cellInput}
                      value={r.massMg}
                      onChange={(e) => updateRow(idx, { massMg: parseFloat(e.target.value) || 0 })}
                    />
                  ) : (
                    <span>{r.targetMassMg.toFixed(2)}</span>
                  )}
                </td>
                <td>{r.targetVolumeUl !== null ? `${r.targetVolumeUl} uL` : '-'}</td>
                <td>
                  {r.role === 'product' ? (
                    readOnly ? (
                      <span>
                        {r.actualMassMg ?? 0} mg ({r.percentYield ?? 0}%)
                      </span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type='number'
                          step='1'
                          className={styles.cellInput}
                          placeholder='Actual mg'
                          value={r.actualMassMg ?? ''}
                          onChange={(e) =>
                            updateRow(idx, {
                              actualMassMg: e.target.value === '' ? undefined : parseFloat(e.target.value) || 0,
                            })
                          }
                        />
                        {r.percentYield !== null && (
                          <span className={styles.verifiedText}>{r.percentYield}%</span>
                        )}
                      </div>
                    )
                  ) : (
                    '-'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
