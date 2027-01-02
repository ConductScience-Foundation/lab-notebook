'use client';

import React, { useMemo, useRef, useState } from 'react';
import styles from './labNotebook.module.css';
import type { NotebookDocument } from './labNotebookData';
import {
  FIGURE_FONT_LIST,
  FIGURE_PALETTE_LIST,
  JOURNAL_PRESET_LIST,
  PRO_FIGURE_KINDS,
  downloadFigurePng,
  downloadFigureSvg,
  downloadMultiPanelSvg,
  extractAllFiguresFromText,
  extractFigureFromText,
  getJournalFigurePreset,
  parseCsvToFigureRows,
  parseSpreadsheetFileToMatrix,
  profileFigureData,
  renderFigureSvg,
  renderMultiPanelSvg,
  resolveFigureVisualTheme,
  runFigureQualityGate,
  type FigureDataRow,
  type FigureFontId,
  type FigureKind,
  type FigureLabelMode,
  type FigureLabelSpacing,
  type FigurePaletteId,
  type FigureWidthMode,
  type JournalPresetId,
  type NotebookFigure,
  type PrismaFlowData,
} from './figureEngine';
import {
  compileRawDatasetToFigure,
  extractRealDataFromDocument,
  inspectRawMatrix,
  projectRowsAcrossChartKind,
  type FigureDataOrigin,
  type RawDatasetInspection,
} from '@/lib/labNotebook/figureDataCompiler';
import {
  VISUAL_CATALOG,
  rankVisualizationsForData,
  renderAutofitMicroVisualSvg,
} from '@/lib/labNotebook/visualRecommendationEngine';
import { VisualRecommendationRibbon } from './VisualRecommendationRibbon';
import { SchematicStudio } from './SchematicStudio';
import { PublicationComposer } from './PublicationComposer';
import {
  DEFAULT_GRAMMAR_SPEC,
  GRAMMAR_RECIPE_PRESETS,
  type ConductVizGrammarSpec,
  type GrammarMarkType,
} from '@/lib/labNotebook/grammarEngine';
import { createDefaultSchematicScene } from '@/lib/labNotebook/schematicEngine';
import suiteStyles from './conductVizSuite.module.css';

interface FigureStudioProps {
  doc: NotebookDocument;
  editingFigure: NotebookFigure | null;
  seedDraft?: NotebookFigure | null;
  activePresetId?: JournalPresetId;
  isPro: boolean;
  onRequirePro: (featureLabel: string) => void;
  onSaveToManuscript: (fig: NotebookFigure) => void;
  onSaveManyToManuscript: (figs: NotebookFigure[]) => void;
  onSelectExisting: (fig: NotebookFigure | null) => void;
  onBackToEditor: () => void;
}

interface LoadedRawDatasetState {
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

function buildInitialState(
  doc: NotebookDocument,
  editingFigure: NotebookFigure | null,
  activePresetId?: JournalPresetId,
  seedDraft?: NotebookFigure | null
): {
  figure: NotebookFigure;
  origin: FigureDataOrigin;
  detail: string;
} {
  const sourceFig = editingFigure || seedDraft || null;
  if (sourceFig) {
    return {
      figure: {
        ...sourceFig,
        rows: sourceFig.rows.map((r) => ({ ...r })),
        prisma: { ...sourceFig.prisma },
      },
      origin: 'user',
      detail: editingFigure
        ? `Editing saved Figure ${editingFigure.number}.`
        : 'Fine-tuning inline figure draft.',
    };
  }
  const extracted = extractRealDataFromDocument({
    doc,
    presetId: activePresetId,
    figureNumber: (doc.figures?.length ?? 0) + 1,
  });
  return {
    figure: extracted.figure,
    origin: extracted.dataOrigin,
    detail: extracted.originDetail,
  };
}

function splitSankeyLabel(label: string): { source: string; target: string } {
  const idx = label.indexOf('->');
  if (idx === -1) {
    return { source: 'Cohort', target: label.trim() || 'Outcome' };
  }
  return {
    source: label.slice(0, idx).trim(),
    target: label.slice(idx + 2).trim(),
  };
}

export function FigureStudio({
  doc,
  editingFigure,
  seedDraft,
  activePresetId,
  isPro,
  onRequirePro,
  onSaveToManuscript,
  onSaveManyToManuscript,
  onSelectExisting,
  onBackToEditor,
}: FigureStudioProps) {
  const initial = useMemo(
    () => buildInitialState(doc, editingFigure, activePresetId, seedDraft),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [draft, setDraft] = useState<NotebookFigure>(initial.figure);
  const [studioWorkspace, setStudioWorkspace] = useState<'charts' | 'schematic' | 'composer'>(() =>
    initial.figure.kind === 'schematic' ? 'schematic' : 'charts'
  );
  const [dataOrigin, setDataOrigin] = useState<FigureDataOrigin>(initial.origin);
  const [originDetail, setOriginDetail] = useState<string>(initial.detail);
  const [rawDataset, setRawDataset] = useState<LoadedRawDatasetState | null>(null);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBuilding, setAiBuilding] = useState(false);

  const [grayscaleProof, setGrayscaleProof] = useState(false);
  const [zoomPct, setZoomPct] = useState<75 | 100 | 125>(100);
  const [inspectedRowId, setInspectedRowId] = useState<string | null>(null);
  const [isOrbitDragging, setIsOrbitDragging] = useState(false);

  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [notice, setNotice] = useState('');
  const [showMultiPanel, setShowMultiPanel] = useState(false);
  const [panelAId, setPanelAId] = useState<string>(doc.figures[0]?.id || '');
  const [panelBId, setPanelBId] = useState<string>(doc.figures[1]?.id || '');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const preset = getJournalFigurePreset(draft.presetId);
  const visualTheme = useMemo(() => resolveFigureVisualTheme(draft), [draft]);
  const dataProfile = useMemo(() => profileFigureData(draft), [draft]);
  const svgMarkup = useMemo(() => renderFigureSvg(draft), [draft]);
  const gateChecks = useMemo(() => runFigureQualityGate(draft), [draft]);
  const passedCount = gateChecks.filter((c) => c.passed).length;

  const rankedVisuals = useMemo(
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
        sourceHintText: `${doc.title} ${doc.sections.results}`,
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
      doc.title,
      doc.sections.results,
      doc.checklistName,
    ]
  );

  const isEditingSaved = Boolean(editingFigure && doc.figures.some((f) => f.id === draft.id));
  const isProChart = PRO_FIGURE_KINDS.includes(draft.kind);

  const panelA = doc.figures.find((f) => f.id === panelAId) || doc.figures[0] || null;
  const panelB = doc.figures.find((f) => f.id === panelBId) || doc.figures[1] || null;
  const multiPanelSvg = useMemo(
    () => (showMultiPanel && panelA && panelB ? renderMultiPanelSvg(panelA, panelB) : ''),
    [showMultiPanel, panelA, panelB]
  );

  const inspectedRow = useMemo(
    () => draft.rows.find((r) => r.id === inspectedRowId) || draft.rows[0] || null,
    [draft.rows, inspectedRowId]
  );

  /**
   * Non-destructive chart switching:
   * - If a raw CSV/Excel dataset is loaded, recompiles the raw data for `nextKind` automatically.
   * - If the user has real data (`dataOrigin !== 'template'`), projects their existing rows to `nextKind` without wiping them.
   * - Only swaps starter demo rows when still on an untouched blank template.
   */
  const switchKind = (nextKind: FigureKind) => {
    if (nextKind === 'schematic') {
      setDraft((prev) => ({
        ...prev,
        kind: 'schematic',
        schematic: prev.schematic || createDefaultSchematicScene(prev.title || 'Biological mechanism schematic'),
      }));
      setStudioWorkspace('schematic');
      return;
    }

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
      setOriginDetail(compiled.summary);
      return;
    }

    if (dataOrigin === 'template') {
      const fresh = extractFigureFromText({
        title: doc.title,
        abstractText: doc.sections.abstract,
        resultsText: doc.sections.results,
        checklistName: doc.checklistName,
        preferredKind: nextKind,
        figureNumber: draft.number,
      });
      setDraft((prev) => ({
        ...fresh,
        id: prev.id,
        presetId: prev.presetId,
        widthMode: prev.widthMode,
      }));
      return;
    }

