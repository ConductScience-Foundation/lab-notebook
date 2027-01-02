'use client';

import React, { useMemo, useRef, useState } from 'react';
import type { NotebookDocument, SectionKey } from './labNotebookData';
import type { NotebookTable } from './tableEngine';
import {
  FIGURE_FONT_LIST,
  FIGURE_PALETTE_LIST,
  PRO_FIGURE_KINDS,
  extractFigureFromText,
  parseSpreadsheetFileToMatrix,
  renderFigureSvg,
  type FigureDataRow,
  type FigureFontId,
  type FigureKind,
  type FigureLabelMode,
  type FigurePaletteId,
  type JournalPresetId,
  type NotebookFigure,
} from './figureEngine';
import {
  compileRawDatasetToFigure,
  extractRealDataFromDocument,
  inspectRawMatrix,
  projectRowsAcrossChartKind,
  type RawDatasetInspection,
} from '@/lib/labNotebook/figureDataCompiler';
import {
  extractDataRowsFromNotebookTable,
  extractDataRowsFromSelectedText,
  rankVisualizationsForData,
} from '@/lib/labNotebook/visualRecommendationEngine';
import { VisualRecommendationRibbon } from './VisualRecommendationRibbon';

export interface InlineFigureComposerSeed {
  section: SectionKey;
  selectedText?: string;
  table?: NotebookTable;
}

interface InlineFigureComposerProps {
  doc: NotebookDocument;
  seed: InlineFigureComposerSeed;
  activePresetId: JournalPresetId;
  isPro: boolean;
  onRequirePro: (featureLabel: string) => void;
  onInsertFigure: (fig: NotebookFigure) => void;
  onOpenFullStudio: (fig: NotebookFigure) => void;
  onClose: () => void;
}

interface InlineRawDatasetState {
  name: string;
  headers: string[];
  rows: string[][];
  inspection: RawDatasetInspection;
  groupCol: number;
  yCol: number;
  xCol: number;
  eventCol: number;
  zCol: number;
}

