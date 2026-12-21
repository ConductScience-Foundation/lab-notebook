'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  Plus,
  Printer,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  extractFigureFromText,
  FIGURE_FONT_LIST,
  FIGURE_PALETTE_LIST,
  JOURNAL_PRESET_LIST,
  type FigureFontId,
  type FigureKind,
  type FigurePaletteId,
  type FigureWidthMode,
  type JournalPresetId,
  type NotebookFigure,
} from './figureEngine';
import {
  applyComposerLayoutPreset,
  COMPOSER_LAYOUT_PRESETS,
  createComposerFromFigures,
  downloadComposerPng600Dpi,
  downloadComposerSvg,
  MM_TO_PX,
  openComposerPrintPdfSheet,
  renderComposerSvg,
  unifyComposerPanels,
  type ComposerDocument,
  type ComposerLayoutPresetId,
  type ComposerPanel,
} from '@/lib/labNotebook/composerEngine';
import styles from './conductVizSuite.module.css';

interface PublicationComposerProps {
  initialFigures?: NotebookFigure[];
  embedded?: boolean;
  onApplyFiguresToManuscript?: (figures: NotebookFigure[]) => void;
}

const STARTER_KINDS: ReadonlyArray<{ kind: FigureKind; label: string }> = [
  { kind: 'schematic', label: 'Biological schematic' },
  { kind: 'volcano', label: 'Volcano plot (DE)' },
  { kind: 'beeswarm', label: 'Beeswarm + IQR' },
  { kind: 'slopegraph', label: 'Paired slopegraph' },
  { kind: 'heatmap', label: 'Heatmap matrix' },
  { kind: 'ridge', label: 'Ridge density' },
  { kind: 'forest', label: 'Forest (95% CI)' },
  { kind: 'facet', label: 'Faceted multiples' },
];

function buildDefaultShowcaseFigures(): NotebookFigure[] {
  const figA = extractFigureFromText({
    title: 'Receptor signaling mechanism',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 1,
    preferredKind: 'schematic',
  });
  const figB = extractFigureFromText({
    title: 'Differential expression volcano plot',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 2,
    preferredKind: 'volcano',
  });
  const figC = extractFigureFromText({
    title: 'Individual response across treatment arms',
    abstractText: '',
    resultsText: '',
    checklistName: '',
    figureNumber: 3,
    preferredKind: 'beeswarm',
  });
  return [
    { ...figA, panelLabel: 'a', presetId: 'npj-digital-medicine' },
    { ...figB, panelLabel: 'b', presetId: 'npj-digital-medicine' },
    { ...figC, panelLabel: 'c', presetId: 'npj-digital-medicine' },
  ];
}

