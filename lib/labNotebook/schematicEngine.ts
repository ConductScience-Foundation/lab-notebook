/**
 * ConductViz Scientific Schematic Engine (Layer A)
 *
 * ConductScience-native biological, clinical, and behavioral apparatus vector
 * schematic engine served from first-party `/api/conductviz/icons/` hosting:
 * - 1,993 CC0 Public Domain icons (zero attribution required, enabled by default)
 * - 2,940 optional MIT / CC-BY community icons (ShareAlike excluded on disk)
 * - Biological path brushes, sticky pathway arrows, SVG sanitization, and
 *   automatic figure-legend attribution credits when CC-BY icons are used.
 */

export const DEFAULT_BIOSKETCHER_BASE_URL = '/api/conductviz/icons';

export type SchematicLicenseKey =
  | 'cc0'
  | 'pd'
  | 'cc-by-3.0'
  | 'cc-by-4.0'
  | 'cc-by-sa-3.0'
  | 'cc-by-sa-4.0'
  | 'mit'
  | 'bsd'
  | 'apache-2.0';

export interface SchematicLicenseInfo {
  key: SchematicLicenseKey;
  name: string;
  url: string;
  attribution: boolean;
  sharealike?: boolean;
}

export interface BioSketcherIconMeta {
  id: string;
  name: string;
  source: string;
  category: string;
  license: SchematicLicenseKey;
  author: string;
  file: string; // relative path under library/ OR "builtin:<id>"
  tags: string;
  topics: string[];
  sharealike: boolean;
  attributionRequired: boolean;
  builtinSvgBody?: string;
  builtinViewBox?: string;
}

export interface BioSketcherCatalog {
  baseUrl: string;
  topics: string[];
  licenses: Record<string, SchematicLicenseInfo>;
  icons: BioSketcherIconMeta[];
  remoteLoaded: boolean;
}

export type BiologicalBrushKind =
  | 'lipid-bilayer'
  | 'membrane'
  | 'dna-helix'
  | 'rna-strand'
  | 'actin'
  | 'microtubule';

export type ConnectorStyleKind =
  | 'activation'
  | 'inhibition'
  | 'catalysis'
  | 'transport'
  | 'bidirectional';

export interface SchematicElement {
  id: string;
  type: 'icon' | 'shape' | 'text' | 'chart';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  label?: string;
  sublabel?: string;
  fill?: string;
  stroke?: string;
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700';
  shapeKind?: 'rect' | 'rounded' | 'ellipse' | 'panel';
  /** Embedded sanitized SVG inner markup and viewBox for icons or dropped ConductViz charts. */
  svgBody?: string;
  svgViewBox?: string;
  tintColor?: string;
  /** Provenance metadata for automatic figure-legend credits. */
  iconMeta?: {
    name: string;
    author: string;
    license: SchematicLicenseKey;
    licenseName: string;
    licenseUrl?: string;
    source: string;
    file: string;
    attributionRequired: boolean;
  };
}

export interface SchematicPathBrush {
  id: string;
  brush: BiologicalBrushKind;
  points: Array<{ x: number; y: number }>;
  color: string;
  secondaryColor?: string;
  scale?: number;
  label?: string;
}

export interface SchematicConnector {
  id: string;
  fromId: string;
  toId: string;
  style: ConnectorStyleKind;
  color: string;
  label?: string;
  curved?: boolean;
}

export interface SchematicScene {
  schema: 'conductviz-schematic/1';
  width: number;
  height: number;
  background: string;
  title?: string;
  elements: SchematicElement[];
  brushes: SchematicPathBrush[];
  connectors: SchematicConnector[];
}

export interface SchematicCreditEntry {
  author: string;
  licenseName: string;
  licenseUrl: string;
  iconNames: string[];
}

export interface SchematicTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  scene: SchematicScene;
}

