'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Plus,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_PRISMA_DATA,
  downloadFigurePng,
  downloadFigureSvg,
  extractFigureFromText,
  FIGURE_FONT_LIST,
  FIGURE_PALETTE_LIST,
  JOURNAL_PRESET_LIST,
  parseCsvToFigureRows,
  renderFigureSvg,
  runFigureQualityGate,
  type FigureFontId,
  type FigureKind,
  type FigurePaletteId,
  type JournalPresetId,
  type NotebookFigure,
} from './figureEngine';
import {
  DEFAULT_GRAMMAR_SPEC,
  GRAMMAR_RECIPE_PRESETS,
  type ConductVizGrammarSpec,
  type GrammarMarkType,
} from '@/lib/labNotebook/grammarEngine';
import {
  createDefaultSchematicScene,
  queueConductVizBundleForLabNotebook,
  type SchematicScene,
} from '@/lib/labNotebook/schematicEngine';
import { VISUAL_CATALOG } from '@/lib/labNotebook/visualRecommendationEngine';
import { SchematicStudio } from './SchematicStudio';
import { PublicationComposer } from './PublicationComposer';
import styles from './conductVizSuite.module.css';

export type ConductVizTabId = 'charts' | 'schematics' | 'composer';

interface ConductVizStudioProps {
  initialTab?: ConductVizTabId;
}

const CHART_KINDS = VISUAL_CATALOG.filter((entry) => entry.kind !== 'schematic');

function buildStarterChart(kind: FigureKind = 'volcano'): NotebookFigure {
  return extractFigureFromText({
    title: 'Differential expression volcano plot',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 1,
    preferredKind: kind,
  });
}

function buildStarterTray(): NotebookFigure[] {
  const schematicFig = extractFigureFromText({
    title: 'Ligand-gated receptor signaling cascade',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 1,
    preferredKind: 'schematic',
  });
  const volcanoFig = extractFigureFromText({
    title: 'Differential expression volcano plot',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 2,
    preferredKind: 'volcano',
  });
  const beeswarmFig = extractFigureFromText({
    title: 'Individual-level biomarker response by treatment arm',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 3,
    preferredKind: 'beeswarm',
  });
  return [
    { ...schematicFig, panelLabel: 'a', presetId: 'npj-digital-medicine' },
    { ...volcanoFig, panelLabel: 'b', presetId: 'npj-digital-medicine' },
    { ...beeswarmFig, panelLabel: 'c', presetId: 'npj-digital-medicine' },
  ];
}

