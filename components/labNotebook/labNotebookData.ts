import { renderFigureSvg, type NotebookFigure } from './figureEngine';
import { tableToMarkdown, type NotebookTable } from './tableEngine';
import type { NotebookPdfSource } from './pdfExtract';
import type { AuthorEntry } from './editorHelpers';
import type { CryptoSealEnvelope } from '@/lib/labNotebook/cryptoSeal';
import type { BenchBlobAttachment } from '@/lib/labNotebook/elnDomain';
import type {
  AuthorVoiceProfile,
  PersonalizePresetId,
  PersonalizedWriterBrief,
  WriterDestinationMode,
} from '@/lib/labNotebook/personalizeAndVoiceEngine';
import type {
  DataLibraryItem,
  LabEquipmentItem,
  LinkedMentionItem,
  StructuredTableBlock,
} from './structuredTableEngine';

export type NotebookSource = 'amsa-2026' | 'datathon' | 'conductvision' | 'blank';
export type DocumentMode = 'manuscript' | 'proposal';
export type ProposalPresetId = PersonalizePresetId;
export type NotebookView =
  | 'editor'
  | 'documents'
  | 'library'
  | 'data-library'
  | 'store'
  | 'figures'
  | 'tables'
  | 'workflows'
  | 'submit';

export interface DocumentMetaHeader {
  id: string;
  label: string;
  value: string;
  url?: string;
}
export type RightPanelTab = 'ai' | 'papers' | 'checklist';
export type ManuscriptFormat = 'brief-report' | 'original-research' | 'study-protocol';
export type CitationStyle = 'ama' | 'vancouver' | 'apa';
export const SUBMISSION_HANDOFF_KEY = 'cs-lab-notebook-submission-handoff-v1';
export type SectionKey =
  | 'abstract'
  | 'introduction'
  | 'methods'
  | 'results'
  | 'discussion'
  | 'references';

export interface NotebookCitation {
  id: string;
  number: number;
  title: string;
  authors: string;
  venue: string;
  year: string;
  doi?: string;
  pmid?: string;
  url?: string;
  ama: string;
}

export interface ChecklistItemState {
  id: string;
  text: string;
  checked: boolean;
}

export interface SuggestedEditItem {
  id: string;
  section: string;
  category: 'typo' | 'grammar' | 'punctuation' | 'clarity' | 'consistency';
  original: string;
  replacement: string;
  reason: string;
}

export interface NotebookChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  targetSection?: SectionKey;
  edits?: SuggestedEditItem[];
  appliedEditIds?: string[];
  dismissedEditIds?: string[];
}

export interface AttachedFigure {
  id: string;
  label: string;
  filename: string;
  caption: string;
  imageUrl: string;
  sourceUrl?: string;
}

export interface BoundStatisticalTupleState {
  id: string;
  endpoint: string;
  comparisonOrArm: string;
  metricType: string;
  estimate: string;
  lower?: string;
  upper?: string;
  pValue?: string;
  numerator?: number;
  denominator?: number;
  testName?: string;
  locked: boolean;
}

export interface StatcheckAuditFlagState {
  id: string;
  severity: 'error' | 'warning';
  code: string;
  section: string;
  excerpt: string;
  message: string;
  suggestedFix?: string;
}

export interface StatisticalFactLedgerState {
  generatedAt: string;
  sourceMode: 'raw_tabular' | 'draft_audit' | 'hybrid';
  studyDesign: string;
  claimCeiling: 'causal_rct' | 'observational_association' | 'descriptive_exploratory';
  totalN: number | null;
  armDenominators: Record<string, number>;
  tuples: BoundStatisticalTupleState[];
  auditFlags: StatcheckAuditFlagState[];
  reproducibleScriptPy?: string;
}

export interface ManuscriptCommit {
  id: string;
  shortSha: string;
  message: string;
  createdAt: string;
  source:
    | 'baseline'
    | 'checkpoint'
    | 'ai-writer'
    | 'inline-comment'
    | 'highlight-rewrite'
    | 'copyedit'
    | 'journal-branch'
    | 'restore'
    | 'signed-seal';
  journalTitle?: string;
  versionTag?: string;
  engineLabel?: string;
  modelId?: string;
  executionHost?: string;
  methodSummary?: string;
  verificationSummary?: string;
  diffNotes?: string[];
  cryptoSeal?: CryptoSealEnvelope;
  wordCount: number;
  deltaWords: number;
  title: string;
  sections: Record<SectionKey, string>;
}

export interface InlineCommentTurn {
  id: string;
  role: 'author' | 'ai-writer';
  authorName?: string;
  text: string;
  createdAt: string;
  engineLabel?: string;
  proposedReplacement?: string | null;
  applied?: boolean;
  rejected?: boolean;
}

export interface InlineWriterComment {
  id: string;
  section: SectionKey;
  kind?: 'ai' | 'note' | 'suggestion';
  quotedText: string;
  resolved: boolean;
  createdAt: string;
  journalTitle?: string;
  turns: InlineCommentTurn[];
}

export interface PersistedJournalImprintMeta {
  id: string;
  nlmId: string;
  title: string;
  issn: string | null;
  publisher: string;
  policyId: string | null;
  cslStyleTitle: string | null;
  writerFamily: string;
  figurePresetId: string;
  paletteKey: string;
  iconMonogram: string;
}

