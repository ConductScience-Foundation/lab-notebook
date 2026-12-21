/**
 * ConductViz Multi-Panel Publication Composer Engine (Layer B)
 *
 * Implements MIT-licensed layout and model-based `figsize` resizing patterns
 * inspired by `xuedong-z/Fig-Draw`:
 * - Exact physical millimeter journal artboards (88/180 mm Nature/npj, 86/178 mm JAMA, etc.)
 * - Heterogeneous panels: live ConductViz SVG charts + BioSketcher schematics + raster micrographs/gels
 * - Model-based figsize panel resizing (re-computes axes/margins to exact mm while locking font sizes)
 * - One-click style harmonization across all panels (preset, font family, Okabe-Ito/journal palette)
 * - Physical-mm vector SVG, true 600-DPI PNG, and vector Print-to-PDF sheet export
 */

import {
  getJournalFigurePreset,
  renderFigureSvg,
  type FigureFontId,
  type FigurePaletteId,
  type FigureWidthMode,
  type JournalPresetId,
  type NotebookFigure,
} from '@/components/labNotebook/figureEngine';

export const MM_TO_PX = 3.7795275591; // 96 DPI CSS reference pixels per mm

export type ComposerPanelSource = 'conductviz' | 'schematic' | 'raster';
export type ComposerLabelStyle = 'lowercase-bold' | 'uppercase-bold';
export type ComposerLayoutPresetId =
  | 'grid-2x2'
  | 'hero-top-2-bottom'
  | 'side-by-side-2x1'
  | 'strip-1x3'
  | 'left-tall-2-right'
  | 'grid-3x2';

export interface ComposerPanel {
  id: string;
  label: string;
  source: ComposerPanelSource;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  figure?: NotebookFigure;
  rasterDataUrl?: string;
  rasterFilename?: string;
  scaleBarLabel?: string;
  scaleBarWidthPct?: number;
  panelTitle?: string;
}

export interface ComposerDocument {
  schema: 'conductviz-composer/1';
  title: string;
  presetId: JournalPresetId;
  widthMode: FigureWidthMode;
  artboardWidthMm: number;
  artboardHeightMm: number;
  gapMm: number;
  marginMm: number;
  panelLabelStyle: ComposerLabelStyle;
  paletteId: FigurePaletteId;
  fontFamilyId: FigureFontId;
  fontScale: number;
  panels: ComposerPanel[];
}

export const COMPOSER_LAYOUT_PRESETS: ReadonlyArray<{
  id: ComposerLayoutPresetId;
  label: string;
  description: string;
}> = [
  { id: 'grid-2x2', label: '2 x 2 grid', description: 'Four balanced panels in two columns.' },
  { id: 'hero-top-2-bottom', label: '1 hero + 2 bottom', description: 'Full-width top panel above two side-by-side panels.' },
  { id: 'side-by-side-2x1', label: '2 x 1 side-by-side', description: 'Two equal double-column panels.' },
  { id: 'strip-1x3', label: '1 x 3 horizontal strip', description: 'Three equal-width panels across one row.' },
  { id: 'left-tall-2-right', label: 'Left tall + 2 right', description: 'Tall primary visual on left with two stacked panels on right.' },
  { id: 'grid-3x2', label: '3 x 2 multi-panel', description: 'Six compact panels in a 3-column journal grid.' },
];

const LOWERCASE_LABEL_PRESETS = new Set<JournalPresetId>([
  'npj-digital-medicine',
  'nature-portfolio',
  'springer-nature',
  'scientific-reports',
  'elife',
]);

export function defaultPanelLabelStyleForPreset(presetId: JournalPresetId): ComposerLabelStyle {
  return LOWERCASE_LABEL_PRESETS.has(presetId) ? 'lowercase-bold' : 'uppercase-bold';
}