function buildInitialInlineFigure(
  doc: NotebookDocument,
  seed: InlineFigureComposerSeed,
  presetId: JournalPresetId
): {
  figure: NotebookFigure;
  sourceLabel: string;
  hintText: string;
  rawDataset: InlineRawDatasetState | null;
} {
  const figNum = (doc.figures?.length ?? 0) + 1;

  // 1. Seeded from a specific Table (`Visualize table`)
  if (seed.table) {
    const tblData = extractDataRowsFromNotebookTable(seed.table);
    const base = extractFigureFromText({
      title: seed.table.title || doc.title,
      abstractText: doc.sections.abstract,
      resultsText: doc.sections.results,
      checklistName: doc.checklistName,
      preferredKind: tblData.suggestedKind,
      figureNumber: figNum,
    });
    return {
      figure: {
        ...base,
        presetId,
        kind: tblData.suggestedKind,
        title: seed.table.title.replace(/^Table\s+\d+\.\s*/i, '') || base.title,
        rows: tblData.rows.length > 0 ? tblData.rows : base.rows,
        caption: `Figure ${figNum}. Visual summary autofitted from ${seed.table.title}.`,
      },
      sourceLabel: tblData.summary,
      hintText: seed.table.title,
      rawDataset: null,
    };
  }

  // 2. Seeded from highlighted manuscript text (`Visualize selection`)
  if (seed.selectedText && seed.selectedText.trim().length > 0) {
    const parsed = extractDataRowsFromSelectedText(seed.selectedText);
    const base = extractFigureFromText({
      title: doc.title,
      abstractText: doc.sections.abstract,
      resultsText: seed.selectedText,
      checklistName: doc.checklistName,
      preferredKind: parsed.suggestedKind,
      figureNumber: figNum,
    });
    if (parsed.hasRealNumbers && parsed.rows.length > 0) {
      const rawDs: InlineRawDatasetState | null = parsed.rawMatrix
        ? {
            name: 'Selected table',
            headers: parsed.rawMatrix.headers,
            rows: parsed.rawMatrix.rows,
            inspection: parsed.rawMatrix.inspection,
            groupCol: parsed.rawMatrix.inspection.defaultGroupCol,
            yCol: parsed.rawMatrix.inspection.defaultYCol,
            xCol: parsed.rawMatrix.inspection.defaultXCol,
            eventCol: parsed.rawMatrix.inspection.defaultEventCol,
            zCol: parsed.rawMatrix.inspection.defaultZCol,
          }
        : null;
      return {
        figure: {
          ...base,
          presetId,
          kind: parsed.suggestedKind,
          nullLine: parsed.inferredNullLine,
          rows: parsed.rows,
          caption: `Figure ${figNum}. Quantitative visual autofitted from selected manuscript text.`,
        },
        sourceLabel: parsed.summary,
        hintText: seed.selectedText,
        rawDataset: rawDs,
      };
    }
  }

  // 3. Default: extract from active section + Statistician Fact Ledger + Tables + Manuscript
  const sectionText = doc.sections[seed.section] || '';
  const sectionParsed = sectionText ? extractDataRowsFromSelectedText(sectionText) : null;
  if (sectionParsed && sectionParsed.hasRealNumbers && sectionParsed.rows.length >= 2) {
    const base = extractFigureFromText({
      title: doc.title,
      abstractText: doc.sections.abstract,
      resultsText: sectionText,
      checklistName: doc.checklistName,
      preferredKind: sectionParsed.suggestedKind,
      figureNumber: figNum,
    });
    return {
      figure: {
        ...base,
        presetId,
        kind: sectionParsed.suggestedKind,
        nullLine: sectionParsed.inferredNullLine,
        rows: sectionParsed.rows,
      },
      sourceLabel: sectionParsed.summary,
      hintText: sectionText,
      rawDataset: null,
    };
  }

  const docExtracted = extractRealDataFromDocument({
    doc,
    presetId,
    figureNumber: figNum,
  });
  return {
    figure: docExtracted.figure,
    sourceLabel: docExtracted.originDetail,
    hintText: `${doc.title} ${doc.sections.results}`,
    rawDataset: null,
  };
}