export interface NotebookDocument {
  id: string;
  source: NotebookSource;
  posterCode: string;
  title: string;
  track: string;
  authors: string;
  school: string;
  authorEntries?: AuthorEntry[];
  checklistName: string;
  journalSlug: string;
  doi: string;
  claimToken: string;
  sourceUrl?: string;
  documentMode?: DocumentMode;
  metaHeaders?: DocumentMetaHeader[];
  proposalWordBudget?: number | null;
  format: ManuscriptFormat;
  sections: Record<SectionKey, string>;
  sectionOrder?: SectionKey[];
  sectionLabels?: Partial<Record<SectionKey, string>>;
  sectionLocks: Record<SectionKey, boolean>;
  citations: NotebookCitation[];
  citationStyle: CitationStyle;
  figures: NotebookFigure[];
  tables: NotebookTable[];
  structuredTables?: StructuredTableBlock[];
  dataLibraryItems?: DataLibraryItem[];
  equipmentItems?: LabEquipmentItem[];
  linkedMentions?: LinkedMentionItem[];
  pdfSources: NotebookPdfSource[];
  attachedFigures?: AttachedFigure[];
  /** Files kept with the entry as they came: in the account by their SHA-256, or in `inlineData` when signed out. */
  attachments?: BenchBlobAttachment[];
  shareToken?: string;
  shareRole?: 'private' | 'coauthor' | 'commenter' | 'viewer';
  isSharedWithMe?: boolean;
  sharedAccessRole?: 'coauthor' | 'commenter' | 'viewer';
  collaboratorInviteToken?: string;
  versionRev?: number;
  versionCommits?: ManuscriptCommit[];
  inlineComments?: InlineWriterComment[];
  preferredWriterEngine?: 'auto' | 'gemini' | 'vllm-lora' | 'anthropic' | 'openai';
  selectedJournalMeta?: PersistedJournalImprintMeta;
  writerJournalFamily?: string;
  writerPieceType?: string;
  selectedJournalImprint?: {
    id: string;
    nlmId: string;
    title: string;
    issn: string | null;
    publisher: string;
    policyId: string | null;
    cslStyleTitle: string | null;
    writerFamily: string;
    figurePresetId: string;
    paletteKey: string;
    iconMonogram: string;
  };
  authorExemplars?: string;
  writerDestination?: WriterDestinationMode;
  personalizedBrief?: PersonalizedWriterBrief | null;
  activeVoiceProfile?: AuthorVoiceProfile | null;
  zeroEgressOnly?: boolean;
  factLedger?: StatisticalFactLedgerState | null;
  checklistItems: ChecklistItemState[];
  updatedAt: string;
}

export interface LibraryPaperResult {
  id: string;
  kind: string;
  title: string;
  summary: string;
  authors: string;
  venue: string;
  year: string;
  doi?: string;
  pmid?: string;
  url: string;
}

export interface InitialNotebookSeed {
  source: NotebookSource;
  documentId?: string;
  posterCode: string;
  title: string;
  track: string;
  authors: string;
  school: string;
  authorEntries?: AuthorEntry[];
  checklistName: string;
  checklistFocus: string[];
  journalSlug: string;
  doi: string;
  claimToken: string;
  background: string;
  methods: string;
  results: string;
  conclusions: string;
  structuredAbstract: string;
  question: string;
  specialty: string;
  datasetName: string;
  isSignedIn: boolean;
  initialIsStaff?: boolean;
  preferredDocId?: string;
  preferredShareToken?: string;
  sourceUrl?: string;
  attachedFigures?: AttachedFigure[];
  handoffNotice?: string;
}

export const SECTION_ORDER: SectionKey[] = [
  'abstract',
  'introduction',
  'methods',
  'results',
  'discussion',
  'references',
];

export const SECTION_LABELS: Record<SectionKey, string> = {
  abstract: 'Abstract',
  introduction: 'Introduction',
  methods: 'Methods',
  results: 'Results & Figures',
  discussion: 'Discussion',
  references: 'References',
};

export function getSectionLabel(
  doc: { sectionLabels?: Partial<Record<SectionKey, string>> } | null | undefined,
  section: SectionKey
): string {
  const custom = doc?.sectionLabels?.[section]?.trim();
  return custom || SECTION_LABELS[section];
}

export interface ProposalPresetDefinition {
  id: ProposalPresetId;
  label: string;
  description: string;
  sectionLabels: Record<SectionKey, string>;
  defaultMetaHeaders: DocumentMetaHeader[];
}