export const SCHEMATIC_LICENSES: Record<SchematicLicenseKey, SchematicLicenseInfo> = {
  cc0: { key: 'cc0', name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: false },
  pd: { key: 'pd', name: 'Public domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/', attribution: false },
  'cc-by-3.0': { key: 'cc-by-3.0', name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/', attribution: true },
  'cc-by-4.0': { key: 'cc-by-4.0', name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', attribution: true },
  'cc-by-sa-3.0': { key: 'cc-by-sa-3.0', name: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/', attribution: true, sharealike: true },
  'cc-by-sa-4.0': { key: 'cc-by-sa-4.0', name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: true, sharealike: true },
  mit: { key: 'mit', name: 'MIT', url: 'https://opensource.org/licenses/MIT', attribution: true },
  bsd: { key: 'bsd', name: 'BSD', url: 'https://opensource.org/licenses/BSD-3-Clause', attribution: true },
  'apache-2.0': { key: 'apache-2.0', name: 'Apache 2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0', attribution: true },
};

const BIO_SYNONYMS: Record<string, string[]> = {
  dna: ['gene', 'helix', 'nucleic', 'chromosome', 'crispr', 'genome'],
  rna: ['mrna', 'transcript', 'ribosome', 'sequencing'],
  cell: ['eukaryote', 'adipocyte', 'macrophage', 'lymphocyte', 't-cell', 'neuron', 'organelle'],
  immune: ['antibody', 't-cell', 'macrophage', 'cytokine', 'ig', 'antigen'],
  virus: ['pathogen', 'phage', 'sars', 'capsid', 'microbe'],
  mouse: ['rodent', 'animal', 'behavioral', 'maze', 'in vivo'],
  maze: ['elevated plus', 'open field', 'morris', 'behavioral', 'conductscience', 'apparatus'],
  chip: ['microfluidic', 'channel', 'droplet', 'pdms', 'pump'],
  clinic: ['hospital', 'patient', 'physician', 'trial', 'syringe', 'medical'],
  brain: ['neuron', 'cortex', 'synapse', 'neuroscience', 'cns'],
  drug: ['pill', 'capsule', 'molecule', 'inhibitor', 'compound', 'receptor'],
};

/**
 * 32 crisp built-in CC0 vector primitives (biological, clinical, and
 * ConductScience behavioral/microfluidic apparatus) available immediately
 * offline, in SSR, and in unit tests.
 */
export const BUILTIN_SCHEMATIC_ICONS: readonly BioSketcherIconMeta[] = [
  {
    id: 'builtin-animal-cell',
    name: 'Eukaryotic cell',
    source: 'ConductScience CC0',
    category: 'Cells',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:animal-cell',
    tags: 'cell cytoplasm nucleus organelles membrane biology',
    topics: ['Cells', 'Organelles & membranes'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<ellipse cx="50" cy="50" rx="44" ry="38" fill="#DBEAFE" stroke="#2563EB" stroke-width="2.6"/><circle cx="46" cy="48" r="16" fill="#93C5FD" stroke="#1D4ED8" stroke-width="2"/><circle cx="44" cy="46" r="5" fill="#1E3A8A"/><ellipse cx="74" cy="40" rx="9" ry="5" transform="rotate(-25 74 40)" fill="#FCA5A5" stroke="#DC2626" stroke-width="1.5"/><ellipse cx="68" cy="67" rx="8" ry="4.5" transform="rotate(20 68 67)" fill="#FCA5A5" stroke="#DC2626" stroke-width="1.5"/><path d="M24 38 C28 32, 34 32, 36 38 M22 58 C27 64, 34 64, 38 58" fill="none" stroke="#3B82F6" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-neuron',
    name: 'Multipolar neuron',
    source: 'ConductScience CC0',
    category: 'Cells',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:neuron',
    tags: 'neuron axon dendrite synapse neuroscience brain',
    topics: ['Cells', 'Anatomy & organs'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 120 80',
    builtinSvgBody:
      '<path d="M32 40 L12 18 M32 40 L8 40 M32 40 L14 62 M34 34 L22 10 M34 46 L24 70" stroke="#4F46E5" stroke-width="2.2" stroke-linecap="round"/><circle cx="38" cy="40" r="12" fill="#E0E7FF" stroke="#4F46E5" stroke-width="2.4"/><circle cx="38" cy="40" r="4.5" fill="#4338CA"/><path d="M50 40 L98 40" stroke="#4F46E5" stroke-width="2.4"/><rect x="56" y="34" width="11" height="12" rx="4" fill="#C7D2FE" stroke="#4F46E5" stroke-width="1.4"/><rect x="71" y="34" width="11" height="12" rx="4" fill="#C7D2FE" stroke="#4F46E5" stroke-width="1.4"/><rect x="86" y="34" width="11" height="12" rx="4" fill="#C7D2FE" stroke="#4F46E5" stroke-width="1.4"/><path d="M98 40 L112 28 M98 40 L114 40 M98 40 L112 52" stroke="#4F46E5" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-t-cell',
    name: 'T lymphocyte',
    source: 'ConductScience CC0',
    category: 'Immune system',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:t-cell',
    tags: 't cell immune lymphocyte cd4 cd8 receptor',
    topics: ['Immune system', 'Cells'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<circle cx="50" cy="50" r="34" fill="#CCFBF1" stroke="#0D9488" stroke-width="2.5"/><circle cx="50" cy="50" r="21" fill="#5EEAD4" stroke="#0F766E" stroke-width="1.8"/><path d="M50 16 L50 6 M44 9 L50 6 L56 9 M84 50 L94 50 M91 44 L94 50 L91 56 M16 50 L6 50 M9 44 L6 50 L9 56" stroke="#0F766E" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-macrophage',
    name: 'Macrophage',
    source: 'ConductScience CC0',
    category: 'Immune system',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:macrophage',
    tags: 'macrophage innate immune phagocyte myeloid',
    topics: ['Immune system', 'Cells'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<path d="M50 12 C64 10, 74 22, 86 28 C94 38, 84 54, 88 68 C80 84, 62 84, 48 88 C32 90, 20 78, 12 64 C8 48, 20 36, 18 22 C28 14, 38 14, 50 12 Z" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/><path d="M40 42 C36 52, 44 64, 56 60 C64 56, 62 42, 52 40 C48 40, 44 44, 40 42 Z" fill="#F59E0B" stroke="#B45309" stroke-width="1.6"/>',
  },
  {
    id: 'builtin-antibody',
    name: 'IgG antibody',
    source: 'ConductScience CC0',
    category: 'Proteins & molecules',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:antibody',
    tags: 'antibody igg immunoglobulin immune binding',
    topics: ['Immune system', 'Proteins & molecules'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 90 90',
    builtinSvgBody:
      '<path d="M45 80 L45 45 L22 20 M45 45 L68 20" fill="none" stroke="#0072B2" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 28 L30 14 M74 28 L60 14" fill="none" stroke="#38BDF8" stroke-width="4.5" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-receptor',
    name: 'Transmembrane receptor',
    source: 'ConductScience CC0',
    category: 'Proteins & molecules',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:receptor',
    tags: 'receptor gpcr kinase membrane signaling binding',
    topics: ['Proteins & molecules', 'Organelles & membranes'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 80 100',
    builtinSvgBody:
      '<path d="M22 14 C22 28, 32 32, 32 40 L32 84 C32 88, 48 88, 48 84 L48 40 C48 32, 58 28, 58 14 C52 14, 48 22, 40 22 C32 22, 28 14, 22 14 Z" fill="#E0E7FF" stroke="#4F46E5" stroke-width="2.5"/><circle cx="40" cy="14" r="6" fill="#F97316" stroke="#C2410C" stroke-width="1.6"/>',
  },
  {
    id: 'builtin-dna-strand',
    name: 'DNA double helix',
    source: 'ConductScience CC0',
    category: 'DNA, RNA & genes',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:dna-strand',
    tags: 'dna helix gene genome sequencing double strand',
    topics: ['DNA, RNA & genes'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 120 60',
    builtinSvgBody:
      '<path d="M8 14 C26 14, 34 46, 54 46 C74 46, 82 14, 112 14" fill="none" stroke="#2563EB" stroke-width="3.2" stroke-linecap="round"/><path d="M8 46 C26 46, 34 14, 54 14 C74 14, 82 46, 112 46" fill="none" stroke="#EA580C" stroke-width="3.2" stroke-linecap="round"/><line x1="20" y1="19" x2="20" y2="41" stroke="#64748B" stroke-width="2"/><line x1="54" y1="17" x2="54" y2="43" stroke="#64748B" stroke-width="2"/><line x1="88" y1="19" x2="88" y2="41" stroke="#64748B" stroke-width="2"/><line x1="102" y1="16" x2="102" y2="44" stroke="#64748B" stroke-width="2"/>',
  },
  {
    id: 'builtin-rna-loop',
    name: 'mRNA transcript',
    source: 'ConductScience CC0',
    category: 'DNA, RNA & genes',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:rna-loop',
    tags: 'rna mrna transcript sequencing expression',
    topics: ['DNA, RNA & genes'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 120 50',
    builtinSvgBody:
      '<path d="M8 28 Q26 10, 44 28 T80 28 T112 24" fill="none" stroke="#0D9488" stroke-width="3.4" stroke-linecap="round"/><line x1="20" y1="20" x2="20" y2="11" stroke="#0F766E" stroke-width="2"/><line x1="34" y1="20" x2="34" y2="11" stroke="#0F766E" stroke-width="2"/><line x1="56" y1="35" x2="56" y2="44" stroke="#0F766E" stroke-width="2"/><line x1="70" y1="35" x2="70" y2="44" stroke="#0F766E" stroke-width="2"/><line x1="94" y1="20" x2="94" y2="11" stroke="#0F766E" stroke-width="2"/>',
  },
  {
    id: 'builtin-crispr-cas9',
    name: 'CRISPR-Cas9 complex',
    source: 'ConductScience CC0',
    category: 'DNA, RNA & genes',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:crispr-cas9',
    tags: 'crispr cas9 gene editing sgrna nuclease',
    topics: ['DNA, RNA & genes', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 110 80',
    builtinSvgBody:
      '<path d="M22 40 C22 18, 50 12, 74 20 C90 26, 92 54, 74 62 C52 70, 22 62, 22 40 Z" fill="#EDE9FE" stroke="#7C3AED" stroke-width="2.4"/><line x1="8" y1="36" x2="102" y2="36" stroke="#2563EB" stroke-width="2.8"/><line x1="8" y1="46" x2="102" y2="46" stroke="#EA580C" stroke-width="2.8"/><path d="M36 41 L74 41 C80 41, 80 26, 70 26" fill="none" stroke="#10B981" stroke-width="2.6" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-virus',
    name: 'Enveloped virion',
    source: 'ConductScience CC0',
    category: 'Microbes & viruses',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:virus',
    tags: 'virus pathogen viral particle capsid spike',
    topics: ['Microbes & viruses'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<circle cx="50" cy="50" r="24" fill="#FEE2E2" stroke="#DC2626" stroke-width="2.5"/><path d="M50 26 L50 12 M50 74 L50 88 M26 50 L12 50 M74 50 L88 50 M33 33 L23 23 M67 67 L77 77 M67 33 L77 23 M33 67 L23 77" stroke="#DC2626" stroke-width="2.5" stroke-linecap="round"/><circle cx="50" cy="11" r="3.5" fill="#DC2626"/><circle cx="50" cy="89" r="3.5" fill="#DC2626"/><circle cx="11" cy="50" r="3.5" fill="#DC2626"/><circle cx="89" cy="50" r="3.5" fill="#DC2626"/><circle cx="22" cy="22" r="3.5" fill="#DC2626"/><circle cx="78" cy="78" r="3.5" fill="#DC2626"/><circle cx="78" cy="22" r="3.5" fill="#DC2626"/><circle cx="22" cy="78" r="3.5" fill="#DC2626"/>',
  },
  {
    id: 'builtin-bacterium',
    name: 'Bacillus bacterium',
    source: 'ConductScience CC0',
    category: 'Microbes & viruses',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:bacterium',
    tags: 'bacteria microbe ecoli microbiome pathogen',
    topics: ['Microbes & viruses'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 120 60',
    builtinSvgBody:
      '<rect x="26" y="14" width="66" height="32" rx="16" fill="#DCFCE7" stroke="#16A34A" stroke-width="2.6"/><path d="M40 30 Q48 22, 56 30 T72 30" fill="none" stroke="#15803D" stroke-width="2"/><path d="M26 26 Q14 20, 6 28 M26 34 Q14 40, 6 34" fill="none" stroke="#16A34A" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-mitochondrion',
    name: 'Mitochondrion',
    source: 'ConductScience CC0',
    category: 'Organelles & membranes',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:mitochondrion',
    tags: 'mitochondria organelle atp metabolism respiration',
    topics: ['Organelles & membranes', 'Cells'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 110 60',
    builtinSvgBody:
      '<rect x="10" y="10" width="90" height="40" rx="20" fill="#FFEDD5" stroke="#EA580C" stroke-width="2.5"/><path d="M22 30 C22 18, 34 18, 34 30 C34 40, 44 40, 44 24 C44 18, 56 18, 56 32 C56 42, 68 42, 68 24 C68 18, 80 18, 80 30 C80 40, 88 40, 88 30" fill="none" stroke="#C2410C" stroke-width="2.2" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-nucleus',
    name: 'Cell nucleus',
    source: 'ConductScience CC0',
    category: 'Organelles & membranes',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:nucleus',
    tags: 'nucleus chromatin transcription organelle gene',
    topics: ['Organelles & membranes', 'DNA, RNA & genes'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<circle cx="50" cy="50" r="38" fill="#E0E7FF" stroke="#4338CA" stroke-width="2.8" stroke-dasharray="10 4"/><circle cx="50" cy="50" r="32" fill="#EEF2FF" stroke="#6366F1" stroke-width="1.4"/><circle cx="44" cy="46" r="10" fill="#4338CA" fill-opacity="0.72"/>',
  },
  {
    id: 'builtin-protein-complex',
    name: 'Kinase / protein complex',
    source: 'ConductScience CC0',
    category: 'Proteins & molecules',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:protein-complex',
    tags: 'protein enzyme kinase signaling phosphorylation',
    topics: ['Proteins & molecules'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 80',
    builtinSvgBody:
      '<ellipse cx="42" cy="42" rx="24" ry="20" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2.2"/><ellipse cx="64" cy="44" rx="18" ry="16" fill="#BFDBFE" stroke="#2563EB" stroke-width="2.2"/><circle cx="72" cy="24" r="9" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.8"/><text x="72" y="28" text-anchor="middle" font-size="11" font-weight="700" fill="#854D0E">P</text>',
  },
  {
    id: 'builtin-small-molecule',
    name: 'Small molecule / ligand',
    source: 'ConductScience CC0',
    category: 'Chemistry',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:small-molecule',
    tags: 'molecule chemical drug ligand benzene compound',
    topics: ['Chemistry', 'Proteins & molecules'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 80',
    builtinSvgBody:
      '<polygon points="34,20 54,20 64,38 54,56 34,56 24,38" fill="#FEF3C7" stroke="#D97706" stroke-width="2.4"/><line x1="64" y1="38" x2="84" y2="38" stroke="#D97706" stroke-width="2.4"/><circle cx="86" cy="38" r="5" fill="#DC2626"/><line x1="24" y1="38" x2="10" y2="26" stroke="#D97706" stroke-width="2.4"/><circle cx="9" cy="25" r="4.5" fill="#2563EB"/>',
  },
  {
    id: 'builtin-liposome',
    name: 'Lipid nanoparticle',
    source: 'ConductScience CC0',
    category: 'Proteins & molecules',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:liposome',
    tags: 'lnp liposome vesicle delivery nanomedicine mrna',
    topics: ['Organelles & membranes', 'Chemistry'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<circle cx="50" cy="50" r="36" fill="#F0FDF4" stroke="#15803D" stroke-width="4" stroke-dasharray="4 3"/><circle cx="50" cy="50" r="26" fill="#DCFCE7" stroke="#16A34A" stroke-width="2"/><path d="M36 48 Q44 38, 50 48 T64 48" fill="none" stroke="#4F46E5" stroke-width="2.6" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-patient',
    name: 'Clinical patient',
    source: 'ConductScience CC0',
    category: 'Clinical & health',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:patient',
    tags: 'patient participant human clinical trial cohort',
    topics: ['Anatomy & organs', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 80 100',
    builtinSvgBody:
      '<circle cx="40" cy="24" r="13" fill="#E0E7FF" stroke="#3730A3" stroke-width="2.4"/><path d="M18 84 C18 58, 26 44, 40 44 C54 44, 62 58, 62 84 Z" fill="#C7D2FE" stroke="#3730A3" stroke-width="2.4"/>',
  },
  {
    id: 'builtin-physician',
    name: 'Clinician / researcher',
    source: 'ConductScience CC0',
    category: 'Clinical & health',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:physician',
    tags: 'physician doctor clinician researcher osce',
    topics: ['Anatomy & organs', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 80 100',
    builtinSvgBody:
      '<circle cx="40" cy="24" r="13" fill="#F1F5F9" stroke="#0F172A" stroke-width="2.4"/><path d="M18 84 C18 58, 26 44, 40 44 C54 44, 62 58, 62 84 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.4"/><path d="M32 45 L40 62 L48 45" fill="none" stroke="#0072B2" stroke-width="2.4"/><circle cx="50" cy="66" r="4" fill="#0072B2"/>',
  },
  {
    id: 'builtin-brain',
    name: 'Brain / CNS',
    source: 'ConductScience CC0',
    category: 'Anatomy & organs',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:brain',
    tags: 'brain cortex neuroscience anatomy cns cognition',
    topics: ['Anatomy & organs'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 110 85',
    builtinSvgBody:
      '<path d="M32 62 C16 60, 12 42, 20 28 C26 16, 44 12, 58 14 C76 14, 92 24, 94 40 C96 54, 82 64, 66 62 C62 70, 52 72, 46 66 C40 66, 36 64, 32 62 Z" fill="#FCE7F3" stroke="#BE185D" stroke-width="2.4"/><path d="M36 28 C44 26, 48 36, 42 42 M54 24 C62 28, 60 40, 52 44 M72 30 C78 36, 74 48, 64 50" fill="none" stroke="#9D174D" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-heart',
    name: 'Heart / cardiology',
    source: 'ConductScience CC0',
    category: 'Anatomy & organs',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:heart',
    tags: 'heart cardiology cardiovascular organ anatomy',
    topics: ['Anatomy & organs'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 90 90',
    builtinSvgBody:
      '<path d="M45 78 C45 78, 14 58, 14 34 C14 20, 26 14, 36 20 C41 23, 45 28, 45 28 C45 28, 49 23, 54 20 C64 14, 76 20, 76 34 C76 58, 45 78, 45 78 Z" fill="#FEE2E2" stroke="#DC2626" stroke-width="2.6"/>',
  },
  {
    id: 'builtin-lungs',
    name: 'Lungs / respiratory',
    source: 'ConductScience CC0',
    category: 'Anatomy & organs',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:lungs',
    tags: 'lungs pulmonary respiratory organ anatomy',
    topics: ['Anatomy & organs'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 90',
    builtinSvgBody:
      '<path d="M50 12 L50 38 M50 38 L36 48 M50 38 L64 48" stroke="#475569" stroke-width="3.2" stroke-linecap="round"/><path d="M44 34 C24 32, 14 52, 16 74 C22 80, 38 76, 44 68 Z" fill="#FFE4E6" stroke="#E11D48" stroke-width="2.2"/><path d="M56 34 C76 32, 86 52, 84 74 C78 80, 62 76, 56 68 Z" fill="#FFE4E6" stroke="#E11D48" stroke-width="2.2"/>',
  },
  {
    id: 'builtin-syringe',
    name: 'Syringe / injection',
    source: 'ConductScience CC0',
    category: 'Lab equipment',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:syringe',
    tags: 'syringe injection dose vaccine administration clinical',
    topics: ['Lab equipment', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 110 44',
    builtinSvgBody:
      '<rect x="26" y="12" width="52" height="20" rx="3" fill="#E0F2FE" stroke="#0369A1" stroke-width="2.2"/><line x1="8" y1="22" x2="26" y2="22" stroke="#0369A1" stroke-width="2.8"/><line x1="8" y1="13" x2="8" y2="31" stroke="#0369A1" stroke-width="3"/><line x1="78" y1="22" x2="102" y2="22" stroke="#475569" stroke-width="2"/><line x1="40" y1="12" x2="40" y2="20" stroke="#0369A1" stroke-width="1.5"/><line x1="52" y1="12" x2="52" y2="20" stroke="#0369A1" stroke-width="1.5"/><line x1="64" y1="12" x2="64" y2="20" stroke="#0369A1" stroke-width="1.5"/>',
  },
  {
    id: 'builtin-pill-capsule',
    name: 'Therapeutic capsule',
    source: 'ConductScience CC0',
    category: 'Clinical & health',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:pill-capsule',
    tags: 'drug pill capsule treatment pharmacology clinical trial',
    topics: ['Chemistry', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 90 50',
    builtinSvgBody:
      '<rect x="12" y="11" width="66" height="28" rx="14" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.4"/><path d="M45 11 L64 11 C72 11, 78 17, 78 25 C78 33, 72 39, 64 39 L45 39 Z" fill="#4F46E5" stroke="#0F172A" stroke-width="2"/>',
  },
  {
    id: 'builtin-hospital',
    name: 'Clinical center / hospital',
    source: 'ConductScience CC0',
    category: 'Clinical & health',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:hospital',
    tags: 'hospital clinic center site multicenter trial',
    topics: ['Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 90 90',
    builtinSvgBody:
      '<rect x="16" y="18" width="58" height="62" rx="4" fill="#F8FAFC" stroke="#334155" stroke-width="2.4"/><path d="M45 28 L45 46 M36 37 L54 37" stroke="#DC2626" stroke-width="4" stroke-linecap="round"/><rect x="37" y="58" width="16" height="22" fill="#CBD5E1" stroke="#334155" stroke-width="1.8"/>',
  },
  {
    id: 'builtin-mouse-model',
    name: 'Laboratory mouse',
    source: 'ConductScience CC0',
    category: 'Animals',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:mouse-model',
    tags: 'mouse rodent animal model preclinical behavioral neuroscience',
    topics: ['Animals', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 120 66',
    builtinSvgBody:
      '<path d="M22 44 C10 46, 6 36, 14 30" fill="none" stroke="#64748B" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="56" cy="40" rx="30" ry="16" fill="#E2E8F0" stroke="#334155" stroke-width="2.4"/><circle cx="88" cy="36" r="10" fill="#E2E8F0" stroke="#334155" stroke-width="2.2"/><circle cx="82" cy="24" r="6" fill="#FBCFE8" stroke="#334155" stroke-width="1.8"/><circle cx="93" cy="35" r="2" fill="#0F172A"/><circle cx="99" cy="38" r="2.2" fill="#EC4899"/>',
  },
  {
    id: 'builtin-elevated-plus-maze',
    name: 'Elevated Plus Maze (CS)',
    source: 'ConductScience CC0',
    category: 'ConductScience Apparatus',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:elevated-plus-maze',
    tags: 'elevated plus maze epm anxiety behavioral apparatus conductscience',
    topics: ['Lab equipment', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<rect x="38" y="8" width="24" height="84" fill="#E0E7FF" stroke="#3730A3" stroke-width="2.4"/><rect x="8" y="38" width="84" height="24" fill="#F8FAFC" stroke="#475569" stroke-width="2"/><rect x="38" y="38" width="24" height="24" fill="#C7D2FE" stroke="#3730A3" stroke-width="1.6"/><line x1="38" y1="8" x2="38" y2="38" stroke="#1E1B4B" stroke-width="3.6"/><line x1="62" y1="8" x2="62" y2="38" stroke="#1E1B4B" stroke-width="3.6"/><line x1="38" y1="62" x2="38" y2="92" stroke="#1E1B4B" stroke-width="3.6"/><line x1="62" y1="62" x2="62" y2="92" stroke="#1E1B4B" stroke-width="3.6"/>',
  },
  {
    id: 'builtin-open-field-arena',
    name: 'Open Field Arena (CS)',
    source: 'ConductScience CC0',
    category: 'ConductScience Apparatus',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:open-field-arena',
    tags: 'open field arena locomotion anxiety tracking behavioral conductscience',
    topics: ['Lab equipment', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<rect x="12" y="12" width="76" height="76" rx="3" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.8"/><rect x="32" y="32" width="36" height="36" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1.6" stroke-dasharray="4 3"/><path d="M22 76 C28 54, 48 62, 54 44 C60 28, 76 34, 72 22" fill="none" stroke="#0D9488" stroke-width="2.2" stroke-linecap="round"/><circle cx="72" cy="22" r="3.5" fill="#0D9488"/>',
  },
  {
    id: 'builtin-morris-water-maze',
    name: 'Morris Water Maze (CS)',
    source: 'ConductScience CC0',
    category: 'ConductScience Apparatus',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:morris-water-maze',
    tags: 'morris water maze spatial memory hippocampus conductscience',
    topics: ['Lab equipment', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 100 100',
    builtinSvgBody:
      '<circle cx="50" cy="50" r="40" fill="#E0F2FE" stroke="#0369A1" stroke-width="2.8"/><line x1="50" y1="10" x2="50" y2="90" stroke="#7DD3FC" stroke-width="1.2" stroke-dasharray="3 3"/><line x1="10" y1="50" x2="90" y2="50" stroke="#7DD3FC" stroke-width="1.2" stroke-dasharray="3 3"/><circle cx="68" cy="34" r="8" fill="#FFFFFF" stroke="#0284C7" stroke-width="2" stroke-dasharray="2 2"/><path d="M24 68 C32 48, 50 56, 65 36" fill="none" stroke="#0369A1" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'builtin-microfluidic-chip',
    name: 'Microfluidic Chip (CS)',
    source: 'ConductScience CC0',
    category: 'ConductScience Apparatus',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:microfluidic-chip',
    tags: 'microfluidic chip pdms droplet organ-on-chip channel conductscience',
    topics: ['Lab equipment', 'Chemistry'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 120 70',
    builtinSvgBody:
      '<rect x="8" y="8" width="104" height="54" rx="6" fill="#F0F9FF" stroke="#0284C7" stroke-width="2.2"/><path d="M22 22 L44 35 L22 48 M44 35 L98 35" fill="none" stroke="#0369A1" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="22" r="4.5" fill="#0EA5E9"/><circle cx="22" cy="48" r="4.5" fill="#4F46E5"/><circle cx="98" cy="35" r="5" fill="#0D9488"/><circle cx="62" cy="35" r="2.6" fill="#FFFFFF"/><circle cx="74" cy="35" r="2.6" fill="#FFFFFF"/><circle cx="86" cy="35" r="2.6" fill="#FFFFFF"/>',
  },
  {
    id: 'builtin-syringe-pump',
    name: 'Syringe Pump (CS)',
    source: 'ConductScience CC0',
    category: 'ConductScience Apparatus',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:syringe-pump',
    tags: 'syringe pump microfluidics infusion flow conductscience',
    topics: ['Lab equipment'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 110 70',
    builtinSvgBody:
      '<rect x="10" y="28" width="90" height="32" rx="4" fill="#F1F5F9" stroke="#334155" stroke-width="2.2"/><rect x="18" y="36" width="32" height="16" rx="2" fill="#0F172A"/><text x="34" y="47" text-anchor="middle" font-size="8.5" fill="#38BDF8">12 uL/m</text><rect x="24" y="14" width="48" height="12" rx="2" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/><line x1="72" y1="20" x2="96" y2="20" stroke="#0284C7" stroke-width="2.2"/>',
  },
  {
    id: 'builtin-microscope',
    name: 'Fluorescence microscope',
    source: 'ConductScience CC0',
    category: 'Lab equipment',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:microscope',
    tags: 'microscope imaging confocal histology lab equipment',
    topics: ['Lab equipment', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 90 100',
    builtinSvgBody:
      '<path d="M22 86 L68 86" stroke="#1E293B" stroke-width="4" stroke-linecap="round"/><path d="M56 84 C68 72, 68 46, 54 34" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round"/><rect x="34" y="16" width="14" height="34" rx="2" transform="rotate(20 41 33)" fill="#CBD5E1" stroke="#1E293B" stroke-width="2.2"/><line x1="24" y1="62" x2="56" y2="62" stroke="#1E293B" stroke-width="3"/><circle cx="38" cy="58" r="3" fill="#4F46E5"/>',
  },
  {
    id: 'builtin-well-plate-96',
    name: '96-well assay plate',
    source: 'ConductScience CC0',
    category: 'Lab equipment',
    license: 'cc0',
    author: 'ConductScience',
    file: 'builtin:well-plate-96',
    tags: 'plate 96-well elisa pcr screening assay high throughput',
    topics: ['Lab equipment', 'Methods & experiments'],
    sharealike: false,
    attributionRequired: false,
    builtinViewBox: '0 0 110 74',
    builtinSvgBody:
      '<rect x="8" y="8" width="94" height="58" rx="5" fill="#F8FAFC" stroke="#334155" stroke-width="2.2"/><circle cx="24" cy="24" r="5" fill="#BFDBFE" stroke="#2563EB" stroke-width="1.2"/><circle cx="42" cy="24" r="5" fill="#BFDBFE" stroke="#2563EB" stroke-width="1.2"/><circle cx="60" cy="24" r="5" fill="#93C5FD" stroke="#2563EB" stroke-width="1.2"/><circle cx="78" cy="24" r="5" fill="#3B82F6" stroke="#1D4ED8" stroke-width="1.2"/><circle cx="24" cy="40" r="5" fill="#DCFCE7" stroke="#16A34A" stroke-width="1.2"/><circle cx="42" cy="40" r="5" fill="#86EFAC" stroke="#16A34A" stroke-width="1.2"/><circle cx="60" cy="40" r="5" fill="#22C55E" stroke="#15803D" stroke-width="1.2"/><circle cx="78" cy="40" r="5" fill="#15803D" stroke="#14532D" stroke-width="1.2"/><circle cx="24" cy="54" r="5" fill="#FEF3C7" stroke="#D97706" stroke-width="1.2"/><circle cx="42" cy="54" r="5" fill="#FDE68A" stroke="#D97706" stroke-width="1.2"/><circle cx="60" cy="54" r="5" fill="#F59E0B" stroke="#B45309" stroke-width="1.2"/><circle cx="78" cy="54" r="5" fill="#EA580C" stroke="#9A3412" stroke-width="1.2"/>',
  },
];

let cachedCatalog: BioSketcherCatalog | null = null;
const svgBodyCache = new Map<string, { body: string; viewBox: string }>();

export function getBuiltinFallbackCatalog(): BioSketcherCatalog {
  return {
    baseUrl: DEFAULT_BIOSKETCHER_BASE_URL,
    topics: Array.from(new Set(BUILTIN_SCHEMATIC_ICONS.flatMap((i) => i.topics))),
    licenses: { ...SCHEMATIC_LICENSES },
    icons: [...BUILTIN_SCHEMATIC_ICONS],
    remoteLoaded: false,
  };
}

/**
 * Loads BioSketcher's 5,157-icon catalog from static CDN hosting (default
 * GitHub Pages Fastly CDN with CORS *), merging ConductScience's 32 built-in
 * CC0 apparatus & biomedical primitives at the top.
 */
export async function fetchBioSketcherCatalog(
  baseUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<BioSketcherCatalog> {
  const resolvedBase = (
    baseUrl ||
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_CONDUCTVIZ_ICONS_URL) ||
    DEFAULT_BIOSKETCHER_BASE_URL
  ).replace(/\/+$/, '');

  if (cachedCatalog && cachedCatalog.remoteLoaded && cachedCatalog.baseUrl === resolvedBase) {
    return cachedCatalog;
  }

  try {
    const res = await fetchImpl(`${resolvedBase}/index.json`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      licenseKeys?: string[];
      licenses?: Record<string, { name: string; url: string; attribution?: boolean; sharealike?: boolean }>;
      sourceKeys?: string[];
      sources?: Record<string, { name?: string }>;
      topics?: string[];
      icons?: Array<[string, number, string, number, string, string, string, number?, string?, string?]>;
    };

    const licKeys = data.licenseKeys || [];
    const srcKeys = data.sourceKeys || [];
    const topicList = data.topics || [];
    const licMap: Record<string, SchematicLicenseInfo> = { ...SCHEMATIC_LICENSES };
    if (data.licenses) {
      for (const [k, v] of Object.entries(data.licenses)) {
        licMap[k] = {
          key: k as SchematicLicenseKey,
          name: v.name,
          url: v.url,
          attribution: Boolean(v.attribution),
          sharealike: Boolean(v.sharealike),
        };
      }
    }

    const remoteIcons: BioSketcherIconMeta[] = (data.icons || []).map((row, idx) => {
      const name = row[0] || 'Icon';
      const srcKey = srcKeys[row[1]] || 'conductviz';
      const rawSourceName = data.sources?.[srcKey]?.name || srcKey;
      const sourceName =
        srcKey === 'original' ? 'ConductViz CC0 Library' : rawSourceName;
      const category = row[2] || 'General';
      const licKey = (licKeys[row[3]] || 'cc0') as SchematicLicenseKey;
      const licInfo = licMap[licKey] || SCHEMATIC_LICENSES.cc0;
      const rawAuthor = row[4] || sourceName;
      const author = rawAuthor === 'BioSketcher' ? 'ConductViz CC0 Library' : rawAuthor;
      const file = row[5] || '';
      const tags = row[6] || '';
      const topicIndices = (row[9] || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => topicList[Number(n)])
        .filter(Boolean);

      return {
        id: `cv-${idx}-${file.replace(/[^a-zA-Z0-9]/g, '-')}`,
        name,
        source: sourceName,
        category,
        license: licKey,
        author,
        file,
        tags,
        topics: topicIndices.length ? topicIndices : [category],
        sharealike: Boolean(licInfo.sharealike) || licKey.includes('sa'),
        attributionRequired: licKey === 'cc-by-3.0' || licKey === 'cc-by-4.0',
      };
    });

    const allTopics = Array.from(
      new Set(['ConductScience Apparatus', ...topicList, ...BUILTIN_SCHEMATIC_ICONS.flatMap((i) => i.topics)])
    );

    cachedCatalog = {
      baseUrl: resolvedBase,
      topics: allTopics,
      licenses: licMap,
      icons: [...BUILTIN_SCHEMATIC_ICONS, ...remoteIcons],
      remoteLoaded: true,
    };
    return cachedCatalog;
  } catch {
    return getBuiltinFallbackCatalog();
  }
}

export interface BioSketcherSearchOptions {
  topic?: string;
  excludeShareAlike?: boolean;
  cc0Only?: boolean;
  limit?: number;
}

/**
 * Biology-aware search with synonym expansion and ShareAlike safety guardrail
 * (`excludeShareAlike: true` by default so journal manuscripts stay license-clean).
 */
export function searchBioSketcherCatalog(
  catalog: BioSketcherCatalog,
  query: string,
  opts: BioSketcherSearchOptions = {}
): BioSketcherIconMeta[] {
  const {
    topic = '',
    excludeShareAlike = true,
    cc0Only = false,
    limit = 60,
  } = opts;

  const q = query.trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const expandedTerms = new Set<string>(terms);
  for (const t of terms) {
    const syns = BIO_SYNONYMS[t];
    if (syns) syns.forEach((s) => expandedTerms.add(s));
  }

  const scored: Array<{ icon: BioSketcherIconMeta; score: number }> = [];

  for (const icon of catalog.icons) {
    if (excludeShareAlike && icon.sharealike) continue;
    if (cc0Only && icon.license !== 'cc0' && icon.license !== 'pd') continue;
    if (topic) {
      const matchTopic =
        icon.category.toLowerCase() === topic.toLowerCase() ||
        icon.topics.some((tp) => tp.toLowerCase() === topic.toLowerCase());
      if (!matchTopic) continue;
    }

    if (terms.length === 0) {
      // Prioritize built-in & CC0 originals when browsing
      const baseScore = icon.file.startsWith('builtin:') ? 100 : icon.license === 'cc0' ? 40 : 10;
      scored.push({ icon, score: baseScore });
      continue;
    }

    const nameL = icon.name.toLowerCase();
    const tagsL = icon.tags.toLowerCase();
    const catL = icon.category.toLowerCase();
    let score = 0;

    for (const t of terms) {
      if (nameL === t) score += 120;
      else if (nameL.startsWith(t)) score += 75;
      else if (nameL.includes(t)) score += 50;
      if (tagsL.includes(t)) score += 28;
      if (catL.includes(t)) score += 18;
    }
    if (score === 0) {
      for (const syn of expandedTerms) {
        if (nameL.includes(syn) || tagsL.includes(syn)) {
          score += 14;
          break;
        }
      }
    }
    if (score > 0) {
      if (icon.file.startsWith('builtin:')) score += 18;
      if (icon.license === 'cc0') score += 6;
      scored.push({ icon, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.icon.name.localeCompare(b.icon.name));
  return scored.slice(0, limit).map((s) => s.icon);
}

/**
 * Strips scripts, event handlers, foreignObject, and unsafe URLs from any
 * fetched SVG icon and optionally applies a clean monochrome/accent recolor.
 */
export function sanitizeInlineSvg(
  rawSvg: string,
  recolorHex?: string
): { body: string; viewBox: string } {
  const vbMatch = /viewBox="([^"]+)"/i.exec(rawSvg);
  const wMatch = /\bwidth="(\d+(?:\.\d+)?)"/i.exec(rawSvg);
  const hMatch = /\bheight="(\d+(?:\.\d+)?)"/i.exec(rawSvg);
  const viewBox = vbMatch
    ? vbMatch[1].trim()
    : `0 0 ${wMatch ? wMatch[1] : '100'} ${hMatch ? hMatch[1] : '100'}`;

  let cleaned = rawSvg
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');

  const innerMatch = /<svg[^>]*>([\s\S]*?)<\/svg>/i.exec(cleaned);
  let body = (innerMatch ? innerMatch[1] : cleaned).trim();

  if (recolorHex && /^#[0-9a-fA-F]{3,8}$/.test(recolorHex)) {
    body = body
      .replace(/fill="(?!none|white|#fff|#ffffff|url\()[^"]+"/gi, `fill="${recolorHex}"`)
      .replace(/stroke="(?!none|white|#fff|#ffffff)[^"]+"/gi, `stroke="${recolorHex}"`);
  }

  return { body, viewBox };
}

export async function fetchBioSketcherIconSvg(
  icon: BioSketcherIconMeta,
  baseUrl = DEFAULT_BIOSKETCHER_BASE_URL,
  fetchImpl: typeof fetch = fetch
): Promise<{ body: string; viewBox: string }> {
  if (icon.builtinSvgBody) {
    return { body: icon.builtinSvgBody, viewBox: icon.builtinViewBox || '0 0 100 100' };
  }
  const key = `${baseUrl}/${icon.file}`;
  const cached = svgBodyCache.get(key);
  if (cached) return cached;

  const url = `${baseUrl.replace(/\/+$/, '')}/${icon.file.replace(/^\/+/, '')}`;
  const res = await fetchImpl(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch SVG icon (${res.status})`);
  }
  const text = await res.text();
  const sanitized = sanitizeInlineSvg(text);
  svgBodyCache.set(key, sanitized);
  return sanitized;
}

/**
 * Generates automatic, journal-ready attribution credits for all non-CC0 icons
 * currently placed on the schematic canvas (skipping CC0 / Public Domain items).
 */
export function buildSchematicCredits(scene: SchematicScene): {
  entries: SchematicCreditEntry[];
  legendSentence: string;
} {
  const grouped = new Map<string, SchematicCreditEntry>();
  for (const el of scene.elements) {
    const meta = el.iconMeta;
    if (!meta || !meta.attributionRequired) continue;
    const key = `${meta.author}__${meta.licenseName}`;
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.iconNames.includes(meta.name)) existing.iconNames.push(meta.name);
    } else {
      grouped.set(key, {
        author: meta.author,
        licenseName: meta.licenseName,
        licenseUrl: meta.licenseUrl || SCHEMATIC_LICENSES[meta.license]?.url || '',
        iconNames: [meta.name],
      });
    }
  }
  const entries = Array.from(grouped.values());
  if (entries.length === 0) {
    return {
      entries: [],
      legendSentence: 'All schematic elements are CC0 / public-domain vector artwork; no external attribution is required.',
    };
  }
  const parts = entries.map(
    (e) => `${e.iconNames.join(', ')} by ${e.author} (${e.licenseName})`
  );
  return {
    entries,
    legendSentence: `Schematic artwork adapted from open-license scientific icons: ${parts.join('; ')}.`,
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

function samplePolyline(
  points: Array<{ x: number; y: number }>,
  stepPx: number
): Array<{ x: number; y: number; nx: number; ny: number; dist: number }> {
  if (points.length < 2) return [];
  const samples: Array<{ x: number; y: number; nx: number; ny: number; dist: number }> = [];
  let accum = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const steps = Math.max(1, Math.floor(len / stepPx));
    for (let s = 0; s <= steps; s += 1) {
      if (i > 0 && s === 0) continue;
      const t = s / steps;
      samples.push({
        x: a.x + dx * t,
        y: a.y + dy * t,
        nx,
        ny,
        dist: accum + len * t,
      });
    }
    accum += len;
  }
  return samples;
}

/**
 * Renders BioSketcher-style biological path brushes (`lipid-bilayer`, `membrane`,
 * `dna-helix`, `rna-strand`, `actin`, `microtubule`) along any user polyline.
 */
export function renderBiologicalPathBrushSvg(brush: SchematicPathBrush): string {
  const pts = brush.points;
  if (pts.length < 2) return '';
  const scale = brush.scale ?? 1;
  const col = brush.color || '#0284C7';
  const col2 = brush.secondaryColor || '#EA580C';

  if (brush.brush === 'lipid-bilayer') {
    const samples = samplePolyline(pts, 11 * scale);
    const r = 3.8 * scale;
    const offset = 11 * scale;
    const pieces = samples.map((s) => {
      const xTop = s.x + s.nx * offset;
      const yTop = s.y + s.ny * offset;
      const xBot = s.x - s.nx * offset;
      const yBot = s.y - s.ny * offset;
      const tailTopX = s.x + s.nx * (offset - 7 * scale);
      const tailTopY = s.y + s.ny * (offset - 7 * scale);
      const tailBotX = s.x - s.nx * (offset - 7 * scale);
      const tailBotY = s.y - s.ny * (offset - 7 * scale);
      return `<line x1="${xTop.toFixed(1)}" y1="${yTop.toFixed(1)}" x2="${tailTopX.toFixed(1)}" y2="${tailTopY.toFixed(1)}" stroke="${col}" stroke-opacity="0.55" stroke-width="${(1.1 * scale).toFixed(1)}" />
  <line x1="${xBot.toFixed(1)}" y1="${yBot.toFixed(1)}" x2="${tailBotX.toFixed(1)}" y2="${tailBotY.toFixed(1)}" stroke="${col}" stroke-opacity="0.55" stroke-width="${(1.1 * scale).toFixed(1)}" />
  <circle cx="${xTop.toFixed(1)}" cy="${yTop.toFixed(1)}" r="${r.toFixed(1)}" fill="#E0F2FE" stroke="${col}" stroke-width="${(1.3 * scale).toFixed(1)}" />
  <circle cx="${xBot.toFixed(1)}" cy="${yBot.toFixed(1)}" r="${r.toFixed(1)}" fill="#E0F2FE" stroke="${col}" stroke-width="${(1.3 * scale).toFixed(1)}" />`;
    });
    return `<g data-brush="lipid-bilayer">${pieces.join('\n  ')}</g>`;
  }

  if (brush.brush === 'dna-helix') {
    const samples = samplePolyline(pts, 6 * scale);
    const amp = 10 * scale;
    const freq = 0.085 / scale;
    const strandA: string[] = [];
    const strandB: string[] = [];
    const rungs: string[] = [];
    samples.forEach((s, idx) => {
      const wave = Math.sin(s.dist * freq) * amp;
      const ax = s.x + s.nx * wave;
      const ay = s.y + s.ny * wave;
      const bx = s.x - s.nx * wave;
      const by = s.y - s.ny * wave;
      strandA.push(`${ax.toFixed(1)},${ay.toFixed(1)}`);
      strandB.push(`${bx.toFixed(1)},${by.toFixed(1)}`);
      if (idx % 2 === 0 && Math.abs(wave) > amp * 0.25) {
        rungs.push(`<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#64748B" stroke-width="${(1.3 * scale).toFixed(1)}" />`);
      }
    });
    return `<g data-brush="dna-helix">${rungs.join('')}
  <polyline points="${strandA.join(' ')}" fill="none" stroke="${col}" stroke-width="${(2.6 * scale).toFixed(1)}" stroke-linecap="round" />
  <polyline points="${strandB.join(' ')}" fill="none" stroke="${col2}" stroke-width="${(2.6 * scale).toFixed(1)}" stroke-linecap="round" /></g>`;
  }

  if (brush.brush === 'rna-strand') {
    const samples = samplePolyline(pts, 7 * scale);
    const amp = 6 * scale;
    const strand: string[] = [];
    const ticks: string[] = [];
    samples.forEach((s, idx) => {
      const wave = Math.sin(s.dist * 0.09) * amp;
      const ax = s.x + s.nx * wave;
      const ay = s.y + s.ny * wave;
      strand.push(`${ax.toFixed(1)},${ay.toFixed(1)}`);
      if (idx % 2 === 0) {
        const tx = ax + s.nx * 7 * scale;
        const ty = ay + s.ny * 7 * scale;
        ticks.push(`<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${col}" stroke-width="${(1.4 * scale).toFixed(1)}" />`);
      }
    });
    return `<g data-brush="rna-strand">${ticks.join('')}
  <polyline points="${strand.join(' ')}" fill="none" stroke="${col}" stroke-width="${(2.4 * scale).toFixed(1)}" stroke-linecap="round" /></g>`;
  }

  if (brush.brush === 'actin' || brush.brush === 'microtubule') {
    const step = brush.brush === 'microtubule' ? 9 * scale : 8 * scale;
    const samples = samplePolyline(pts, step);
    const beads = samples.map((s, idx) => {
      const alt = idx % 2 === 0 ? col : col2;
      if (brush.brush === 'microtubule') {
        return `<circle cx="${(s.x + s.nx * 4 * scale).toFixed(1)}" cy="${(s.y + s.ny * 4 * scale).toFixed(1)}" r="${(3.2 * scale).toFixed(1)}" fill="${alt}" stroke="#FFFFFF" stroke-width="0.6" />
  <circle cx="${(s.x - s.nx * 4 * scale).toFixed(1)}" cy="${(s.y - s.ny * 4 * scale).toFixed(1)}" r="${(3.2 * scale).toFixed(1)}" fill="${col}" stroke="#FFFFFF" stroke-width="0.6" />`;
      }
      return `<circle cx="${(s.x + s.nx * (idx % 2 === 0 ? 2 : -2) * scale).toFixed(1)}" cy="${(s.y + s.ny * (idx % 2 === 0 ? 2 : -2) * scale).toFixed(1)}" r="${(3.6 * scale).toFixed(1)}" fill="${alt}" stroke="#FFFFFF" stroke-width="0.7" />`;
    });
    return `<g data-brush="${brush.brush}">${beads.join('')}</g>`;
  }

  // Default: membrane double-line
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return `<g data-brush="membrane">
  <path d="${d}" fill="none" stroke="${col}" stroke-opacity="0.22" stroke-width="${(11 * scale).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />
  <path d="${d}" fill="none" stroke="${col}" stroke-width="${(2.4 * scale).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />
</g>`;
}

/**
 * Computes edge-to-edge anchor coordinates between two schematic elements so
 * pathway arrows stay cleanly attached when elements are dragged.
 */
function computeConnectorEndpoints(from: SchematicElement, to: SchematicElement) {
  const cx1 = from.x + from.width / 2;
  const cy1 = from.y + from.height / 2;
  const cx2 = to.x + to.width / 2;
  const cy2 = to.y + to.height / 2;
  const dx = cx2 - cx1;
  const dy = cy2 - cy1;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  const pad1 = Math.min(from.width, from.height) * 0.44 + 6;
  const pad2 = Math.min(to.width, to.height) * 0.44 + 8;

  return {
    x1: cx1 + ux * pad1,
    y1: cy1 + uy * pad1,
    x2: cx2 - ux * pad2,
    y2: cy2 - uy * pad2,
  };
}

/**
 * Pure-SVG deterministic renderer for any `SchematicScene`. Produces a
 * self-contained vector SVG safe for inline Lab Notebook rendering,
 * multi-panel composition, and 600-DPI PNG / Illustrator SVG export.
 */
export function renderSchematicSvg(
  scene: SchematicScene,
  opts?: {
    fontFamily?: string;
    customWidthPx?: number;
    customHeightPx?: number;
    showTitle?: boolean;
  }
): string {
  const font = opts?.fontFamily || 'Inter, Arial, Helvetica, sans-serif';
  const vbW = Math.max(240, scene.width || 720);
  const vbH = Math.max(180, scene.height || 420);
  const outW = opts?.customWidthPx ? Math.round(opts.customWidthPx) : vbW;
  const outH = opts?.customHeightPx ? Math.round(opts.customHeightPx) : vbH;

  const elById = new Map(scene.elements.map((el) => [el.id, el]));

  const brushesSvg = (scene.brushes || [])
    .map((b) => renderBiologicalPathBrushSvg(b))
    .join('\n  ');

  const connectorsSvg = (scene.connectors || [])
    .map((conn) => {
      const from = elById.get(conn.fromId);
      const to = elById.get(conn.toId);
      if (!from || !to) return '';
      const { x1, y1, x2, y2 } = computeConnectorEndpoints(from, to);
      const col = conn.color || '#334155';
      const dash = conn.style === 'transport' ? ' stroke-dasharray="5 4"' : '';
      const markerEnd =
        conn.style === 'inhibition'
          ? ' marker-end="url(#cs-sch-inhibit)"'
          : conn.style === 'catalysis'
            ? ' marker-end="url(#cs-sch-catalysis)"'
            : ' marker-end="url(#cs-sch-arrow)"';
      const markerStart = conn.style === 'bidirectional' ? ' marker-start="url(#cs-sch-arrow-start)"' : '';

      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const d = conn.curved
        ? `M ${x1.toFixed(1)},${y1.toFixed(1)} Q ${midX.toFixed(1)},${(midY - 24).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
        : `M ${x1.toFixed(1)},${y1.toFixed(1)} L ${x2.toFixed(1)},${y2.toFixed(1)}`;

      const labelSvg = conn.label
        ? `<rect x="${(midX - conn.label.length * 3.2 - 6).toFixed(1)}" y="${(midY - 11).toFixed(1)}" width="${(conn.label.length * 6.4 + 12).toFixed(1)}" height="16" rx="4" fill="#FFFFFF" fill-opacity="0.92" stroke="#E2E8F0" stroke-width="0.8" />
  <text x="${midX.toFixed(1)}" y="${(midY + 0.5).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="9.5" font-weight="600" fill="#334155">${escXml(conn.label)}</text>`
        : '';

      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.9"${dash}${markerEnd}${markerStart} />
  ${labelSvg}`;
    })
    .join('\n  ');

  const elementsSvg = (scene.elements || [])
    .map((el) => {
      const rot = el.rotation
        ? ` transform="rotate(${el.rotation} ${(el.x + el.width / 2).toFixed(1)} ${(el.y + el.height / 2).toFixed(1)})"`
        : '';

      if (el.type === 'shape') {
        const fill = el.fill || '#F8FAFC';
        const stroke = el.stroke || '#CBD5E1';
        let body = '';
        if (el.shapeKind === 'ellipse') {
          body = `<ellipse cx="${(el.x + el.width / 2).toFixed(1)}" cy="${(el.y + el.height / 2).toFixed(1)}" rx="${(el.width / 2).toFixed(1)}" ry="${(el.height / 2).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" />`;
        } else {
          const rx = el.shapeKind === 'rect' ? 0 : 10;
          body = `<rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.width.toFixed(1)}" height="${el.height.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />`;
        }
        const label = el.label
          ? `<text x="${(el.x + el.width / 2).toFixed(1)}" y="${(el.shapeKind === 'panel' ? el.y + 18 : el.y + el.height / 2 + 4).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="${el.fontSize || 11.5}" font-weight="${el.fontWeight || '600'}" fill="#0F172A">${escXml(el.label)}</text>`
          : '';
        const sub = el.sublabel
          ? `<text x="${(el.x + el.width / 2).toFixed(1)}" y="${(el.shapeKind === 'panel' ? el.y + 32 : el.y + el.height / 2 + 19).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="9.5" fill="#475569">${escXml(el.sublabel)}</text>`
          : '';
        return `<g${rot}>${body}${label}${sub}</g>`;
      }

      if (el.type === 'text') {
        return `<g${rot}>
  <text x="${el.x.toFixed(1)}" y="${(el.y + (el.fontSize || 13)).toFixed(1)}" font-family="${font}" font-size="${el.fontSize || 13}" font-weight="${el.fontWeight || '600'}" fill="${el.fill || '#0F172A'}">${escXml(el.label || 'Label')}</text>
  ${el.sublabel ? `<text x="${el.x.toFixed(1)}" y="${(el.y + (el.fontSize || 13) + 15).toFixed(1)}" font-family="${font}" font-size="10" fill="#475569">${escXml(el.sublabel)}</text>` : ''}
</g>`;
      }

      // icon or dropped chart SVG
      const innerVb = el.svgViewBox || '0 0 100 100';
      const svgBody = el.svgBody
        ? el.tintColor
          ? sanitizeInlineSvg(`<svg viewBox="${innerVb}">${el.svgBody}</svg>`, el.tintColor).body
          : el.svgBody
        : '<rect x="10" y="10" width="80" height="80" rx="8" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2" />';

      const caption = el.label
        ? `<text x="${(el.x + el.width / 2).toFixed(1)}" y="${(el.y + el.height + 14).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="${el.fontSize || 10.5}" font-weight="${el.fontWeight || '600'}" fill="#0F172A">${escXml(el.label)}</text>`
        : '';
      const sub = el.sublabel
        ? `<text x="${(el.x + el.width / 2).toFixed(1)}" y="${(el.y + el.height + 26).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="9" fill="#475569">${escXml(el.sublabel)}</text>`
        : '';

      return `<g${rot}>
  <svg x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.width.toFixed(1)}" height="${el.height.toFixed(1)}" viewBox="${escXml(innerVb)}" preserveAspectRatio="xMidYMid meet">${svgBody}</svg>
  ${caption}${sub}
</g>`;
    })
    .join('\n  ');

  const titleSvg =
    opts?.showTitle !== false && scene.title
      ? `<text x="20" y="26" font-family="${font}" font-size="13.5" font-weight="700" fill="#0F172A">${escXml(scene.title)}</text>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${outW}" height="${outH}" role="img" aria-label="${escXml(scene.title || 'Scientific schematic')}">
  <defs>
    <marker id="cs-sch-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#334155" />
    </marker>
    <marker id="cs-sch-arrow-start" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 10 1.5 L 1.5 5 L 10 8.5 z" fill="#334155" />
    </marker>
    <marker id="cs-sch-inhibit" viewBox="0 0 10 12" refX="5" refY="6" markerWidth="7" markerHeight="8" orient="auto">
      <line x1="5" y1="1" x2="5" y2="11" stroke="#DC2626" stroke-width="2.6" stroke-linecap="round" />
    </marker>
    <marker id="cs-sch-catalysis" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <circle cx="5" cy="5" r="3.5" fill="#FFFFFF" stroke="#0D9488" stroke-width="1.8" />
    </marker>
  </defs>
  <rect width="${vbW}" height="${vbH}" fill="${escXml(scene.background || '#FFFFFF')}" />
  ${titleSvg}
  ${brushesSvg}
  ${elementsSvg}
  ${connectorsSvg}
</svg>`;
}

function builtinEl(
  id: string,
  iconId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  sublabel?: string
): SchematicElement {
  const icon = BUILTIN_SCHEMATIC_ICONS.find((i) => i.id === iconId) || BUILTIN_SCHEMATIC_ICONS[0];
  return {
    id,
    type: 'icon',
    x,
    y,
    width,
    height,
    label,
    sublabel,
    svgBody: icon.builtinSvgBody,
    svgViewBox: icon.builtinViewBox,
    iconMeta: {
      name: icon.name,
      author: icon.author,
      license: icon.license,
      licenseName: SCHEMATIC_LICENSES[icon.license].name,
      licenseUrl: SCHEMATIC_LICENSES[icon.license].url,
      source: icon.source,
      file: icon.file,
      attributionRequired: icon.attributionRequired,
    },
  };
}

export const SCHEMATIC_TEMPLATES: readonly SchematicTemplate[] = [
  {
    id: 'receptor-signaling',
    name: 'Receptor signaling cascade',
    category: 'Molecular biology',
    description: 'Lipid bilayer, transmembrane receptor activation, kinase phosphorylation, and nuclear transcription.',
    scene: {
      schema: 'conductviz-schematic/1',
      width: 720,
      height: 410,
      background: '#FFFFFF',
      title: 'Ligand-gated receptor signaling cascade',
      brushes: [
        {
          id: 'br-bilayer',
          brush: 'lipid-bilayer',
          points: [
            { x: 32, y: 138 },
            { x: 360, y: 130 },
            { x: 688, y: 138 },
          ],
          color: '#0284C7',
          scale: 1,
        },
        {
          id: 'br-dna',
          brush: 'dna-helix',
          points: [
            { x: 245, y: 356 },
            { x: 475, y: 356 },
          ],
          color: '#2563EB',
          secondaryColor: '#EA580C',
          scale: 0.9,
        },
      ],
      elements: [
        builtinEl('el-lig', 'builtin-small-molecule', 136, 30, 66, 52, 'Ligand', 'Agonist'),
        builtinEl('el-rec', 'builtin-receptor', 324, 82, 72, 86, '', ''),
        builtinEl('el-kin', 'builtin-protein-complex', 318, 224, 86, 66, 'Kinase cascade', 'Phosphorylation'),
        builtinEl('el-inh', 'builtin-antibody', 532, 220, 68, 68, 'Antagonist', 'mAb blockade'),
        builtinEl('el-nuc', 'builtin-nucleus', 110, 298, 84, 84, 'Target gene', 'Transcription'),
      ],
      connectors: [
        { id: 'c1', fromId: 'el-lig', toId: 'el-rec', style: 'activation', color: '#0F172A', label: 'Binding' },
        { id: 'c2', fromId: 'el-rec', toId: 'el-kin', style: 'activation', color: '#0F172A', label: 'RTK activation' },
        { id: 'c3', fromId: 'el-inh', toId: 'el-kin', style: 'inhibition', color: '#DC2626', label: 'Inhibits' },
        { id: 'c4', fromId: 'el-kin', toId: 'el-nuc', style: 'transport', color: '#0D9488', label: 'Translocation' },
      ],
    },
  },
  {
    id: 'behavioral-assay',
    name: 'Behavioral neuroscience assay',
    category: 'ConductScience Apparatus',
    description: 'Preclinical mouse cohort, Elevated Plus Maze & Open Field Arena testing, and automated behavioral scoring.',
    scene: {
      schema: 'conductviz-schematic/1',
      width: 720,
      height: 380,
      background: '#FFFFFF',
      title: 'Preclinical behavioral testing and tracking workflow',
      brushes: [],
      elements: [
        {
          id: 'p1',
          type: 'shape',
          shapeKind: 'panel',
          x: 24,
          y: 52,
          width: 205,
          height: 290,
          fill: '#F8FAFC',
          stroke: '#E2E8F0',
          label: '1. Cohort & dosing',
        },
        {
          id: 'p2',
          type: 'shape',
          shapeKind: 'panel',
          x: 256,
          y: 52,
          width: 208,
          height: 290,
          fill: '#F8FAFC',
          stroke: '#E2E8F0',
          label: '2. Apparatus testing',
        },
        {
          id: 'p3',
          type: 'shape',
          shapeKind: 'panel',
          x: 492,
          y: 52,
          width: 204,
          height: 290,
          fill: '#F8FAFC',
          stroke: '#E2E8F0',
          label: '3. Neural & endpoint readout',
        },
        builtinEl('m1', 'builtin-mouse-model', 64, 108, 120, 66, 'C57BL/6J cohort', 'n = 16 / arm'),
        builtinEl('s1', 'builtin-syringe', 72, 224, 104, 44, 'Compound dosing', 'Vehicle vs. active'),
        builtinEl('epm', 'builtin-elevated-plus-maze', 312, 98, 96, 96, 'Elevated Plus Maze', 'Open-arm time'),
        builtinEl('ofa', 'builtin-open-field-arena', 316, 224, 88, 88, 'Open Field Arena', 'Center zone & velocity'),
        builtinEl('br1', 'builtin-brain', 540, 106, 106, 82, 'Circuit histology', 'c-Fos / IHC'),
        builtinEl('mic', 'builtin-microscope', 550, 220, 86, 92, 'Confocal imaging', 'Quantification'),
      ],
      connectors: [
        { id: 'c1', fromId: 'm1', toId: 'epm', style: 'activation', color: '#334155', label: 'Day 7' },
        { id: 'c2', fromId: 'epm', toId: 'br1', style: 'activation', color: '#334155', label: 'Tissue' },
      ],
    },
  },
  {
    id: 'clinical-trial-timeline',
    name: 'Clinical trial workflow',
    category: 'Clinical research',
    description: 'Multicenter patient screening, randomization, therapeutic intervention, and primary clinical endpoint.',
    scene: {
      schema: 'conductviz-schematic/1',
      width: 720,
      height: 360,
      background: '#FFFFFF',
      title: 'Randomized multicenter clinical trial design',
      brushes: [],
      elements: [
        builtinEl('h1', 'builtin-hospital', 44, 126, 84, 84, 'Screening', 'Multicenter sites'),
        builtinEl('pt1', 'builtin-patient', 194, 126, 76, 92, 'Randomization', '1:1 stratified'),
        builtinEl('tx1', 'builtin-pill-capsule', 358, 80, 96, 54, 'Intervention arm', 'Active therapy'),
        builtinEl('tx2', 'builtin-syringe', 356, 214, 102, 46, 'Control arm', 'Standard care'),
        builtinEl('end1', 'builtin-heart', 556, 124, 92, 92, 'Primary endpoint', '12-month MACE'),
      ],
      connectors: [
        { id: 'c1', fromId: 'h1', toId: 'pt1', style: 'activation', color: '#334155', label: 'Eligible' },
        { id: 'c2', fromId: 'pt1', toId: 'tx1', style: 'activation', color: '#4F46E5', label: 'Arm A' },
        { id: 'c3', fromId: 'pt1', toId: 'tx2', style: 'transport', color: '#64748B', label: 'Arm B' },
        { id: 'c4', fromId: 'tx1', toId: 'end1', style: 'activation', color: '#4F46E5' },
        { id: 'c5', fromId: 'tx2', toId: 'end1', style: 'activation', color: '#64748B' },
      ],
    },
  },
  {
    id: 'crispr-rnaseq',
    name: 'CRISPR + RNA-seq pipeline',
    category: 'Genomics',
    description: 'Perturbation with CRISPR-Cas9, cellular harvest, 96-well library prep, and transcriptomic readout.',
    scene: {
      schema: 'conductviz-schematic/1',
      width: 720,
      height: 360,
      background: '#FFFFFF',
      title: 'CRISPR perturbation to bulk RNA-seq readout',
      brushes: [
        {
          id: 'br-rna',
          brush: 'rna-strand',
          points: [
            { x: 486, y: 274 },
            { x: 664, y: 274 },
          ],
          color: '#0D9488',
          scale: 1,
        },
      ],
      elements: [
        builtinEl('c1', 'builtin-crispr-cas9', 40, 122, 114, 82, 'CRISPR-Cas9', 'sgRNA editing'),
        builtinEl('c2', 'builtin-animal-cell', 214, 116, 94, 94, 'Edited cells', '72 h selection'),
        builtinEl('c3', 'builtin-well-plate-96', 376, 124, 112, 76, 'Library prep', '96-well barcoding'),
        builtinEl('c4', 'builtin-dna-strand', 548, 130, 124, 62, 'Sequencing', 'Differential expression'),
      ],
      connectors: [
        { id: 'k1', fromId: 'c1', toId: 'c2', style: 'activation', color: '#4F46E5', label: 'Edit' },
        { id: 'k2', fromId: 'c2', toId: 'c3', style: 'activation', color: '#334155', label: 'Lysis' },
        { id: 'k3', fromId: 'c3', toId: 'c4', style: 'activation', color: '#0D9488', label: 'Reads' },
      ],
    },
  },
  {
    id: 'microfluidic-droplet',
    name: 'Microfluidic droplet assay',
    category: 'ConductScience Apparatus',
    description: 'Precision syringe pump flow into a ConductScience microfluidic droplet chip and fluorescence imaging.',
    scene: {
      schema: 'conductviz-schematic/1',
      width: 720,
      height: 360,
      background: '#FFFFFF',
      title: 'Single-cell microfluidic droplet encapsulation workflow',
      brushes: [],
      elements: [
        builtinEl('sp1', 'builtin-syringe-pump', 42, 82, 114, 72, 'Aqueous phase', 'Cell suspension'),
        builtinEl('sp2', 'builtin-syringe-pump', 42, 212, 114, 72, 'Oil phase', 'Surfactant carrier'),
        builtinEl('chip1', 'builtin-microfluidic-chip', 268, 136, 152, 88, 'Droplet junction chip', '50 um PDMS channel'),
        builtinEl('mic1', 'builtin-microscope', 526, 124, 102, 110, 'High-speed imaging', 'Droplet sorting'),
      ],
      connectors: [
        { id: 'm1', fromId: 'sp1', toId: 'chip1', style: 'activation', color: '#0284C7', label: 'Inlet 1' },
        { id: 'm2', fromId: 'sp2', toId: 'chip1', style: 'activation', color: '#4F46E5', label: 'Inlet 2' },
        { id: 'm3', fromId: 'chip1', toId: 'mic1', style: 'transport', color: '#0D9488', label: 'Emulsion' },
      ],
    },
  },
];

export function createDefaultSchematicScene(title = 'Biological mechanism schematic'): SchematicScene {
  return JSON.parse(JSON.stringify({ ...SCHEMATIC_TEMPLATES[0].scene, title })) as SchematicScene;
}

const HANDOFF_STORAGE_KEY = 'conductscience:pending-schematic-figure:v1';
const BUNDLE_HANDOFF_STORAGE_KEY = 'conductscience:pending-conductviz-bundle:v1';

export function queueConductVizBundleForLabNotebook(figures: unknown[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      BUNDLE_HANDOFF_STORAGE_KEY,
      JSON.stringify({
        figures,
        queuedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function consumeQueuedConductVizBundleForLabNotebook<T = unknown>(): T[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BUNDLE_HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(BUNDLE_HANDOFF_STORAGE_KEY);
    const parsed = JSON.parse(raw) as { figures?: T[] };
    return Array.isArray(parsed.figures) && parsed.figures.length > 0 ? parsed.figures : null;
  } catch {
    return null;
  }
}

export function queueSchematicForLabNotebook(scene: SchematicScene, caption?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HANDOFF_STORAGE_KEY,
      JSON.stringify({
        scene,
        caption: caption || buildSchematicCredits(scene).legendSentence,
        queuedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function consumeQueuedSchematicForLabNotebook(): {
  scene: SchematicScene;
  caption: string;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(HANDOFF_STORAGE_KEY);
    const parsed = JSON.parse(raw) as { scene?: SchematicScene; caption?: string };
    if (parsed.scene && parsed.scene.schema === 'conductviz-schematic/1') {
      return {
        scene: parsed.scene,
        caption: parsed.caption || buildSchematicCredits(parsed.scene).legendSentence,
      };
    }
    return null;
  } catch {
    return null;
  }
}