export function formatPanelLabel(index: number, style: ComposerLabelStyle, custom?: string): string {
  const base = (custom && custom.trim()) || String.fromCharCode(97 + (index % 26));
  return style === 'uppercase-bold' ? base.toUpperCase() : base.toLowerCase();
}

export function getArtboardWidthMm(presetId: JournalPresetId, widthMode: FigureWidthMode): number {
  const preset = getJournalFigurePreset(presetId);
  return widthMode === 'single' ? preset.singleWidthMm : preset.doubleWidthMm;
}

export function createComposerFromFigures(params: {
  figures: NotebookFigure[];
  presetId?: JournalPresetId;
  widthMode?: FigureWidthMode;
  title?: string;
}): ComposerDocument {
  const presetId = params.presetId || params.figures[0]?.presetId || 'npj-digital-medicine';
  const widthMode = params.widthMode || 'double';
  const artboardWidthMm = getArtboardWidthMm(presetId, widthMode);
  const labelStyle = defaultPanelLabelStyleForPreset(presetId);

  const panels: ComposerPanel[] = params.figures.map((fig, idx) => ({
    id: `cp-${fig.id || idx}`,
    label: formatPanelLabel(idx, labelStyle, fig.panelLabel),
    source: fig.kind === 'schematic' ? 'schematic' : 'conductviz',
    xMm: 4,
    yMm: 10,
    widthMm: Math.round((artboardWidthMm - 14) / 2),
    heightMm: 64,
    figure: { ...fig },
    panelTitle: fig.title,
  }));

  const defaultLayout: ComposerLayoutPresetId =
    panels.length === 3
      ? 'hero-top-2-bottom'
      : panels.length === 2
        ? 'side-by-side-2x1'
        : panels.length >= 5
          ? 'grid-3x2'
          : 'grid-2x2';

  const baseDoc: ComposerDocument = {
    schema: 'conductviz-composer/1',
    title: params.title || params.figures[0]?.figureGroupTitle || 'Multi-panel publication figure',
    presetId,
    widthMode,
    artboardWidthMm,
    artboardHeightMm: 140,
    gapMm: 5,
    marginMm: 4,
    panelLabelStyle: labelStyle,
    paletteId: params.figures[0]?.paletteId || 'journal-default',
    fontFamilyId: params.figures[0]?.fontFamilyId || 'journal-default',
    fontScale: params.figures[0]?.fontScale ?? 1,
    panels,
  };

  return applyComposerLayoutPreset(baseDoc, defaultLayout);
}

/**
 * Computes clean, non-overlapping millimeter geometry for all panels under a
 * chosen journal layout preset and adjusts artboard height automatically.
 */