export const PROPOSAL_PRESETS: Record<ProposalPresetId, ProposalPresetDefinition> = {
  'nih-challenge': {
    id: 'nih-challenge',
    label: 'NIH Challenge',
    description: '5 equally weighted challenge criteria plus references',
    sectionLabels: {
      abstract: '1. Problem, Scientific Rationale, and Scope',
      introduction: '2. Prototype, User Workflow, and Architecture',
      methods: '3. Scientific Rigor, Validation, and Safety',
      results: '4. Engagement, Impact, and Feasibility',
      discussion: '5. Innovation and Differentiation',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-program', label: 'Challenge / Sponsor', value: 'NIH Challenge' },
      { id: 'mh-entrant', label: 'Entrant', value: 'ConductScience Inc.' },
      { id: 'mh-deadline', label: 'Deadline', value: '' },
      { id: 'mh-limit', label: 'Page / Word Limit', value: '6 pages max' },
      { id: 'mh-prototype', label: 'Live Prototype', value: '' },
    ],
  },
  'nih-grant': {
    id: 'nih-grant',
    label: 'NIH Grant / SBIR',
    description: 'Specific Aims, Significance, Innovation, Approach, and Team',
    sectionLabels: {
      abstract: 'Specific Aims',
      introduction: 'Significance',
      methods: 'Innovation',
      results: 'Approach & Preliminary Data',
      discussion: 'Timeline, Team, and Environment',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-mechanism', label: 'Mechanism', value: 'NIH SBIR / R01' },
      { id: 'mh-agency', label: 'Institute / Agency', value: '' },
      { id: 'mh-deadline', label: 'Due Date', value: '' },
      { id: 'mh-limit', label: 'Page Limit', value: '6 or 12 pages' },
      { id: 'mh-org', label: 'Applicant Organization', value: 'ConductScience Inc.' },
    ],
  },
  'federal-concept': {
    id: 'federal-concept',
    label: 'Federal RFA / Concept Paper',
    description: 'Executive Summary, Agency Alignment, Technical Approach, Milestones & Risks',
    sectionLabels: {
      abstract: 'Executive Summary',
      introduction: 'Technical Need & Agency Alignment',
      methods: 'Technical Approach & Architecture',
      results: 'Milestones, Validation & Deliverables',
      discussion: 'Team Capability, Budget & Risk Mitigation',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-rfa', label: 'Solicitation / RFA', value: '' },
      { id: 'mh-agency', label: 'Agency', value: '' },
      { id: 'mh-deadline', label: 'Submission Date', value: '' },
      { id: 'mh-limit', label: 'Page Limit', value: '5 pages max' },
    ],
  },
  datathon: {
    id: 'datathon',
    label: 'Datathon / Hackathon',
    description: 'Clinical Question, Dataset & Cohort, Methodology, Key Results & Limitations',
    sectionLabels: {
      abstract: 'Clinical Question & Headline Finding',
      introduction: 'Dataset & Cohort Definition',
      methods: 'Methodology & Validation Hygiene',
      results: 'Key Results & Visualizations',
      discussion: 'Clinical Translation & Limitations',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-event', label: 'Datathon / Track', value: 'ConductScience Datathon' },
      { id: 'mh-team', label: 'Team', value: '' },
      { id: 'mh-dataset', label: 'Dataset', value: '' },
      { id: 'mh-limit', label: 'Word Limit', value: '1,500 words' },
    ],
  },
  'iacuc-arrive': {
    id: 'iacuc-arrive',
    label: 'IACUC / ARRIVE 2.0 Protocol',
    description: 'NRC Guide (8th ed.), AVMA 2020, 3Rs, power justification, humane endpoints & formulary lock',
    sectionLabels: {
      abstract: '1. Lay Summary & Scientific Justification',
      introduction: '2. Species, Strain, Sex & Power Justification (Reduction)',
      methods: '3. Experimental Procedures, Apparatus & Refinement (3Rs)',
      results: '4. Anesthesia, Analgesia, Monitoring & Humane Endpoints',
      discussion: '5. Euthanasia (AVMA), Housing, Personnel & ARRIVE 2.0',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-committee', label: 'Committee / Protocol', value: 'IACUC / ARRIVE 2.0' },
      { id: 'mh-pi', label: 'Principal Investigator', value: '' },
      { id: 'mh-species', label: 'Species / Strain', value: '' },
      { id: 'mh-usda', label: 'USDA Pain Category', value: '' },
    ],
  },
  'conjecture-rfp': {
    id: 'conjecture-rfp',
    label: 'Conjecture & Registered Test Proposal',
    description: 'Falsifiable conjecture, atomic sub-questions, 4-page lab test, negative-result plan & CryptoSeal',
    sectionLabels: {
      abstract: '1. Conjecture, Candidates & Prior Evidence',
      introduction: '2. Experimental Approach, Controls & Negative-Result Plan',
      methods: '3. Team & Relevant Track Record',
      results: '4. Milestone Budget, Timeline & Open Deliverables',
      discussion: '5. Biosafety, IACUC / IRB & Preregistration',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-conjecture', label: 'Conjecture / RFP', value: '' },
      { id: 'mh-status', label: 'Epistemic Status', value: 'Computational prediction / Testable hypothesis' },
      { id: 'mh-limit', label: 'Proposal Cap', value: '4 pages max (<= 2,000 words)' },
      { id: 'mh-prereg', label: 'Preregistration', value: 'CryptoSeal pre-experiment lock' },
    ],
  },
  custom: {
    id: 'custom',
    label: 'Custom Proposal',
    description: 'Flexible narrative sections and custom header fields',
    sectionLabels: {
      abstract: 'Executive Summary',
      introduction: 'Background & Unmet Need',
      methods: 'Proposed Solution',
      results: 'Evidence & Execution Plan',
      discussion: 'Impact & Next Steps',
      references: 'References',
    },
    defaultMetaHeaders: [
      { id: 'mh-audience', label: 'Sponsor / Audience', value: '' },
      { id: 'mh-org', label: 'Organization', value: 'ConductScience Inc.' },
      { id: 'mh-deadline', label: 'Target Date', value: '' },
      { id: 'mh-limit', label: 'Format / Limit', value: '' },
    ],
  },
};

export const FORMAT_WORD_TARGETS: Record<ManuscriptFormat, number> = {
  'brief-report': 1200,
  'original-research': 3500,
  'study-protocol': 2200,
};

const STORAGE_KEY = 'conductscience:lab-notebook:docs:v2';