    // Preserve user/manuscript/table/ledger/AI data rows across chart tabs!
    const metaTemplate = extractFigureFromText({
      title: doc.title,
      abstractText: doc.sections.abstract,
      resultsText: doc.sections.results,
      checklistName: doc.checklistName,
      preferredKind: nextKind,
      figureNumber: draft.number,
    });
    setDraft((prev) => ({
      ...prev,
      kind: nextKind,
      xAxisLabel: prev.xAxisLabel || metaTemplate.xAxisLabel,
      yAxisLabel: metaTemplate.yAxisLabel || prev.yAxisLabel,
      rows:
        nextKind === 'prisma'
          ? prev.rows
          : projectRowsAcrossChartKind(prev.rows, prev.kind, nextKind),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSyncFromManuscript = () => {
    const extracted = extractRealDataFromDocument({
      doc,
      preferredKind: draft.kind,
      presetId: draft.presetId,
      figureNumber: draft.number,
    });
    setRawDataset(null);
    setDraft((prev) => ({
      ...extracted.figure,
      id: prev.id,
      presetId: prev.presetId,
      widthMode: prev.widthMode,
    }));
    setDataOrigin(extracted.dataOrigin);
    setOriginDetail(extracted.originDetail);
    setNotice(extracted.originDetail);
  };

  const handleAutoBuildAll = () => {
    const all = extractAllFiguresFromText({
      title: doc.title,
      abstractText: doc.sections.abstract,
      resultsText: doc.sections.results,
      checklistName: doc.checklistName,
      startNumber: 1,
    }).map((f) => ({ ...f, presetId: draft.presetId }));
    onSaveManyToManuscript(all);
  };

  const applyRawMatrix = (name: string, headers: string[], rows: string[][]) => {
    const inspection = inspectRawMatrix(headers, rows);
    const chosenKind = inspection.suggestedKind;
    const nextState: LoadedRawDatasetState = {
      name,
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
      datasetName: name,
      headers: nextState.headers,
      rows: nextState.rows,
      kind: chosenKind,
      presetId: draft.presetId,
      figureNumber: draft.number,
      groupCol: nextState.groupCol,
      yCol: nextState.yCol,
      xCol: nextState.xCol,
      eventCol: nextState.eventCol,
      zCol: nextState.zCol,
    });
    setRawDataset(nextState);
    setDraft((prev) => ({
      ...compiled.figure,
      id: prev.id,
      widthMode: prev.widthMode,
    }));
    setDataOrigin('csv');
    setOriginDetail(compiled.summary);
    setNotice(compiled.summary);
  };

  const updateColumnMapping = (
    patch: Partial<Pick<LoadedRawDatasetState, 'groupCol' | 'yCol' | 'xCol' | 'eventCol' | 'zCol'>>
  ) => {
    if (!rawDataset) return;
    const next = { ...rawDataset, ...patch };
    setRawDataset(next);
    const compiled = compileRawDatasetToFigure({
      datasetName: next.name,
      headers: next.headers,
      rows: next.rows,
      kind: draft.kind,
      presetId: draft.presetId,
      figureNumber: draft.number,
      groupCol: next.groupCol,
      yCol: next.yCol,
      xCol: next.xCol,
      eventCol: next.eventCol,
      zCol: next.zCol,
    });
    setDraft((prev) => ({
      ...compiled.figure,
      id: prev.id,
      widthMode: prev.widthMode,
    }));
    setOriginDetail(compiled.summary);
  };

  const handleSpreadsheetUpload = async (file: File) => {
    try {
      const { headers, rows } = await parseSpreadsheetFileToMatrix(file);
      if (rows.length === 0) {
        setNotice(`No data rows found in ${file.name}.`);
        return;
      }
      applyRawMatrix(file.name.replace(/\.[^.]+$/, ''), headers, rows);
    } catch {
      setNotice(`Could not read ${file.name}. Upload a standard .csv, .tsv, or .xlsx file.`);
    }
  };

  const handleImportCsv = () => {
    const trimmed = csvText.trim();
    if (!trimmed) return;
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const matrix = lines.map((line) =>
      line.split(/[,\t]/).map((c) => c.replace(/^"|"$/g, '').trim())
    );

    // If it looks like a multi-column raw dataset (>= 3 columns with text headers or >= 10 rows), route through the Column Mapper
    const firstRowHasHeaderWords =
      matrix.length >= 2 && matrix[0].every((cell) => Number.isNaN(Number(cell)));
    if (firstRowHasHeaderWords && (matrix.length > 8 || matrix[0].length >= 3)) {
      applyRawMatrix('Pasted dataset', matrix[0], matrix.slice(1));
      setShowCsvImport(false);
      setCsvText('');
      return;
    }

    const parsed = parseCsvToFigureRows(csvText);
    if (parsed.length === 0) {
      if (matrix.length >= 2) {
        applyRawMatrix('Pasted dataset', matrix[0], matrix.slice(1));
        setShowCsvImport(false);
        setCsvText('');
        return;
      }
      setNotice('Paste either a header + raw data table or summary rows (Label, Estimate, Low, High).');
      return;
    }
    setRawDataset(null);
    setDraft((prev) => ({
      ...prev,
      rows: parsed,
      updatedAt: new Date().toISOString(),
    }));
    setDataOrigin('csv');
    setOriginDetail(`Imported ${parsed.length} rows from pasted CSV/TSV.`);
    setNotice(`Imported ${parsed.length} rows from CSV.`);
    setShowCsvImport(false);
    setCsvText('');
  };

  const handleBuildFigureWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiBuilding) return;
    setAiBuilding(true);
    setNotice('');
    try {
      const tablesSummary = (doc.tables || [])
        .map(
          (t) =>
            `${t.title}\n${t.columns.join(' | ')}\n${t.rows
              .slice(0, 20)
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
          prompt: aiPrompt.trim(),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          text?: string;
          engineLabel?: string;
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
            groundedAllNumbers: boolean;
          };
        };
        if (data.figureSpec && (data.figureSpec.rows.length > 0 || data.figureSpec.kind === 'prisma')) {
          const spec = data.figureSpec;
          const mappedRows: FigureDataRow[] = spec.rows.map((r, idx) => ({
            id: `ai-fig-${idx + 1}`,
            label: r.label,
            value: r.value,
            ...(r.x !== undefined ? { x: r.x } : {}),
            ...(r.value2 !== undefined ? { value2: r.value2 } : {}),
            ...(r.low !== undefined ? { low: r.low } : {}),
            ...(r.high !== undefined ? { high: r.high } : {}),
            highlight: r.highlight ?? idx === 0,
          }));
          setRawDataset(null);
          setDraft((prev) => ({
            ...prev,
            kind: spec.kind,
            title: spec.title || prev.title,
            xAxisLabel: spec.xAxisLabel || prev.xAxisLabel,
            yAxisLabel: spec.yAxisLabel ?? prev.yAxisLabel,
            nullLine: spec.nullLine ?? prev.nullLine,
            caption: spec.caption || prev.caption,
            rows: mappedRows.length > 0 ? projectRowsAcrossChartKind(mappedRows, spec.kind, spec.kind) : prev.rows,
            updatedAt: new Date().toISOString(),
          }));
          setDataOrigin('ai');
          const groundingNote = spec.groundedAllNumbers
            ? 'All plotted numbers verified in manuscript/tables.'
            : 'Verify numbers against your manuscript table below.';
          const msg = `${spec.rationale} (${groundingNote}${data.engineLabel ? ` · ${data.engineLabel}` : ''})`;
          setOriginDetail(msg);
          setNotice(msg);
        } else {
          setNotice(
            data.text ||
              'No numeric values matched that prompt in your manuscript yet. Add numbers to Results or upload a CSV.'
          );
        }
      } else {
        const said = (await res.json().catch(() => null)) as { error?: string } | null;
        setNotice(said?.error || 'The AI is not available right now. Your figure was not changed. Try again in a few minutes.');
      }
    } catch {
      setNotice('Could not reach the AI Figure Builder. Check your connection or upload a CSV directly.');
    } finally {
      setAiBuilding(false);
    }
  };

  const updateRow = (id: string, patch: Partial<FigureDataRow>) => {
    setDataOrigin((prev) => (prev === 'template' ? 'user' : prev));
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const addRow = () => {
    setDataOrigin((prev) => (prev === 'template' ? 'user' : prev));
    setDraft((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        prev.kind === 'roc'
          ? { id: `row-${Date.now()}`, label: 'Thr 0.50', x: 0.25, value: 0.85 }
          : prev.kind === 'km'
            ? {
                id: `row-${Date.now()}`,
                label: `Month ${prev.rows.length * 6}`,
                x: prev.rows.length * 6,
                value: 0.75,
                value2: 0.58,
              }
            : prev.kind === 'dca'
              ? { id: `row-${Date.now()}`, label: '20%', x: 0.2, value: 0.21, value2: 0.11 }
              : prev.kind === 'sankey'
                ? { id: `row-${Date.now()}`, label: 'Stage A -> Stage B', value: 100 }
                : prev.kind === 'upset'
                  ? { id: `row-${Date.now()}`, label: 'Set A + Set B', value: 64, low: 2, high: 3 }
                  : prev.kind === 'simplex3d'
                    ? { id: `row-${Date.now()}`, label: `Cohort ${prev.rows.length + 1}`, x: 0.5, value: 0.3, value2: 0.2 }
                    : prev.kind === 'scatter' || prev.kind === 'manhattan'
                      ? {
                          id: `row-${Date.now()}`,
                          label: `Point ${prev.rows.length + 1}`,
                          x: prev.rows.length + 1,
                          value: prev.rows.length + 1.5,
                        }
                      : {
                          id: `row-${Date.now()}`,
                          label: `Outcome ${prev.rows.length + 1}`,
                          value: 0,
                          low: -1,
                          high: 1,
                        },
      ],
      updatedAt: new Date().toISOString(),
    }));
  };

  const removeRow = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.length > 1 ? prev.rows.filter((r) => r.id !== id) : prev.rows,
      updatedAt: new Date().toISOString(),
    }));
  };

  const normalizeSimplexRows = () => {
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => {
        const a = Math.max(0, r.x ?? 0.33);
        const b = Math.max(0, r.value ?? 0.33);
        const c = Math.max(0, r.value2 ?? 0.34);
        const s = a + b + c || 1;
        return {
          ...r,
          x: Number((a / s).toFixed(4)),
          value: Number((b / s).toFixed(4)),
          value2: Number((c / s).toFixed(4)),
        };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const updatePrisma = <K extends keyof PrismaFlowData>(key: K, value: PrismaFlowData[K]) => {
    setDataOrigin((prev) => (prev === 'template' ? 'user' : prev));
    setDraft((prev) => ({
      ...prev,
      prisma: { ...prev.prisma, [key]: value },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleLoadExisting = (fig: NotebookFigure | null) => {
    onSelectExisting(fig);
    const next = buildInitialState(doc, fig, activePresetId);
    setDraft(next.figure);
    setDataOrigin(next.origin);
    setOriginDetail(next.detail);
    setNotice('');
  };

  const handleSave = () => {
    if (isProChart && !isPro) {
      onRequirePro(`${draft.kind.toUpperCase()} clinical charts`);
      return;
    }
    onSaveToManuscript({ ...draft, updatedAt: new Date().toISOString() });
  };

  const handleDownload600Dpi = () => {
    if (!isPro) {
      onRequirePro('600-DPI print PNG export');
      return;
    }
    downloadFigurePng(draft, 4);
  };

  // Direct mouse-drag 3D orbit on the 3D Simplex canvas
  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draft.kind !== 'simplex3d') return;
    e.preventDefault();
    setIsOrbitDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const startAz = draft.cameraAzimuthDeg ?? 36;
    const startEl = draft.cameraElevationDeg ?? 28;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const nextAz = Math.max(-160, Math.min(160, Math.round(startAz + dx * 0.45)));
      const nextEl = Math.max(8, Math.min(78, Math.round(startEl - dy * 0.35)));
      setDraft((prev) => ({
        ...prev,
        cameraAzimuthDeg: nextAz,
        cameraElevationDeg: nextEl,
      }));
    };
    const onUp = () => {
      setIsOrbitDragging(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const originLabelMap: Record<FigureDataOrigin, string> = {
    ledger: 'Statistician Fact Ledger',
    table: 'Manuscript Table 1',
    manuscript: 'Manuscript Results text',
    csv: rawDataset ? `Uploaded dataset (${rawDataset.name})` : 'Imported CSV / TSV',
    ai: 'AI Figure Builder (grounded)',
    user: 'Author-edited data',
    template: 'Starter template (awaiting your data)',
  };

  return (
    <section className={styles.figureSheet} aria-label='Publication Figure Studio'>
      <div className={styles.figureHeader}>
        <div>
          <h1 className={styles.sheetH1}>ConductViz Figure Studio</h1>
          <p className={styles.mutedLine}>
            Upload a raw CSV or Excel sheet, build biological schematics, or compose multi-panel journal figures.
          </p>
        </div>
        <div className={styles.sectionActions}>
          <button type='button' className={styles.btnIndigo} onClick={handleAutoBuildAll}>
            Auto-build all figures
          </button>
          <button type='button' className={styles.btnOutline} onClick={onBackToEditor}>
            Back to manuscript
          </button>
        </div>
      </div>

      {/* Three-Layer ConductViz Workspace Switcher */}
      <div className={suiteStyles.studioLayerBar}>
        <div className={suiteStyles.segmented} role='tablist' aria-label='ConductViz workspace layer' style={{ maxWidth: 560, width: '100%' }}>
          <button
            type='button'
            role='tab'
            aria-selected={studioWorkspace === 'charts'}
            className={`${suiteStyles.segmentedBtn} ${studioWorkspace === 'charts' ? suiteStyles.segmentedBtnActive : ''}`}
            onClick={() => setStudioWorkspace('charts')}
          >
            Data &amp; Grammar Charts
          </button>
          <button
            type='button'
            role='tab'
            aria-selected={studioWorkspace === 'schematic'}
            className={`${suiteStyles.segmentedBtn} ${studioWorkspace === 'schematic' ? suiteStyles.segmentedBtnActive : ''}`}
            onClick={() => {
              setDraft((prev) => ({
                ...prev,
                kind: 'schematic',
                schematic: prev.schematic || createDefaultSchematicScene(prev.title || 'Biological mechanism schematic'),
              }));
              setStudioWorkspace('schematic');
            }}
          >
            Biological Schematic
          </button>
          <button
            type='button'
            role='tab'
            aria-selected={studioWorkspace === 'composer'}
            className={`${suiteStyles.segmentedBtn} ${studioWorkspace === 'composer' ? suiteStyles.segmentedBtnActive : ''}`}
            onClick={() => setStudioWorkspace('composer')}
          >
            Multi-Panel Composer
          </button>
        </div>
        <span className={suiteStyles.railHint}>
          {studioWorkspace === 'charts'
            ? '20 statistical and Grammar-of-Graphics chart kernels locked to 42 journal presets'
            : studioWorkspace === 'schematic'
              ? 'Self-hosted CC0 scientific icons, ConductScience apparatus, biological brushes, and sticky arrows'
              : 'Physical mm journal artboard with model-based figsize resizing and 600-DPI export'}
        </span>
      </div>

      {studioWorkspace === 'schematic' && (
        <SchematicStudio
          embedded
          initialScene={draft.schematic || createDefaultSchematicScene(draft.title || 'Biological mechanism schematic')}
          availableFigures={doc.figures || []}
          onChangeScene={(nextScene) =>
            setDraft((prev) => ({
              ...prev,
              kind: 'schematic',
              title: nextScene.title || prev.title,
              schematic: nextScene,
              updatedAt: new Date().toISOString(),
            }))
          }
          onSaveToManuscript={(sceneToSave, legendCredits) => {
            const nextFig: NotebookFigure = {
              ...draft,
              kind: 'schematic',
              title: sceneToSave.title || draft.title || 'Biological mechanism schematic',
              schematic: sceneToSave,
              caption: draft.caption?.trim() ? draft.caption : `Figure ${draft.number}. ${legendCredits}`,
              updatedAt: new Date().toISOString(),
            };
            setDraft(nextFig);
            onSaveToManuscript(nextFig);
          }}
        />
      )}

      {studioWorkspace === 'composer' && (
        <PublicationComposer
          embedded
          initialFigures={doc.figures && doc.figures.length > 0 ? doc.figures : [draft]}
          onApplyFiguresToManuscript={(harmonizedFigures) => {
            onSaveManyToManuscript(harmonizedFigures);
          }}
        />
      )}

      {studioWorkspace === 'charts' && (
        <>
      {/* AI Prompt-to-Figure & Universal Raw CSV/Excel Intake Bar */}
      <div className='mb-4 space-y-2.5 rounded-xl border border-[#eeedf5] bg-[#f6f5fb] p-3.5'>
        <form onSubmit={handleBuildFigureWithAi} className='flex flex-col gap-2 sm:flex-row'>
          <input
            type='text'
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder='Describe what to plot from your manuscript or data (e.g. "Compare AUROC across learner groups as a Raincloud plot")...'
            aria-label='Describe figure to build from manuscript or data'
            className='min-h-[44px] flex-1 rounded-lg border border-[#c9c7dc] bg-white px-3.5 py-2 text-sm text-[#191247] placeholder:text-[#56546f] focus:border-[#5b34e0] focus:outline-none'
          />
          <button
            type='submit'
            disabled={aiBuilding || !aiPrompt.trim()}
            className='inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-[#5b34e0] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825bd] disabled:opacity-50'
          >
            {aiBuilding ? 'Building chart...' : 'Build with AI'}
          </button>
        </form>

        <div className='flex flex-wrap items-center justify-between gap-2 text-[13px]'>
          <div className='flex flex-wrap items-center gap-2'>
            <input
              ref={fileInputRef}
              type='file'
              accept='.csv,.tsv,.xlsx,.xls'
              hidden
              aria-label='Upload CSV or Excel dataset for figure'
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleSpreadsheetUpload(file);
                event.target.value = '';
              }}
            />
            <button
              type='button'
              onClick={() => fileInputRef.current?.click()}
              className='inline-flex min-h-[44px] items-center rounded-lg border border-[#c9c7dc] bg-white px-3 py-1.5 font-medium text-[#191247] transition-colors duration-150 hover:bg-[#F0F2F5] sm:min-h-[38px]'
            >
              Upload raw CSV / Excel
            </button>
            <button
              type='button'
              onClick={() => setShowCsvImport((v) => !v)}
              className='inline-flex min-h-[44px] items-center rounded-lg border border-[#c9c7dc] bg-white px-3 py-1.5 font-medium text-[#484563] transition-colors duration-150 hover:bg-[#F0F2F5] sm:min-h-[38px]'
            >
              {showCsvImport ? 'Close CSV paste' : 'Paste CSV / TSV'}
            </button>
            <button
              type='button'
              onClick={handleSyncFromManuscript}
              className='inline-flex min-h-[44px] items-center rounded-lg border border-[#c9c7dc] bg-white px-3 py-1.5 font-medium text-[#484563] transition-colors duration-150 hover:bg-[#F0F2F5] sm:min-h-[38px]'
            >
              Sync from Manuscript &amp; Tables
            </button>
          </div>

          <span
            className={`tabular-nums text-[13px] ${
              dataOrigin === 'template' ? 'text-[#B91C1C] font-medium' : 'text-[#15803D] font-medium'
            }`}
          >
            Source: {originLabelMap[dataOrigin]}
          </span>
        </div>

        {showCsvImport && (
          <div className='space-y-2 pt-1'>
            <textarea
              className={styles.input}
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={
                'Paste raw dataset with headers OR summary rows:\nArm, WeightLoss, Months, Event\nCagriSema, -15.2, 12, 1\nPlacebo, -2.4, 12, 0'
              }
              aria-label='Paste CSV or TSV rows'
            />
            <button type='button' className={styles.btnIndigo} onClick={handleImportCsv}>
              Compile rows into chart
            </button>
          </div>
        )}
      </div>

      {/* Interactive Raw Dataset Column Mapper (Appears whenever a raw spreadsheet is loaded) */}
      {rawDataset && draft.kind !== 'prisma' && (
        <div
          role='region'
          aria-label='Raw dataset column mapper'
          className='mb-4 space-y-2.5 rounded-xl border border-[#5b34e0]/30 bg-[#f1effb]/60 p-3.5 text-[13px] text-[#191247]'
        >
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='font-semibold'>
              Dataset Column Mapper: {rawDataset.name} ({rawDataset.inspection.rowCount.toLocaleString()} rows · {rawDataset.headers.length} columns)
            </div>
            <button
              type='button'
              onClick={() => setRawDataset(null)}
              className='text-xs font-medium text-[#484563] hover:underline'
            >
              Keep compiled table &amp; close mapper
            </button>
          </div>

          <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4'>
            <label className='flex flex-col gap-1'>
              <span className='font-medium text-[#484563]'>
                {draft.kind === 'sankey'
                  ? 'Source stage column'
                  : draft.kind === 'manhattan'
                    ? 'SNP / Locus label column'
                    : 'Group / Arm / Label column'}
              </span>
              <select
                value={rawDataset.groupCol}
                onChange={(e) => updateColumnMapping({ groupCol: Number(e.target.value) })}
                aria-label='Dataset group or label column'
                className='min-h-[40px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1.5 text-[13px] text-[#191247]'
              >
                {rawDataset.inspection.columns.map((c) => (
                  <option key={c.index} value={c.index}>
                    {c.name} ({c.kind}, {c.distinctCount} unique)
                  </option>
                ))}
              </select>
            </label>

            {(draft.kind === 'scatter' ||
              draft.kind === 'km' ||
              draft.kind === 'manhattan' ||
              draft.kind === 'simplex3d') && (
              <label className='flex flex-col gap-1'>
                <span className='font-medium text-[#484563]'>
                  {draft.kind === 'km'
                    ? 'Follow-up Time column'
                    : draft.kind === 'manhattan'
                      ? 'Chromosome / Position (X)'
                      : draft.kind === 'simplex3d'
                        ? 'Simplex p1 column'
                        : 'Predictor (X) column'}
                </span>
                <select
                  value={rawDataset.xCol}
                  onChange={(e) => updateColumnMapping({ xCol: Number(e.target.value) })}
                  aria-label='Dataset X or Time column'
                  className='min-h-[40px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1.5 text-[13px] text-[#191247]'
                >
                  {rawDataset.inspection.columns.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.name} ({c.kind})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {draft.kind !== 'km' && (
              <label className='flex flex-col gap-1'>
                <span className='font-medium text-[#484563]'>
                  {draft.kind === 'sankey'
                    ? 'Target stage column'
                    : draft.kind === 'roc' || draft.kind === 'dca'
                      ? 'Predicted Score / Probability'
                      : draft.kind === 'manhattan'
                        ? 'P-value or -log10(P)'
                        : draft.kind === 'simplex3d'
                          ? 'Simplex p2 column'
                          : 'Outcome (Y) column'}
                </span>
                <select
                  value={rawDataset.yCol}
                  onChange={(e) => updateColumnMapping({ yCol: Number(e.target.value) })}
                  aria-label='Dataset Outcome Y column'
                  className='min-h-[40px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1.5 text-[13px] text-[#191247]'
                >
                  {rawDataset.inspection.columns.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.name} ({c.kind})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {(draft.kind === 'km' || draft.kind === 'roc' || draft.kind === 'dca') && (
              <label className='flex flex-col gap-1'>
                <span className='font-medium text-[#484563]'>
                  Binary Event / Truth (0/1)
                </span>
                <select
                  value={rawDataset.eventCol}
                  onChange={(e) => updateColumnMapping({ eventCol: Number(e.target.value) })}
                  aria-label='Dataset binary event column'
                  className='min-h-[40px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1.5 text-[13px] text-[#191247]'
                >
                  <option value={-1}>All events = 1 (uncensored)</option>
                  {rawDataset.inspection.columns.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.name} ({c.kind})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {draft.kind === 'simplex3d' && (
              <label className='flex flex-col gap-1'>
                <span className='font-medium text-[#484563]'>Simplex p3 column</span>
                <select
                  value={rawDataset.zCol}
                  onChange={(e) => updateColumnMapping({ zCol: Number(e.target.value) })}
                  aria-label='Dataset Simplex p3 column'
                  className='min-h-[40px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1.5 text-[13px] text-[#191247]'
                >
                  {rawDataset.inspection.columns.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.name} ({c.kind})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      )}

      {doc.figures.length > 0 && (
        <div className='mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#eeedf5] bg-[#f6f5fb] p-2.5' role='region' aria-label='Saved manuscript figures'>
          <span className='text-[13px] font-medium text-[#56546f]'>Manuscript figures:</span>
          {doc.figures.map((fig) => {
            const activeSaved = !showMultiPanel && draft.id === fig.id;
            const visualName =
              VISUAL_CATALOG.find((v) => v.kind === fig.kind)?.shortTitle || fig.kind;
            const miniSvg = renderAutofitMicroVisualSvg({
              kind: fig.kind,
              rows: fig.rows,
              presetId: fig.presetId,
              prisma: fig.prisma,
            });
            return (
              <button
                key={fig.id}
                type='button'
                onClick={() => {
                  setShowMultiPanel(false);
                  handleLoadExisting(fig);
                }}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-2.5 py-1 text-left text-[13px] font-medium transition-colors duration-150 ${
                  activeSaved
                    ? 'border-[#5b34e0] bg-[#f1effb] text-[#191247]'
                    : 'border-[#c9c7dc] bg-white text-[#484563] hover:bg-[#F0F2F5]'
                }`}
              >
                <span
                  aria-hidden='true'
                  className='inline-flex h-[30px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded border border-[#eeedf5] bg-white [&>svg]:h-full [&>svg]:w-full'
                  dangerouslySetInnerHTML={{ __html: miniSvg }}
                />
                <span>
                  Figure {fig.number} · {visualName}
                </span>
              </button>
            );
          })}
          <button
            type='button'
            className={!showMultiPanel && !isEditingSaved ? styles.outlineBtnActive : styles.outlineBtn}
            onClick={() => {
              setShowMultiPanel(false);
              handleLoadExisting(null);
            }}
          >
            + New Figure
          </button>
          {doc.figures.length >= 2 && (
            <button
              type='button'
              className={showMultiPanel ? styles.outlineBtnActive : styles.outlineBtn}
              onClick={() => {
                setPanelAId(doc.figures[0].id);
                setPanelBId(doc.figures[1].id);
                setShowMultiPanel((v) => !v);
              }}
            >
              Multi-panel A / B {!isPro ? '(Pro)' : ''}
            </button>
          )}
        </div>
      )}

      {showMultiPanel && panelA && panelB ? (
        <div className={styles.figureStageWrap}>
          <div className={styles.figurePresetBar}>
            <label className={styles.fieldInline}>
              <span className={styles.fieldLabel}>Panel A</span>
              <select
                className={styles.formatSelect}
                value={panelA.id}
                onChange={(e) => setPanelAId(e.target.value)}
              >
                {doc.figures.map((f) => (
                  <option key={f.id} value={f.id}>
                    Figure {f.number}: {f.title.slice(0, 36)}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.fieldInline}>
              <span className={styles.fieldLabel}>Panel B</span>
              <select
                className={styles.formatSelect}
                value={panelB.id}
                onChange={(e) => setPanelBId(e.target.value)}
              >
                {doc.figures.map((f) => (
                  <option key={f.id} value={f.id}>
                    Figure {f.number}: {f.title.slice(0, 36)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            className={styles.figureStage}
            aria-label='Multi-panel A and B preview'
            dangerouslySetInnerHTML={{ __html: multiPanelSvg }}
          />
          <div className={styles.figureActionBar}>
            <button
              type='button'
              className={styles.btnIndigo}
              onClick={() => {
                if (!isPro) {
                  onRequirePro('Multi-panel A/B composer export');
                  return;
                }
                downloadMultiPanelSvg(panelA, panelB);
              }}
            >
              Download Multi-Panel SVG
            </button>
            <button
              type='button'
              className={styles.btnOutline}
              onClick={() => setShowMultiPanel(false)}
            >
              Back to single figure
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.figureControls}>
            <VisualRecommendationRibbon
              recommendations={rankedVisuals}
              activeKind={draft.kind}
              isPro={isPro}
              onSelectKind={switchKind}
              heading='Visuals ranked for your data'
            />

            <div className={styles.figurePresetBar}>
              <label className={styles.fieldInline}>
                <span className={styles.fieldLabel}>Journal preset</span>
                <select
                  className={styles.formatSelect}
                  value={draft.presetId}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      presetId: event.target.value as JournalPresetId,
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  aria-label='Journal destination preset'
                >
                  {JOURNAL_PRESET_LIST.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.fieldInline}>
                <span className={styles.fieldLabel}>Column width</span>
                <select
                  className={styles.formatSelect}
                  value={draft.widthMode}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      widthMode: event.target.value as FigureWidthMode,
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  aria-label='Figure column width'
                >
                  <option value='double'>Double column ({preset.doubleWidthMm} mm)</option>
                  <option value='single'>Single column ({preset.singleWidthMm} mm)</option>
                </select>
              </label>

              <div
                role='tablist'
                aria-label='Figure preview zoom'
                className='inline-flex items-center rounded-md border border-[#c9c7dc] bg-[#f6f5fb] p-0.5 text-[13px]'
              >
                {([75, 100, 125] as const).map((z) => (
                  <button
                    key={z}
                    type='button'
                    role='tab'
                    aria-selected={zoomPct === z}
                    onClick={() => setZoomPct(z)}
                    className={`min-h-[44px] rounded px-2 py-0.5 font-medium tabular-nums transition-colors duration-150 sm:min-h-[30px] ${
                      zoomPct === z ? 'bg-white text-[#191247] shadow-sm' : 'text-[#56546f]'
                    }`}
                  >
                    {z}%
                  </button>
                ))}
              </div>

              <label className={styles.checkInline}>
                <input
                  type='checkbox'
                  checked={grayscaleProof}
                  onChange={(event) => setGrayscaleProof(event.target.checked)}
                />
                <span>Grayscale proof</span>
              </label>
            </div>

            {/* Appearance Bar: Palette & Custom Colors, Font & Text Scale, and Label Overlap Controls */}
            <div
              role='region'
              aria-label='Colors, font, and label spacing'
              className='mt-2.5 flex flex-wrap items-center gap-3 rounded-xl border border-[#eeedf5] bg-[#f6f5fb] px-3.5 py-2.5 text-[13px] text-[#191247]'
            >
              <label className='inline-flex items-center gap-2'>
                <span className='font-medium text-[#484563]'>Palette</span>
                <select
                  value={draft.paletteId || 'journal-default'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      paletteId: e.target.value as FigurePaletteId,
                      customAccent: undefined,
                      customSecondary: undefined,
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  aria-label='Color palette'
                  className='min-h-[44px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1 text-[13px] text-[#191247] sm:min-h-[34px]'
                >
                  {FIGURE_PALETTE_LIST.map((pal) => (
                    <option key={pal.id} value={pal.id}>
                      {pal.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className='inline-flex items-center gap-1.5'>
                <span className='text-[#484563]'>Primary</span>
                <input
                  type='color'
                  value={visualTheme.accent}
                  aria-label='Primary figure color'
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      customAccent: e.target.value,
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  className='h-8 w-8 cursor-pointer rounded border border-[#c9c7dc] bg-white p-0.5'
                />
              </label>

              <label className='inline-flex items-center gap-1.5'>
                <span className='text-[#484563]'>Secondary</span>
                <input
                  type='color'
                  value={visualTheme.secondary}
                  aria-label='Secondary figure color'
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      customSecondary: e.target.value,
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  className='h-8 w-8 cursor-pointer rounded border border-[#c9c7dc] bg-white p-0.5'
                />
              </label>

              <label className='inline-flex items-center gap-2'>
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
                  aria-label='Figure font family'
                  className='min-h-[44px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1 text-[13px] text-[#191247] sm:min-h-[34px]'
                >
                  {FIGURE_FONT_LIST.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>

              <div
                role='radiogroup'
                aria-label='Figure text size'
                className='inline-flex items-center rounded-md border border-[#c9c7dc] bg-white p-0.5 text-[13px]'
              >
                {(
                  [
                    { scale: 0.88, label: '88%' },
                    { scale: 1, label: '100%' },
                    { scale: 1.15, label: '115%' },
                    { scale: 1.3, label: '130%' },
                  ] as const
                ).map((opt) => {
                  const activeScale = Math.abs((draft.fontScale ?? 1) - opt.scale) < 0.03;
                  return (
                    <button
                      key={opt.label}
                      type='button'
                      role='radio'
                      aria-checked={activeScale}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          fontScale: opt.scale,
                          updatedAt: new Date().toISOString(),
                        }))
                      }
                      className={`min-h-[44px] rounded px-2 py-0.5 font-medium tabular-nums transition-colors duration-150 sm:min-h-[30px] ${
                        activeScale ? 'bg-[#f1effb] text-[#5b34e0]' : 'text-[#56546f]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <label className='inline-flex items-center gap-2'>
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
                  aria-label='Point label overlap mode'
                  className='min-h-[44px] rounded-md border border-[#c9c7dc] bg-white px-2.5 py-1 text-[13px] text-[#191247] sm:min-h-[34px]'
                >
                  <option value='repel'>Smart repel + callouts (no overlap)</option>
                  <option value='legend'>Side legend (numbered)</option>
                  <option value='highlight'>Highlighted only</option>
                  <option value='none'>Hide point labels</option>
                </select>
              </label>

              <div
                role='radiogroup'
                aria-label='Label spacing'
                className='inline-flex items-center rounded-md border border-[#c9c7dc] bg-white p-0.5 text-[13px]'
              >
                {(
                  [
                    { id: 'compact', label: 'Compact' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'wide', label: 'Wide' },
                  ] as const
                ).map((sp) => {
                  const activeSp = (draft.labelSpacing || 'balanced') === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type='button'
                      role='radio'
                      aria-checked={activeSp}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          labelSpacing: sp.id as FigureLabelSpacing,
                          updatedAt: new Date().toISOString(),
                        }))
                      }
                      className={`min-h-[44px] rounded px-2 py-0.5 font-medium transition-colors duration-150 sm:min-h-[30px] ${
                        activeSp ? 'bg-[#f1effb] text-[#5b34e0]' : 'text-[#56546f]'
                      }`}
                    >
                      {sp.label}
                    </button>
                  );
                })}
              </div>

              {(draft.customAccent ||
                draft.customSecondary ||
                (draft.paletteId && draft.paletteId !== 'journal-default') ||
                draft.rows.some((r) => Boolean(r.color))) && (
                <button
                  type='button'
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      paletteId: 'journal-default',
                      customAccent: undefined,
                      customSecondary: undefined,
                      rows: prev.rows.map((r) => ({ ...r, color: undefined })),
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                  className='min-h-[44px] rounded px-2 py-1 font-medium text-[#5b34e0] transition-colors duration-150 hover:bg-[#f1effb] sm:min-h-[30px]'
                >
                  Reset colors
                </button>
              )}
            </div>
          </div>

          {dataOrigin === 'template' && (
            <div
              role='status'
              className='mb-3 rounded-lg border border-[#c9c7dc] bg-[#f6f5fb] px-3.5 py-2.5 text-[13px] text-[#484563]'
            >
              {originDetail}
            </div>
          )}

          {dataProfile.barSemWarning && (
            <div
              role='status'
              className='mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-[13px] text-amber-950'
            >
              <span>{dataProfile.rationale}</span>
              <button
                type='button'
                className={styles.btnIndigo}
                onClick={() => switchKind('raincloud')}
              >
                Switch to Raincloud
              </button>
            </div>
          )}

          {(draft.kind === 'grammar' || draft.kind === 'volcano') && (
            <div className={suiteStyles.grammarDrawer} aria-label='ConductViz Grammar-of-Graphics specification'>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: '0.875rem', color: '#111827' }}>
                  {draft.kind === 'volcano' ? 'Volcano cutoffs (log2FC and FDR)' : 'Declarative Grammar-of-Graphics spec'}
                </strong>
                {draft.kind === 'grammar' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {GRAMMAR_RECIPE_PRESETS.map((recipe) => (
                      <button
                        key={recipe.id}
                        type='button'
                        className={suiteStyles.toolBtn}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            grammarSpec: { ...recipe.spec },
                          }))
                        }
                      >
                        {recipe.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {draft.kind === 'volcano' ? (
                <div className={suiteStyles.fieldRow}>
                  <label className={suiteStyles.fieldLabel}>
                    |log2 fold change| cutoff
                    <input
                      type='number'
                      step='0.25'
                      min='0.25'
                      className={suiteStyles.inputField}
                      value={draft.grammarSpec?.logFCThreshold ?? 1.0}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          grammarSpec: {
                            ...DEFAULT_GRAMMAR_SPEC,
                            ...(prev.grammarSpec || {}),
                            logFCThreshold: Math.max(0.1, Number(e.target.value) || 1),
                          },
                        }))
                      }
                    />
                  </label>
                  <label className={suiteStyles.fieldLabel}>
                    -log10(P) threshold (1.30 = P 0.05)
                    <input
                      type='number'
                      step='0.1'
                      min='0.5'
                      className={suiteStyles.inputField}
                      value={draft.grammarSpec?.pValueThreshold ?? 1.301}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          grammarSpec: {
                            ...DEFAULT_GRAMMAR_SPEC,
                            ...(prev.grammarSpec || {}),
                            pValueThreshold: Math.max(0.2, Number(e.target.value) || 1.301),
                          },
                        }))
                      }
                    />
                  </label>
                </div>
              ) : (
                <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-4'>
                  <label className={suiteStyles.fieldLabel}>
                    Mark geometry
                    <select
                      className={suiteStyles.selectField}
                      value={draft.grammarSpec?.mark || 'lollipop'}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          grammarSpec: {
                            ...DEFAULT_GRAMMAR_SPEC,
                            ...(prev.grammarSpec || {}),
                            mark: e.target.value as GrammarMarkType,
                          },
                        }))
                      }
                    >
                      <option value='lollipop'>Lollipop (Cleveland dot)</option>
                      <option value='bar'>Bar</option>
                      <option value='point'>Scatter point</option>
                      <option value='line'>Line</option>
                      <option value='area'>Area curve</option>
                    </select>
                  </label>
                  <label className={suiteStyles.fieldLabel}>
                    Sort order
                    <select
                      className={suiteStyles.selectField}
                      value={draft.grammarSpec?.sortY || 'desc'}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          grammarSpec: {
                            ...DEFAULT_GRAMMAR_SPEC,
                            ...(prev.grammarSpec || {}),
                            sortY: e.target.value as ConductVizGrammarSpec['sortY'],
                          },
                        }))
                      }
                    >
                      <option value='desc'>Descending</option>
                      <option value='asc'>Ascending</option>
                      <option value='none'>Original order</option>
                    </select>
                  </label>
                  <label className={suiteStyles.fieldLabel}>
                    Facet split
                    <select
                      className={suiteStyles.selectField}
                      value={draft.grammarSpec?.facetField || 'none'}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          grammarSpec: {
                            ...DEFAULT_GRAMMAR_SPEC,
                            ...(prev.grammarSpec || {}),
                            facetField: e.target.value as ConductVizGrammarSpec['facetField'],
                          },
                        }))
                      }
                    >
                      <option value='none'>Single panel</option>
                      <option value='note'>Facet by subgroup note</option>
                    </select>
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 4 }}>
                    <label className={suiteStyles.checkRow}>
                      <input
                        type='checkbox'
                        checked={Boolean(draft.grammarSpec?.showErrorBars ?? true)}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            grammarSpec: {
                              ...DEFAULT_GRAMMAR_SPEC,
                              ...(prev.grammarSpec || {}),
                              showErrorBars: e.target.checked,
                            },
                          }))
                        }
                      />
                      Show 95% CI bars
                    </label>
                    <label className={suiteStyles.checkRow}>
                      <input
                        type='checkbox'
                        checked={Boolean(draft.grammarSpec?.showTrendline ?? false)}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            grammarSpec: {
                              ...DEFAULT_GRAMMAR_SPEC,
                              ...(prev.grammarSpec || {}),
                              showTrendline: e.target.checked,
                            },
                          }))
                        }
                      />
                      OLS trendline
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {draft.kind === 'simplex3d' && (
            <div className='mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#eeedf5] bg-[#f6f5fb] px-3.5 py-2 text-[13px] text-[#191247]'>
              <div className='flex flex-wrap items-center gap-4'>
                <span className='font-semibold'>
                  3D Camera (drag directly on figure to orbit):
                </span>
                <label className='inline-flex items-center gap-2 tabular-nums'>
                  <span>Azimuth {draft.cameraAzimuthDeg ?? 36}°</span>
                  <input
                    type='range'
                    min={-160}
                    max={160}
                    value={draft.cameraAzimuthDeg ?? 36}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, cameraAzimuthDeg: Number(e.target.value) }))
                    }
                  />
                </label>
                <label className='inline-flex items-center gap-2 tabular-nums'>
                  <span>Elevation {draft.cameraElevationDeg ?? 28}°</span>
                  <input
                    type='range'
                    min={8}
                    max={78}
                    value={draft.cameraElevationDeg ?? 28}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, cameraElevationDeg: Number(e.target.value) }))
                    }
                  />
                </label>
              </div>
              <div className='flex items-center gap-1.5 text-xs'>
                <button
                  type='button'
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, cameraAzimuthDeg: 36, cameraElevationDeg: 28 }))
                  }
                  className='rounded border border-[#c9c7dc] bg-white px-2.5 py-1 font-medium text-[#484563] hover:bg-[#F0F2F5]'
                >
                  Isometric
                </button>
                <button
                  type='button'
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, cameraAzimuthDeg: 0, cameraElevationDeg: 74 }))
                  }
                  className='rounded border border-[#c9c7dc] bg-white px-2.5 py-1 font-medium text-[#484563] hover:bg-[#F0F2F5]'
                >
                  Top ternary
                </button>
                <button
                  type='button'
                  onClick={normalizeSimplexRows}
                  className='rounded border border-[#5b34e0]/40 bg-[#f1effb] px-2.5 py-1 font-semibold text-[#5b34e0]'
                >
                  Normalize p1+p2+p3 = 1
                </button>
              </div>
            </div>
          )}

          {notice && (
            <p className={styles.mutedLine} role='status'>
              {notice}
            </p>
          )}

          <div className={styles.figureStageWrap}>
            <div
              onMouseDown={handleStageMouseDown}
              style={{
                transform: zoomPct === 100 ? undefined : `scale(${zoomPct / 100})`,
                transformOrigin: 'top center',
                cursor:
                  draft.kind === 'simplex3d'
                    ? isOrbitDragging
                      ? 'grabbing'
                      : 'grab'
                    : 'default',
              }}
              className={
                grayscaleProof
                  ? `${styles.figureStage} ${styles.figureStageGrayscale}`
                  : styles.figureStage
              }
              aria-label='Live publication figure preview'
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />

            {/* Interactive Data Point Inspector Bar */}
            {draft.kind !== 'prisma' && draft.rows.length > 0 && (
              <div className='border-t border-[#eeedf5] bg-[#f6f5fb] px-4 py-2.5 text-[13px]'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <span className='font-medium text-[#484563]'>Inspect datum:</span>
                    {draft.rows.slice(0, 10).map((r) => {
                      const active = inspectedRow?.id === r.id;
                      return (
                        <button
                          key={r.id}
                          type='button'
                          onMouseEnter={() => setInspectedRowId(r.id)}
                          onClick={() => {
                            setInspectedRowId(r.id);
                            updateRow(r.id, { highlight: !r.highlight });
                          }}
                          className={`min-h-[44px] rounded-md border px-2 py-0.5 text-xs font-medium transition-colors duration-150 sm:min-h-[28px] ${
                            active
                              ? 'border-[#5b34e0] bg-[#f1effb] text-[#5b34e0]'
                              : 'border-[#c9c7dc] bg-white text-[#484563] hover:bg-[#F0F2F5]'
                          }`}
                        >
                          {r.label.slice(0, 24)}
                        </button>
                      );
                    })}
                  </div>
                  {inspectedRow && (
                    <span className='tabular-nums font-medium text-[#191247]'>
                      {inspectedRow.label}:{' '}
                      {draft.kind === 'simplex3d'
                        ? `p1=${inspectedRow.x ?? 0}, p2=${inspectedRow.value}, p3=${inspectedRow.value2 ?? 0}`
                        : draft.kind === 'km' || draft.kind === 'dca'
                          ? `x=${inspectedRow.x ?? 0}, arm1=${inspectedRow.value}${
                              inspectedRow.value2 !== undefined ? `, arm2=${inspectedRow.value2}` : ''
                            }`
                          : draft.kind === 'roc' || draft.kind === 'scatter' || draft.kind === 'manhattan'
                            ? `x=${inspectedRow.x ?? 0}, y=${inspectedRow.value}`
                            : `${inspectedRow.value}${
                                inspectedRow.low !== undefined && inspectedRow.high !== undefined
                                  ? ` (95% CI ${inspectedRow.low} to ${inspectedRow.high})`
                                  : ''
                              }`}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className={styles.figureActionBar}>
              <button type='button' className={styles.btnIndigo} onClick={handleSave}>
                {isEditingSaved
                  ? `Update Figure ${draft.number} in Manuscript`
                  : `Insert Figure ${draft.number} into Results & Figures`}
              </button>
              <button
                type='button'
                className={styles.btnOutline}
                onClick={() => downloadFigureSvg(draft)}
              >
                Download SVG
              </button>
              <button
                type='button'
                className={styles.btnOutline}
                onClick={handleDownload600Dpi}
              >
                Download 600-DPI PNG {!isPro ? '(Pro)' : ''}
              </button>
              <span className={styles.mutedLine}>{preset.sourceNote}</span>
            </div>
          </div>

          <div className={styles.figureGateBox} role='region' aria-label='Publication quality gate'>
            <div className={styles.figureGateHead}>
              <h2 className={styles.subTitle}>
                Journal Quality Gate ({passedCount}/{gateChecks.length} checks passed)
              </h2>
              <span className={styles.mutedLine}>Okabe-Ito clinical palette · {preset.pngDpi} DPI export</span>
            </div>
            <div className={styles.figureGateGrid}>
              {gateChecks.map((check) => (
                <div key={check.code} className={styles.figureGateItem}>
                  <span className={check.passed ? styles.gatePass : styles.gateWarn}>
                    {check.passed ? '✓' : '!'} {check.code}
                  </span>
                  <div>
                    <div className={styles.gateLabel}>{check.label}</div>
                    <div className={styles.mutedLine}>{check.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.figureEditorPanel}>
            <h2 className={styles.sectionTitle}>Labels, data, and caption</h2>
            <div className={styles.figureMetaGrid}>
              <label className={styles.fieldStack}>
                <span className={styles.fieldLabel}>Figure title</span>
                <input
                  type='text'
                  className={styles.input}
                  value={draft.title}
                  onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
                />
              </label>
              {draft.kind !== 'prisma' && draft.kind !== 'sankey' && (
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>
                    {draft.kind === 'simplex3d' ? 'Vertex 1 (p1) label' : 'X-axis label'}
                  </span>
                  <input
                    type='text'
                    className={styles.input}
                    value={draft.xAxisLabel}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, xAxisLabel: event.target.value }))
                    }
                  />
                </label>
              )}
              {(draft.kind === 'scatter' ||
                draft.kind === 'roc' ||
                draft.kind === 'km' ||
                draft.kind === 'dca' ||
                draft.kind === 'line' ||
                draft.kind === 'manhattan' ||
                draft.kind === 'simplex3d') && (
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>
                    {draft.kind === 'simplex3d' ? 'Vertex 2 (p2) label' : 'Y-axis label'}
                  </span>
                  <input
                    type='text'
                    className={styles.input}
                    value={draft.yAxisLabel}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, yAxisLabel: event.target.value }))
                    }
                  />
                </label>
              )}
              {draft.kind === 'forest' && (
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Null reference line (0 for MD, 1 for RR/OR)</span>
                  <input
                    type='number'
                    step='any'
                    className={styles.input}
                    value={draft.nullLine}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        nullLine: Number.isFinite(Number(event.target.value))
                          ? Number(event.target.value)
                          : 0,
                      }))
                    }
                  />
                </label>
              )}
            </div>

            {draft.kind === 'prisma' ? (
              <div className={styles.prismaGrid}>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Records identified</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.identified}
                    onChange={(e) => updatePrisma('identified', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Duplicates removed</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.duplicatesRemoved}
                    onChange={(e) => updatePrisma('duplicatesRemoved', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Records screened</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.screened}
                    onChange={(e) => updatePrisma('screened', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Excluded at screening</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.excludedScreening}
                    onChange={(e) => updatePrisma('excludedScreening', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Full-text assessed</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.fullTextAssessed}
                    onChange={(e) => updatePrisma('fullTextAssessed', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Full-text excluded</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.excludedFullText}
                    onChange={(e) => updatePrisma('excludedFullText', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Included studies</span>
                  <input
                    type='number'
                    className={styles.input}
                    value={draft.prisma.includedStudies}
                    onChange={(e) => updatePrisma('includedStudies', Number(e.target.value) || 0)}
                  />
                </label>
                <label className={styles.fieldStack}>
                  <span className={styles.fieldLabel}>Included summary note</span>
                  <input
                    type='text'
                    className={styles.input}
                    value={draft.prisma.includedLabel}
                    onChange={(e) => updatePrisma('includedLabel', e.target.value)}
                  />
                </label>
                <label className={`${styles.fieldStack} ${styles.spanFull}`}>
                  <span className={styles.fieldLabel}>Full-text exclusion reasons</span>
                  <input
                    type='text'
                    className={styles.input}
                    value={draft.prisma.excludedReason}
                    onChange={(e) => updatePrisma('excludedReason', e.target.value)}
                  />
                </label>
              </div>
            ) : (
              <div className={styles.dataTableSection}>
                <div className={styles.dataTableHead}>
                  <span className={styles.subTitle}>Data rows ({draft.rows.length})</span>
                  <div className={styles.sectionActions}>
                    <button
                      type='button'
                      className={styles.btnOutline}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Upload CSV / Excel
                    </button>
                    <button type='button' className={styles.btnOutline} onClick={addRow}>
                      + Add row
                    </button>
                  </div>
                </div>

                {/* Chart-Specific Smart Data Grid */}
                <div className={styles.dataTableWrap}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        {draft.kind === 'sankey' ? (
                          <>
                            <th>Source stage</th>
                            <th>Target stage</th>
                            <th>Flow count (n)</th>
                          </>
                        ) : draft.kind === 'simplex3d' ? (
                          <>
                            <th>Phenotype / Rater</th>
                            <th>p1 (Vertex 1)</th>
                            <th>p2 (Vertex 2)</th>
                            <th>p3 (Vertex 3)</th>
                          </>
                        ) : draft.kind === 'km' ? (
                          <>
                            <th>Landmark</th>
                            <th>Time</th>
                            <th>Intervention S(t)</th>
                            <th>Comparator S(t)</th>
                          </>
                        ) : draft.kind === 'dca' ? (
                          <>
                            <th>Label</th>
                            <th>Threshold (pt)</th>
                            <th>Model net benefit</th>
                            <th>Treat-all net benefit</th>
                          </>
                        ) : draft.kind === 'roc' ? (
                          <>
                            <th>Operating point</th>
                            <th>1 - Specificity (FPR)</th>
                            <th>Sensitivity (TPR)</th>
                          </>
                        ) : draft.kind === 'scatter' ? (
                          <>
                            <th>Observation / Cohort</th>
                            <th>Predictor (X)</th>
                            <th>Outcome (Y)</th>
                          </>
                        ) : draft.kind === 'manhattan' ? (
                          <>
                            <th>SNP / Locus</th>
                            <th>Chromosome</th>
                            <th>-log10(P)</th>
                          </>
                        ) : draft.kind === 'upset' ? (
                          <>
                            <th>Intersecting sets (e.g. HTN + T2D)</th>
                            <th>Count (n)</th>
                            <th>Set degree</th>
                          </>
                        ) : (
                          <>
                            <th>Outcome / Group</th>
                            <th>Estimate</th>
                            <th>95% CI Low</th>
                            <th>95% CI High</th>
                          </>
                        )}
                        <th>Color</th>
                        <th>Highlight</th>
                        <th aria-label='Row actions' />
                      </tr>
                    </thead>
                    <tbody>
                      {draft.rows.map((row, rowIdx) => {
                        const sankeyParts =
                          draft.kind === 'sankey' ? splitSankeyLabel(row.label) : null;

                        return (
                          <tr key={row.id}>
                            {draft.kind === 'sankey' && sankeyParts ? (
                              <>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={sankeyParts.source}
                                    aria-label={`Source stage for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, {
                                        label: `${e.target.value} -> ${sankeyParts.target}`,
                                      })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={sankeyParts.target}
                                    aria-label={`Target stage for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, {
                                        label: `${sankeyParts.source} -> ${e.target.value}`,
                                      })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value}
                                    aria-label={`Flow count for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                              </>
                            ) : draft.kind === 'simplex3d' ? (
                              <>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.label}
                                    aria-label={`Row label for ${row.label}`}
                                    onChange={(e) => updateRow(row.id, { label: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='0.01'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.x ?? 0.34}
                                    aria-label={`p1 for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { x: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='0.01'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value}
                                    aria-label={`p2 for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='0.01'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value2 ?? 0.33}
                                    aria-label={`p3 for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value2: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                              </>
                            ) : draft.kind === 'km' || draft.kind === 'dca' ? (
                              <>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.label}
                                    aria-label={`Row label for ${row.label}`}
                                    onChange={(e) => updateRow(row.id, { label: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.x ?? 0}
                                    aria-label={`X value for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { x: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value}
                                    aria-label={`Estimate for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value2 ?? ''}
                                    aria-label={`Comparator for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, {
                                        value2:
                                          e.target.value === '' ? undefined : Number(e.target.value),
                                      })
                                    }
                                  />
                                </td>
                              </>
                            ) : draft.kind === 'roc' ||
                              draft.kind === 'scatter' ||
                              draft.kind === 'manhattan' ? (
                              <>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.label}
                                    aria-label={`Row label for ${row.label}`}
                                    onChange={(e) => updateRow(row.id, { label: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.x ?? 0}
                                    aria-label={`X value for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { x: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value}
                                    aria-label={`Estimate for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                              </>
                            ) : draft.kind === 'upset' ? (
                              <>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.label}
                                    aria-label={`Row label for ${row.label}`}
                                    onChange={(e) => updateRow(row.id, { label: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='1'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value}
                                    aria-label={`Estimate for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='1'
                                    min={1}
                                    max={6}
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.low ?? 1}
                                    aria-label={`Set degree for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { low: Number(e.target.value) || 1 })
                                    }
                                  />
                                </td>
                              </>
                            ) : (
                              <>
                                <td>
                                  <input
                                    type='text'
                                    className={`${styles.cellInput} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.label}
                                    aria-label={`Row label for ${row.label}`}
                                    onChange={(e) => updateRow(row.id, { label: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.value}
                                    aria-label={`Estimate for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, { value: Number(e.target.value) || 0 })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.low ?? ''}
                                    aria-label={`Low CI for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, {
                                        low:
                                          e.target.value === '' ? undefined : Number(e.target.value),
                                      })
                                    }
                                  />
                                </td>
                                <td>
                                  <input
                                    type='number'
                                    step='any'
                                    className={`${styles.cellNum} min-h-[44px] sm:min-h-[36px]`}
                                    value={row.high ?? ''}
                                    aria-label={`High CI for ${row.label}`}
                                    onChange={(e) =>
                                      updateRow(row.id, {
                                        high:
                                          e.target.value === '' ? undefined : Number(e.target.value),
                                      })
                                    }
                                  />
                                </td>
                              </>
                            )}
                            <td className={styles.cellCenter}>
                              <input
                                type='color'
                                value={visualTheme.rowColor(row, rowIdx)}
                                aria-label={`Color for ${row.label}`}
                                onChange={(e) => updateRow(row.id, { color: e.target.value })}
                                className='h-7 w-7 cursor-pointer rounded border border-[#c9c7dc] bg-white p-0.5'
                              />
                            </td>
                            <td className={styles.cellCenter}>
                              <input
                                type='checkbox'
                                checked={Boolean(row.highlight)}
                                aria-label={`Highlight ${row.label}`}
                                onChange={(e) => updateRow(row.id, { highlight: e.target.checked })}
                              />
                            </td>
                            <td>
                              <button
                                type='button'
                                className={styles.linkBtn}
                                onClick={() => removeRow(row.id)}
                                disabled={draft.rows.length <= 1}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <label className={styles.fieldStack}>
              <span className={styles.fieldLabel}>Manuscript figure caption</span>
              <textarea
                className={styles.input}
                rows={2}
                value={draft.caption}
                onChange={(event) => setDraft((prev) => ({ ...prev, caption: event.target.value }))}
              />
            </label>
          </div>
        </>
      )}
        </>
      )}
    </section>
  );
}
