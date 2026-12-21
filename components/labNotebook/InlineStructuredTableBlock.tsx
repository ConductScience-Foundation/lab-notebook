'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Plus,
  Sparkles,
  Trash2,
  BarChart3,
} from 'lucide-react';
import styles from './elnCore.module.css';
import { parseSpreadsheetFileToMatrix } from './figureEngine';
import {
  STRUCTURED_TABLE_LABELS,
  evaluateColumnFormula,
  evaluateRowFormula,
  extractAndCrossCheckRows,
  parseRawTabularText,
  structuredTableToCsv,
  suggestDataEntryMappings,
  validateStructuredTable,
  type DataEntryColumnMapping,
  type StructuredRow,
  type StructuredTableBlock,
} from './structuredTableEngine';

interface InlineStructuredTableBlockProps {
  table: StructuredTableBlock;
  onChange: (next: StructuredTableBlock) => void;
  onSubmitToDataLibrary: (table: StructuredTableBlock) => void;
  onPlotInFigures: (table: StructuredTableBlock) => void;
  onDelete: (tableId: string) => void;
}

export function InlineStructuredTableBlock({
  table,
  onChange,
  onSubmitToDataLibrary,
  onPlotInFigures,
  onDelete,
}: InlineStructuredTableBlockProps) {
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentStep, setAgentStep] = useState<1 | 2 | 3>(1);
  const [rawPaste, setRawPaste] = useState('');
  const [parsedHeaders, setParsedHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<string[][]>([]);
  const [agentInstructions, setAgentInstructions] = useState(
    'Map matching numeric columns cleanly, coerce percentage strings to numbers, and flag missing required identifiers.'
  );
  const [skipIncomplete, setSkipIncomplete] = useState(false);
  const [mappings, setMappings] = useState<DataEntryColumnMapping[]>([]);
  const [agentNotice, setAgentNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const issues = useMemo(() => validateStructuredTable(table), [table]);
  const issueMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const issue of issues) {
      map.set(`${issue.rowId}:${issue.colKey}`, issue.message);
    }
    return map;
  }, [issues]);

  const numericSummaries = useMemo(() => {
    return table.columns
      .filter((col) => col.type === 'number')
      .slice(0, 3)
      .map((col) => ({
        label: col.label,
        unit: col.unit || '',
        avg: evaluateColumnFormula(`=AVG(${col.key})`, table.rows),
        stdev: evaluateColumnFormula(`=STDEV(${col.key})`, table.rows),
        count: evaluateColumnFormula(`=COUNT(${col.key})`, table.rows),
      }));
  }, [table.columns, table.rows]);

  const crossCheck = useMemo(() => {
    if (agentStep !== 3) return null;
    return extractAndCrossCheckRows(parsedRows, table.columns, mappings, skipIncomplete);
  }, [agentStep, parsedRows, table.columns, mappings, skipIncomplete]);

  const updateCell = (rowId: string, colKey: string, value: string) => {
    onChange({
      ...table,
      status: 'draft',
      updatedAt: new Date().toISOString(),
      rows: table.rows.map((r) =>
        r.id === rowId ? { ...r, cells: { ...r.cells, [colKey]: value } } : r
      ),
    });
  };

  const addRow = () => {
    const cells: Record<string, string> = {};
    for (const col of table.columns) {
      if (col.type === 'date') {
        cells[col.key] = new Date().toISOString().slice(0, 10);
      } else if (col.type === 'select' && col.options?.length) {
        cells[col.key] = col.options[0];
      } else {
        cells[col.key] = '';
      }
    }
    onChange({
      ...table,
      status: 'draft',
      updatedAt: new Date().toISOString(),
      rows: [...table.rows, { id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, cells }],
    });
  };

  const removeRow = (rowId: string) => {
    if (table.rows.length <= 1) return;
    onChange({
      ...table,
      status: 'draft',
      updatedAt: new Date().toISOString(),
      rows: table.rows.filter((r) => r.id !== rowId),
    });
  };

  const addNumericColumn = () => {
    const nextIdx = table.columns.length + 1;
    const key = `metric_${nextIdx}`;
    onChange({
      ...table,
      status: 'draft',
      updatedAt: new Date().toISOString(),
      columns: [
        ...table.columns,
        { id: `c-${Date.now()}`, key, label: `Measure ${nextIdx}`, type: 'number' },
      ],
      rows: table.rows.map((r) => ({ ...r, cells: { ...r.cells, [key]: '' } })),
    });
  };

  const handleExportCsv = () => {
    const csv = structuredTableToCsv(table);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${table.code.toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenAgent = () => {
    setAgentStep(1);
    setAgentNotice('');
    setAgentOpen(true);
  };

  const handleAgentFile = async (file: File) => {
    try {
      const { headers, rows } = await parseSpreadsheetFileToMatrix(file);
      if (headers.length === 0 || rows.length === 0) {
        setAgentNotice(`No data rows detected in ${file.name}.`);
        return;
      }
      setParsedHeaders(headers);
      setParsedRows(rows);
      setMappings(suggestDataEntryMappings(headers, table.columns));
      setAgentNotice(`Loaded ${rows.length} rows from ${file.name}.`);
      setAgentStep(2);
    } catch {
      setAgentNotice(`Could not read ${file.name}. Upload a standard .csv, .tsv, or .xlsx file.`);
    }
  };

  const handleContinueFromPaste = () => {
    const { headers, rows } = parseRawTabularText(rawPaste);
    if (headers.length === 0 || rows.length === 0) {
      setAgentNotice('Paste a header row and at least one data row (CSV or tab-separated).');
      return;
    }
    setParsedHeaders(headers);
    setParsedRows(rows);
    setMappings(suggestDataEntryMappings(headers, table.columns));
    setAgentNotice(`Parsed ${rows.length} rows across ${headers.length} columns.`);
    setAgentStep(2);
  };

  const handleApproveInsertRows = () => {
    if (!crossCheck || crossCheck.rows.length === 0) return;
    const inserted: StructuredRow[] = crossCheck.rows.map((r) => ({
      id: r.id,
      cells: r.cells,
    }));
    onChange({
      ...table,
      status: 'draft',
      updatedAt: new Date().toISOString(),
      rows: [...table.rows, ...inserted],
    });
    setAgentOpen(false);
    setRawPaste('');
  };

  return (
    <section
      className={styles.structuredBlock}
      aria-label={`${table.title} structured table`}
    >
      <div className={styles.structuredHead}>
        <div className={styles.structuredTitleGroup}>
          <button
            type='button'
            className={styles.ghostBtn}
            aria-expanded={!table.collapsed}
            aria-label={table.collapsed ? `Expand ${table.title}` : `Collapse ${table.title}`}
            onClick={() => onChange({ ...table, collapsed: !table.collapsed })}
          >
            {table.collapsed ? <ChevronRight size={15} aria-hidden='true' /> : <ChevronDown size={15} aria-hidden='true' />}
          </button>
          <FileSpreadsheet size={16} color='#4F46E5' aria-hidden='true' />
          <input
            type='text'
            className={styles.structuredTitleInput}
            value={table.title}
            aria-label='Structured table title'
            onChange={(e) => onChange({ ...table, title: e.target.value, updatedAt: new Date().toISOString() })}
          />
          <span className={styles.structuredMetaText}>
            {table.code} · {STRUCTURED_TABLE_LABELS[table.kind]} · {table.rows.length} rows
          </span>
        </div>

        <div className={styles.structuredToolbar}>
          {issues.length > 0 ? (
            <span className={styles.statusCellWarning}>
              {issues.length} validation {issues.length === 1 ? 'issue' : 'issues'}
            </span>
          ) : table.status === 'submitted' ? (
            <span className={styles.statusCellSubmitted}>Submitted</span>
          ) : (
            <span className={styles.statusCellDraft}>Draft</span>
          )}

          <button type='button' className={styles.secondaryBtn} onClick={handleOpenAgent}>
            <Sparkles size={14} aria-hidden='true' />
            <span>Data Entry Agent</span>
          </button>

          <button
            type='button'
            className={styles.ghostBtn}
            onClick={() => onPlotInFigures(table)}
          >
            <BarChart3 size={14} aria-hidden='true' />
            <span>Plot</span>
          </button>

          <button type='button' className={styles.ghostBtn} onClick={handleExportCsv}>
            <Download size={14} aria-hidden='true' />
            <span>CSV</span>
          </button>

          <button
            type='button'
            className={styles.primaryBtn}
            disabled={issues.length > 0}
            title={
              issues.length > 0
                ? 'Resolve highlighted validation issues before submitting'
                : 'Submit table to Data Library and lock clean schema rows'
            }
            onClick={() => onSubmitToDataLibrary(table)}
          >
            <Check size={14} aria-hidden='true' />
            <span>{table.status === 'submitted' ? 'Re-sync' : 'Submit'}</span>
          </button>

          <button
            type='button'
            className={styles.dangerGhostBtn}
            aria-label={`Remove ${table.title}`}
            onClick={() => onDelete(table.id)}
          >
            <Trash2 size={14} aria-hidden='true' />
          </button>
        </div>
      </div>

      {!table.collapsed && (
        <>
          {numericSummaries.length > 0 && (
            <div className={styles.formulaBar}>
              <span className={styles.formulaPrefix}>fx</span>
              {numericSummaries.map((item) => (
                <span key={item.label} className={styles.formulaSummaryItem}>
                  {item.label}: mean {item.avg}
                  {item.unit ? ` ${item.unit}` : ''} (SD {item.stdev}, n={item.count})
                </span>
              ))}
            </div>
          )}

          <div className={styles.tableScroll}>
            <table className={styles.gridTable}>
              <thead>
                <tr>
                  <th className={styles.rowIndexCell}>#</th>
                  {table.columns.map((col) => (
                    <th key={col.id}>
                      {col.label}
                      {col.required ? ' *' : ''}
                      {col.unit && <span className={styles.colUnitHint}>({col.unit})</span>}
                    </th>
                  ))}
                  <th aria-label='Row action' />
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rIdx) => (
                  <tr key={row.id}>
                    <td className={styles.rowIndexCell}>{rIdx + 1}</td>
                    {table.columns.map((col) => {
                      const err = issueMap.get(`${row.id}:${col.key}`);
                      if (col.type === 'formula' && col.formula) {
                        return (
                          <td key={col.id} className={styles.cellFormulaReadout}>
                            {evaluateRowFormula(col.formula, row, table.rows)}
                          </td>
                        );
                      }
                      if (col.type === 'select' && col.options?.length) {
                        return (
                          <td key={col.id}>
                            <select
                              className={err ? styles.cellFieldError : styles.cellField}
                              value={row.cells[col.key] ?? ''}
                              aria-label={`${col.label} row ${rIdx + 1}`}
                              onChange={(e) => updateCell(row.id, col.key, e.target.value)}
                            >
                              {col.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </td>
                        );
                      }
                      return (
                        <td key={col.id}>
                          <input
                            type={col.type === 'date' ? 'date' : 'text'}
                            className={err ? styles.cellFieldError : styles.cellField}
                            value={row.cells[col.key] ?? ''}
                            title={err || undefined}
                            aria-label={`${col.label} row ${rIdx + 1}`}
                            placeholder={col.type === 'entity_ref' ? '@ID or name' : ''}
                            onChange={(e) => updateCell(row.id, col.key, e.target.value)}
                          />
                        </td>
                      );
                    })}
                    <td>
                      <button
                        type='button'
                        className={styles.ghostBtn}
                        aria-label={`Remove row ${rIdx + 1}`}
                        onClick={() => removeRow(row.id)}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.structuredFooter}>
            <div className={styles.structuredToolbar}>
              <button type='button' className={styles.secondaryBtn} onClick={addRow}>
                <Plus size={14} aria-hidden='true' />
                <span>Add row</span>
              </button>
              <button type='button' className={styles.ghostBtn} onClick={addNumericColumn}>
                <Plus size={14} aria-hidden='true' />
                <span>Add numeric column</span>
              </button>
            </div>
            <span className={styles.structuredMetaText}>
              {table.schemaName}
              {table.submittedAt ? ` · Synced ${table.submittedAt.slice(0, 10)}` : ''}
            </span>
          </div>
        </>
      )}

      {agentOpen && (
        <div
          className={styles.modalBackdrop}
          role='dialog'
          aria-modal='true'
          aria-label={`Data Entry Agent for ${table.title}`}
        >
          <div className={styles.modalSheet}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Data Entry Agent · {table.title}</h2>
              <button
                type='button'
                className={styles.ghostBtn}
                onClick={() => setAgentOpen(false)}
              >
                Close
              </button>
            </div>

            <div className={styles.stepTrack}>
              <span className={agentStep === 1 ? styles.stepItemActive : styles.stepItemDone}>
                1. Upload or paste file
              </span>
              <span
                className={
                  agentStep === 2
                    ? styles.stepItemActive
                    : agentStep > 2
                      ? styles.stepItemDone
                      : undefined
                }
              >
                2. Confirm instructions &amp; example row
              </span>
              <span className={agentStep === 3 ? styles.stepItemActive : undefined}>
                3. Cross-check &amp; approve insert
              </span>
            </div>

            {agentNotice && <p className={styles.statusNotice}>{agentNotice}</p>}

            {agentStep === 1 && (
              <div>
                <p className={styles.rowDesc}>
                  Upload a CSV, TSV, or Excel export from your instrument or paste tabular rows below. The agent maps columns to this table schema and verifies values before inserting.
                </p>
                <div className={styles.toolbarRow} style={{ marginTop: 12 }}>
                  <input
                    ref={fileInputRef}
                    type='file'
                    accept='.csv,.tsv,.xlsx,.xls'
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleAgentFile(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Upload CSV / Excel file
                  </button>
                </div>
                <textarea
                  className={styles.textareaInput}
                  value={rawPaste}
                  onChange={(e) => setRawPaste(e.target.value)}
                  aria-label='Paste CSV or tab-separated rows'
                  placeholder={'Sample,Condition,Primary Readout,Secondary Measure\nCL-090,Control,66.5,40.1\nCL-091,Treated,88.2,65.4'}
                />
                <div className={styles.modalFooter}>
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => setAgentOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type='button'
                    className={styles.primaryBtn}
                    onClick={handleContinueFromPaste}
                  >
                    Next: map columns
                  </button>
                </div>
              </div>
            )}

            {agentStep === 2 && (
              <div>
                <p className={styles.rowDesc}>
                  Review the suggested instructions and column mapping, then verify the example first row before running cross-checks.
                </p>
                <textarea
                  className={styles.textareaInput}
                  style={{ minHeight: 74, marginTop: 10 }}
                  value={agentInstructions}
                  aria-label='Extraction instructions'
                  onChange={(e) => setAgentInstructions(e.target.value)}
                />

                <h3 className={styles.sectionSubhead}>Column mapping</h3>
                <ul className={styles.editorialList}>
                  {mappings.map((m, idx) => (
                    <li key={m.targetColKey} className={styles.editorialRow}>
                      <span className={styles.rowTitle}>{m.targetLabel}</span>
                      <select
                        className={styles.selectInput}
                        value={m.sourceIndex}
                        aria-label={`Source column for ${m.targetLabel}`}
                        onChange={(e) => {
                          const nextIdx = Number(e.target.value);
                          setMappings((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    sourceIndex: nextIdx,
                                    sourceHeader: nextIdx >= 0 ? parsedHeaders[nextIdx] : null,
                                  }
                                : item
                            )
                          );
                        }}
                      >
                        <option value={-1}>Skip / leave blank</option>
                        {parsedHeaders.map((hdr, hIdx) => (
                          <option key={`${hdr}-${hIdx}`} value={hIdx}>
                            {hdr}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>

                {parsedRows[0] && (
                  <>
                    <h3 className={styles.sectionSubhead}>Example row preview</h3>
                    <div className={styles.tableScroll}>
                      <table className={styles.gridTable}>
                        <thead>
                          <tr>
                            {mappings.map((m) => (
                              <th key={m.targetColKey}>{m.targetLabel}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            {mappings.map((m) => (
                              <td key={m.targetColKey} className={styles.cellFormulaReadout}>
                                {m.sourceIndex >= 0 ? parsedRows[0][m.sourceIndex] || '(blank)' : '(blank)'}
                              </td>
                            ))}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: '0.875rem' }}>
                  <input
                    type='checkbox'
                    checked={skipIncomplete}
                    onChange={(e) => setSkipIncomplete(e.target.checked)}
                  />
                  Skip rows missing required identifiers or numeric measurements
                </label>

                <div className={styles.modalFooter}>
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => setAgentStep(1)}
                  >
                    Back
                  </button>
                  <button
                    type='button'
                    className={styles.primaryBtn}
                    onClick={() => setAgentStep(3)}
                  >
                    Run cross-check
                  </button>
                </div>
              </div>
            )}

            {agentStep === 3 && crossCheck && (
              <div>
                <p className={styles.statusNotice}>{crossCheck.summary}</p>
                <div className={styles.tableScroll}>
                  <table className={styles.gridTable}>
                    <thead>
                      <tr>
                        <th>#</th>
                        {table.columns
                          .filter((c) => c.type !== 'formula')
                          .map((col) => (
                            <th key={col.id}>{col.label}</th>
                          ))}
                        <th>Check</th>
                      </tr>
                    </thead>
                    <tbody>
                      {crossCheck.rows.slice(0, 25).map((row, idx) => (
                        <tr key={row.id}>
                          <td className={styles.rowIndexCell}>{idx + 1}</td>
                          {table.columns
                            .filter((c) => c.type !== 'formula')
                            .map((col) => (
                              <td key={col.id} className={styles.cellFormulaReadout}>
                                {row.cells[col.key] || ''}
                              </td>
                            ))}
                          <td className={styles.cellFormulaReadout}>
                            {row.flags.length === 0 ? (
                              <span className={styles.statusCellSubmitted}>Verified</span>
                            ) : (
                              <span className={styles.statusCellWarning}>{row.flags.join('; ')}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className={styles.modalFooter}>
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => setAgentStep(2)}
                  >
                    Discard and edit mapping
                  </button>
                  <button
                    type='button'
                    className={styles.primaryBtn}
                    disabled={crossCheck.rows.length === 0}
                    onClick={handleApproveInsertRows}
                  >
                    Approve and insert {crossCheck.rows.length} rows
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