export function defaultChecklistFor(checklistName: string): ChecklistItemState[] {
  const key = checklistName.toUpperCase();
  if (key.includes('PRISMA')) {
    return [
      { id: 'c1', text: 'State search databases, exact date range, and full search string in Methods.', checked: false },
      { id: 'c2', text: 'Include a PRISMA 2020 flow diagram with counts at identification, screening, and inclusion.', checked: false },
      { id: 'c3', text: 'Report risk-of-bias assessment and certainty of evidence (for example, RoB 2 or GRADE).', checked: false },
      { id: 'c4', text: 'Specify effect measures, heterogeneity model, and sensitivity analyses.', checked: false },
    ];
  }
  if (key.includes('CARE')) {
    return [
      { id: 'c1', text: 'Confirm patient de-identification and written informed consent for publication.', checked: false },
      { id: 'c2', text: 'Provide a clear clinical timeline of presentation, workup, interventions, and follow-up.', checked: false },
      { id: 'c3', text: 'Explain diagnostic reasoning, differential diagnoses, and clinical takeaway lessons.', checked: false },
    ];
  }
  if (key.includes('ARRIVE')) {
    return [
      { id: 'c1', text: 'Specify animal species, strain, sex, age/weight, housing conditions, and ethical approval (IACUC/ARRIVE 2.0).', checked: false },
      { id: 'c2', text: 'Document experimental apparatus dimensions, calibration scale, frame rate, and zone definitions.', checked: false },
      { id: 'c3', text: 'Report sample size justification, randomization, blinding of analysis, and exclusion criteria.', checked: false },
      { id: 'c4', text: 'Provide primary behavioral endpoints with exact summary statistics and shareable source tracking data.', checked: false },
    ];
  }
  if (key.includes('TRIPOD')) {
    return [
      { id: 'c1', text: 'Describe cohort provenance, inclusion criteria, and train/validation/test split hygiene.', checked: false },
      { id: 'c2', text: 'Report discrimination (ROC AUC), calibration, and subgroup equity metrics.', checked: false },
      { id: 'c3', text: 'Link reproducible analysis code and dataset DOI with zero patient identifiers.', checked: false },
    ];
  }
  return [
    { id: 'c1', text: 'State study design, setting, eligibility criteria, and observation window in Methods.', checked: false },
    { id: 'c2', text: 'Define primary exposure, outcome variables, and handling of missing data or confounders.', checked: false },
    { id: 'c3', text: 'Report sample size, baseline demographics, and confidence intervals alongside p-values.', checked: false },
    { id: 'c4', text: 'Discuss key sources of bias, generalizability, and clinical implications.', checked: false },
  ];
}

export function buildDocumentFromSeed(seed: InitialNotebookSeed): NotebookDocument {
  const id = seed.posterCode
    ? `amsa-${seed.posterCode}`
    : seed.source === 'conductvision' && seed.documentId
      ? `cv-${seed.documentId}`
      : seed.source === 'datathon'
        ? `datathon-${(seed.specialty || 'neurology').toLowerCase()}`
        : `doc-${Date.now()}`;

  const checklistItems: ChecklistItemState[] =
    seed.checklistFocus.length > 0
      ? seed.checklistFocus.map((text, idx) => ({ id: `p-${idx + 1}`, text, checked: false }))
      : defaultChecklistFor(seed.checklistName);

  const abstractText =
    seed.structuredAbstract.trim() ||
    [
      seed.background ? `Background: ${seed.background}` : '',
      seed.methods ? `Methods: ${seed.methods}` : '',
      seed.results ? `Results: ${seed.results}` : '',
      seed.conclusions ? `Conclusions: ${seed.conclusions}` : '',
    ]
      .filter(Boolean)
      .join('\n\n') ||
    seed.question;

  const introText =
    seed.background.trim() ||
    (seed.source === 'datathon' && seed.question
      ? `Public biomedical datasets vary in documentation completeness, code availability, and site-level batch controls. This study investigates: ${seed.question}`
      : '');

  const methodsText =
    seed.methods.trim() ||
    (seed.source === 'datathon'
      ? `We audited public datasets within the ${seed.specialty || 'Neurology'} partition using a 5-point AI readiness and leakage rubric, followed by deterministic statistical verification and held-out model benchmarking.`
      : '');

  return {
    id,
    source: seed.source,
    posterCode: seed.posterCode,
    title: seed.title,
    track: seed.track,
    authors: seed.authors,
    school: seed.school,
    checklistName: seed.checklistName || 'STROBE',
    journalSlug:
      seed.journalSlug ||
      (seed.source === 'amsa-2026' || seed.source === 'datathon'
        ? 'amsa-journal'
        : 'conductscience-journal'),
    doi: seed.doi,
    claimToken: seed.claimToken,
    ...(seed.sourceUrl ? { sourceUrl: seed.sourceUrl } : {}),
    format: seed.source === 'conductvision' ? 'original-research' : 'brief-report',
    sections: {
      abstract: abstractText,
      introduction: introText,
      methods: methodsText,
      results: seed.results.trim(),
      discussion: seed.conclusions.trim(),
      references: '',
    },
    sectionLocks: {
      abstract: Boolean(abstractText),
      introduction: Boolean(seed.source === 'conductvision' && introText),
      methods: Boolean(seed.source === 'conductvision' && methodsText),
      results: Boolean(seed.source === 'conductvision' && seed.results.trim()),
      discussion: false,
      references: false,
    },
    citations: [],
    citationStyle: 'ama',
    figures: [],
    tables: [],
    pdfSources: [],
    attachedFigures: Array.isArray(seed.attachedFigures) ? seed.attachedFigures : [],
    checklistItems,
    updatedAt: new Date().toISOString(),
  };
}

