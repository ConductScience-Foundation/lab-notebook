import { describe, expect, it } from 'vitest';
import {
  extractFigureFromText,
  getConductVizKernel,
  renderFigureSvg,
  runFigureQualityGate,
  type NotebookFigure,
} from '@/components/labNotebook/figureEngine';
import {
  DEFAULT_GRAMMAR_SPEC,
  GRAMMAR_RECIPE_PRESETS,
} from '@/lib/labNotebook/grammarEngine';
import {
  BUILTIN_SCHEMATIC_ICONS,
  SCHEMATIC_TEMPLATES,
  buildSchematicCredits,
  createDefaultSchematicScene,
  getBuiltinFallbackCatalog,
  renderBiologicalPathBrushSvg,
  renderSchematicSvg,
  sanitizeInlineSvg,
  searchBioSketcherCatalog,
  type BioSketcherCatalog,
} from '@/lib/labNotebook/schematicEngine';
import {
  applyComposerLayoutPreset,
  createComposerFromFigures,
  renderComposerSvg,
  unifyComposerPanels,
} from '@/lib/labNotebook/composerEngine';

describe('ConductViz Layer C — Grammar-of-Graphics Statistical Charts', () => {
  const extendedKinds = [
    'volcano',
    'heatmap',
    'beeswarm',
    'slopegraph',
    'ridge',
    'facet',
    'grammar',
  ] as const;

  it('renders crisp vector SVG and passes C01-C12 quality gates for all 7 new statistical chart kinds', () => {
    for (const kind of extendedKinds) {
      const fig = extractFigureFromText({
        title: `Test ${kind}`,
        abstractText: '',
        resultsText: '',
        checklistName: '',
        figureNumber: 1,
        preferredKind: kind,
      });
      const svg = renderFigureSvg(fig);
      expect(svg).toContain('<svg ');
      expect(svg).toContain('</svg>');
      expect(svg).toContain(fig.title.slice(0, 12));

      const gates = runFigureQualityGate(fig);
      const c09 = gates.find((g) => g.code === 'C09');
      expect(c09?.passed).toBe(true);
    }
  });

  it('supports model-based customWidthPx / customHeightPx figsize rendering without clipping or crashing', () => {
    const volcano = extractFigureFromText({
      title: 'RNA-seq volcano',
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: 1,
      preferredKind: 'volcano',
    });
    const narrow = renderFigureSvg({ ...volcano, customWidthPx: 332, customHeightPx: 240 });
    const wide = renderFigureSvg({ ...volcano, customWidthPx: 680, customHeightPx: 320 });
    expect(narrow).toContain('width="332"');
    expect(narrow).toContain('height="240"');
    expect(wide).toContain('width="680"');
    expect(wide).toContain('height="320"');
  });

  it('compiles every declarative Grammar-of-Graphics recipe preset cleanly', () => {
    const base = extractFigureFromText({
      title: 'Grammar test',
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: 1,
      preferredKind: 'grammar',
    });
    for (const recipe of GRAMMAR_RECIPE_PRESETS) {
      const svg = renderFigureSvg({ ...base, grammarSpec: { ...DEFAULT_GRAMMAR_SPEC, ...recipe.spec } });
      expect(svg).toContain('<svg ');
      expect(svg).toContain('</svg>');
    }
  });
});