export function applyComposerLayoutPreset(
  doc: ComposerDocument,
  layout: ComposerLayoutPresetId
): ComposerDocument {
  const m = doc.marginMm;
  const g = doc.gapMm;
  const headerH = doc.title.trim() ? 9 : 4;
  const labelBand = 5;
  const usableW = Math.max(60, doc.artboardWidthMm - m * 2);
  const panels = doc.panels.map((p, idx) => ({
    ...p,
    label: formatPanelLabel(idx, doc.panelLabelStyle, p.label),
  }));

  if (panels.length === 0) {
    return { ...doc, panels, artboardHeightMm: 95 };
  }

  if (layout === 'hero-top-2-bottom' && panels.length >= 2) {
    const heroH = Math.round(usableW * 0.44);
    panels[0] = { ...panels[0], xMm: m, yMm: headerH + labelBand, widthMm: usableW, heightMm: heroH };
    const rest = panels.slice(1);
    const colW = (usableW - g) / 2;
    const rowH = Math.round(colW * 0.78);
    let curY = headerH + labelBand + heroH + g + labelBand;
    for (let i = 0; i < rest.length; i += 2) {
      const leftIdx = i + 1;
      panels[leftIdx] = { ...panels[leftIdx], xMm: m, yMm: curY, widthMm: colW, heightMm: rowH };
      if (i + 2 < panels.length) {
        panels[i + 2] = { ...panels[i + 2], xMm: m + colW + g, yMm: curY, widthMm: colW, heightMm: rowH };
      }
      curY += rowH + g + labelBand;
    }
    return { ...doc, panels, artboardHeightMm: Math.max(90, Math.round(curY - labelBand + m)) };
  }

  if (layout === 'left-tall-2-right' && panels.length >= 2) {
    const leftW = Math.round(usableW * 0.54);
    const rightW = usableW - leftW - g;
    const rightRowH = Math.round(rightW * 0.78);
    const totalH = rightRowH * 2 + g + labelBand;
    panels[0] = { ...panels[0], xMm: m, yMm: headerH + labelBand, widthMm: leftW, heightMm: totalH };
    panels[1] = { ...panels[1], xMm: m + leftW + g, yMm: headerH + labelBand, widthMm: rightW, heightMm: rightRowH };
    if (panels[2]) {
      panels[2] = {
        ...panels[2],
        xMm: m + leftW + g,
        yMm: headerH + labelBand + rightRowH + g + labelBand,
        widthMm: rightW,
        heightMm: rightRowH,
      };
    }
    let bottom = headerH + labelBand + totalH + m;
    for (let i = 3; i < panels.length; i += 1) {
      const extraH = Math.round(usableW * 0.42);
      panels[i] = { ...panels[i], xMm: m, yMm: bottom + labelBand, widthMm: usableW, heightMm: extraH };
      bottom += extraH + g + labelBand;
    }
    return { ...doc, panels, artboardHeightMm: Math.max(95, Math.round(bottom)) };
  }

  const cols =
    layout === 'strip-1x3' || layout === 'grid-3x2'
      ? 3
      : layout === 'side-by-side-2x1' || layout === 'grid-2x2'
        ? 2
        : 2;
  const colW = (usableW - g * (cols - 1)) / cols;
  const rowH = Math.max(46, Math.round(colW * (cols === 3 ? 0.86 : 0.74)));
  let curY = headerH + labelBand;

  for (let i = 0; i < panels.length; i += cols) {
    for (let c = 0; c < cols; c += 1) {
      const idx = i + c;
      if (idx >= panels.length) break;
      panels[idx] = {
        ...panels[idx],
        xMm: Number((m + c * (colW + g)).toFixed(1)),
        yMm: Number(curY.toFixed(1)),
        widthMm: Number(colW.toFixed(1)),
        heightMm: rowH,
      };
    }
    curY += rowH + g + labelBand;
  }

  return {
    ...doc,
    panels,
    artboardHeightMm: Math.max(85, Math.round(curY - labelBand + m)),
  };
}

/**
 * One-click Style Harmonizer: synchronizes journal preset, colorblind-safe
 * palette, typography family, font scale, and panel label casing across every
 * panel on the publication artboard.
 */
export function unifyComposerPanels(
  doc: ComposerDocument,
  overrides?: Partial<Pick<ComposerDocument, 'presetId' | 'widthMode' | 'paletteId' | 'fontFamilyId' | 'fontScale' | 'panelLabelStyle'>>
): ComposerDocument {
  const presetId = overrides?.presetId || doc.presetId;
  const widthMode = overrides?.widthMode || doc.widthMode;
  const paletteId = overrides?.paletteId || doc.paletteId;
  const fontFamilyId = overrides?.fontFamilyId || doc.fontFamilyId;
  const fontScale = overrides?.fontScale ?? doc.fontScale;
  const panelLabelStyle = overrides?.panelLabelStyle || defaultPanelLabelStyleForPreset(presetId);
  const artboardWidthMm = getArtboardWidthMm(presetId, widthMode);

  const scaleX = doc.artboardWidthMm > 0 ? artboardWidthMm / doc.artboardWidthMm : 1;

  const panels = doc.panels.map((p, idx) => {
    const label = formatPanelLabel(idx, panelLabelStyle, p.label);
    const updatedFig = p.figure
      ? {
          ...p.figure,
          presetId,
          paletteId,
          fontFamilyId,
          fontScale,
          panelLabel: label,
        }
      : undefined;

    return {
      ...p,
      label,
      xMm: Number((p.xMm * scaleX).toFixed(1)),
      widthMm: Number((p.widthMm * scaleX).toFixed(1)),
      figure: updatedFig,
    };
  });

  return {
    ...doc,
    presetId,
    widthMode,
    artboardWidthMm,
    paletteId,
    fontFamilyId,
    fontScale,
    panelLabelStyle,
    panels,
  };
}

function escXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Renders the full multi-panel publication figure to a self-contained SVG with
 * physical millimeter dimensions (`width="180mm"`). Every ConductViz /
 * Schematic panel is re-rendered at its exact target figsize pixel dimensions
 * so fonts and strokes remain crisp and undistorted.
 */
export function renderComposerSvg(doc: ComposerDocument): string {
  const preset = getJournalFigurePreset(doc.presetId);
  const vbW = Math.round(doc.artboardWidthMm * MM_TO_PX);
  const vbH = Math.round(doc.artboardHeightMm * MM_TO_PX);
  const font = preset.fontFamily || 'Inter, Arial, Helvetica, sans-serif';

  const panelChunks = doc.panels.map((panel, idx) => {
    const xPx = Math.round(panel.xMm * MM_TO_PX);
    const yPx = Math.round(panel.yMm * MM_TO_PX);
    const wPx = Math.max(120, Math.round(panel.widthMm * MM_TO_PX));
    const hPx = Math.max(96, Math.round(panel.heightMm * MM_TO_PX));
    const labelText = formatPanelLabel(idx, doc.panelLabelStyle, panel.label);

    const badgeSvg = `<text x="${xPx}" y="${Math.max(14, yPx - 5)}" font-family="${font}" font-size="14" font-weight="700" fill="#0F172A">${escXml(labelText)}</text>`;

    if (panel.source === 'raster' && panel.rasterDataUrl) {
      const scaleBar =
        panel.scaleBarLabel && panel.scaleBarLabel.trim()
          ? (() => {
              const pct = Math.max(8, Math.min(45, panel.scaleBarWidthPct ?? 18));
              const barW = Math.round((wPx * pct) / 100);
              const bx = xPx + wPx - barW - 12;
              const by = yPx + hPx - 14;
              return `<rect x="${bx - 4}" y="${by - 15}" width="${barW + 8}" height="21" rx="3" fill="#0F172A" fill-opacity="0.65" />
  <line x1="${bx}" y1="${by}" x2="${bx + barW}" y2="${by}" stroke="#FFFFFF" stroke-width="2.6" />
  <text x="${bx + barW / 2}" y="${by - 4}" text-anchor="middle" font-family="${font}" font-size="9.5" font-weight="600" fill="#FFFFFF">${escXml(panel.scaleBarLabel)}</text>`;
            })()
          : '';

      const titleBar = panel.panelTitle
        ? `<text x="${xPx + 18}" y="${Math.max(14, yPx - 5)}" font-family="${font}" font-size="10.5" font-weight="600" fill="#334155">${escXml(panel.panelTitle)}</text>`
        : '';

      return `${badgeSvg}
  ${titleBar}
  <rect x="${xPx}" y="${yPx}" width="${wPx}" height="${hPx}" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="0.8" />
  <image x="${xPx}" y="${yPx}" width="${wPx}" height="${hPx}" href="${escXml(panel.rasterDataUrl)}" preserveAspectRatio="xMidYMid meet" />
  ${scaleBar}`;
    }

    if (panel.figure) {
      // Model-based figsize render: compute exact geometry at target mm dimensions
      const rendered = renderFigureSvg({
        ...panel.figure,
        presetId: doc.presetId,
        paletteId: doc.paletteId !== 'journal-default' ? doc.paletteId : panel.figure.paletteId,
        fontFamilyId: doc.fontFamilyId !== 'journal-default' ? doc.fontFamilyId : panel.figure.fontFamilyId,
        fontScale: doc.fontScale,
        customWidthPx: wPx,
        customHeightPx: hPx,
      });

      const innerVbMatch = /viewBox="([^"]+)"/.exec(rendered);
      const innerVb = innerVbMatch ? innerVbMatch[1] : `0 0 ${wPx} ${hPx}`;
      const innerBody = rendered.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

      return `${badgeSvg}
  <svg x="${xPx}" y="${yPx}" width="${wPx}" height="${hPx}" viewBox="${escXml(innerVb)}" preserveAspectRatio="xMidYMid meet">${innerBody}</svg>`;
    }

    return `${badgeSvg}
  <rect x="${xPx}" y="${yPx}" width="${wPx}" height="${hPx}" fill="#F8FAFC" stroke="#CBD5E1" stroke-dasharray="4 4" />
  <text x="${xPx + wPx / 2}" y="${yPx + hPx / 2}" text-anchor="middle" font-family="${font}" font-size="11" fill="#64748B">Empty panel</text>`;
  });

  const titleSvg = doc.title.trim()
    ? `<text x="${Math.round(doc.marginMm * MM_TO_PX)}" y="20" font-family="${font}" font-size="13" font-weight="700" fill="#0F172A">${escXml(doc.title)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.artboardWidthMm}mm" height="${doc.artboardHeightMm}mm" viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="${escXml(doc.title || 'Multi-panel publication figure')}">
  <rect width="${vbW}" height="${vbH}" fill="#FFFFFF" />
  ${titleSvg}
  ${panelChunks.join('\n  ')}
</svg>`;
}