export function loadStoredDocuments(): NotebookDocument[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NotebookDocument =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as NotebookDocument).id === 'string' &&
        typeof (item as NotebookDocument).title === 'string' &&
        Boolean((item as NotebookDocument).sections)
    );
  } catch {
    return [];
  }
}

/** Keeps every document. Answers false when this browser has no room, and then what was stored before is still there. */
export function saveStoredDocuments(docs: NotebookDocument[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
    return true;
  } catch {
    return false;
  }
}

export function countDocumentWords(doc: NotebookDocument): number {
  return SECTION_ORDER.reduce((sum, key) => {
    const clean = (doc.sections[key] || '').trim();
    return sum + (clean ? clean.split(/\s+/).filter(Boolean).length : 0);
  }, 0);
}

export function countReadySections(doc: NotebookDocument): number {
  return SECTION_ORDER.filter((key) => doc.sectionLocks[key]).length;
}

export function formatCitationByStyle(
  item: Pick<NotebookCitation, 'authors' | 'title' | 'venue' | 'year' | 'doi' | 'url'>,
  number: number,
  style: CitationStyle = 'ama'
): string {
  const doiPart = item.doi ? ` doi:${item.doi}` : item.url ? ` ${item.url}` : '';
  if (style === 'vancouver') {
    return `${number}. ${item.authors}. ${item.title}. ${item.venue}. ${item.year}.${doiPart}`.replace(/\.\./g, '.');
  }
  if (style === 'apa') {
    const link = item.doi ? ` https://doi.org/${item.doi}` : item.url ? ` ${item.url}` : '';
    return `${number}. ${item.authors} (${item.year}). ${item.title}. ${item.venue}.${link}`.replace(/\.\./g, '.');
  }
  return `${number}. ${item.authors}. ${item.title}. ${item.venue}. ${item.year}.${doiPart}`.replace(/\.\./g, '.');
}

export function formatAmaCitation(
  item: LibraryPaperResult,
  number: number,
  style: CitationStyle = 'ama'
): NotebookCitation {
  return {
    id: item.id,
    number,
    title: item.title,
    authors: item.authors,
    venue: item.venue,
    year: item.year,
    doi: item.doi,
    url: item.url,
    ama: formatCitationByStyle(item, number, style),
  };
}

export function reformatCitationsByStyle(
  citations: NotebookCitation[],
  style: CitationStyle
): NotebookCitation[] {
  return citations.map((c, idx) => ({
    ...c,
    number: idx + 1,
    ama: formatCitationByStyle(c, idx + 1, style),
  }));
}

/**
 * Inserts text (such as an inline `[n]` citation) at the author's exact cursor
 * position inside a section instead of blindly appending to the end.
 */
export function insertAtCursor(
  text: string,
  cursorStart: number | undefined,
  cursorEnd: number | undefined,
  insertion: string
): string {
  if (cursorStart === undefined || cursorStart < 0 || cursorStart > text.length) {
    const trimmed = text.trimEnd();
    return trimmed ? `${trimmed} ${insertion}` : insertion;
  }
  const end = cursorEnd !== undefined && cursorEnd >= cursorStart ? Math.min(cursorEnd, text.length) : cursorStart;
  const before = text.slice(0, cursorStart);
  const after = text.slice(end);
  const needsSpaceBefore = before.length > 0 && !/[\s(\[]$/.test(before);
  const needsSpaceAfter = after.length > 0 && !/^[\s.,;:?!)\]]/.test(after);
  return `${before}${needsSpaceBefore ? ' ' : ''}${insertion}${needsSpaceAfter ? ' ' : ''}${after}`;
}

/**
 * Synchronizes inline `[n]` markers across all body sections whenever a citation
 * is deleted: removes `[removedNum]` and decrements every `[k]` where `k > removedNum`.
 */
export function renumberInlineCitations(
  sections: Record<SectionKey, string>,
  removedNum: number
): Record<SectionKey, string> {
  const updateBody = (body: string) =>
    body
      .replace(/\[(\d+)\]/g, (full, rawNum: string) => {
        const n = Number(rawNum);
        if (n === removedNum) return '';
        if (n > removedNum) return `[${n - 1}]`;
        return full;
      })
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ ([.,;:])/g, '$1');

  return {
    abstract: updateBody(sections.abstract),
    introduction: updateBody(sections.introduction),
    methods: updateBody(sections.methods),
    results: updateBody(sections.results),
    discussion: updateBody(sections.discussion),
    references: sections.references,
  };
}

export interface PreSubmissionCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export function runPreSubmissionStructuralChecks(doc: NotebookDocument): PreSubmissionCheckItem[] {
  const words = countDocumentWords(doc);
  const personalizedCap =
    doc.writerDestination === 'personalized' && doc.personalizedBrief?.limits?.maxWords
      ? doc.personalizedBrief.limits.maxWords
      : null;
  const target = personalizedCap || doc.proposalWordBudget || FORMAT_WORD_TARGETS[doc.format];
  const targetLabel =
    doc.writerDestination === 'personalized' && doc.personalizedBrief?.name
      ? doc.personalizedBrief.name
      : doc.format;
  const bodyAll = `${doc.sections.abstract}\n${doc.sections.introduction}\n${doc.sections.methods}\n${doc.sections.results}\n${doc.sections.discussion}`;

