'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Download, Upload, FileSpreadsheet, AlertCircle } from 'lucide-react';
import {
  SAMPLE_BEHAVIORAL_FIXTURES,
  buildNotebookDocumentFromBehavioralImport,
  parseBehavioralCsv,
  type BehavioralImportResult,
  type DetectedBehavioralFormat,
} from '@/lib/labNotebook/behavioralCsvImporter';
import { OPEN_ENTRY, persistPendingNotebookHandoff } from '@/lib/labNotebook/addProtocol';

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function MigrateBehavioralClient() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BehavioralImportResult | null>(null);

  const handleRawText = (raw: string, fileName: string) => {
    setError(null);
    try {
      const parsed = parseBehavioralCsv(raw, fileName);
      setResult(parsed);
    } catch (err) {
      setResult(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not recognize this file as an EthoVision XT, ANY-maze, or DeepLabCut export.'
      );
    }
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    handleRawText(text, file.name);
  };

  const handleLoadSample = (format: DetectedBehavioralFormat) => {
    const sample = SAMPLE_BEHAVIORAL_FIXTURES[format];
    handleRawText(sample.csv, sample.fileName);
  };

  const handleOpenInLabNotebook = () => {
    if (!result) return;
    const doc = buildNotebookDocumentFromBehavioralImport(result);
    persistPendingNotebookHandoff({
      document: doc,
      sender: result.formatLabel,
      banner: `Imported ${result.formatLabel} export (${result.fileName}) into Table 1, Figure Studio, and draft sections.`,
      createdAt: new Date().toISOString(),
    });
    router.push(`/lab-notebook?${OPEN_ENTRY}=${encodeURIComponent(doc.id)}&doc=${encodeURIComponent(doc.id)}`);
  };

  return (
    <main className="min-h-screen bg-[#FAFBFC] text-slate-900">
      <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <header className="border-b border-slate-200 pb-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Legacy Behavioral CSV Importer
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                Drop an EthoVision XT, ANY-maze, or DeepLabCut CSV export to normalize trial metrics, inspect Table 1 and Figure Studio values, and open an ARRIVE 2.0 draft in Lab Notebook.
              </p>
            </div>
            <Link
              href="/lab-notebook"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#1E42A8] hover:underline"
            >
              <span>Return to Lab Notebook</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* Upload Zone */}
        <section className="border-b border-slate-200 py-8" aria-labelledby="upload-heading">
          <h2 id="upload-heading" className="text-base font-semibold text-slate-950">
            Select or drop a tracking export
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Parsing runs locally in your browser. Nothing is uploaded until you save into a signed-in workspace.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0] ?? null;
              void handleFile(file);
            }}
            className={`mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors duration-150 ${
              dragging
                ? 'border-[#1E42A8] bg-blue-50/70'
                : 'border-slate-300 bg-white hover:border-slate-400'
            }`}
          >
            <Upload className="h-7 w-7 text-[#1E42A8]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-900">
              Drag a CSV or TSV export here, or browse your computer
            </p>
            <p className="mt-1 text-[13px] text-slate-500">
              Supports EthoVision XT metadata headers, ANY-maze wide trial sheets, and DeepLabCut 3-row multi-index CSVs.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              className="hidden"
              aria-label="Choose behavioral tracking CSV file"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                void handleFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1E42A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Choose CSV file</span>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <span className="text-[13px] font-medium text-slate-600">Try a sample file:</span>
            {(['ethovision', 'anymaze', 'deeplabcut'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleLoadSample(fmt)}
                className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
              >
                {SAMPLE_BEHAVIORAL_FIXTURES[fmt].label}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 border-t border-b border-red-200 bg-red-50/60 px-4 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Auto-detected preview and handoff */}
        {result && (
          <section className="divide-y divide-slate-200 py-8" aria-labelledby="preview-heading">
            <div className="pb-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id="preview-heading" className="text-lg font-semibold text-slate-950">
                    Detected format: {result.formatLabel}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Source file: {result.fileName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        result.summaryCsv,
                        `${result.fileName.replace(/\.[^.]+$/, '')}-normalized.csv`,
                        'text/csv;charset=utf-8'
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
                  >
                    <Download className="h-4 w-4 text-[#1E42A8]" aria-hidden="true" />
                    <span>Download .csv</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        result.summaryJson,
                        `${result.fileName.replace(/\.[^.]+$/, '')}-summary.json`,
                        'application/json;charset=utf-8'
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
                  >
                    <Download className="h-4 w-4 text-[#1E42A8]" aria-hidden="true" />
                    <span>Download .json</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenInLabNotebook}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1E42A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
                  >
                    <span>Open in Lab Notebook</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-200 pt-5 sm:grid-cols-5">
                {result.summaryMetrics.map((metric) => (
                  <div key={metric.label}>
                    <dt className="text-xs font-medium text-slate-500">{metric.label}</dt>
                    <dd className="mt-1 tabular-nums text-base font-semibold text-slate-950">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Normalized trial / keypoint matrix */}
            <div className="py-6">
              <h3 className="text-base font-semibold text-slate-950">
                Normalized summary matrix
              </h3>
              <div className="mt-3 overflow-x-auto border-t border-b border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-700">
                    <tr>
                      {result.headers.map((header) => (
                        <th key={header} scope="col" className="whitespace-nowrap px-3.5 py-2.5">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white tabular-nums text-slate-800">
                    {result.rows.slice(0, 25).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {result.headers.map((header, cIdx) => (
                          <td key={`${rIdx}-${header}`} className="whitespace-nowrap px-3.5 py-2.5">
                            {row[cIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.rows.length > 25 && (
                <p className="mt-2 text-xs text-slate-500">
                  Showing first 25 of {result.rows.length} rows. Export CSV or open in Lab Notebook to inspect all rows.
                </p>
              )}
            </div>

            {/* Table 1 preview */}
            <div className="py-6">
              <h3 className="text-base font-semibold text-slate-950">{result.table.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{result.table.caption}</p>
              <div className="mt-3 overflow-x-auto border-t border-b border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-700">
                    <tr>
                      {result.table.columns.map((col) => (
                        <th key={col} scope="col" className="px-3.5 py-2.5">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white tabular-nums text-slate-800">
                    {result.table.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, cIdx) => (
                          <td key={`${idx}-${cIdx}`} className="px-3.5 py-2.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                {result.resultsParagraph}
              </p>
            </div>
          </section>
        )}

        {/* Format guide */}
        <section className="border-t border-slate-200 py-8" aria-labelledby="formats-heading">
          <h2 id="formats-heading" className="text-base font-semibold text-slate-950">
            Supported tracking formats
          </h2>
          <dl className="mt-4 divide-y divide-slate-200 border-t border-b border-slate-200 text-sm">
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-[180px_1fr]">
              <dt className="font-semibold text-slate-950">EthoVision XT</dt>
              <dd className="text-slate-700">
                Reads multi-line metadata headers (including Number of header lines), semicolon or comma delimiters, decimal commas, Trial time, Distance moved, Velocity, and In zone occupancy columns.
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-[180px_1fr]">
              <dt className="font-semibold text-slate-950">ANY-maze</dt>
              <dd className="text-slate-700">
                Imports wide-format trial tables with Test, Animal, Treatment, Total distance, zone duration, and zone entry columns, grouping endpoints by treatment automatically.
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-[180px_1fr]">
              <dt className="font-semibold text-slate-950">DeepLabCut</dt>
              <dd className="text-slate-700">
                Parses 3-row multi-index headers (scorer, bodyparts, coords with x, y, likelihood), reporting frame counts, tracked fraction at likelihood &gt;= 0.6, and per-bodypart displacement and speed.
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </main>
  );
}