export function ConductVizStudio({ initialTab = 'charts' }: ConductVizStudioProps) {
  const [activeTab, setActiveTab] = useState<ConductVizTabId>(initialTab);
  const [chartDraft, setChartDraft] = useState<NotebookFigure>(() => ({
    ...buildStarterChart('volcano'),
    presetId: 'npj-digital-medicine',
  }));
  const [schematicDraft, setSchematicDraft] = useState<SchematicScene>(() =>
    createDefaultSchematicScene('Ligand-gated receptor signaling cascade')
  );
  const [sheetFigures, setSheetFigures] = useState<NotebookFigure[]>(() => buildStarterTray());
  const [composerVersion, setComposerVersion] = useState(0);
  const [csvDraft, setCsvDraft] = useState('');
  const [notice, setNotice] = useState('');

  const chartSvg = useMemo(() => renderFigureSvg(chartDraft), [chartDraft]);
  const chartGates = useMemo(() => runFigureQualityGate(chartDraft), [chartDraft]);
  const passedGates = chartGates.filter((g) => g.passed).length;

  const switchChartKind = (nextKind: FigureKind) => {
    const fresh = extractFigureFromText({
      title: chartDraft.title,
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: chartDraft.number,
      preferredKind: nextKind,
    });
    setChartDraft((prev) => ({
      ...fresh,
      id: prev.id,
      presetId: prev.presetId,
      paletteId: prev.paletteId,
      fontFamilyId: prev.fontFamilyId,
      widthMode: prev.widthMode,
    }));
  };

  const applyPastedCsv = () => {
    const parsed = parseCsvToFigureRows(csvDraft);
    if (parsed.length === 0) {
      setNotice('Paste at least two comma- or tab-separated rows (e.g., Label, Value, Low, High).');
      return;
    }
    setChartDraft((prev) => ({ ...prev, rows: parsed, updatedAt: new Date().toISOString() }));
    setNotice(`Loaded ${parsed.length} rows into ${chartDraft.kind} chart.`);
  };

  const sendChartToSheet = () => {
    const panelLetter = String.fromCharCode(97 + (sheetFigures.length % 26));
    const cloned: NotebookFigure = {
      ...chartDraft,
      id: `cv-panel-${Date.now()}`,
      number: sheetFigures.length + 1,
      panelLabel: panelLetter,
      updatedAt: new Date().toISOString(),
    };
    setSheetFigures((prev) => [...prev, cloned]);
    setComposerVersion((v) => v + 1);
    setActiveTab('composer');
    setNotice(`Added "${cloned.title}" as Panel ${panelLetter} in Multi-Panel Sheet.`);
  };

  const sendSchematicToSheet = (scene: SchematicScene, caption: string) => {
    const panelLetter = String.fromCharCode(97 + (sheetFigures.length % 26));
    const fig: NotebookFigure = {
      id: `cv-sch-${Date.now()}`,
      number: sheetFigures.length + 1,
      kind: 'schematic',
      presetId: chartDraft.presetId,
      widthMode: 'double',
      title: scene.title || 'Biological mechanism schematic',
      xAxisLabel: '',
      yAxisLabel: '',
      nullLine: 0,
      caption,
      rows: [],
      prisma: { ...DEFAULT_PRISMA_DATA },
      schematic: JSON.parse(JSON.stringify(scene)),
      panelLabel: panelLetter,
      updatedAt: new Date().toISOString(),
    };
    setSheetFigures((prev) => [...prev, fig]);
    setComposerVersion((v) => v + 1);
    setActiveTab('composer');
    setNotice(`Added "${fig.title}" as Panel ${panelLetter} in Multi-Panel Sheet.`);
  };

  const openBundleInLabNotebook = (figs: NotebookFigure[]) => {
    queueConductVizBundleForLabNotebook(figs);
    window.location.href = '/lab-notebook?importConductViz=1';
  };

  return (
    <div>
      {/* Unified ConductViz Workspace Switcher */}
      <div className={styles.studioLayerBar} style={{ margin: '0 24px', marginTop: 14 }}>
        <div
          className={styles.segmented}
          role='tablist'
          aria-label='ConductViz integrated workspace'
          style={{ maxWidth: 620, width: '100%' }}
        >
          <button
            type='button'
            role='tab'
            aria-selected={activeTab === 'charts'}
            className={`${styles.segmentedBtn} ${activeTab === 'charts' ? styles.segmentedBtnActive : ''}`}
            onClick={() => setActiveTab('charts')}
          >
            1. Charts &amp; Grammar
          </button>
          <button
            type='button'
            role='tab'
            aria-selected={activeTab === 'schematics'}
            className={`${styles.segmentedBtn} ${activeTab === 'schematics' ? styles.segmentedBtnActive : ''}`}
            onClick={() => setActiveTab('schematics')}
          >
            2. Biological Schematics
          </button>
          <button
            type='button'
            role='tab'
            aria-selected={activeTab === 'composer'}
            className={`${styles.segmentedBtn} ${activeTab === 'composer' ? styles.segmentedBtnActive : ''}`}
            onClick={() => setActiveTab('composer')}
          >
            3. Multi-Panel Sheet ({sheetFigures.length})
          </button>
        </div>
        <span className={styles.railHint}>
          Build charts and CC0 schematics, send them to the Multi-Panel Sheet, and export journal-ready 600-DPI files.
        </span>
      </div>

      {activeTab === 'charts' && (
        <div className={styles.workbench} style={{ marginTop: 14 }}>
          {/* Left Rail: 20 Statistical & Grammar Chart Kernels */}
          <aside className={styles.leftRail} aria-label='Statistical and grammar chart types'>
            <div className={styles.railSection}>
              <h2 className={styles.railHeading}>Statistical &amp; grammar charts</h2>
              <p className={styles.railHint}>
                20 publication kernels locked to 42 journal presets and colorblind-safe palettes.
              </p>
              <div className={styles.actionList}>
                {CHART_KINDS.map((entry) => (
                  <button
                    key={entry.kind}
                    type='button'
                    className={`${styles.actionRowBtn} ${chartDraft.kind === entry.kind ? styles.actionRowBtnActive : ''}`}
                    onClick={() => switchChartKind(entry.kind)}
                  >
                    <span>{entry.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.railSection}>
              <h3 className={styles.railHeading}>Paste CSV or TSV data</h3>
              <textarea
                className={styles.textareaField}
                rows={4}
                value={csvDraft}
                onChange={(e) => setCsvDraft(e.target.value)}
                placeholder={'Label, Value, Low, High\nArm A, 78.4, 73.2, 83.6\nArm B, 62.1, 57.0, 67.2'}
                aria-label='Paste CSV or TSV data rows'
              />
              <button type='button' className={styles.toolBtn} onClick={applyPastedCsv}>
                Load rows into chart
              </button>
            </div>
          </aside>

          {/* Center Canvas: Live Vector Preview & Grammar Controls */}
          <section className={styles.stageColumn} aria-label='Chart preview workspace'>
            <div className={styles.stageToolbar}>
              <div className={styles.toolbarGroup} style={{ flex: '1 1 220px' }}>
                <input
                  type='text'
                  aria-label='Chart title'
                  className={styles.inputField}
                  style={{ maxWidth: 360 }}
                  value={chartDraft.title}
                  onChange={(e) => setChartDraft((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder='Figure title'
                />
              </div>
              <div className={styles.toolbarGroup}>
                <button type='button' className={styles.toolBtn} onClick={() => downloadFigureSvg(chartDraft)}>
                  <Download size={14} />
                  SVG
                </button>
                <button type='button' className={styles.toolBtn} onClick={() => downloadFigurePng(chartDraft)}>
                  <Download size={14} />
                  600 DPI PNG
                </button>
                <button type='button' className={styles.toolBtn} onClick={sendChartToSheet}>
                  <Plus size={14} />
                  Add to Multi-Panel Sheet
                </button>
                <button
                  type='button'
                  className={styles.toolBtnPrimary}
                  onClick={() => openBundleInLabNotebook([chartDraft])}
                >
                  <BookOpen size={14} />
                  Open in Lab Notebook
                </button>
              </div>
            </div>

            <div className={styles.canvasViewport}>
              <div className={styles.artboardFrame} style={{ width: '100%', maxWidth: 740, padding: 12 }}>
                <div className={styles.artboardSvg} dangerouslySetInnerHTML={{ __html: chartSvg }} />
              </div>

              {(chartDraft.kind === 'grammar' || chartDraft.kind === 'volcano') && (
                <div className={styles.grammarDrawer} style={{ width: '100%', maxWidth: 740 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: '0.875rem', color: '#111827' }}>
                      {chartDraft.kind === 'volcano' ? 'Volcano cutoffs' : 'Grammar-of-Graphics spec'}
                    </strong>
                    {chartDraft.kind === 'grammar' && (
                      <div className={styles.toolbarGroup}>
                        {GRAMMAR_RECIPE_PRESETS.map((recipe) => (
                          <button
                            key={recipe.id}
                            type='button'
                            className={styles.toolBtn}
                            onClick={() =>
                              setChartDraft((prev) => ({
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
                  {chartDraft.kind === 'volcano' ? (
                    <div className={styles.fieldRow}>
                      <label className={styles.fieldLabel}>
                        |log2 fold change| cutoff
                        <input
                          type='number'
                          step='0.25'
                          min='0.25'
                          className={styles.inputField}
                          value={chartDraft.grammarSpec?.logFCThreshold ?? 1.0}
                          onChange={(e) =>
                            setChartDraft((prev) => ({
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
                      <label className={styles.fieldLabel}>
                        -log10(P) cutoff (1.30 = P 0.05)
                        <input
                          type='number'
                          step='0.1'
                          min='0.5'
                          className={styles.inputField}
                          value={chartDraft.grammarSpec?.pValueThreshold ?? 1.301}
                          onChange={(e) =>
                            setChartDraft((prev) => ({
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
                    <div className={styles.fieldRow}>
                      <label className={styles.fieldLabel}>
                        Mark geometry
                        <select
                          className={styles.selectField}
                          value={chartDraft.grammarSpec?.mark || 'lollipop'}
                          onChange={(e) =>
                            setChartDraft((prev) => ({
                              ...prev,
                              grammarSpec: {
                                ...DEFAULT_GRAMMAR_SPEC,
                                ...(prev.grammarSpec || {}),
                                mark: e.target.value as GrammarMarkType,
                              },
                            }))
                          }
                        >
                          <option value='lollipop'>Lollipop</option>
                          <option value='bar'>Bar</option>
                          <option value='point'>Scatter point</option>
                          <option value='line'>Line</option>
                          <option value='area'>Area curve</option>
                        </select>
                      </label>
                      <label className={styles.fieldLabel}>
                        Sort order
                        <select
                          className={styles.selectField}
                          value={chartDraft.grammarSpec?.sortY || 'desc'}
                          onChange={(e) =>
                            setChartDraft((prev) => ({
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
                          <option value='none'>Original</option>
                        </select>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {notice && <p className={styles.railHint}>{notice}</p>}
            </div>

            <div className={styles.statusBar}>
              <span className={styles.statusOk}>
                <ShieldCheck size={15} />
                {passedGates}/{chartGates.length} ConductViz journal print gates passed
              </span>
              <span>{chartDraft.rows.length} plotted rows · Pure vector SVG</span>
            </div>
          </section>

          {/* Right Rail: Journal Style & Axes */}
          <aside className={styles.rightRail} aria-label='Journal preset and axis settings'>
            <div className={styles.railSection}>
              <h3 className={styles.railHeading}>
                <Sliders size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                Journal style
              </h3>
              <label className={styles.fieldLabel}>
                Journal destination
                <select
                  className={styles.selectField}
                  value={chartDraft.presetId}
                  onChange={(e) =>
                    setChartDraft((prev) => ({ ...prev, presetId: e.target.value as JournalPresetId }))
                  }
                >
                  {JOURNAL_PRESET_LIST.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.fieldLabel}>
                Color palette
                <select
                  className={styles.selectField}
                  value={chartDraft.paletteId || 'journal-default'}
                  onChange={(e) =>
                    setChartDraft((prev) => ({ ...prev, paletteId: e.target.value as FigurePaletteId }))
                  }
                >
                  {FIGURE_PALETTE_LIST.map((pal) => (
                    <option key={pal.id} value={pal.id}>
                      {pal.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.fieldLabel}>
                Font family
                <select
                  className={styles.selectField}
                  value={chartDraft.fontFamilyId || 'journal-default'}
                  onChange={(e) =>
                    setChartDraft((prev) => ({ ...prev, fontFamilyId: e.target.value as FigureFontId }))
                  }
                >
                  {FIGURE_FONT_LIST.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.fieldLabel}>
                X-axis label
                <input
                  type='text'
                  className={styles.inputField}
                  value={chartDraft.xAxisLabel}
                  onChange={(e) => setChartDraft((prev) => ({ ...prev, xAxisLabel: e.target.value }))}
                />
              </label>

              <label className={styles.fieldLabel}>
                Y-axis label
                <input
                  type='text'
                  className={styles.inputField}
                  value={chartDraft.yAxisLabel}
                  onChange={(e) => setChartDraft((prev) => ({ ...prev, yAxisLabel: e.target.value }))}
                />
              </label>
            </div>
          </aside>
        </div>
      )}

      {activeTab === 'schematics' && (
        <div style={{ marginTop: 14 }}>
          <SchematicStudio
            embedded={false}
            initialScene={schematicDraft}
            availableFigures={sheetFigures}
            onChangeScene={setSchematicDraft}
            onAddToSheet={sendSchematicToSheet}
          />
        </div>
      )}

      {activeTab === 'composer' && (
        <div style={{ marginTop: 14 }}>
          <PublicationComposer
            key={composerVersion}
            embedded={false}
            initialFigures={sheetFigures}
            onApplyFiguresToManuscript={openBundleInLabNotebook}
          />
        </div>
      )}
    </div>
  );
}