  const citedNums = new Set<number>();
  const citeMatches = bodyAll.matchAll(/\[(\d+)\]/g);
  for (const m of citeMatches) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) citedNums.add(n);
  }
  const unresolvedCites = [...citedNums].filter((n) => n < 1 || n > doc.citations.length);

  const missingFigRefs = (doc.figures || [])
    .filter((f) => !new RegExp(`\\bFig(?:ure)?\\.?\\s*${f.number}\\b`, 'i').test(bodyAll))
    .map((f) => `Figure ${f.number}`);

  const missingTableRefs = (doc.tables || [])
    .filter((t) => !new RegExp(`\\bTable\\s*${t.number}\\b`, 'i').test(bodyAll))
    .map((t) => `Table ${t.number}`);

  const checkedCount = doc.checklistItems.filter((c) => c.checked).length;

  return [
    {
      id: 'word-limit',
      label: 'Word count within target',
      passed: words > 0 && words <= Math.round(target * 1.15),
      detail: `${words.toLocaleString()} words (target <= ${target.toLocaleString()} for ${targetLabel})`,
    },
    {
      id: 'citations-resolved',
      label: 'Inline citations synchronized',
      passed: unresolvedCites.length === 0,
      detail:
        unresolvedCites.length === 0
          ? `${doc.citations.length} verified reference(s) in ${doc.citationStyle.toUpperCase()} style`
          : `Unresolved citation marker(s): ${unresolvedCites.map((n) => `[${n}]`).join(', ')}`,
    },
    {
      id: 'figures-referenced',
      label: 'Figures & tables cited in text',
      passed: missingFigRefs.length === 0 && missingTableRefs.length === 0,
      detail:
        missingFigRefs.length === 0 && missingTableRefs.length === 0
          ? `${(doc.figures || []).length} figure(s) and ${(doc.tables || []).length} table(s) referenced cleanly`
          : `Mention ${[...missingFigRefs, ...missingTableRefs].join(', ')} inside Results text`,
    },
    {
      id: 'checklist-progress',
      label: `${doc.checklistName} checklist`,
      passed: doc.checklistItems.length === 0 || checkedCount === doc.checklistItems.length,
      detail: `${checkedCount} of ${doc.checklistItems.length} reporting items checked`,
    },
  ];
}

export async function searchMainSiteLibrary(query: string): Promise<{
  results: LibraryPaperResult[];
  provider: 'conductscience' | 'crossref';
}> {
  const clean = query.trim();
  if (!clean) return { results: [], provider: 'conductscience' };

  try {
    const res = await fetch(`/api/search/v1?q=${encodeURIComponent(clean)}&as=words`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          kinds?: Array<{
            name?: string;
            rows?: Array<{ title?: string; summary?: string; record?: string }>;
          }>;
        };
      };
      const kinds = json.data?.kinds || [];
      const citableOrder = (name: string) => {
        const l = name.toLowerCase();
        if (l.includes('paper') || l.includes('article') || l.includes('preprint')) return 0;
        if (l.includes('trial')) return 1;
        if (l.includes('dataset') || l.includes('grant')) return 2;
        return 9;
      };
      const sortedKinds = [...kinds]
        .filter((k) => citableOrder(k.name || '') < 9)
        .sort((a, b) => citableOrder(a.name || '') - citableOrder(b.name || ''));
      const mapped: LibraryPaperResult[] = [];
      for (const kind of sortedKinds) {
        const kindName = kind.name || 'Library';
        for (const row of (kind.rows || []).slice(0, 5)) {
          const title = (row.title || '').trim();
          if (!title) continue;
          const summary = (row.summary || '').trim();
          const url = (row.record || '').trim() || `/search?q=${encodeURIComponent(clean)}`;
          const doiMatch = /10\.\d{4,9}\/[^\s,;)]+/i.exec(`${summary} ${url}`);
          const pmidMatch =
            /\/library\/papers\/(\d{5,10})\b/i.exec(url) ||
            /\bpmid[:\s]+(\d{5,10})\b/i.exec(`${summary} ${url}`);
          const yearMatch = /\b(19|20)\d{2}\b/.exec(summary);
          mapped.push({
            id: url || `${kindName}-${mapped.length}`,
            kind: kindName,
            title,
            summary,
            authors: kindName === 'Trials' ? 'ClinicalTrials.gov Investigators' : 'ConductScience Indexed Authors',
            venue:
              kindName === 'Trials'
                ? 'ClinicalTrials.gov'
                : 'ConductScience Library',
            year: yearMatch ? yearMatch[0] : '2026',
            doi: doiMatch ? doiMatch[0] : undefined,
            pmid: pmidMatch ? pmidMatch[1] : undefined,
            url,
          });
        }
      }
      if (mapped.length > 0) {
        return { results: mapped.slice(0, 10), provider: 'conductscience' };
      }
    }
  } catch {
    // Fall back to Crossref if local dev lacks Library search upstream.
  }

  try {
    const res = await fetch(
      `https://api.crossref.org/works?query=${encodeURIComponent(clean)}&rows=8&select=DOI,title,author,container-title,issued,URL`
    );
    if (!res.ok) return { results: [], provider: 'crossref' };
    const json = (await res.json()) as {
      message?: {
        items?: Array<{
          DOI?: string;
          title?: string[];
          author?: Array<{ family?: string; given?: string }>;
          'container-title'?: string[];
          issued?: { 'date-parts'?: number[][] };
          URL?: string;
        }>;
      };
    };
    const results: LibraryPaperResult[] = [];
    for (const [idx, item] of (json.message?.items || []).entries()) {
      const title = item.title?.[0]?.trim() || '';
      if (!title) continue;
      const venue = item['container-title']?.[0]?.trim() || 'Peer-reviewed journal';
      const authorNames = (item.author || [])
        .slice(0, 3)
        .map((a) => `${a.family || ''} ${(a.given || '').slice(0, 1)}`.trim())
        .filter(Boolean);
      const authors =
        authorNames.length > 0
          ? (item.author || []).length > 3
            ? `${authorNames.join(', ')}, et al.`
            : authorNames.join(', ')
          : 'Investigators';
      const year = String(item.issued?.['date-parts']?.[0]?.[0] || 2025);
      const doi = item.DOI?.trim();
      results.push({
        id: doi || `cr-${idx}`,
        kind: 'Paper',
        title,
        summary: `${authors} · ${venue} (${year})`,
        authors,
        venue,
        year,
        ...(doi ? { doi } : {}),
        url: doi ? `https://doi.org/${doi}` : item.URL || '',
      });
    }
    return { results, provider: 'crossref' };
  } catch {
    return { results: [], provider: 'crossref' };
  }
}