export function downloadComposerSvg(doc: ComposerDocument, filenameStem = 'conductviz-composite'): void {
  const svg = renderComposerSvg(doc);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenameStem}-${doc.presetId}-${doc.artboardWidthMm}mm.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a true 600-DPI submission PNG computed strictly from physical mm
 * dimensions (`Math.round(widthMm / 25.4 * 600)` px).
 */
export function downloadComposerPng600Dpi(
  doc: ComposerDocument,
  filenameStem = 'conductviz-composite',
  dpi = 600
): void {
  const svg = renderComposerSvg(doc);
  const targetPxW = Math.min(6000, Math.max(1200, Math.round((doc.artboardWidthMm / 25.4) * dpi)));
  const targetPxH = Math.min(6000, Math.max(900, Math.round((doc.artboardHeightMm / 25.4) * dpi)));

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = targetPxW;
    canvas.height = targetPxH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetPxW, targetPxH);
      ctx.drawImage(img, 0, 0, targetPxW, targetPxH);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${filenameStem}-${doc.presetId}-${dpi}dpi.png`;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/**
 * Opens an exact-mm vector print sheet so the author can save a crisp vector
 * PDF directly via browser print-to-PDF with zero server latency.
 */
export function openComposerPrintPdfSheet(doc: ComposerDocument): void {
  if (typeof window === 'undefined') return;
  const svg = renderComposerSvg(doc);
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) return;
  win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escXml(doc.title || 'Publication Figure')}</title>
  <style>
    @page { size: ${doc.artboardWidthMm}mm ${doc.artboardHeightMm}mm; margin: 0; }
    html, body { margin: 0; padding: 0; background: #ffffff; }
    svg { display: block; width: ${doc.artboardWidthMm}mm; height: ${doc.artboardHeightMm}mm; }
  </style>
</head>
<body>${svg}<script>window.onload=function(){setTimeout(function(){window.print();},180);};</script></body>
</html>`);
  win.document.close();
}