export function PublicationComposer({
  initialFigures,
  embedded = false,
  onApplyFiguresToManuscript,
}: PublicationComposerProps) {
  const [doc, setDoc] = useState<ComposerDocument>(() => {
    const seed = initialFigures && initialFigures.length > 0 ? initialFigures : buildDefaultShowcaseFigures();
    return createComposerFromFigures({
      figures: seed,
      presetId: seed[0]?.presetId || 'npj-digital-medicine',
      widthMode: 'double',
      title: seed[0]?.figureGroupTitle || 'Figure 1. Multi-panel mechanistic and statistical synthesis',
    });
  });
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(() => doc.panels[0]?.id || null);
  const [activeLayout, setActiveLayout] = useState<ComposerLayoutPresetId>(
    doc.panels.length === 3 ? 'hero-top-2-bottom' : 'grid-2x2'
  );
  const [notice, setNotice] = useState<string>('');
  const rasterInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const selectedPanel = useMemo(
    () => doc.panels.find((p) => p.id === selectedPanelId) || null,
    [doc.panels, selectedPanelId]
  );

  const renderedSvg = useMemo(() => renderComposerSvg(doc), [doc]);
  const px600W = Math.round((doc.artboardWidthMm / 25.4) * 600);
  const px600H = Math.round((doc.artboardHeightMm / 25.4) * 600);

  const handleApplyLayout = (layoutId: ComposerLayoutPresetId) => {
    setActiveLayout(layoutId);
    setDoc((prev) => applyComposerLayoutPreset(prev, layoutId));
    setNotice(`Reflowed ${doc.panels.length} panels into ${layoutId.replace(/-/g, ' ')}.`);
  };

  const handleUnify = (overrides?: Partial<ComposerDocument>) => {
    setDoc((prev) => unifyComposerPanels(prev, overrides));
    setNotice('Unified journal preset, font family, and colorblind-safe palette across all panels.');
  };

  const addStarterPanel = (kind: FigureKind) => {
    const fig = extractFigureFromText({
      title: `Panel ${String.fromCharCode(97 + doc.panels.length)}`,
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: doc.panels.length + 1,
      preferredKind: kind,
    });
    const newPanel: ComposerPanel = {
      id: `cp-${Date.now()}`,
      label: String.fromCharCode(97 + doc.panels.length),
      source: kind === 'schematic' ? 'schematic' : 'conductviz',
      xMm: 4,
      yMm: 14,
      widthMm: 82,
      heightMm: 62,
      figure: {
        ...fig,
        presetId: doc.presetId,
        paletteId: doc.paletteId,
        fontFamilyId: doc.fontFamilyId,
        fontScale: doc.fontScale,
      },
      panelTitle: fig.title,
    };
    setDoc((prev) => applyComposerLayoutPreset({ ...prev, panels: [...prev.panels, newPanel] }, activeLayout));
    setSelectedPanelId(newPanel.id);
    setNotice(`Added ${kind} panel to artboard.`);
  };

  const addExistingFigure = (fig: NotebookFigure) => {
    const newPanel: ComposerPanel = {
      id: `cp-${fig.id}-${Date.now()}`,
      label: fig.panelLabel || String.fromCharCode(97 + doc.panels.length),
      source: fig.kind === 'schematic' ? 'schematic' : 'conductviz',
      xMm: 4,
      yMm: 14,
      widthMm: 82,
      heightMm: 62,
      figure: { ...fig },
      panelTitle: fig.title,
    };
    setDoc((prev) => applyComposerLayoutPreset({ ...prev, panels: [...prev.panels, newPanel] }, activeLayout));
    setSelectedPanelId(newPanel.id);
    setNotice(`Added Figure ${fig.number} (${fig.title}) to composer.`);
  };

  const handleUploadRaster = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const newPanel: ComposerPanel = {
        id: `cp-raster-${Date.now()}`,
        label: String.fromCharCode(97 + doc.panels.length),
        source: 'raster',
        xMm: 4,
        yMm: 14,
        widthMm: 82,
        heightMm: 62,
        rasterDataUrl: dataUrl,
        rasterFilename: file.name,
        panelTitle: file.name.replace(/\.[^.]+$/, ''),
        scaleBarLabel: '50 um',
        scaleBarWidthPct: 18,
      };
      setDoc((prev) => applyComposerLayoutPreset({ ...prev, panels: [...prev.panels, newPanel] }, activeLayout));
      setSelectedPanelId(newPanel.id);
      setNotice(`Added raster image "${file.name}" with optional scale bar.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const updateSelectedPanel = (patch: Partial<ComposerPanel>) => {
    if (!selectedPanelId) return;
    setDoc((prev) => ({
      ...prev,
      panels: prev.panels.map((p) => (p.id === selectedPanelId ? { ...p, ...patch } : p)),
    }));
  };

  const removePanel = (panelId: string) => {
    setDoc((prev) => {
      const remaining = prev.panels.filter((p) => p.id !== panelId);
      return applyComposerLayoutPreset({ ...prev, panels: remaining }, activeLayout);
    });
    if (selectedPanelId === panelId) setSelectedPanelId(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const mmPerClientPxX = doc.artboardWidthMm / Math.max(1, rect.width);
    const mmPerClientPxY = doc.artboardHeightMm / Math.max(1, rect.height);
    const dxMm = (e.clientX - drag.startClientX) * mmPerClientPxX;
    const dyMm = (e.clientY - drag.startClientY) * mmPerClientPxY;
    const snap2 = (v: number) => Math.round(v / 2) * 2;

    setDoc((prev) => ({
      ...prev,
      panels: prev.panels.map((p) => {
        if (p.id !== drag.id) return p;
        if (drag.mode === 'move') {
          return {
            ...p,
            xMm: Math.max(2, Math.min(prev.artboardWidthMm - 24, snap2(drag.origX + dxMm))),
            yMm: Math.max(8, Math.min(prev.artboardHeightMm - 20, snap2(drag.origY + dyMm))),
          };
        }
        return {
          ...p,
          widthMm: Math.max(36, Math.min(prev.artboardWidthMm - p.xMm - 2, snap2(drag.origW + dxMm))),
          heightMm: Math.max(30, Math.min(240, snap2(drag.origH + dyMm))),
        };
      }),
    }));
  };

  const handleSaveBackToManuscript = () => {
    if (!onApplyFiguresToManuscript) return;
    const groupKey = doc.title.split('.')[0]?.trim() || 'Figure 1';
    const updatedFigs: NotebookFigure[] = doc.panels
      .filter((p): p is ComposerPanel & { figure: NotebookFigure } => Boolean(p.figure))
      .map((p) => ({
        ...p.figure,
        presetId: doc.presetId,
        paletteId: doc.paletteId,
        fontFamilyId: doc.fontFamilyId,
        fontScale: doc.fontScale,
        figureGroup: groupKey,
        figureGroupTitle: doc.title,
        panelLabel: p.label,
        customWidthPx: Math.round(p.widthMm * MM_TO_PX),
        customHeightPx: Math.round(p.heightMm * MM_TO_PX),
        updatedAt: new Date().toISOString(),
      }));
    if (updatedFigs.length === 0) {
      setNotice('Add at least one ConductViz or Schematic panel to sync back to your manuscript.');
      return;
    }
    onApplyFiguresToManuscript(updatedFigs);
    setNotice(`Synced ${updatedFigs.length} harmonized panels back to Lab Notebook.`);
  };

  return (
    <div className={embedded ? styles.workbenchEmbedded : styles.workbench}>
      {/* Left Rail: Panels & Layouts */}
      <aside className={styles.leftRail} aria-label='Composer panels and layouts'>
        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>Layout presets</h3>
          <div className={styles.actionList}>
            {COMPOSER_LAYOUT_PRESETS.map((lp) => (
              <button
                key={lp.id}
                type='button'
                className={`${styles.actionRowBtn} ${activeLayout === lp.id ? styles.actionRowBtnActive : ''}`}
                onClick={() => handleApplyLayout(lp.id)}
              >
                <span>
                  <LayoutGrid size={13} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                  {lp.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>Add micrograph, gel, or blot</h3>
          <p className={styles.railHint}>
            Combine wet-lab PNG/JPG/SVG images with live vector charts on one journal sheet.
          </p>
          <input
            ref={rasterInputRef}
            type='file'
            accept='image/png,image/jpeg,image/webp,image/svg+xml'
            style={{ display: 'none' }}
            onChange={handleUploadRaster}
          />
          <button
            type='button'
            className={styles.toolBtn}
            onClick={() => rasterInputRef.current?.click()}
          >
            <Upload size={14} />
            Upload raster panel
          </button>
        </div>

        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>Add vector panel</h3>
          <div className={styles.actionList}>
            {STARTER_KINDS.map((item) => (
              <button
                key={item.kind}
                type='button'
                className={styles.actionRowBtn}
                onClick={() => addStarterPanel(item.kind)}
              >
                <span>{item.label}</span>
                <Plus size={14} />
              </button>
            ))}
          </div>
        </div>

        {initialFigures && initialFigures.length > 0 && (
          <div className={styles.railSection}>
            <h3 className={styles.railHeading}>Manuscript figures</h3>
            <div className={styles.actionList}>
              {initialFigures.map((fig) => (
                <button
                  key={fig.id}
                  type='button'
                  className={styles.actionRowBtn}
                  onClick={() => addExistingFigure(fig)}
                >
                  <span>Fig. {fig.number}: {fig.title.slice(0, 20)}</span>
                  <Plus size={14} />
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Center Artboard Stage */}
      <section className={styles.stageColumn} aria-label='Multi-panel journal artboard'>
        <div className={styles.stageToolbar}>
          <div className={styles.toolbarGroup} style={{ flex: '1 1 240px' }}>
            <input
              type='text'
              aria-label='Composite figure title'
              className={styles.inputField}
              style={{ maxWidth: 360 }}
              value={doc.title}
              onChange={(e) => setDoc((prev) => ({ ...prev, title: e.target.value }))}
              placeholder='Composite figure title'
            />
            <button type='button' className={styles.toolBtn} onClick={() => handleUnify()}>
              <Wand2 size={14} />
              Unify style
            </button>
          </div>

          <div className={styles.toolbarGroup}>
            <button type='button' className={styles.toolBtn} onClick={() => downloadComposerSvg(doc)}>
              <Download size={14} />
              SVG (mm)
            </button>
            <button type='button' className={styles.toolBtn} onClick={() => downloadComposerPng600Dpi(doc)}>
              <Download size={14} />
              600 DPI PNG
            </button>
            <button type='button' className={styles.toolBtn} onClick={() => openComposerPrintPdfSheet(doc)}>
              <Printer size={14} />
              Vector PDF
            </button>
            {onApplyFiguresToManuscript && (
              <button type='button' className={styles.toolBtnPrimary} onClick={handleSaveBackToManuscript}>
                <BookOpen size={14} />
                Sync to Lab Notebook
              </button>
            )}
          </div>
        </div>

        <div
          className={styles.canvasViewport}
          onPointerMove={handlePointerMove}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerLeave={() => {
            dragRef.current = null;
          }}
        >
          <div
            ref={stageRef}
            className={styles.artboardFrame}
            style={{ width: '100%', maxWidth: Math.min(760, Math.round(doc.artboardWidthMm * MM_TO_PX)) }}
          >
            <div className={styles.artboardSvg} dangerouslySetInnerHTML={{ __html: renderedSvg }} />

            {doc.panels.map((panel) => {
              const isSelected = panel.id === selectedPanelId;
              return (
                <div
                  key={panel.id}
                  role='button'
                  tabIndex={0}
                  aria-label={`Panel ${panel.label}`}
                  className={`${styles.composerPanelBox} ${isSelected ? styles.composerPanelBoxSelected : ''}`}
                  style={{
                    left: `${(panel.xMm / doc.artboardWidthMm) * 100}%`,
                    top: `${(panel.yMm / doc.artboardHeightMm) * 100}%`,
                    width: `${(panel.widthMm / doc.artboardWidthMm) * 100}%`,
                    height: `${(panel.heightMm / doc.artboardHeightMm) * 100}%`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedPanelId(panel.id);
                    dragRef.current = {
                      id: panel.id,
                      mode: 'move',
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: panel.xMm,
                      origY: panel.yMm,
                      origW: panel.widthMm,
                      origH: panel.heightMm,
                    };
                  }}
                >
                  {isSelected && (
                    <div
                      className={styles.resizeHandle}
                      title='Drag to resize figsize in mm (re-renders axes without stretching text)'
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          id: panel.id,
                          mode: 'resize',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: panel.xMm,
                          origY: panel.yMm,
                          origW: panel.widthMm,
                          origH: panel.heightMm,
                        };
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {notice && <p className={styles.railHint}>{notice}</p>}
        </div>

        <div className={styles.statusBar}>
          <span className={styles.statusOk}>
            <ShieldCheck size={15} />
            Model-based figsize resizing locked to journal font floor
          </span>
          <span>
            {doc.artboardWidthMm} x {doc.artboardHeightMm} mm · 600 DPI export: {px600W} x {px600H} px ·{' '}
            {doc.panels.length} panels
          </span>
        </div>
      </section>

      {/* Right Rail: Journal Spec & Selected Panel */}
      <aside className={styles.rightRail} aria-label='Journal artboard and panel inspector'>
        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>
            <Sliders size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
            Journal specification
          </h3>

          <label className={styles.fieldLabel}>
            Target journal preset
            <select
              className={styles.selectField}
              value={doc.presetId}
              onChange={(e) => handleUnify({ presetId: e.target.value as JournalPresetId })}
            >
              {JOURNAL_PRESET_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <div className={styles.fieldRow}>
            <label className={styles.fieldLabel}>
              Column width
              <select
                className={styles.selectField}
                value={doc.widthMode}
                onChange={(e) => handleUnify({ widthMode: e.target.value as FigureWidthMode })}
              >
                <option value='double'>Double column</option>
                <option value='single'>Single column</option>
              </select>
            </label>
            <label className={styles.fieldLabel}>
              Panel labels
              <select
                className={styles.selectField}
                value={doc.panelLabelStyle}
                onChange={(e) =>
                  handleUnify({ panelLabelStyle: e.target.value as 'lowercase-bold' | 'uppercase-bold' })
                }
              >
                <option value='lowercase-bold'>a, b, c (Nature)</option>
                <option value='uppercase-bold'>A, B, C (JAMA)</option>
              </select>
            </label>
          </div>

          <label className={styles.fieldLabel}>
            Unified color palette
            <select
              className={styles.selectField}
              value={doc.paletteId}
              onChange={(e) => handleUnify({ paletteId: e.target.value as FigurePaletteId })}
            >
              {FIGURE_PALETTE_LIST.map((pal) => (
                <option key={pal.id} value={pal.id}>
                  {pal.label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.fieldLabel}>
            Unified font family
            <select
              className={styles.selectField}
              value={doc.fontFamilyId}
              onChange={(e) => handleUnify({ fontFamilyId: e.target.value as FigureFontId })}
            >
              {FIGURE_FONT_LIST.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.fieldLabel}>
            Artboard height ({doc.artboardHeightMm} mm)
            <input
              type='range'
              min={70}
              max={240}
              step={4}
              value={doc.artboardHeightMm}
              onChange={(e) => setDoc((prev) => ({ ...prev, artboardHeightMm: Number(e.target.value) }))}
            />
          </label>
        </div>

        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>
            {selectedPanel ? `Panel ${selectedPanel.label} geometry` : 'Select a panel'}
          </h3>

          {selectedPanel ? (
            <>
              <div className={styles.fieldRow}>
                <label className={styles.fieldLabel}>
                  Panel letter
                  <input
                    type='text'
                    className={styles.inputField}
                    maxLength={4}
                    value={selectedPanel.label}
                    onChange={(e) => updateSelectedPanel({ label: e.target.value })}
                  />
                </label>
                <label className={styles.fieldLabel}>
                  Source
                  <input
                    type='text'
                    className={styles.inputField}
                    value={selectedPanel.source}
                    disabled
                  />
                </label>
              </div>

              <div className={styles.fieldRow}>
                <label className={styles.fieldLabel}>
                  Width (mm)
                  <input
                    type='number'
                    className={styles.inputField}
                    min={36}
                    max={doc.artboardWidthMm}
                    value={Math.round(selectedPanel.widthMm)}
                    onChange={(e) =>
                      updateSelectedPanel({ widthMm: Math.max(36, Number(e.target.value) || 60) })
                    }
                  />
                </label>
                <label className={styles.fieldLabel}>
                  Height (mm)
                  <input
                    type='number'
                    className={styles.inputField}
                    min={30}
                    max={220}
                    value={Math.round(selectedPanel.heightMm)}
                    onChange={(e) =>
                      updateSelectedPanel({ heightMm: Math.max(30, Number(e.target.value) || 50) })
                    }
                  />
                </label>
              </div>

              {selectedPanel.source === 'raster' && (
                <>
                  <label className={styles.fieldLabel}>
                    <ImageIcon size={13} style={{ display: 'inline', marginRight: 5, verticalAlign: -2 }} />
                    Scale bar label
                    <input
                      type='text'
                      className={styles.inputField}
                      value={selectedPanel.scaleBarLabel || ''}
                      onChange={(e) => updateSelectedPanel({ scaleBarLabel: e.target.value })}
                      placeholder='50 um (leave blank to hide)'
                    />
                  </label>
                  <label className={styles.fieldLabel}>
                    Scale bar width ({selectedPanel.scaleBarWidthPct ?? 18}%)
                    <input
                      type='range'
                      min={8}
                      max={40}
                      value={selectedPanel.scaleBarWidthPct ?? 18}
                      onChange={(e) =>
                        updateSelectedPanel({ scaleBarWidthPct: Number(e.target.value) })
                      }
                    />
                  </label>
                </>
              )}

              <button
                type='button'
                className={styles.toolBtnDanger}
                onClick={() => removePanel(selectedPanel.id)}
              >
                <Trash2 size={14} />
                Remove panel {selectedPanel.label}
              </button>
            </>
          ) : (
            <p className={styles.railHint}>
              Click any panel on the artboard to drag it or resize its physical millimeter dimensions.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