export async function lookupMainSiteDoi(rawDoi: string): Promise<LibraryPaperResult | null> {
  const cleaned = rawDoi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  if (!cleaned) return null;
  try {
    const res = await fetch(`/api/references/lookup?doi=${encodeURIComponent(cleaned)}`);
    if (res.ok) {
      const ref = (await res.json()) as {
        title?: string;
        creators?: string[];
        authors?: string[] | string;
        source?: string;
        journal?: string;
        year?: number | string;
        doiUrl?: string;
      };
      if (ref.title) {
        const rawAuthorList =
          Array.isArray(ref.creators) && ref.creators.length > 0
            ? ref.creators
            : Array.isArray(ref.authors)
              ? ref.authors
              : typeof ref.authors === 'string' && ref.authors.trim()
                ? [ref.authors.trim()]
                : [];
        const authors =
          rawAuthorList.length > 3
            ? `${rawAuthorList.slice(0, 3).join(', ')}, et al.`
            : rawAuthorList.length > 0
              ? rawAuthorList.join(', ')
              : 'Investigators';
        const year = String(ref.year || 2025);
        const venue = (ref.source || ref.journal || 'Peer-reviewed journal').trim();
        return {
          id: cleaned,
          kind: 'DOI',
          title: ref.title,
          summary: `${authors} · ${venue} (${year})`,
          authors,
          venue,
          year,
          doi: cleaned,
          url: ref.doiUrl || `https://doi.org/${cleaned}`,
        };
      }
    }
  } catch {
    // Fall through to Crossref lookup below.
  }

  try {
    const crRes = await fetch(`https://api.crossref.org/works/${encodeURIComponent(cleaned)}`);
    if (!crRes.ok) return null;
    const crJson = (await crRes.json()) as {
      message?: {
        title?: string[];
        author?: Array<{ family?: string; given?: string }>;
        'container-title'?: string[];
        issued?: { 'date-parts'?: number[][] };
      };
    };
    const item = crJson.message;
    const title = item?.title?.[0]?.trim();
    if (!title) return null;
    const names = (item?.author || [])
      .slice(0, 3)
      .map((a) => `${a.family || ''} ${(a.given || '').slice(0, 1)}`.trim())
      .filter(Boolean);
    const authors =
      names.length > 0
        ? (item?.author || []).length > 3
          ? `${names.join(', ')}, et al.`
          : names.join(', ')
        : 'Investigators';
    const venue = item?.['container-title']?.[0]?.trim() || 'Peer-reviewed journal';
    const year = String(item?.issued?.['date-parts']?.[0]?.[0] || 2025);
    return {
      id: cleaned,
      kind: 'DOI',
      title,
      summary: `${authors} · ${venue} (${year})`,
      authors,
      venue,
      year,
      doi: cleaned,
      url: `https://doi.org/${cleaned}`,
    };
  } catch {
    return null;
  }
}

