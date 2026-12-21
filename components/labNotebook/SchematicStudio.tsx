'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  Circle,
  Copy,
  Download,
  Plus,
  Redo2,
  RotateCw,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildSchematicCredits,
  createDefaultSchematicScene,
  fetchBioSketcherCatalog,
  fetchBioSketcherIconSvg,
  getBuiltinFallbackCatalog,
  queueSchematicForLabNotebook,
  renderSchematicSvg,
  SCHEMATIC_LICENSES,
  SCHEMATIC_TEMPLATES,
  searchBioSketcherCatalog,
  type BioSketcherCatalog,
  type BioSketcherIconMeta,
  type BiologicalBrushKind,
  type ConnectorStyleKind,
  type SchematicElement,
  type SchematicScene,
} from '@/lib/labNotebook/schematicEngine';
import { renderFigureSvg, type NotebookFigure } from './figureEngine';
import styles from './conductVizSuite.module.css';

interface SchematicStudioProps {
  initialScene?: SchematicScene;
  embedded?: boolean;
  availableFigures?: NotebookFigure[];
  onChangeScene?: (scene: SchematicScene) => void;
  onSaveToManuscript?: (scene: SchematicScene, caption: string) => void;
  onAddToSheet?: (scene: SchematicScene, caption: string) => void;
}

const TINT_SWATCHES = [
  { label: 'Original', hex: '' },
  { label: 'Indigo', hex: '#4F46E5' },
  { label: 'Ocean', hex: '#0072B2' },
  { label: 'Teal', hex: '#0D9488' },
  { label: 'Amber', hex: '#D97706' },
  { label: 'Crimson', hex: '#DC2626' },
  { label: 'Slate', hex: '#334155' },
];

const BRUSH_ITEMS: ReadonlyArray<{
  kind: BiologicalBrushKind;
  label: string;
  detail: string;
  color: string;
  secondary?: string;
}> = [
  { kind: 'lipid-bilayer', label: 'Lipid bilayer', detail: 'Phospholipid double layer', color: '#0284C7' },
  { kind: 'membrane', label: 'Cell membrane', detail: 'Curved organelle boundary', color: '#0D9488' },
  { kind: 'dna-helix', label: 'DNA double helix', detail: 'Base-paired twin strands', color: '#2563EB', secondary: '#EA580C' },
  { kind: 'rna-strand', label: 'RNA transcript', detail: 'Single-stranded backbone', color: '#0D9488' },
  { kind: 'actin', label: 'Actin filament', detail: 'Beaded cytoskeletal strand', color: '#D97706', secondary: '#F59E0B' },
  { kind: 'microtubule', label: 'Microtubule', detail: 'Dual protofilament track', color: '#4F46E5', secondary: '#818CF8' },
];

const CONNECTOR_STYLES: ReadonlyArray<{ kind: ConnectorStyleKind; label: string }> = [
  { kind: 'activation', label: 'Activation (->)' },
  { kind: 'inhibition', label: 'Inhibition (-|)' },
  { kind: 'catalysis', label: 'Catalysis (-o)' },
  { kind: 'transport', label: 'Transport (-->)' },
  { kind: 'bidirectional', label: 'Bidirectional (<->)' },
];