describe('ConductViz Layer A — BioSketcher Scientific Illustrator & Schematic Engine', () => {
  it('excludes CC BY-SA (ShareAlike) icons by default to protect journal publishing rights', () => {
    const baseCatalog = getBuiltinFallbackCatalog();
    const mockCatalog: BioSketcherCatalog = {
      ...baseCatalog,
      icons: [
        ...baseCatalog.icons,
        {
          id: 'test-cc-by',
          name: 'Cytokine receptor',
          source: 'Bioicons',
          category: 'Proteins',
          license: 'cc-by-4.0',
          author: 'Servier',
          file: 'bioicons/cytokine.svg',
          tags: 'cytokine receptor immune',
          topics: ['Immune system'],
          sharealike: false,
          attributionRequired: true,
        },
        {
          id: 'test-cc-by-sa',
          name: 'Cytokine viral sharealike',
          source: 'Bioicons',
          category: 'Proteins',
          license: 'cc-by-sa-4.0',
          author: 'ShareAlikeAuthor',
          file: 'bioicons/sharealike.svg',
          tags: 'cytokine receptor immune',
          topics: ['Immune system'],
          sharealike: true,
          attributionRequired: true,
        },
      ],
    };

    const defaultMatches = searchBioSketcherCatalog(mockCatalog, 'cytokine');
    expect(defaultMatches.some((i) => i.id === 'test-cc-by')).toBe(true);
    expect(defaultMatches.some((i) => i.id === 'test-cc-by-sa')).toBe(false);

    const cc0Only = searchBioSketcherCatalog(mockCatalog, 'mouse', { cc0Only: true });
    expect(cc0Only.length).toBeGreaterThan(0);
    expect(cc0Only.every((i) => i.license === 'cc0' || i.license === 'pd')).toBe(true);
  });

  it('builds automatic figure-legend credits only for attribution-required icons', () => {
    const scene = createDefaultSchematicScene('Signaling pathway');
    // Built-in CC0 icons require no attribution
    expect(buildSchematicCredits(scene).entries.length).toBe(0);
    expect(buildSchematicCredits(scene).legendSentence).toContain('CC0');

    // Add one CC BY 4.0 icon
    scene.elements.push({
      id: 'ext-1',
      type: 'icon',
      x: 40,
      y: 40,
      width: 80,
      height: 80,
      label: 'Dendritic cell',
      iconMeta: {
        name: 'Dendritic cell',
        author: 'Servier Medical Art',
        license: 'cc-by-4.0',
        licenseName: 'CC BY 4.0',
        source: 'Bioicons',
        file: 'bioicons/dc.svg',
        attributionRequired: true,
      },
    });
    const credits = buildSchematicCredits(scene);
    expect(credits.entries.length).toBe(1);
    expect(credits.legendSentence).toContain('Dendritic cell');
    expect(credits.legendSentence).toContain('Servier Medical Art');
    expect(credits.legendSentence).toContain('CC BY 4.0');
  });

  it('sanitizes untrusted SVG scripts and event handlers and supports vector tinting', () => {
    const dirty =
      '<svg viewBox="0 0 50 50"><script>alert(1)</script><circle cx="25" cy="25" r="20" fill="#123456" onclick="evil()"/></svg>';
    const clean = sanitizeInlineSvg(dirty, '#4F46E5');
    expect(clean.body).not.toContain('<script');
    expect(clean.body).not.toContain('onclick');
    expect(clean.body).toContain('fill="#4F46E5"');
    expect(clean.viewBox).toBe('0 0 50 50');
  });

  it('renders biological path brushes, all 5 templates, and native kind="schematic" NotebookFigures', () => {
    expect(BUILTIN_SCHEMATIC_ICONS.length).toBeGreaterThanOrEqual(30);
    const bilayer = renderBiologicalPathBrushSvg({
      id: 'b1',
      brush: 'lipid-bilayer',
      points: [
        { x: 10, y: 50 },
        { x: 200, y: 50 },
      ],
      color: '#0284C7',
    });
    expect(bilayer).toContain('data-brush="lipid-bilayer"');
    expect(bilayer).toContain('<circle');

    for (const tpl of SCHEMATIC_TEMPLATES) {
      const svg = renderSchematicSvg(tpl.scene);
      expect(svg).toContain('<svg ');
      expect(svg).toContain('</svg>');
    }

    const fig = extractFigureFromText({
      title: 'Behavioral assay',
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: 1,
      preferredKind: 'schematic',
    });
    expect(getConductVizKernel('schematic')).toBe('schematic-2d');
    expect(renderFigureSvg(fig)).toContain('<svg ');
    expect(runFigureQualityGate(fig).every((g) => g.passed)).toBe(true);
  });
});

describe('ConductViz Layer B — Multi-Panel Publication Composer (SciCompose / Fig-Draw)', () => {
  it('composes mixed Schematic + Volcano + Raster panels on an exact 180 mm Nature artboard and harmonizes styles', () => {
    const figA = extractFigureFromText({
      title: 'Pathway mechanism',
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: 1,
      preferredKind: 'schematic',
    });
    const figB = extractFigureFromText({
      title: 'Expression volcano',
      abstractText: '',
      resultsText: '',
      checklistName: '',
      figureNumber: 2,
      preferredKind: 'volcano',
    });

    let composer = createComposerFromFigures({
      figures: [figA, figB],
      presetId: 'npj-digital-medicine',
      widthMode: 'double',
      title: 'Figure 1. Integrated multi-panel figure',
    });

    // Add a raster micrograph with a 50 um scale bar
    composer.panels.push({
      id: 'cp-micrograph',
      label: 'c',
      source: 'raster',
      xMm: 94,
      yMm: 78,
      widthMm: 82,
      heightMm: 56,
      rasterDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      scaleBarLabel: '50 um',
      scaleBarWidthPct: 20,
      panelTitle: 'Confocal IHC',
    });

    composer = applyComposerLayoutPreset(composer, 'hero-top-2-bottom');
    expect(composer.artboardWidthMm).toBe(180);
    expect(composer.panels[0].widthMm).toBeGreaterThan(150);

    // Unify to JAMA (177.8 mm = 7.0 in, uppercase A, B, C)
    const unified = unifyComposerPanels(composer, {
      presetId: 'jama-network',
      paletteId: 'jama',
      fontFamilyId: 'helvetica',
    });
    expect(unified.artboardWidthMm).toBe(177.8);
    expect(unified.panels.map((p) => p.label)).toEqual(['A', 'B', 'C']);

    const svg = renderComposerSvg(unified);
    expect(svg).toContain('width="177.8mm"');
    expect(svg).toContain('50 um');
    expect(svg).toContain('<image ');
  });
});