export function buildManuscriptMarkdown(doc: NotebookDocument): string {
  const refBlock =
    doc.citations.length > 0
      ? doc.citations.map((c) => c.ama).join('\n')
      : doc.sections.references.trim() || 'No references inserted yet.';

  const customMetaLines = (doc.metaHeaders || [])
    .filter((m) => m.label.trim() && m.value.trim())
    .map((m) => `**${m.label.trim()}:** ${m.value.trim()}`);

  const metaLines = [
    doc.authors ? `**Authors:** ${doc.authors}${doc.school ? ` (${doc.school})` : ''}` : '',
    ...customMetaLines,
    ...(doc.documentMode === 'proposal'
      ? []
      : [
          doc.track ? `**Track:** ${doc.track}` : '',
          doc.posterCode ? `**AMSA 2026 Poster Code:** ${doc.posterCode}` : '',
          doc.doi ? `**Proceedings DOI:** ${doc.doi}` : '',
          `**Reporting Guideline:** ${doc.checklistName}`,
          `**Format:** ${doc.format}`,
        ]),
  ]
    .filter(Boolean)
    .join('\n');

  const hAbs = getSectionLabel(doc, 'abstract');
  const hIntro = getSectionLabel(doc, 'introduction');
  const hMethods = getSectionLabel(doc, 'methods');
  const hResults = getSectionLabel(doc, 'results');
  const hDisc = getSectionLabel(doc, 'discussion');
  const hRefs = getSectionLabel(doc, 'references');

  return [
    `# ${doc.title}`,
    '',
    metaLines,
    '',
    `## ${hAbs}`,
    doc.sections.abstract.trim() || '[Add section text]',
    '',
    `## ${hIntro}`,
    doc.sections.introduction.trim() || '[Add section text]',
    '',
    `## ${hMethods}`,
    doc.sections.methods.trim() || '[Add section text]',
    '',
    `## ${hResults}`,
    doc.sections.results.trim() || '[Add section text]',
    ...(doc.tables && doc.tables.length > 0
      ? ['', ...doc.tables.map((tbl) => tableToMarkdown(tbl))]
      : []),
    ...(doc.figures && doc.figures.length > 0
      ? [
          '',
          ...doc.figures.map(
            (fig) =>
              `**${fig.caption}** *(Preset: ${fig.presetId}, ${fig.kind}, ${fig.widthMode} column)*`
          ),
        ]
      : []),
    ...(doc.attachedFigures && doc.attachedFigures.length > 0
      ? [
          '',
          ...doc.attachedFigures.map(
            (fig) => `![${fig.label}](${fig.imageUrl})\n**${fig.caption}**`
          ),
        ]
      : []),
    '',
    `## ${hDisc}`,
    doc.sections.discussion.trim() || '[Add section text]',
    '',
    `## ${hRefs}`,
    refBlock,
    '',
  ].join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function paragraphsHtml(text: string): string {
  const clean = text.trim();
  if (!clean) return '<p></p>';
  return clean
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

export function buildManuscriptWordHtml(doc: NotebookDocument): string {
  const refHtml =
    doc.citations.length > 0
      ? `<ol>${doc.citations
          .map((c) => `<li>${escapeHtml(c.ama.replace(/^\d+\.\s*/, ''))}</li>`)
          .join('')}</ol>`
      : paragraphsHtml(doc.sections.references);

  return [
    "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>",
    "<head><meta charset='utf-8'><title>",
    escapeHtml(doc.title),
    "</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111;}h1{font-size:16pt;margin-bottom:6pt;}h2{font-size:13pt;margin-top:14pt;margin-bottom:4pt;color:#0c2340;}.meta{color:#475569;font-size:10pt;margin-bottom:12pt;}</style></head><body>",
    `<h1>${escapeHtml(doc.title)}</h1>`,
    `<p class="meta">${escapeHtml(
      [doc.authors, doc.school, doc.track, doc.checklistName, doc.doi].filter(Boolean).join(' · ')
    )}</p>`,
    `<h2>Abstract</h2>${paragraphsHtml(doc.sections.abstract)}`,
    `<h2>1. Introduction</h2>${paragraphsHtml(doc.sections.introduction)}`,
    `<h2>2. Methods</h2>${paragraphsHtml(doc.sections.methods)}`,
    `<h2>3. Results</h2>${paragraphsHtml(doc.sections.results)}${
      doc.figures && doc.figures.length > 0
        ? doc.figures
            .map(
              (fig) =>
                `<div style="margin:14pt 0;">${renderFigureSvg(fig)}<p style="font-size:9.5pt;color:#334155;"><strong>${escapeHtml(fig.caption)}</strong></p></div>`
            )
            .join('')
        : ''
    }${
      doc.attachedFigures && doc.attachedFigures.length > 0
        ? doc.attachedFigures
            .map(
              (fig) =>
                `<div style="margin:14pt 0;"><img src="${escapeHtml(fig.imageUrl)}" alt="${escapeHtml(fig.label)}" style="max-width:100%;height:auto;" /><p style="font-size:9.5pt;color:#334155;"><strong>${escapeHtml(fig.caption)}</strong></p></div>`
            )
            .join('')
        : ''
    }`,
    `<h2>4. Discussion</h2>${paragraphsHtml(doc.sections.discussion)}`,
    `<h2>References</h2>${refHtml}`,
    '</body></html>',
  ].join('');
}

export function buildMainSiteSubmissionHref(doc: NotebookDocument): string {
  if (doc.source === 'amsa-2026' && doc.posterCode) {
    const params = new URLSearchParams({
      journal: doc.journalSlug || 'amsa-journal',
      amsaPoster: doc.posterCode,
      amsaFormat: doc.format,
      labNotebookDraft: doc.id,
    });
    if (doc.claimToken) params.set('amsaClaim', doc.claimToken);
    return `/submission?${params.toString()}`;
  }
  if (doc.source === 'datathon') {
    const params = new URLSearchParams({
      title: doc.title,
      track: doc.track,
    });
    return `/datathon/submit?${params.toString()}`;
  }
  return `/submission?journal=${encodeURIComponent(doc.journalSlug || 'conductscience-journal')}&labNotebookDraft=${encodeURIComponent(doc.id)}`;
}

export function buildPreprintSubmissionHref(doc: NotebookDocument): string {
  const params = new URLSearchParams({
    journal: 'conductscience-journal',
    preprint: '1',
    labNotebookDraft: doc.id,
  });
  return `/submission?${params.toString()}`;
}

export function saveSubmissionHandoffDraft(doc: NotebookDocument): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUBMISSION_HANDOFF_KEY, JSON.stringify(doc));
  } catch {
    // Ignore storage quota restrictions.
  }
}

export function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