export function SchematicStudio({
  initialScene,
  embedded = false,
  availableFigures = [],
  onChangeScene,
  onSaveToManuscript,
  onAddToSheet,
}: SchematicStudioProps) {
  const [scene, setScene] = useState<SchematicScene>(() =>
    initialScene ? JSON.parse(JSON.stringify(initialScene)) : createDefaultSchematicScene()
  );
  const [history, setHistory] = useState<SchematicScene[]>([]);
  const [future, setFuture] = useState<SchematicScene[]>([]);
  const [leftTab, setLeftTab] = useState<'icons' | 'brushes' | 'templates'>('icons');
  const [catalog, setCatalog] = useState<BioSketcherCatalog>(() => getBuiltinFallbackCatalog());
  const [catalogStatus, setCatalogStatus] = useState<string>('Loading ConductViz icon library...');
  const [query, setQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [includeCommunityCcBy, setIncludeCommunityCcBy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [addingIconId, setAddingIconId] = useState<string | null>(null);
  const [connFromId, setConnFromId] = useState<string>('');
  const [connToId, setConnToId] = useState<string>('');
  const [connStyle, setConnStyle] = useState<ConnectorStyleKind>('activation');
  const [connLabel, setConnLabel] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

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
  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetchBioSketcherCatalog().then((loaded) => {
      if (!active) return;
      setCatalog(loaded);
      const cc0Count = loaded.icons.filter((i) => i.license === 'cc0' || i.license === 'pd').length;
      const allSafeCount = loaded.icons.filter((i) => !i.sharealike).length;
      setCatalogStatus(
        loaded.remoteLoaded
          ? `${cc0Count.toLocaleString()} CC0 zero-credit icons (${allSafeCount.toLocaleString()} with community CC-BY)`
          : `${cc0Count} built-in ConductScience CC0 icons ready`
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const commitScene = (updater: (prev: SchematicScene) => SchematicScene) => {
    setScene((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      onChangeScene?.(next);
      return next;
    });
  };

  const updateSceneDirect = (updater: (prev: SchematicScene) => SchematicScene) => {
    setScene((prev) => {
      const next = updater(prev);
      onChangeScene?.(next);
      return next;
    });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [scene, ...f.slice(0, 24)]);
    setScene(previous);
    onChangeScene?.(previous);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), scene]);
    setScene(next);
    onChangeScene?.(next);
  };

  const filteredIcons = useMemo(
    () =>
      searchBioSketcherCatalog(catalog, query, {
        topic: selectedTopic,
        excludeShareAlike: true,
        cc0Only: !includeCommunityCcBy,
        limit: 48,
      }),
    [catalog, query, selectedTopic, includeCommunityCcBy]
  );

  const selectedElement = useMemo(
    () => scene.elements.find((el) => el.id === selectedId) || null,
    [scene.elements, selectedId]
  );

  const credits = useMemo(() => buildSchematicCredits(scene), [scene]);
  const renderedSvg = useMemo(() => renderSchematicSvg(scene), [scene]);

  const addIconToCanvas = async (icon: BioSketcherIconMeta) => {
    setAddingIconId(icon.id);
    try {
      const { body, viewBox } = await fetchBioSketcherIconSvg(icon, catalog.baseUrl);
      const id = `el-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const offset = (scene.elements.length % 6) * 24;
      const newEl: SchematicElement = {
        id,
        type: 'icon',
        x: 110 + offset,
        y: 96 + (offset % 120),
        width: 88,
        height: 88,
        label: icon.name,
        svgBody: body,
        svgViewBox: viewBox,
        iconMeta: {
          name: icon.name,
          author: icon.author,
          license: icon.license,
          licenseName: SCHEMATIC_LICENSES[icon.license]?.name || icon.license,
          licenseUrl: SCHEMATIC_LICENSES[icon.license]?.url || '',
          source: icon.source,
          file: icon.file,
          attributionRequired: icon.attributionRequired,
        },
      };
      commitScene((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
      setSelectedId(id);
      setNotice(`Added "${icon.name}" (${SCHEMATIC_LICENSES[icon.license]?.name || icon.license}).`);
    } catch {
      setNotice(`Could not load "${icon.name}" from the icon library. Check your network connection.`);
    } finally {
      setAddingIconId(null);
    }
  };

  const addBrushToCanvas = (kind: BiologicalBrushKind, color: string, secondary?: string) => {
    const offsetY = 110 + (scene.brushes.length % 5) * 44;
    const newBrush = {
      id: `br-${Date.now()}`,
      brush: kind,
      points: [
        { x: 64, y: offsetY },
        { x: 360, y: offsetY - 12 },
        { x: 656, y: offsetY },
      ],
      color,
      secondaryColor: secondary,
      scale: 1,
    };
    commitScene((prev) => ({ ...prev, brushes: [...prev.brushes, newBrush] }));
    setNotice(`Added ${kind.replace('-', ' ')} biological brush.`);
  };

  const addShapeOrText = (type: 'text' | 'shape', shapeKind?: 'rounded' | 'ellipse' | 'panel') => {
    const id = `el-${Date.now()}`;
    const offset = (scene.elements.length % 5) * 20;
    const newEl: SchematicElement =
      type === 'text'
        ? {
            id,
            type: 'text',
            x: 120 + offset,
            y: 80 + offset,
            width: 170,
            height: 36,
            label: 'Pathway annotation',
            sublabel: 'Edit label in inspector',
            fontSize: 13,
            fontWeight: '600',
            fill: '#111827',
          }
        : {
            id,
            type: 'shape',
            shapeKind: shapeKind || 'rounded',
            x: 110 + offset,
            y: 90 + offset,
            width: shapeKind === 'panel' ? 210 : 140,
            height: shapeKind === 'panel' ? 220 : 72,
            fill: shapeKind === 'panel' ? '#F8FAFC' : '#EEF2FF',
            stroke: shapeKind === 'panel' ? '#CBD5E1' : '#4F46E5',
            label: shapeKind === 'panel' ? 'Compartment' : 'Step',
          };
    commitScene((prev) => ({
      ...prev,
      elements: shapeKind === 'panel' ? [newEl, ...prev.elements] : [...prev.elements, newEl],
    }));
    setSelectedId(id);
  };

  const addConductVizChartElement = (fig: NotebookFigure) => {
    const rawSvg = renderFigureSvg({ ...fig, widthMode: 'single', customWidthPx: 360, customHeightPx: 240 });
    const vbMatch = /viewBox="([^"]+)"/.exec(rawSvg);
    const body = rawSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    const id = `el-chart-${Date.now()}`;
    const newEl: SchematicElement = {
      id,
      type: 'chart',
      x: 340,
      y: 72,
      width: 340,
      height: 226,
      label: fig.title,
      svgBody: body,
      svgViewBox: vbMatch ? vbMatch[1] : '0 0 360 240',
    };
    commitScene((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
    setSelectedId(id);
    setNotice(`Dropped ConductViz Figure ${fig.number} onto the schematic canvas.`);
  };

  const addConnector = () => {
    if (!connFromId || !connToId || connFromId === connToId) {
      setNotice('Choose two different elements to link with a pathway arrow.');
      return;
    }
    const color =
      connStyle === 'inhibition' ? '#DC2626' : connStyle === 'catalysis' ? '#0D9488' : '#334155';
    commitScene((prev) => ({
      ...prev,
      connectors: [
        ...prev.connectors,
        {
          id: `conn-${Date.now()}`,
          fromId: connFromId,
          toId: connToId,
          style: connStyle,
          color,
          label: connLabel.trim() || undefined,
        },
      ],
    }));
    setConnLabel('');
    setNotice('Connected elements with a sticky pathway arrow.');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !svgContainerRef.current) return;
    const rect = svgContainerRef.current.getBoundingClientRect();
    const scaleX = scene.width / Math.max(1, rect.width);
    const scaleY = scene.height / Math.max(1, rect.height);
    const dx = (e.clientX - drag.startClientX) * scaleX;
    const dy = (e.clientY - drag.startClientY) * scaleY;
    const snap = (v: number) => (snapToGrid ? Math.round(v / 8) * 8 : Math.round(v));

    updateSceneDirect((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => {
        if (el.id !== drag.id) return el;
        if (drag.mode === 'move') {
          return {
            ...el,
            x: Math.max(0, Math.min(prev.width - 20, snap(drag.origX + dx))),
            y: Math.max(0, Math.min(prev.height - 20, snap(drag.origY + dy))),
          };
        }
        return {
          ...el,
          width: Math.max(28, Math.min(prev.width, snap(drag.origW + dx))),
          height: Math.max(24, Math.min(prev.height, snap(drag.origH + dy))),
        };
      }),
    }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const updateSelected = (patch: Partial<SchematicElement>) => {
    if (!selectedId) return;
    updateSceneDirect((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === selectedId ? { ...el, ...patch } : el)),
    }));
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    commitScene((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => el.id !== selectedId),
      connectors: prev.connectors.filter((c) => c.fromId !== selectedId && c.toId !== selectedId),
    }));
    setSelectedId(null);
  };

  const duplicateSelected = () => {
    if (!selectedElement) return;
    const copyId = `el-${Date.now()}`;
    const cloned: SchematicElement = {
      ...selectedElement,
      id: copyId,
      x: Math.min(scene.width - 40, selectedElement.x + 24),
      y: Math.min(scene.height - 40, selectedElement.y + 24),
    };
    commitScene((prev) => ({ ...prev, elements: [...prev.elements, cloned] }));
    setSelectedId(copyId);
  };

  const downloadSvg = () => {
    const blob = new Blob([renderedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(scene.title || 'conductscience-schematic').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng600 = () => {
    const scale = 4;
    const blob = new Blob([renderedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = scene.width * scale;
      canvas.height = scene.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${(scene.title || 'conductscience-schematic').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-600dpi.png`;
          a.click();
          URL.revokeObjectURL(pngUrl);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const copyCredits = async () => {
    try {
      await navigator.clipboard.writeText(credits.legendSentence);
      setNotice('Copied automatic figure-legend credits to clipboard.');
    } catch {
      setNotice('Select and copy the credit line from the right panel.');
    }
  };

  const handleOpenOrSave = () => {
    if (onSaveToManuscript) {
      onSaveToManuscript(scene, credits.legendSentence);
      setNotice('Saved vector schematic to your manuscript.');
    } else {
      queueSchematicForLabNotebook(scene, credits.legendSentence);
      window.location.href = '/lab-notebook?importSchematic=1';
    }
  };

  return (
    <div className={embedded ? styles.workbenchEmbedded : styles.workbench}>
      {/* Left Rail: Icons / Brushes / Templates */}
      <aside className={styles.leftRail} aria-label='Schematic library'>
        <div className={styles.railSection}>
          <div className={styles.segmented} role='tablist' aria-label='Schematic library mode'>
            <button
              type='button'
              role='tab'
              aria-selected={leftTab === 'icons'}
              className={`${styles.segmentedBtn} ${leftTab === 'icons' ? styles.segmentedBtnActive : ''}`}
              onClick={() => setLeftTab('icons')}
            >
              Icons
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={leftTab === 'brushes'}
              className={`${styles.segmentedBtn} ${leftTab === 'brushes' ? styles.segmentedBtnActive : ''}`}
              onClick={() => setLeftTab('brushes')}
            >
              Brushes
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={leftTab === 'templates'}
              className={`${styles.segmentedBtn} ${leftTab === 'templates' ? styles.segmentedBtnActive : ''}`}
              onClick={() => setLeftTab('templates')}
            >
              Templates
            </button>
          </div>
        </div>

        {leftTab === 'icons' && (
          <div className={styles.railSection}>
            <label className={styles.fieldLabel}>
              Search biological and clinical icons
              <div style={{ position: 'relative' }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 10, top: 10, color: '#6b7280', pointerEvents: 'none' }}
                />
                <input
                  type='search'
                  className={styles.inputField}
                  style={{ paddingLeft: 32 }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='DNA, mouse, maze, receptor, T cell'
                />
              </div>
            </label>

            <label className={styles.fieldLabel}>
              Topic filter
              <select
                className={styles.selectField}
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
              >
                <option value=''>All topics</option>
                {catalog.topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.checkRow}>
              <input
                type='checkbox'
                checked={includeCommunityCcBy}
                onChange={(e) => setIncludeCommunityCcBy(e.target.checked)}
              />
              Include community CC-BY &amp; MIT icons (+2,900; auto-adds credit)
            </label>

            <p className={styles.railHint}>
              {catalogStatus}. Showing {filteredIcons.length} matches.
            </p>

            <div className={styles.iconGrid}>
              {filteredIcons.map((icon) => (
                <button
                  key={icon.id}
                  type='button'
                  className={styles.iconTile}
                  onClick={() => addIconToCanvas(icon)}
                  disabled={addingIconId === icon.id}
                  title={`${icon.name} (${SCHEMATIC_LICENSES[icon.license]?.name || icon.license})`}
                >
                  <span className={styles.iconPreviewBox}>
                    {icon.builtinSvgBody ? (
                      <svg
                        viewBox={icon.builtinViewBox || '0 0 100 100'}
                        width='40'
                        height='40'
                        dangerouslySetInnerHTML={{ __html: icon.builtinSvgBody }}
                      />
                    ) : (
                      <img
                        src={`${catalog.baseUrl}/${icon.file}`}
                        alt=''
                        loading='lazy'
                        width={40}
                        height={40}
                      />
                    )}
                  </span>
                  <span className={styles.iconTileName}>{icon.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {leftTab === 'brushes' && (
          <>
            <div className={styles.railSection}>
              <h3 className={styles.railHeading}>Biological path brushes</h3>
              <p className={styles.railHint}>
                Insert editable vector membranes, lipid bilayers, and nucleic acid helices.
              </p>
              <div className={styles.actionList}>
                {BRUSH_ITEMS.map((item) => (
                  <button
                    key={item.kind}
                    type='button'
                    className={styles.actionRowBtn}
                    onClick={() => addBrushToCanvas(item.kind, item.color, item.secondary)}
                  >
                    <span>
                      <Activity size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                      {item.label}
                    </span>
                    <span className={styles.actionRowMeta}>{item.detail}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.railSection}>
              <h3 className={styles.railHeading}>Shapes and callouts</h3>
              <div className={styles.actionList}>
                <button type='button' className={styles.actionRowBtn} onClick={() => addShapeOrText('text')}>
                  <span>
                    <Type size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                    Text callout
                  </span>
                  <Plus size={14} />
                </button>
                <button
                  type='button'
                  className={styles.actionRowBtn}
                  onClick={() => addShapeOrText('shape', 'rounded')}
                >
                  <span>
                    <Square size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                    Process step box
                  </span>
                  <Plus size={14} />
                </button>
                <button
                  type='button'
                  className={styles.actionRowBtn}
                  onClick={() => addShapeOrText('shape', 'panel')}
                >
                  <span>
                    <Square size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                    Compartment frame
                  </span>
                  <Plus size={14} />
                </button>
                <button
                  type='button'
                  className={styles.actionRowBtn}
                  onClick={() => addShapeOrText('shape', 'ellipse')}
                >
                  <span>
                    <Circle size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />
                    Vesicle / ellipse
                  </span>
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {availableFigures.length > 0 && (
              <div className={styles.railSection}>
                <h3 className={styles.railHeading}>Drop ConductViz chart</h3>
                <p className={styles.railHint}>
                  Embed any live statistical figure from your manuscript onto this diagram.
                </p>
                <div className={styles.actionList}>
                  {availableFigures
                    .filter((f) => f.kind !== 'schematic')
                    .map((fig) => (
                      <button
                        key={fig.id}
                        type='button'
                        className={styles.actionRowBtn}
                        onClick={() => addConductVizChartElement(fig)}
                      >
                        <span>Fig. {fig.number}: {fig.title.slice(0, 22)}</span>
                        <Plus size={14} />
                      </button>
                    ))}
                </div>
              </div>
            )}
          </>
        )}

        {leftTab === 'templates' && (
          <div className={styles.railSection}>
            <h3 className={styles.railHeading}>Scientific templates</h3>
            <p className={styles.railHint}>
              Start from a clean editable layout. All template icons are CC0 public domain.
            </p>
            <div className={styles.actionList}>
              {SCHEMATIC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type='button'
                  className={styles.actionRowBtn}
                  style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4, padding: '10px 12px' }}
                  onClick={() => {
                    commitScene(() => JSON.parse(JSON.stringify(tpl.scene)));
                    setSelectedId(null);
                    setNotice(`Loaded "${tpl.name}" template.`);
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#111827' }}>{tpl.name}</span>
                  <span className={styles.actionRowMeta}>{tpl.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Center Canvas Stage */}
      <section className={styles.stageColumn} aria-label='Schematic canvas workspace'>
        <div className={styles.stageToolbar}>
          <div className={styles.toolbarGroup} style={{ flex: '1 1 220px' }}>
            <input
              type='text'
              aria-label='Schematic title'
              className={styles.inputField}
              style={{ maxWidth: 320 }}
              value={scene.title || ''}
              onChange={(e) => updateSceneDirect((prev) => ({ ...prev, title: e.target.value }))}
              placeholder='Schematic figure title'
            />
            <button
              type='button'
              className={styles.toolBtn}
              onClick={handleUndo}
              disabled={history.length === 0}
              aria-label='Undo'
            >
              <Undo2 size={14} />
            </button>
            <button
              type='button'
              className={styles.toolBtn}
              onClick={handleRedo}
              disabled={future.length === 0}
              aria-label='Redo'
            >
              <Redo2 size={14} />
            </button>
            <button
              type='button'
              className={styles.toolBtn}
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              aria-label='Zoom out'
            >
              <ZoomOut size={14} />
            </button>
            <span style={{ fontSize: '0.8125rem', color: '#4b5563', fontVariantNumeric: 'tabular-nums' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              type='button'
              className={styles.toolBtn}
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              aria-label='Zoom in'
            >
              <ZoomIn size={14} />
            </button>
          </div>

          <div className={styles.toolbarGroup}>
            <button type='button' className={styles.toolBtn} onClick={downloadSvg}>
              <Download size={14} />
              SVG
            </button>
            <button type='button' className={styles.toolBtn} onClick={downloadPng600}>
              <Download size={14} />
              600 DPI PNG
            </button>
            {onAddToSheet && (
              <button
                type='button'
                className={styles.toolBtn}
                onClick={() => {
                  onAddToSheet(scene, credits.legendSentence);
                  setNotice('Added schematic as a live panel in Multi-Panel Sheet.');
                }}
              >
                <Plus size={14} />
                Add to Multi-Panel Sheet
              </button>
            )}
            <button type='button' className={styles.toolBtnPrimary} onClick={handleOpenOrSave}>
              <BookOpen size={14} />
              {onSaveToManuscript ? 'Save to Lab Notebook' : 'Open in Lab Notebook'}
            </button>
          </div>
        </div>

        <div
          className={styles.canvasViewport}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <div
            ref={svgContainerRef}
            className={styles.artboardFrame}
            style={{ width: '100%', maxWidth: Math.round(scene.width * zoom) }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedId(null);
            }}
          >
            <div
              className={styles.artboardSvg}
              dangerouslySetInnerHTML={{ __html: renderedSvg }}
            />
            {/* Interactive drag & resize hitboxes synced 1:1 with SVG viewBox */}
            {scene.elements.map((el) => {
              const isSelected = el.id === selectedId;
              return (
                <div
                  key={el.id}
                  role='button'
                  tabIndex={0}
                  aria-label={`Select ${el.label || el.type}`}
                  className={`${styles.composerPanelBox} ${isSelected ? styles.composerPanelBoxSelected : ''}`}
                  style={{
                    left: `${(el.x / scene.width) * 100}%`,
                    top: `${(el.y / scene.height) * 100}%`,
                    width: `${(el.width / scene.width) * 100}%`,
                    height: `${(el.height / scene.height) * 100}%`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedId(el.id);
                    dragRef.current = {
                      id: el.id,
                      mode: 'move',
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: el.x,
                      origY: el.y,
                      origW: el.width,
                      origH: el.height,
                    };
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Delete' || e.key === 'Backspace') {
                      e.preventDefault();
                      setSelectedId(el.id);
                      commitScene((prev) => ({
                        ...prev,
                        elements: prev.elements.filter((item) => item.id !== el.id),
                        connectors: prev.connectors.filter((c) => c.fromId !== el.id && c.toId !== el.id),
                      }));
                    }
                  }}
                >
                  {isSelected && (
                    <div
                      className={styles.resizeHandle}
                      title='Drag to resize'
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          id: el.id,
                          mode: 'resize',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: el.x,
                          origY: el.y,
                          origW: el.width,
                          origH: el.height,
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
            {includeCommunityCcBy
              ? 'CC0 + CC-BY / MIT library (ShareAlike excluded; auto-credits active)'
              : 'CC0 Public Domain icons only (zero attribution required)'}
          </span>
          <span>
            {scene.elements.length} elements · {scene.brushes.length} brushes · {scene.connectors.length} arrows ·{' '}
            {scene.width} x {scene.height} px
          </span>
        </div>
      </section>

      {/* Right Rail: Properties, Sticky Connectors & Automatic Credits */}
      <aside className={styles.rightRail} aria-label='Element inspector and figure credits'>
        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>
            {selectedElement ? `Selected: ${selectedElement.label || selectedElement.type}` : 'Canvas settings'}
          </h3>

          {selectedElement ? (
            <>
              <label className={styles.fieldLabel}>
                Label
                <input
                  type='text'
                  className={styles.inputField}
                  value={selectedElement.label || ''}
                  onChange={(e) => updateSelected({ label: e.target.value })}
                />
              </label>

              <label className={styles.fieldLabel}>
                Sublabel
                <input
                  type='text'
                  className={styles.inputField}
                  value={selectedElement.sublabel || ''}
                  onChange={(e) => updateSelected({ sublabel: e.target.value })}
                  placeholder='Optional caption or concentration'
                />
              </label>

              <div className={styles.fieldRow}>
                <label className={styles.fieldLabel}>
                  Width (px)
                  <input
                    type='number'
                    className={styles.inputField}
                    min={24}
                    max={680}
                    value={Math.round(selectedElement.width)}
                    onChange={(e) => updateSelected({ width: Math.max(24, Number(e.target.value) || 64) })}
                  />
                </label>
                <label className={styles.fieldLabel}>
                  Height (px)
                  <input
                    type='number'
                    className={styles.inputField}
                    min={24}
                    max={520}
                    value={Math.round(selectedElement.height)}
                    onChange={(e) => updateSelected({ height: Math.max(24, Number(e.target.value) || 64) })}
                  />
                </label>
              </div>

              <label className={styles.fieldLabel}>
                Rotation ({selectedElement.rotation || 0} deg)
                <input
                  type='range'
                  min={-180}
                  max={180}
                  step={15}
                  value={selectedElement.rotation || 0}
                  onChange={(e) => updateSelected({ rotation: Number(e.target.value) })}
                />
              </label>

              {selectedElement.type === 'icon' && (
                <div>
                  <span className={styles.fieldLabel} style={{ marginBottom: 6 }}>
                    One-click vector recolor
                  </span>
                  <div className={styles.swatchRow}>
                    {TINT_SWATCHES.map((sw) => (
                      <button
                        key={sw.label}
                        type='button'
                        title={sw.label}
                        aria-label={`Tint ${sw.label}`}
                        className={`${styles.swatchBtn} ${(selectedElement.tintColor || '') === sw.hex ? styles.swatchBtnActive : ''}`}
                        style={{
                          background: sw.hex || 'linear-gradient(135deg, #2563EB 50%, #EA580C 50%)',
                        }}
                        onClick={() => updateSelected({ tintColor: sw.hex || undefined })}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className={styles.toolbarGroup}>
                <button type='button' className={styles.toolBtn} onClick={duplicateSelected}>
                  <Copy size={13} />
                  Duplicate
                </button>
                <button
                  type='button'
                  className={styles.toolBtn}
                  onClick={() => updateSelected({ rotation: ((selectedElement.rotation || 0) + 45) % 360 })}
                >
                  <RotateCw size={13} />
                  45 deg
                </button>
                <button type='button' className={styles.toolBtnDanger} onClick={deleteSelected}>
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            </>
          ) : (
            <>
              <p className={styles.railHint}>
                Click any element on the canvas to drag, resize, recolor, or edit its label.
              </p>
              <label className={styles.checkRow}>
                <input
                  type='checkbox'
                  checked={snapToGrid}
                  onChange={(e) => setSnapToGrid(e.target.checked)}
                />
                Snap elements to 8 px grid
              </label>
            </>
          )}
        </div>

        {/* Sticky Pathway Connectors */}
        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>Sticky pathway arrows</h3>
          <div className={styles.fieldRow}>
            <label className={styles.fieldLabel}>
              From
              <select
                className={styles.selectField}
                value={connFromId}
                onChange={(e) => setConnFromId(e.target.value)}
              >
                <option value=''>Source...</option>
                {scene.elements.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.label || el.id}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.fieldLabel}>
              To
              <select
                className={styles.selectField}
                value={connToId}
                onChange={(e) => setConnToId(e.target.value)}
              >
                <option value=''>Target...</option>
                {scene.elements.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.label || el.id}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={styles.fieldLabel}>
            Arrow style
            <select
              className={styles.selectField}
              value={connStyle}
              onChange={(e) => setConnStyle(e.target.value as ConnectorStyleKind)}
            >
              {CONNECTOR_STYLES.map((st) => (
                <option key={st.kind} value={st.kind}>
                  {st.label}
                </option>
              ))}
            </select>
          </label>
          <input
            type='text'
            className={styles.inputField}
            value={connLabel}
            onChange={(e) => setConnLabel(e.target.value)}
            placeholder='Optional label (e.g. Phosphorylates)'
          />
          <button type='button' className={styles.toolBtn} onClick={addConnector}>
            <ArrowRight size={14} />
            Link elements
          </button>

          {scene.connectors.length > 0 && (
            <div className={styles.actionList}>
              {scene.connectors.map((c) => {
                const fromName = scene.elements.find((e) => e.id === c.fromId)?.label || 'Item';
                const toName = scene.elements.find((e) => e.id === c.toId)?.label || 'Item';
                return (
                  <button
                    key={c.id}
                    type='button'
                    className={styles.actionRowBtn}
                    onClick={() =>
                      commitScene((prev) => ({
                        ...prev,
                        connectors: prev.connectors.filter((item) => item.id !== c.id),
                      }))
                    }
                    title='Click to remove arrow'
                  >
                    <span>
                      {fromName.slice(0, 10)} -&gt; {toName.slice(0, 10)}
                    </span>
                    <Trash2 size={13} />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Automatic Figure-Legend Credits */}
        <div className={styles.railSection}>
          <h3 className={styles.railHeading}>Automatic figure-legend credits</h3>
          <div className={styles.creditsBox}>{credits.legendSentence}</div>
          <button type='button' className={styles.toolBtn} onClick={copyCredits}>
            <Check size={14} />
            Copy credit text
          </button>
        </div>
      </aside>
    </div>
  );
}
