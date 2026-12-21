'use client';

import { useRef, useState } from 'react';
import styles from './labNotebook.module.css';
import type { NotebookDocument } from './labNotebookData';
import { parseSpreadsheetFileToMatrix } from './figureEngine';
import {
  createOutcomesTable,
  createStarterTable1,
  downloadTableCsv,
  summarizeMatrixToTable1,
  type NotebookTable,
} from './tableEngine';

interface TableStudioProps {
  doc: NotebookDocument;
  editingTable: NotebookTable | null;
  isPro: boolean;
  onRequirePro: (featureLabel: string) => void;
  onSaveTable: (table: NotebookTable) => void;
  onVisualizeTable?: (table: NotebookTable) => void;
  onSelectExisting: (table: NotebookTable | null) => void;
  onBackToEditor: () => void;
}

export function TableStudio({
  doc,
  editingTable,
  isPro,
  onRequirePro,
  onSaveTable,
  onVisualizeTable,
  onSelectExisting,
  onBackToEditor,
}: TableStudioProps) {
  const [draft, setDraft] = useState<NotebookTable>(() =>
    editingTable
      ? {
          ...editingTable,
          columns: [...editingTable.columns],
          rows: editingTable.rows.map((r) => [...r]),
        }
      : createStarterTable1(doc.title, (doc.tables?.length ?? 0) + 1)
  );
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isEditingSaved = Boolean(editingTable && doc.tables.some((t) => t.id === draft.id));

  const updateCell = (rIdx: number, cIdx: number, value: string) => {
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.map((row, i) =>
        i === rIdx ? row.map((cell, j) => (j === cIdx ? value : cell)) : row
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateHeader = (cIdx: number, value: string) => {
    setDraft((prev) => ({
      ...prev,
      columns: prev.columns.map((col, i) => (i === cIdx ? value : col)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const addRow = () => {
    setDraft((prev) => ({
      ...prev,
      rows: [...prev.rows, prev.columns.map((_, i) => (i === 0 ? 'New characteristic' : ''))],
      updatedAt: new Date().toISOString(),
    }));
  };

  const removeRow = (rIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.length > 1 ? prev.rows.filter((_, i) => i !== rIdx) : prev.rows,
      updatedAt: new Date().toISOString(),
    }));
  };

  const addColumn = () => {
    setDraft((prev) => ({
      ...prev,
      columns: [...prev.columns, `Column ${prev.columns.length + 1}`],
      rows: prev.rows.map((row) => [...row, '']),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleUploadCohort = async (file: File) => {
    try {
      const { headers, rows } = await parseSpreadsheetFileToMatrix(file);
      if (headers.length === 0 || rows.length === 0) {
        setNotice(`No tabular rows found in ${file.name}.`);
        return;
      }
      const summarized = summarizeMatrixToTable1(headers, rows, doc.title, draft.number);
      setDraft({ ...summarized, id: draft.id });
      setNotice(`Computed baseline Table 1 statistics across ${rows.length} rows from ${file.name}.`);
    } catch {
      setNotice(`Could not parse ${file.name}. Upload a standard .csv, .tsv, or .xlsx file.`);
    }
  };

  const handleSave = () => {
    if (!isEditingSaved && doc.tables.length >= 1 && !isPro) {
      onRequirePro('Multiple clinical tables per manuscript');
      return;
    }
    onSaveTable({ ...draft, updatedAt: new Date().toISOString() });
  };

  return (
    <section className={styles.figureSheet} aria-label='Clinical Table 1 Studio'>
      <div className={styles.figureHeader}>
        <div>
          <h1 className={styles.sheetH1}>Table 1 &amp; Clinical Results Studio</h1>
          <p className={styles.mutedLine}>
            Build journal-formatted Table 1 baseline characteristics or outcomes tables, or auto-summarize an uploaded CSV / Excel cohort.
          </p>
        </div>
        <button type='button' className={styles.btnOutline} onClick={onBackToEditor}>
          Back to manuscript
        </button>
      </div>

      {doc.tables.length > 0 && (
        <div className={styles.figureSavedBar}>
          <span className={styles.mutedLine}>Manuscript tables:</span>
          {doc.tables.map((tbl) => (
            <button
              key={tbl.id}
              type='button'
              className={draft.id === tbl.id ? styles.outlineBtnActive : styles.outlineBtn}
              onClick={() => {
                onSelectExisting(tbl);
                setDraft({ ...tbl, columns: [...tbl.columns], rows: tbl.rows.map((r) => [...r]) });
              }}
            >
              Table {tbl.number}
            </button>
          ))}
          <button
            type='button'
            className={!isEditingSaved ? styles.outlineBtnActive : styles.outlineBtn}
            onClick={() => {
              onSelectExisting(null);
              setDraft(createOutcomesTable(doc.title, doc.tables.length + 1));
            }}
          >
            + New Table {!isPro ? '(Pro)' : ''}
          </button>
        </div>
      )}

      <div className={styles.figurePresetBar}>
        <button
          type='button'
          className={styles.btnOutline}
          onClick={() => setDraft({ ...createStarterTable1(doc.title, draft.number), id: draft.id })}
        >
          Load Table 1 (Baseline)
        </button>
        <button
          type='button'
          className={styles.btnOutline}
          onClick={() => setDraft({ ...createOutcomesTable(doc.title, draft.number), id: draft.id })}
        >
          Load Table 2 (Outcomes)
        </button>
        <input
          ref={fileRef}
          type='file'
          accept='.csv,.tsv,.xlsx,.xls'
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUploadCohort(f);
            e.target.value = '';
          }}
        />
        <button
          type='button'
          className={styles.btnOutline}
          onClick={() => fileRef.current?.click()}
        >
          Auto-summarize CSV / Excel
        </button>
        <button type='button' className={styles.btnOutline} onClick={addColumn}>
          + Add column
        </button>
        <button type='button' className={styles.btnOutline} onClick={addRow}>
          + Add row
        </button>
      </div>

      {notice && (
        <p className={styles.mutedLine} role='status'>
          {notice}
        </p>
      )}

      <div className={styles.figureEditorPanel}>
        <div className={styles.figureMetaGrid}>
          <label className={styles.fieldStack}>
            <span className={styles.fieldLabel}>Table title</span>
            <input
              type='text'
              className={styles.input}
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            />
          </label>
          <label className={styles.fieldStack}>
            <span className={styles.fieldLabel}>Footnote / abbreviations</span>
            <input
              type='text'
              className={styles.input}
              value={draft.footnote}
              onChange={(e) => setDraft((prev) => ({ ...prev, footnote: e.target.value }))}
            />
          </label>
        </div>

        <div className={styles.dataTableWrap}>
          <table className={styles.dataTable}>
            <thead>
              <tr>
                {draft.columns.map((col, cIdx) => (
                  <th key={`h-${cIdx}`}>
                    <input
                      type='text'
                      className={styles.cellInput}
                      value={col}
                      aria-label={`Column ${cIdx + 1} header`}
                      onChange={(e) => updateHeader(cIdx, e.target.value)}
                    />
                  </th>
                ))}
                <th aria-label='Row actions' />
              </tr>
            </thead>
            <tbody>
              {draft.rows.map((row, rIdx) => (
                <tr key={`r-${rIdx}`}>
                  {draft.columns.map((_, cIdx) => (
                    <td key={`c-${rIdx}-${cIdx}`}>
                      <input
                        type='text'
                        className={styles.cellInput}
                        value={row[cIdx] ?? ''}
                        aria-label={`Row ${rIdx + 1} column ${cIdx + 1}`}
                        onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type='button'
                      className={styles.linkBtn}
                      onClick={() => removeRow(rIdx)}
                      disabled={draft.rows.length <= 1}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <label className={styles.fieldStack}>
          <span className={styles.fieldLabel}>Table caption</span>
          <textarea
            className={styles.input}
            rows={2}
            value={draft.caption}
            onChange={(e) => setDraft((prev) => ({ ...prev, caption: e.target.value }))}
          />
        </label>

        <div className={styles.figureActionBar}>
          <button type='button' className={styles.btnIndigo} onClick={handleSave}>
            {isEditingSaved
              ? `Update Table ${draft.number} in Manuscript`
              : `Insert Table ${draft.number} into Results & Figures`}
          </button>
          {onVisualizeTable && (
            <button
              type='button'
              className={styles.btnOutline}
              onClick={() => onVisualizeTable({ ...draft, updatedAt: new Date().toISOString() })}
            >
              Visualize table
            </button>
          )}
          <button
            type='button'
            className={styles.btnOutline}
            onClick={() => downloadTableCsv(draft)}
          >
            Download CSV
          </button>
        </div>
      </div>
    </section>
  );
}
