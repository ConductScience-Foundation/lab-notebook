'use client';

import React, { useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, Code2, Download, Lock, Play, Upload } from 'lucide-react';
import type { FigureDataRow } from './figureEngine';
import { triggerDownload, type SectionKey, type StatisticalFactLedgerState } from './labNotebookData';

export interface StatisticianWorkbenchProps {
  sections: Record<SectionKey, string>;
  checklistName: string;
  ledger: StatisticalFactLedgerState | null;
  onUpdateLedger: (ledger: StatisticalFactLedgerState) => void;
  onCompileFigureFromTuples: (rows: FigureDataRow[], title: string) => void;
}

function parseSimpleCsvToObjects(csvText: string): Array<Record<string, unknown>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(/[,\t]/).map((h) => h.replace(/^"|"$/g, '').trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(/[,\t]/).map((c) => c.replace(/^"|"$/g, '').trim());
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      const raw = cells[i] ?? '';
      const num = Number(raw);
      obj[h || `col_${i + 1}`] = raw !== '' && Number.isFinite(num) ? num : raw;
    });
    return obj;
  });
}

export default function StatisticianWorkbench({
  sections,
  checklistName,
  ledger,
  onUpdateLedger,
  onCompileFigureFromTuples,
}: StatisticianWorkbenchProps) {
  const [running, setRunning] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [error, setError] = useState('');

  const runDraftAudit = async () => {
    setRunning(true);
    setError('');
    try {
      const res = await fetch('/api/lab-notebook/statistician', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sections, checklistName }),
      });
      const json = (await res.json()) as { ledger?: StatisticalFactLedgerState; error?: string };
      if (!res.ok || !json.ledger) {
        setError(json.error || 'Could not complete statistical audit.');
      } else {
        onUpdateLedger(json.ledger);
      }
    } catch {
      setError('Network error while running statistical audit.');
    } finally {
      setRunning(false);
    }
  };

  const runCohortCsv = async () => {
    const rows = parseSimpleCsvToObjects(csvText);
    if (rows.length < 2) {
      setError('Include a header row and at least 2 participant/observation rows.');
      return;
    }
    setRunning(true);
    setError('');
    try {
      const res = await fetch('/api/lab-notebook/statistician', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows, checklistName }),
      });
      const json = (await res.json()) as { ledger?: StatisticalFactLedgerState; error?: string };
      if (!res.ok || !json.ledger) {
        setError(json.error || 'Could not compute cohort statistics.');
      } else {
        onUpdateLedger(json.ledger);
        setCsvOpen(false);
      }
    } catch {
      setError('Network error while analyzing cohort CSV.');
    } finally {
      setRunning(false);
    }
  };

  const handleSendToConductViz = () => {
    if (!ledger || ledger.tuples.length === 0) return;
    const numericRows: FigureDataRow[] = [];
    for (const t of ledger.tuples) {
      const m = t.estimate.match(/[-+]?\d+(?:\.\d+)?/);
      if (!m) continue;
      const val = Number(m[0]);
      if (!Number.isFinite(val)) continue;
      const low = t.lower !== undefined && Number.isFinite(Number(t.lower)) ? Number(t.lower) : undefined;
      const high = t.upper !== undefined && Number.isFinite(Number(t.upper)) ? Number(t.upper) : undefined;
      numericRows.push({
        id: t.id,
        label: `${t.endpoint} (${t.comparisonOrArm})`.slice(0, 34),
        value: val,
        low,
        high,
        highlight: numericRows.length === 0,
      });
    }
    if (numericRows.length > 0) {
      onCompileFigureFromTuples(numericRows, `${ledger.studyDesign} Locked Effect Estimates`);
    }
  };

  const ceilingLabel =
    ledger?.claimCeiling === 'causal_rct'
      ? 'Causal RCT permitted'
      : ledger?.claimCeiling === 'descriptive_exploratory'
        ? 'Descriptive only'
        : 'Observational association only';

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Statistician Fact Ledger</h3>
        <p className="mt-0.5 text-xs text-slate-600">
          Locks bound estimates, 95% CIs, denominators, and study claim ceiling. Data Viz and Writer consume this ledger read-only.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <button
          type="button"
          disabled={running}
          onClick={() => void runDraftAudit()}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#1E42A8] px-3 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#163282] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          <span>{running ? 'Auditing...' : 'Audit Draft Stats'}</span>
        </button>
        <button
          type="button"
          disabled={running}
          onClick={() => setCsvOpen((v) => !v)}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-50"
        >
          <Upload className="h-3.5 w-3.5 text-slate-600" />
          <span>{csvOpen ? 'Close CSV' : 'Analyze Cohort CSV'}</span>
        </button>
      </div>

      {csvOpen && (
        <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={4}
            placeholder={'arm,weight_change,responder\nTreatment,-15.2,1\nTreatment,-14.8,1\nPlacebo,-2.4,0\nPlacebo,-3.1,0'}
            className="w-full rounded border border-slate-300 bg-white p-2 font-mono text-xs text-slate-900 focus:border-[#1E42A8] focus:outline-none"
          />
          <button
            type="button"
            disabled={running}
            onClick={() => void runCohortCsv()}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Compute Welch t, IQR &amp; Odds Ratios
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800">
          {error}
        </div>
      )}

      {ledger && (
        <div className="space-y-2.5">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
            <div className="flex items-center justify-between gap-2 font-medium text-slate-900">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5 text-[#1E42A8]" />
                <span>{ledger.studyDesign}</span>
              </span>
              <span className="tabular-nums text-slate-600">
                {ledger.totalN !== null ? `N = ${ledger.totalN.toLocaleString()}` : `${ledger.tuples.length} tuples`}
              </span>
            </div>
            <div className="mt-1 text-slate-600">
              <strong className="font-medium text-slate-800">Writer Claim Ceiling:</strong> {ceilingLabel}
            </div>
          </div>

          {ledger.auditFlags.length > 0 ? (
            <div className="space-y-1.5">
              <div className="font-semibold text-amber-900">
                Statistical inconsistencies detected ({ledger.auditFlags.length})
              </div>
              {ledger.auditFlags.map((flag) => (
                <div
                  key={flag.id}
                  className={`rounded-md border p-2 ${
                    flag.severity === 'error'
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-amber-200 bg-amber-50 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{flag.code}</span>
                  </div>
                  <p className="mt-0.5">{flag.message}</p>
                  {flag.suggestedFix && (
                    <p className="mt-0.5 font-mono text-[11px]">Suggested: {flag.suggestedFix}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 p-2 text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>Zero denominator, 95% CI, or statcheck P-value contradictions found.</span>
            </div>
          )}

          {ledger.tuples.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">
                  Locked statistical tuples ({ledger.tuples.length})
                </span>
                <button
                  type="button"
                  onClick={handleSendToConductViz}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E42A8] hover:underline"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Plot in ConductViz</span>
                </button>
              </div>
              <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                {ledger.tuples.map((tup) => (
                  <div key={tup.id} className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                    <div className="flex items-center justify-between gap-2 font-medium text-slate-900">
                      <span className="truncate">{tup.endpoint}</span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-700">{tup.estimate}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600">
                      {tup.comparisonOrArm}
                      {tup.lower && tup.upper ? ` · 95% CI [${tup.lower}, ${tup.upper}]` : ''}
                      {tup.pValue ? ` · ${tup.pValue}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {ledger.reproducibleScriptPy && (
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  'conductscience_statistician_repro.py',
                  ledger.reproducibleScriptPy || '',
                  'text/x-python;charset=utf-8'
                )
              }
              className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Code2 className="h-3.5 w-3.5 text-slate-600" />
              <span>Download Reproducible Python Script (.py)</span>
              <Download className="h-3.5 w-3.5 text-slate-500" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