export function InlineFigureComposer({
  doc,
  seed,
  activePresetId,
  isPro,
  onRequirePro,
  onInsertFigure,
  onOpenFullStudio,
  onClose,
}: InlineFigureComposerProps) {
  const initial = useMemo(
    () => buildInitialInlineFigure(doc, seed, activePresetId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed.section, seed.selectedText, seed.table?.id]
  );

  const [draft, setDraft] = useState<NotebookFigure>(initial.figure);
  const [sourceLabel, setSourceLabel] = useState<string>(initial.sourceLabel);
  const [hintText, setHintText] = useState<string>(initial.hintText);
  const [rawDataset, setRawDataset] = useState<InlineRawDatasetState | null>(initial.rawDataset);
  const [promptOrData, setPromptOrData] = useState<string>(seed.selectedText ? '' : '');
  const [building, setBuilding] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const recommendations = useMemo(
    () =>
      rankVisualizationsForData({
        rows: draft.rows,
        currentKind: draft.kind,
        presetId: draft.presetId,
        paletteId: draft.paletteId,
        customAccent: draft.customAccent,
        customSecondary: draft.customSecondary,
        prisma: draft.prisma,
        rawDataset,
        sourceHintText: hintText,
        checklistName: doc.checklistName,
      }),
    [
      draft.rows,
      draft.kind,
      draft.presetId,
      draft.paletteId,
      draft.customAccent,
      draft.customSecondary,
      draft.prisma,
      rawDataset,
      hintText,
      doc.checklistName,
    ]
  );

  const svgMarkup = useMemo(() => renderFigureSvg(draft), [draft]);

  const handleSelectKind = (nextKind: FigureKind) => {
    if (rawDataset && nextKind !== 'prisma') {
      const compiled = compileRawDatasetToFigure({
        datasetName: rawDataset.name,
        headers: rawDataset.headers,
        rows: rawDataset.rows,
        kind: nextKind,
        presetId: draft.presetId,
        figureNumber: draft.number,
        groupCol: rawDataset.groupCol,
        yCol: rawDataset.yCol,
        xCol: rawDataset.xCol,
        eventCol: rawDataset.eventCol,
        zCol: rawDataset.zCol,
      });
      setDraft((prev) => ({
        ...compiled.figure,
        id: prev.id,
        widthMode: prev.widthMode,
      }));
      setSourceLabel(compiled.summary);
      return;
    }

    const chosen = recommendations.find((r) => r.kind === nextKind);
    setDraft((prev) => ({
      ...prev,
      kind: nextKind,
      rows:
        nextKind === 'prisma'
          ? prev.rows
          : chosen?.autofittedRows || projectRowsAcrossChartKind(prev.rows, prev.kind, nextKind),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleUseTable = (tbl: NotebookTable) => {
    const tblData = extractDataRowsFromNotebookTable(tbl);
    if (tblData.rows.length > 0) {
      setRawDataset(null);
      setHintText(tbl.title);
      setDraft((prev) => ({
        ...prev,
        kind: tblData.suggestedKind,
        title: tbl.title.replace(/^Table\s+\d+\.\s*/i, '') || prev.title,
        rows: tblData.rows,
        caption: `Figure ${prev.number}. Visual summary autofitted from ${tbl.title}.`,
        updatedAt: new Date().toISOString(),
      }));
      setSourceLabel(tblData.summary);
    }
  };

  const handleFileUpload = async (file: File) => {
    try {
      const { headers, rows } = await parseSpreadsheetFileToMatrix(file);
      if (rows.length === 0) return;
      const inspection = inspectRawMatrix(headers, rows);
      const ds: InlineRawDatasetState = {
        name: file.name.replace(/\.[^.]+$/, ''),
        headers: inspection.headers,
        rows,
        inspection,
        groupCol: inspection.defaultGroupCol,
        yCol: inspection.defaultYCol,
        xCol: inspection.defaultXCol,
        eventCol: inspection.defaultEventCol,
        zCol: inspection.defaultZCol,
      };
      const compiled = compileRawDatasetToFigure({
        datasetName: ds.name,
        headers: ds.headers,
        rows: ds.rows,
        kind: inspection.suggestedKind,
        presetId: draft.presetId,
        figureNumber: draft.number,
        groupCol: ds.groupCol,
        yCol: ds.yCol,
        xCol: ds.xCol,
        eventCol: ds.eventCol,
        zCol: ds.zCol,
      });
      setRawDataset(ds);
      setHintText(headers.join(' '));
      setDraft((prev) => ({
        ...compiled.figure,
        id: prev.id,
      }));
      setSourceLabel(compiled.summary);
    } catch {
      setSourceLabel(`Could not parse ${file.name}. Upload a .csv, .tsv, or .xlsx file.`);
    }
  };

  const handleAutofitOrPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = promptOrData.trim();
    if (!input || building) return;

    // 1. Instant client-side autofit if the author pasted raw CSV, table rows, or explicit numbers
    const localParsed = extractDataRowsFromSelectedText(input);
    const looksLikeData =
      input.includes('\n') ||
      (localParsed.hasRealNumbers && localParsed.rows.length >= 2 && !/^(?:plot|show|build|create|make|graph|compare|draw)\b/i.test(input));

    if (looksLikeData && localParsed.hasRealNumbers && localParsed.rows.length > 0) {
      if (localParsed.rawMatrix) {
        const insp = localParsed.rawMatrix.inspection;
        setRawDataset({
          name: 'Pasted data',
          headers: localParsed.rawMatrix.headers,
          rows: localParsed.rawMatrix.rows,
          inspection: insp,
          groupCol: insp.defaultGroupCol,
          yCol: insp.defaultYCol,
          xCol: insp.defaultXCol,
          eventCol: insp.defaultEventCol,
          zCol: insp.defaultZCol,
        });
      } else {
        setRawDataset(null);
      }
      setHintText(input);
      setDraft((prev) => ({
        ...prev,
        kind: localParsed.suggestedKind,
        nullLine: localParsed.inferredNullLine,
        rows: localParsed.rows,
        updatedAt: new Date().toISOString(),
      }));
      setSourceLabel(localParsed.summary);
      return;
    }

    // 2. Grounded AI Prompt-to-Figure (`mode: "build-figure"`)
    setBuilding(true);
    try {
      const tablesSummary = (doc.tables || [])
        .map(
          (t) =>
            `${t.title}\n${t.columns.join(' | ')}\n${t.rows
              .slice(0, 16)
              .map((r) => r.join(' | '))
              .join('\n')}`
        )
        .join('\n\n');

      const res = await fetch('/api/lab-notebook/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'build-figure',
          preferredEngine: doc.preferredWriterEngine || 'auto',
          title: doc.title,
          sectionsMap: doc.sections,
          tablesSummary,
          factLedger: doc.factLedger ?? undefined,
          prompt: seed.selectedText
            ? `${input}\n\nSelected manuscript data:\n${seed.selectedText}`
            : input,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          text?: string;
          figureSpec?: {
            kind: FigureKind;
            title: string;
            xAxisLabel: string;
            yAxisLabel: string;
            nullLine: number;
            caption: string;
            rows: Array<{
              label: string;
              value: number;
              x?: number;
              value2?: number;
              low?: number;
              high?: number;
              highlight?: boolean;
            }>;
            rationale: string;
          };
        };
        if (data.figureSpec && (data.figureSpec.rows.length > 0 || data.figureSpec.kind === 'prisma')) {
          const spec = data.figureSpec;
          const mapped: FigureDataRow[] = spec.rows.map((r, idx) => ({
            id: `inl-ai-${idx + 1}`,
            label: r.label,
            value: r.value,
            ...(r.x !== undefined ? { x: r.x } : {}),
            ...(r.value2 !== undefined ? { value2: r.value2 } : {}),
            ...(r.low !== undefined ? { low: r.low } : {}),
            ...(r.high !== undefined ? { high: r.high } : {}),
            highlight: r.highlight ?? idx === 0,
          }));
          setRawDataset(null);
          setHintText(`${input} ${spec.title}`);
          setDraft((prev) => ({
            ...prev,
            kind: spec.kind,
            title: spec.title || prev.title,
            xAxisLabel: spec.xAxisLabel || prev.xAxisLabel,
            yAxisLabel: spec.yAxisLabel ?? prev.yAxisLabel,
            nullLine: spec.nullLine ?? prev.nullLine,
            caption: spec.caption || prev.caption,
            rows: mapped.length > 0 ? projectRowsAcrossChartKind(mapped, spec.kind, spec.kind) : prev.rows,
            updatedAt: new Date().toISOString(),
          }));
          setSourceLabel(spec.rationale);
        } else if (localParsed.hasRealNumbers && localParsed.rows.length > 0) {
          setDraft((prev) => ({
            ...prev,
            kind: localParsed.suggestedKind,
            rows: localParsed.rows,
          }));
          setSourceLabel(localParsed.summary);
        } else {
          setSourceLabel(data.text || 'Add quantitative values to your manuscript or paste CSV rows above.');
        }
      } else if (localParsed.hasRealNumbers && localParsed.rows.length > 0) {
        // The numbers the person typed need no AI.
        setDraft((prev) => ({ ...prev, kind: localParsed.suggestedKind, rows: localParsed.rows }));
        setSourceLabel(localParsed.summary);
      } else {
        const said = (await res.json().catch(() => null)) as { error?: string } | null;
        setSourceLabel(said?.error || 'The AI is not available right now. Your figure was not changed. Try again in a few minutes.');
      }
    } catch {
      if (localParsed.hasRealNumbers && localParsed.rows.length > 0) {
        setDraft((prev) => ({
          ...prev,
          kind: localParsed.suggestedKind,
          rows: localParsed.rows,
        }));
        setSourceLabel(localParsed.summary);
      }
    } finally {
      setBuilding(false);
    }
  };

  const handleInsert = () => {
    if (PRO_FIGURE_KINDS.includes(draft.kind) && !isPro) {
      onRequirePro(`${draft.kind.toUpperCase()} clinical charts`);
      return;
    }
    onInsertFigure({ ...draft, updatedAt: new Date().toISOString() });
  };

  return (
    <div
      role='region'
      aria-label='Inline figure box'
      className='my-3 space-y-3.5 rounded-xl border border-[#C7D2FE] bg-[#f6f5fb] p-4 shadow-sm'
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <h3 className='text-base font-semibold text-[#191247]'>
            Insert figure into manuscript
          </h3>
          <p className='text-[13px] text-[#15803D]'>{sourceLabel}</p>
        </div>

        <div className='flex flex-wrap items-center gap-2 text-[13px]'>
          <input
            ref={fileRef}
            type='file'
            accept='.csv,.tsv,.xlsx,.xls'
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type='button'
            onClick={() => fileRef.current?.click()}
            className='min-h-[44px] rounded-lg border border-[#c9c7dc] bg-white px-3 py-1 font-medium text-[#484563] transition-colors duration-150 hover:bg-[#F0F2F5] sm:min-h-[34px]'
          >
            Upload CSV / Excel
          </button>
          {(doc.tables || []).map((tbl) => (
            <button
              key={tbl.id}
              type='button'
              onClick={() => handleUseTable(tbl)}
              className='min-h-[44px] rounded-lg border border-[#c9c7dc] bg-white px-3 py-1 font-medium text-[#484563] transition-colors duration-150 hover:bg-[#F0F2F5] sm:min-h-[34px]'
            >
              Use Table {tbl.number}
            </button>
          ))}
          <button
            type='button'
            onClick={() => onOpenFullStudio(draft)}
            className='min-h-[44px] rounded-lg border border-[#c9c7dc] bg-white px-3 py-1 font-medium text-[#484563] transition-colors duration-150 hover:bg-[#F0F2F5] sm:min-h-[34px]'
          >
            Fine-tune in Studio
          </button>
          <button
            type='button'
            onClick={onClose}
            aria-label='Close inline figure box'
            className='min-h-[44px] rounded-lg px-2.5 py-1 font-medium text-[#56546f] transition-colors duration-150 hover:bg-[#eeedf5] hover:text-[#191247] sm:min-h-[34px]'
          >
            Close
          </button>
        </div>
      </div>

      {seed.selectedText && (
        <div className='rounded-lg border border-[#eeedf5] bg-white px-3 py-2 text-[13px] text-[#484563]'>
          <span className='font-semibold text-[#191247]'>Selected data: </span>
          {seed.selectedText.length > 220 ? `${seed.selectedText.slice(0, 220)}...` : seed.selectedText}
        </div>
      )}

      <form onSubmit={handleAutofitOrPrompt} className='flex flex-col gap-2 sm:flex-row'>
        <input
          type='text'
          value={promptOrData}
          onChange={(e) => setPromptOrData(e.target.value)}
          placeholder='Describe what you want to visualize, or paste numbers / CSV rows to autofit...'
          aria-label='Describe figure or paste data for inline figure box'
          className='min-h-[44px] flex-1 rounded-lg border border-[#c9c7dc] bg-white px-3.5 py-2 text-sm text-[#191247] placeholder:text-[#56546f] focus:border-[#5b34e0] focus:outline-none'
        />
        <button
          type='submit'
          disabled={building || !promptOrData.trim()}
          className='inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-[#5b34e0] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825bd] disabled:opacity-50'
        >
          {building ? 'Autofitting...' : 'Autofit visual'}
        </button>
      </form>

      <VisualRecommendationRibbon
        recommendations={recommendations}
        activeKind={draft.kind}
        isPro={isPro}
        onSelectKind={handleSelectKind}
        heading='Recommended visuals for this data'
        compact
      />

      <div className='flex flex-wrap items-center gap-3 rounded-lg border border-[#eeedf5] bg-white px-3 py-2 text-[13px] text-[#191247]'>
        <label className='inline-flex items-center gap-1.5'>
          <span className='font-medium text-[#484563]'>Palette</span>
          <select
            value={draft.paletteId || 'journal-default'}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                paletteId: e.target.value as FigurePaletteId,
                updatedAt: new Date().toISOString(),
              }))
            }
            aria-label='Inline figure color palette'
            className='min-h-[44px] rounded border border-[#c9c7dc] bg-white px-2 py-1 text-[13px] sm:min-h-[32px]'
          >
            {FIGURE_PALETTE_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className='inline-flex items-center gap-1.5'>
          <span className='font-medium text-[#484563]'>Font</span>
          <select
            value={draft.fontFamilyId || 'journal-default'}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                fontFamilyId: e.target.value as FigureFontId,
                updatedAt: new Date().toISOString(),
              }))
            }
            aria-label='Inline figure font family'
            className='min-h-[44px] rounded border border-[#c9c7dc] bg-white px-2 py-1 text-[13px] sm:min-h-[32px]'
          >
            {FIGURE_FONT_LIST.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>

        <label className='inline-flex items-center gap-1.5'>
          <span className='font-medium text-[#484563]'>Labels</span>
          <select
            value={draft.labelMode || 'repel'}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                labelMode: e.target.value as FigureLabelMode,
                updatedAt: new Date().toISOString(),
              }))
            }
            aria-label='Inline figure point label mode'
            className='min-h-[44px] rounded border border-[#c9c7dc] bg-white px-2 py-1 text-[13px] sm:min-h-[32px]'
          >
            <option value='repel'>Smart repel (no overlap)</option>
            <option value='legend'>Side legend</option>
            <option value='highlight'>Highlighted only</option>
            <option value='none'>Hide point labels</option>
          </select>
        </label>
      </div>

      <div className='overflow-x-auto rounded-xl border border-[#eeedf5] bg-white p-3'>
        <div
          aria-label='Inline publication figure preview'
          className='flex justify-center'
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      </div>

      <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-2'>
        <label className='flex flex-col gap-1 text-[13px]'>
          <span className='font-medium text-[#484563]'>Figure title</span>
          <input
            type='text'
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            className='min-h-[40px] rounded-lg border border-[#c9c7dc] bg-white px-3 py-1.5 text-sm text-[#191247]'
          />
        </label>
        <label className='flex flex-col gap-1 text-[13px]'>
          <span className='font-medium text-[#484563]'>Figure caption</span>
          <input
            type='text'
            value={draft.caption}
            onChange={(e) => setDraft((prev) => ({ ...prev, caption: e.target.value }))}
            className='min-h-[40px] rounded-lg border border-[#c9c7dc] bg-white px-3 py-1.5 text-sm text-[#191247]'
          />
        </label>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
        <span className='text-[13px] text-[#56546f]'>
          Click any visual above to autofit your numbers immediately.
        </span>
        <button
          type='button'
          onClick={handleInsert}
          className='inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#5b34e0] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825bd]'
        >
          Insert Figure {draft.number} into manuscript
        </button>
      </div>
    </div>
  );
}
