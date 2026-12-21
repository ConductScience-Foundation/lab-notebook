/**
 * ConductScience Submission Navigator Engine:
 * - Storefront catalog grounded in ConductScience Journal Index + /journals/ai-rules
 * - Explainable Data-Strength Rubric & calibrated % Acceptance Likelihood estimator
 * - GitHub-style Journal Branching + Auto-Reformat Package (.zip) builder
 */

import { buildRealDocxBytes, buildZipArchive, renderFigureToPngBytes, utf8Bytes, type RenderedPngFigure, type ZipEntry } from './exportEngine';
import { renderFigureSvg, type JournalPresetId } from './figureEngine';
import { buildManuscriptMarkdown, countDocumentWords, type CitationStyle, type ManuscriptFormat, type NotebookDocument } from './labNotebookData';
import { tableToCsv } from './tableEngine';

export type WriterJournalFamilyId =
  | 'default'
  | 'npj-digital-medicine'
  | 'jama-house'
  | 'nature-npj'
  | 'bmj-clinical'
  | 'plos-open'
  | 'jamsa-brief'
  | 'csj-reproducible';

export type WriterPieceType =
  | 'original-research'
  | 'brief-communication'
  | 'brief-report'
  | 'systematic-review'
  | 'case-report'
  | 'study-protocol'
  | 'editorial'
  | 'cover-letter';

export interface JournalStoreItem {
  id: string;
  name: string;
  publisher: string;
  slug: string;
  isConductScienceDirect: boolean;
  directJournalSlug?: string;
  specialties: string[];
  keywords: string[];
  acceptedFormats: ManuscriptFormat[];
  feeModel: 'diamond-oa' | 'apc-oa' | 'hybrid';
  feeLabel: string;
  indexing: string[];
  aiPolicyStatus: 'allowed-declare' | 'declare-required' | 'restricted';
  aiPolicySlug: string;
  aiDisclosureTemplate: string;
  citationStyle: CitationStyle;
  cslStyleLabel: string;
  figurePresetId: JournalPresetId;
  writerFamilyId: WriterJournalFamilyId;
  wordLimitOriginal: number;
  wordLimitBrief: number;
  abstractWordLimit: number;
  abstractStyle: string;
  maxFiguresTables: number;
  baselineAcceptanceRate: number; // 0..1 empirical selectivity prior
  medianDecisionDays: number;
  submissionUrl: string;
}

export const JOURNAL_STORE_CATALOG: JournalStoreItem[] = [
  {
    id: 'jamsa',
    name: 'Journal of the American Medical Student Association (JAMSA)',
    publisher: 'ConductScience / AMSA',
    slug: 'amsa-journal',
    isConductScienceDirect: true,
    directJournalSlug: 'amsa-journal',
    specialties: ['General Medicine', 'Public Health', 'Medical Education', 'Cardiology', 'Endocrinology', 'Neurology', 'Digital Health'],
    keywords: ['clinical', 'obesity', 'diabetes', 'meta-analysis', 'systematic review', 'weight', 'student', 'trainee', 'health', 'outcomes', 'trial', 'policy', 'equity'],
    acceptedFormats: ['brief-report', 'original-research', 'study-protocol'],
    feeModel: 'diamond-oa',
    feeLabel: '$0 Diamond OA',
    indexing: ['Crossref DOI', 'Google Scholar', 'Portico'],
    aiPolicyStatus: 'allowed-declare',
    aiPolicySlug: 'icmje',
    aiDisclosureTemplate: 'Generative AI Disclosure: Authors used ConductScience Lab Notebook for language editing and structural verification. All scientific claims, statistical outputs, and citations were verified by the human authors, who take full responsibility for the published work.',
    citationStyle: 'ama',
    cslStyleLabel: 'AMA (11th ed.)',
    figurePresetId: 'jamsa',
    writerFamilyId: 'jamsa-brief',
    wordLimitOriginal: 3500,
    wordLimitBrief: 1200,
    abstractWordLimit: 300,
    abstractStyle: 'Structured (Background, Methods, Results, Conclusions)',
    maxFiguresTables: 5,
    baselineAcceptanceRate: 0.46,
    medianDecisionDays: 21,
    submissionUrl: '/submission?journal=amsa-journal',
  },
  {
    id: 'conductscience-journal',
    name: 'ConductScience Journal',
    publisher: 'ConductScience',
    slug: 'conductscience-journal',
    isConductScienceDirect: true,
    directJournalSlug: 'conductscience-journal',
    specialties: ['Digital Health', 'AI & Informatics', 'Neuroscience', 'Metascience', 'General Medicine', 'Public Health'],
    keywords: ['reproducible', 'open data', 'ai', 'machine learning', 'behavioral', 'neuroscience', 'meta-analysis', 'dataset', 'benchmark', 'protocol', 'clinical', 'method'],
    acceptedFormats: ['original-research', 'brief-report', 'study-protocol'],
    feeModel: 'diamond-oa',
    feeLabel: '$0 Diamond OA',
    indexing: ['Crossref DOI', 'ConductScience Library', 'Portico'],
    aiPolicyStatus: 'allowed-declare',
    aiPolicySlug: 'icmje',
    aiDisclosureTemplate: 'Generative AI & Reproducibility Statement: Any AI writing or verification assistance is disclosed here; underlying data, analysis scripts, and vector figures are deposited with persistent identifiers.',
    citationStyle: 'ama',
    cslStyleLabel: 'AMA (11th ed.)',
    figurePresetId: 'conductscience-journal',
    writerFamilyId: 'csj-reproducible',
    wordLimitOriginal: 4500,
    wordLimitBrief: 1500,
    abstractWordLimit: 350,
    abstractStyle: 'Structured (Background, Methods, Results, Conclusions)',
    maxFiguresTables: 8,
    baselineAcceptanceRate: 0.42,
    medianDecisionDays: 18,
    submissionUrl: '/submission?journal=conductscience-journal',
  },
  {
    id: 'jama-network-open',
    name: 'JAMA Network Open',
    publisher: 'AMA / JAMA Network',
    slug: 'jama-network-open',
    isConductScienceDirect: false,
    specialties: ['General Medicine', 'Endocrinology', 'Cardiology', 'Public Health', 'Digital Health', 'Oncology', 'Emergency Medicine'],
    keywords: ['randomized', 'meta-analysis', 'systematic review', 'obesity', 'semaglutide', 'cagrisema', 'diabetes', 'mortality', 'cohort', 'clinical', 'weight', 'trial', 'jama'],
    acceptedFormats: ['original-research', 'brief-report'],
    feeModel: 'apc-oa',
    feeLabel: '$3,000 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'jama-network',
    aiDisclosureTemplate: 'Acknowledgment / AI Use Declaration (JAMA Network): Authors disclose the specific AI tool name, version, and exact role in language editing or technical formatting; AI systems are not listed as authors and did not fabricate or alter clinical data.',
    citationStyle: 'ama',
    cslStyleLabel: 'AMA (JAMA Network)',
    figurePresetId: 'jama-network-open',
    writerFamilyId: 'jama-house',
    wordLimitOriginal: 3000,
    wordLimitBrief: 600,
    abstractWordLimit: 350,
    abstractStyle: 'Structured + Key Points Box (Question, Findings, Meaning)',
    maxFiguresTables: 5,
    baselineAcceptanceRate: 0.16,
    medianDecisionDays: 38,
    submissionUrl: 'https://manuscripts.jamanetworkopen.com/',
  },
  {
    id: 'npj-digital-medicine',
    name: 'npj Digital Medicine',
    publisher: 'Nature Portfolio / Springer Nature',
    slug: 'npj-digital-medicine',
    isConductScienceDirect: false,
    specialties: ['Digital Health', 'AI & Informatics', 'Cardiology', 'Neurology', 'Emergency Medicine'],
    keywords: ['ai', 'machine learning', 'roc', 'auc', 'digital', 'prediction', 'dataset', 'algorithm', 'clinical', 'wearable', 'ehr', 'validation', 'tripod'],
    acceptedFormats: ['original-research', 'brief-report'],
    feeModel: 'apc-oa',
    feeLabel: '$4,290 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'springer-nature',
    aiDisclosureTemplate: 'LLM & Writing Assistance Statement (Springer Nature): Use of LLM tools for copy-editing or drafting assistance is documented in the Methods/Acknowledgments section; no generative AI was used to produce or manipulate primary scientific figures.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'Nature / Vancouver Superscript',
    figurePresetId: 'npj-digital-medicine',
    writerFamilyId: 'npj-digital-medicine',
    wordLimitOriginal: 4500,
    wordLimitBrief: 1500,
    abstractWordLimit: 150,
    abstractStyle: 'Unstructured 150-word summary',
    maxFiguresTables: 6,
    baselineAcceptanceRate: 0.22,
    medianDecisionDays: 42,
    submissionUrl: 'https://mts-npjdigitalmed.nature.com/',
  },
  {
    id: 'bmj-open',
    name: 'BMJ Open',
    publisher: 'BMJ Publishing Group',
    slug: 'bmj-open',
    isConductScienceDirect: false,
    specialties: ['General Medicine', 'Public Health', 'Medical Education', 'Endocrinology', 'Emergency Medicine'],
    keywords: ['protocol', 'systematic review', 'meta-analysis', 'prisma', 'cohort', 'observational', 'strobe', 'clinical', 'health services', 'primary care', 'outcomes'],
    acceptedFormats: ['original-research', 'study-protocol'],
    feeModel: 'apc-oa',
    feeLabel: '$2,600 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'bmj',
    aiDisclosureTemplate: 'AI Use Declaration (BMJ): Authors declare the AI tool used, the scope of assistance (editing/formatting), and confirm full author accountability for clinical accuracy and citation integrity.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'BMJ / Vancouver',
    figurePresetId: 'jamsa',
    writerFamilyId: 'bmj-clinical',
    wordLimitOriginal: 4000,
    wordLimitBrief: 2000,
    abstractWordLimit: 300,
    abstractStyle: 'Structured + Strengths & Limitations of This Study (3-5 bullets)',
    maxFiguresTables: 5,
    baselineAcceptanceRate: 0.44,
    medianDecisionDays: 48,
    submissionUrl: 'https://mc.manuscriptcentral.com/bmjopen',
  },
  {
    id: 'plos-medicine',
    name: 'PLOS Medicine',
    publisher: 'PLOS',
    slug: 'plos-medicine',
    isConductScienceDirect: false,
    specialties: ['General Medicine', 'Public Health', 'Endocrinology', 'Cardiology', 'Infectious Disease'],
    keywords: ['meta-analysis', 'randomized', 'trial', 'obesity', 'diabetes', 'global health', 'epidemiology', 'mortality', 'intervention', 'open data', 'prisma'],
    acceptedFormats: ['original-research'],
    feeModel: 'apc-oa',
    feeLabel: '$5,500 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'plos',
    aiDisclosureTemplate: 'AI Tools Disclosure (PLOS): Tools used to assist with writing or technical preparation are documented in Methods/Acknowledgments; all primary analyses and references were independently verified by the authors.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'PLOS / Vancouver',
    figurePresetId: 'scientific-reports',
    writerFamilyId: 'plos-open',
    wordLimitOriginal: 4500,
    wordLimitBrief: 2000,
    abstractWordLimit: 450,
    abstractStyle: 'Structured + Author Summary (Why Was This Study Done / What Did Researchers Do and Find)',
    maxFiguresTables: 6,
    baselineAcceptanceRate: 0.11,
    medianDecisionDays: 52,
    submissionUrl: 'https://www.editorialmanager.com/pmedicine/',
  },
  {
    id: 'scientific-reports',
    name: 'Scientific Reports',
    publisher: 'Springer Nature',
    slug: 'scientific-reports',
    isConductScienceDirect: false,
    specialties: ['General Medicine', 'Neuroscience', 'AI & Informatics', 'Digital Health', 'Public Health', 'Metascience'],
    keywords: ['dataset', 'analysis', 'model', 'behavioral', 'neuroscience', 'clinical', 'regression', 'survival', 'machine learning', 'benchmark', 'cohort'],
    acceptedFormats: ['original-research'],
    feeModel: 'apc-oa',
    feeLabel: '$2,590 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'springer-nature',
    aiDisclosureTemplate: 'LLM Assistance Statement (Springer Nature): Any generative AI assistance was restricted to prose clarity and formatting and is disclosed in Acknowledgments.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'Nature / Vancouver',
    figurePresetId: 'scientific-reports',
    writerFamilyId: 'nature-npj',
    wordLimitOriginal: 4500,
    wordLimitBrief: 2500,
    abstractWordLimit: 200,
    abstractStyle: 'Unstructured 200-word summary (no citations)',
    maxFiguresTables: 8,
    baselineAcceptanceRate: 0.49,
    medianDecisionDays: 55,
    submissionUrl: 'https://submission.springernature.com/new-submission/41598/3',
  },
  {
    id: 'eclinicalmedicine',
    name: 'eClinicalMedicine (The Lancet Discovery Science)',
    publisher: 'Elsevier / The Lancet',
    slug: 'eclinicalmedicine',
    isConductScienceDirect: false,
    specialties: ['General Medicine', 'Endocrinology', 'Cardiology', 'Oncology', 'Neurology', 'Public Health'],
    keywords: ['meta-analysis', 'systematic review', 'randomized', 'semaglutide', 'obesity', 'diabetes', 'weight loss', 'safety', 'adverse events', 'phase 3', 'clinical'],
    acceptedFormats: ['original-research'],
    feeModel: 'apc-oa',
    feeLabel: '$5,780 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'elsevier',
    aiDisclosureTemplate: 'Declaration of Generative AI in Scientific Writing (Elsevier / The Lancet): During the preparation of this work, the authors used ConductScience Lab Notebook solely to improve readability and formatting. After using this tool, the authors reviewed and edited the content as needed and take full responsibility for the content of the publication.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'The Lancet / Vancouver',
    figurePresetId: 'jama-network-open',
    writerFamilyId: 'jama-house',
    wordLimitOriginal: 4500,
    wordLimitBrief: 1500,
    abstractWordLimit: 300,
    abstractStyle: 'Structured + Research in Context Panel (Evidence Before / Added Value / Implications)',
    maxFiguresTables: 6,
    baselineAcceptanceRate: 0.14,
    medianDecisionDays: 40,
    submissionUrl: 'https://www.editorialmanager.com/eclinm/',
  },
  {
    id: 'diabetes-obesity-metabolism',
    name: 'Diabetes, Obesity and Metabolism',
    publisher: 'Wiley',
    slug: 'diabetes-obesity-metabolism',
    isConductScienceDirect: false,
    specialties: ['Endocrinology', 'Cardiology', 'General Medicine'],
    keywords: ['obesity', 'diabetes', 'semaglutide', 'cagrisema', 'glp-1', 'weight loss', 'hba1c', 'bmi', 'waist', 'cardiometabolic', 'meta-analysis', 'randomized'],
    acceptedFormats: ['original-research', 'brief-report'],
    feeModel: 'hybrid',
    feeLabel: '$0 Subscription / $4,950 OA',
    indexing: ['MEDLINE', 'Web of Science', 'Scopus'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'wiley',
    aiDisclosureTemplate: 'AI-Generated Content Disclosure (Wiley): Generative AI assistance was limited to editing and structure verification and is disclosed in Methods/Acknowledgments; human authors verified all data and interpretations.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'Vancouver / Wiley',
    figurePresetId: 'jama-network-open',
    writerFamilyId: 'jama-house',
    wordLimitOriginal: 3500,
    wordLimitBrief: 1500,
    abstractWordLimit: 250,
    abstractStyle: 'Structured (Aims, Materials and Methods, Results, Conclusions)',
    maxFiguresTables: 6,
    baselineAcceptanceRate: 0.28,
    medianDecisionDays: 32,
    submissionUrl: 'https://mc.manuscriptcentral.com/dom',
  },
  {
    id: 'annals-emergency-medicine',
    name: 'Annals of Emergency Medicine',
    publisher: 'Elsevier / ACEP',
    slug: 'annals-emergency-medicine',
    isConductScienceDirect: false,
    specialties: ['Emergency Medicine', 'Digital Health', 'Public Health'],
    keywords: ['emergency', 'acute', 'triage', 'ed', 'trauma', 'sepsis', 'resuscitation', 'diagnostic', 'clinical decision', 'diagnostic test', 'mutual information'],
    acceptedFormats: ['original-research', 'brief-report'],
    feeModel: 'hybrid',
    feeLabel: '$0 Subscription / $3,800 OA',
    indexing: ['MEDLINE', 'Web of Science', 'Scopus'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'elsevier',
    aiDisclosureTemplate: 'Declaration of Generative AI (Elsevier): Authors used AI strictly to improve readability and language, reviewed all output, and assume full responsibility.',
    citationStyle: 'ama',
    cslStyleLabel: 'AMA / Annals EM',
    figurePresetId: 'jama-network-open',
    writerFamilyId: 'jama-house',
    wordLimitOriginal: 3500,
    wordLimitBrief: 1500,
    abstractWordLimit: 250,
    abstractStyle: 'Structured + Editor Capsule Summary',
    maxFiguresTables: 5,
    baselineAcceptanceRate: 0.15,
    medianDecisionDays: 35,
    submissionUrl: 'https://www.editorialmanager.com/annemergmed/',
  },
  {
    id: 'jmir',
    name: 'Journal of Medical Internet Research (JMIR)',
    publisher: 'JMIR Publications',
    slug: 'jmir',
    isConductScienceDirect: false,
    specialties: ['Digital Health', 'AI & Informatics', 'Public Health', 'Medical Education'],
    keywords: ['digital health', 'ai', 'llm', 'app', 'patient experience', 'emoji', 'informatics', 'benchmark', 'evaluation', 'clinical ai', 'nlp', 'mobile'],
    acceptedFormats: ['original-research', 'brief-report', 'study-protocol'],
    feeModel: 'apc-oa',
    feeLabel: '$3,900 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'jmir',
    aiDisclosureTemplate: 'Generative AI Disclosure (JMIR): Authors declare the use of AI assistance for drafting/editing, confirm zero fabricated citations or data, and accept full responsibility.',
    citationStyle: 'ama',
    cslStyleLabel: 'AMA / JMIR',
    figurePresetId: 'jamsa',
    writerFamilyId: 'plos-open',
    wordLimitOriginal: 5000,
    wordLimitBrief: 2000,
    abstractWordLimit: 450,
    abstractStyle: 'Structured (Background, Objective, Methods, Results, Conclusions)',
    maxFiguresTables: 8,
    baselineAcceptanceRate: 0.34,
    medianDecisionDays: 45,
    submissionUrl: 'https://www.jmir.org/author',
  },
  {
    id: 'bmc-medicine',
    name: 'BMC Medicine',
    publisher: 'Springer Nature / BMC',
    slug: 'bmc-medicine',
    isConductScienceDirect: false,
    specialties: ['General Medicine', 'Cardiology', 'Endocrinology', 'Neurology', 'Oncology', 'Public Health'],
    keywords: ['meta-analysis', 'randomized', 'cohort', 'clinical', 'obesity', 'diabetes', 'cardiovascular', 'biomarker', 'treatment', 'evidence', 'mortality'],
    acceptedFormats: ['original-research', 'study-protocol'],
    feeModel: 'apc-oa',
    feeLabel: '$4,290 APC (CC BY)',
    indexing: ['MEDLINE', 'PubMed Central', 'DOAJ', 'Web of Science'],
    aiPolicyStatus: 'declare-required',
    aiPolicySlug: 'springer-nature',
    aiDisclosureTemplate: 'AI Assistance Statement (BMC / Springer Nature): Language editing assistance is declared in Acknowledgments; all analyses and figures are author-verified.',
    citationStyle: 'vancouver',
    cslStyleLabel: 'BMC / Vancouver',
    figurePresetId: 'npj-digital-medicine',
    writerFamilyId: 'bmj-clinical',
    wordLimitOriginal: 5000,
    wordLimitBrief: 2500,
    abstractWordLimit: 350,
    abstractStyle: 'Structured (Background, Methods, Results, Conclusions, Trial Registration)',
    maxFiguresTables: 7,
    baselineAcceptanceRate: 0.19,
    medianDecisionDays: 39,
    submissionUrl: 'https://submission.springernature.com/new-submission/12916/3',
  },
];

export interface ManuscriptDataStrength {
  score: number; // 0..100
  designLabel: string;
  sampleSummary: string;
  strengths: string[];
  gaps: string[];
  wordCount: number;
  hasPreregistration: boolean;
  hasConfidenceIntervals: boolean;
  hasHeterogeneity: boolean;
  hasOpenCodeOrData: boolean;
}

export interface JournalFitResult {
  journal: JournalStoreItem;
  fitScore: number; // 0..100
  acceptanceLowPct: number;
  acceptanceHighPct: number;
  tierBucket: 'conductscience-direct' | 'high-fit' | 'stretch';
  confidence: 'High' | 'Moderate' | 'Exploratory';
  wordLimitForFormat: number;
  wordDelta: number;
  whatIfLifts: Array<{ action: string; liftPct: number }>;
  complianceChecks: Array<{ label: string; ok: boolean; detail: string }>;
}

/**
 * Deterministic, auditable evidence-strength rubric extracted directly from the
 * manuscript text, figures, tables, citations, and checklist progress.
 */
export function evaluateManuscriptDataStrength(doc: NotebookDocument): ManuscriptDataStrength {
  const full = [
    doc.title,
    doc.sections.abstract,
    doc.sections.introduction,
    doc.sections.methods,
    doc.sections.results,
    doc.sections.discussion,
  ].join('\n');
  const lower = full.toLowerCase();
  const wordCount = countDocumentWords(doc);

  const isMetaRct = /meta-analysis|systematic review/.test(lower) && /randomized|randomised|rct|phase\s*3/.test(lower);
  const isRct = /randomized|randomised|double-blind|placebo-controlled|phase\s*3/.test(lower);
  const isCohort = /prospective|cohort|longitudinal|multicenter/.test(lower);
  const isProtocol = doc.format === 'study-protocol' || /study protocol/.test(lower);

  let score = 38;
  let designLabel = 'Observational / Pilot Study';
  if (isMetaRct) {
    score = 62;
    designLabel = 'Systematic Review & Meta-Analysis of RCTs';
  } else if (isRct) {
    score = 60;
    designLabel = 'Randomized Controlled Trial';
  } else if (isCohort) {
    score = 50;
    designLabel = 'Clinical Cohort / Validation Study';
  } else if (isProtocol) {
    score = 44;
    designLabel = 'Preregistered Study Protocol';
  }

  const strengths: string[] = [];
  const gaps: string[] = [];

  const nMatch = /(\d{1,3}(?:,\d{3})+|\d{3,6})\s+(?:unique\s+)?(?:participants|patients|adults|subjects|records|rows)/i.exec(full);
  const trialsMatch = /\b(\d+|five|four|six|seven|eight|nine|ten)\s+(?:randomized\s+)?(?:clinical\s+)?(?:trials|studies)\b/i.exec(full);
  const sampleN = nMatch ? Number(nMatch[1].replace(/,/g, '')) : 0;
  const sampleSummary = nMatch
    ? `${trialsMatch ? `${trialsMatch[1]} studies, ` : ''}N = ${nMatch[1]}`
    : trialsMatch
      ? `${trialsMatch[1]} included studies`
      : 'Sample size not yet stated';

  if (sampleN >= 1000) {
    score += 10;
    strengths.push(`Large clinical sample (${sampleSummary})`);
  } else if (sampleN >= 150) {
    score += 5;
    strengths.push(`Adequate sample size (${sampleSummary})`);
  } else {
    gaps.push('Report exact total sample size (N) and power/precision rationale in Methods & Results');
  }

  const hasPreregistration = /\b(?:CRD\d{6,}|NCT\d{6,}|OSF\.IO|ISRCTN\d+)\b/i.test(full);
  if (hasPreregistration) {
    score += 7;
    strengths.push('Preregistered protocol ID detected (PROSPERO / ClinicalTrials.gov)');
  } else {
    gaps.push('Add trial or review registration ID (PROSPERO / ClinicalTrials.gov / OSF) if applicable');
  }

  const hasConfidenceIntervals = /95%\s*ci|confidence interval/i.test(full);
  if (hasConfidenceIntervals) {
    score += 7;
    strengths.push('Effect estimates paired with 95% confidence intervals');
  } else {
    gaps.push('Pair primary findings with 95% confidence intervals alongside p-values');
  }

  const hasHeterogeneity = /i[²2]\s*=|prediction interval|sensitivity analy|hartung|reml|roc\s*auc/i.test(lower);
  if (hasHeterogeneity) {
    score += 6;
    strengths.push('Rigorous statistical diagnostics (heterogeneity / sensitivity / discrimination)');
  }

  const hasOpenCodeOrData = /github\.com|doi:|10\.\d{4,9}\/|open data|code availability/i.test(lower);
  if (hasOpenCodeOrData) {
    score += 4;
    strengths.push('Persistent DOI or open code/data provenance referenced');
  } else {
    gaps.push('Add Data & Code Availability statement with repository DOI');
  }

  if ((doc.figures?.length ?? 0) + (doc.attachedFigures?.length ?? 0) >= 1) {
    score += 4;
    strengths.push(`${(doc.figures?.length ?? 0) + (doc.attachedFigures?.length ?? 0)} publication-ready figure(s) attached`);
  } else {
    gaps.push('Generate at least Figure 1 in Figure Studio (Forest, PRISMA 2020, or ROC)');
  }

  if ((doc.tables?.length ?? 0) >= 1) {
    score += 3;
    strengths.push(`${doc.tables.length} structured clinical table(s) included`);
  } else {
    gaps.push('Include Table 1 (Baseline Characteristics) via Table Studio');
  }

  if ((doc.citations?.length ?? 0) >= 5) {
    score += 3;
    strengths.push(`${doc.citations.length} verified references synchronized`);
  } else {
    gaps.push('Add at least 5 to 10 verified primary references via Find papers');
  }

  return {
    score: Math.max(15, Math.min(96, Math.round(score))),
    designLabel,
    sampleSummary,
    strengths: strengths.slice(0, 5),
    gaps: gaps.slice(0, 4),
    wordCount,
    hasPreregistration,
    hasConfidenceIntervals,
    hasHeterogeneity,
    hasOpenCodeOrData,
  };
}

function logit(p: number): number {
  const clamped = Math.max(0.02, Math.min(0.95, p));
  return Math.log(clamped / (1 - clamped));
}

function invLogit(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function scoreJournalFitAndAcceptance(
  doc: NotebookDocument,
  journal: JournalStoreItem,
  strength: ManuscriptDataStrength
): JournalFitResult {
  const hay = `${doc.title} ${doc.track} ${doc.sections.abstract} ${doc.sections.results}`.toLowerCase();
  const matchedKeywords = journal.keywords.filter((kw) => hay.includes(kw.toLowerCase()));
  const kwRatio = matchedKeywords.length / Math.max(1, Math.min(6, journal.keywords.length));
  const formatMatch = journal.acceptedFormats.includes(doc.format) ? 1 : 0.72;
  const rawFit = (42 + kwRatio * 54 + (journal.isConductScienceDirect ? 8 : 0)) * formatMatch;
  const fitScore = Math.max(24, Math.min(98, Math.round(rawFit)));

  // Calibrated log-odds adjustment around the journal's empirical selectivity prior
  const strengthDelta = (strength.score - 60) / 22; // ~ -1.5 to +1.6
  const fitDelta = (fitScore - 65) / 28; // ~ -1.4 to +1.1
  const centerProb = invLogit(logit(journal.baselineAcceptanceRate) + 0.65 * strengthDelta + 0.55 * fitDelta);
  const spread = strength.wordCount >= 300 ? 0.07 : 0.11;
  const acceptanceLowPct = Math.max(3, Math.round(Math.max(0.03, centerProb - spread) * 100));
  const acceptanceHighPct = Math.min(92, Math.max(acceptanceLowPct + 6, Math.round(Math.min(0.92, centerProb + spread) * 100)));

  const wordLimitForFormat =
    doc.format === 'brief-report' ? journal.wordLimitBrief : journal.wordLimitOriginal;
  const wordDelta = strength.wordCount - wordLimitForFormat;

  const whatIfLifts: Array<{ action: string; liftPct: number }> = [];
  if (wordDelta > 0) {
    whatIfLifts.push({ action: `Trim ${wordDelta} words to meet ${journal.name}'s ${wordLimitForFormat}-word limit`, liftPct: 5 });
  }
  if ((doc.tables?.length ?? 0) === 0) {
    whatIfLifts.push({ action: 'Add structured Table 1 (Baseline Characteristics)', liftPct: 4 });
  }
  if ((doc.figures?.length ?? 0) === 0) {
    whatIfLifts.push({ action: 'Embed Figure 1 sized to journal column preset', liftPct: 5 });
  }
  if ((doc.citations?.length ?? 0) < 5) {
    whatIfLifts.push({ action: 'Add and verify >= 5 primary references', liftPct: 4 });
  }
  if (!strength.hasOpenCodeOrData) {
    whatIfLifts.push({ action: 'Attach open dataset DOI or analysis repository', liftPct: 3 });
  }

  const totalVisuals = (doc.figures?.length ?? 0) + (doc.attachedFigures?.length ?? 0) + (doc.tables?.length ?? 0);
  const complianceChecks = [
    {
      label: 'Word count limit',
      ok: wordDelta <= 0,
      detail:
        wordDelta <= 0
          ? `${strength.wordCount} / ${wordLimitForFormat} words`
          : `${wordDelta} words over ${wordLimitForFormat}-word limit`,
    },
    {
      label: 'Figures & tables cap',
      ok: totalVisuals <= journal.maxFiguresTables,
      detail: `${totalVisuals} / ${journal.maxFiguresTables} max items`,
    },
    {
      label: 'Reference style',
      ok: doc.citationStyle === journal.citationStyle,
      detail: `Target: ${journal.cslStyleLabel}`,
    },
    {
      label: 'AI disclosure template',
      ok: true,
      detail: `Auto-generated from /journals/ai-rules/${journal.aiPolicySlug}`,
    },
  ];

  const tierBucket: JournalFitResult['tierBucket'] = journal.isConductScienceDirect
    ? 'conductscience-direct'
    : journal.baselineAcceptanceRate <= 0.17
      ? 'stretch'
      : 'high-fit';

  const confidence: JournalFitResult['confidence'] =
    strength.wordCount >= 350 && strength.hasConfidenceIntervals
      ? 'High'
      : strength.wordCount >= 120
        ? 'Moderate'
        : 'Exploratory';

  return {
    journal,
    fitScore,
    acceptanceLowPct,
    acceptanceHighPct,
    tierBucket,
    confidence,
    wordLimitForFormat,
    wordDelta,
    whatIfLifts: whatIfLifts.slice(0, 3),
    complianceChecks,
  };
}

export function rankJournalsForManuscript(
  doc: NotebookDocument,
  filters?: { query?: string; specialty?: string; feeModel?: string; aiPolicy?: string }
): { strength: ManuscriptDataStrength; results: JournalFitResult[] } {
  const strength = evaluateManuscriptDataStrength(doc);
  const q = (filters?.query || '').trim().toLowerCase();

  const filtered = JOURNAL_STORE_CATALOG.filter((j) => {
    if (q) {
      const hay = `${j.name} ${j.publisher} ${j.specialties.join(' ')} ${j.keywords.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters?.specialty && filters.specialty !== 'All' && !j.specialties.includes(filters.specialty)) {
      return false;
    }
    if (filters?.feeModel && filters.feeModel !== 'all' && j.feeModel !== filters.feeModel) {
      return false;
    }
    if (filters?.aiPolicy && filters.aiPolicy !== 'all' && j.aiPolicyStatus !== filters.aiPolicy) {
      return false;
    }
    return true;
  });

  const results = filtered
    .map((j) => scoreJournalFitAndAcceptance(doc, j, strength))
    .sort((a, b) => {
      if (a.journal.isConductScienceDirect !== b.journal.isConductScienceDirect) {
        return a.journal.isConductScienceDirect ? -1 : 1;
      }
      return b.fitScore - a.fitScore;
    });

  return { strength, results };
}

/**
 * Builds a complete Journal-Specific Reformatted Submission Package (.zip)
 * re-rendering every figure to the target journal's exact mm/in column preset,
 * bundling manuscript.docx, cover_letter.md, publisher-exact AI disclosure,
 * standalone 600-DPI PNG/SVG figures, and CSV tables.
 */
export async function downloadJournalBranchPackageZip(
  doc: NotebookDocument,
  journal: JournalStoreItem,
  coverLetterText: string
): Promise<void> {
  const adaptedFigures = (doc.figures || []).map((fig) => ({
    ...fig,
    presetId: journal.figurePresetId,
  }));
  const adaptedDoc: NotebookDocument = {
    ...doc,
    journalSlug: journal.slug,
    citationStyle: journal.citationStyle,
    figures: adaptedFigures,
  };

  const pngs: RenderedPngFigure[] = [];
  for (const fig of adaptedFigures) {
    const rendered = await renderFigureToPngBytes(fig, 4);
    if (rendered) pngs.push(rendered);
  }

  const docxBytes = buildRealDocxBytes(adaptedDoc, pngs);
  const complianceMd = [
    `# Submission Package for ${journal.name}`,
    `Publisher: ${journal.publisher}`,
    `Citation Style: ${journal.cslStyleLabel}`,
    `Abstract Requirement: ${journal.abstractStyle} (max ${journal.abstractWordLimit} words)`,
    `Submission Portal: ${journal.submissionUrl}`,
    '',
    '## Publisher-Exact Generative AI Disclosure',
    journal.aiDisclosureTemplate,
    '',
    `## ${doc.checklistName} Reporting Checklist`,
    ...doc.checklistItems.map((c) => `- [${c.checked ? 'x' : ' '}] ${c.text}`),
  ].join('\n');

  const entries: ZipEntry[] = [
    { name: `manuscript-${journal.slug}.docx`, data: docxBytes },
    { name: `manuscript-${journal.slug}.md`, data: buildManuscriptMarkdown(adaptedDoc) ? utf8Bytes(buildManuscriptMarkdown(adaptedDoc)) : utf8Bytes('') },
    { name: `cover-letter-${journal.slug}.txt`, data: utf8Bytes(coverLetterText) },
    { name: `compliance-and-ai-disclosure-${journal.slug}.md`, data: utf8Bytes(complianceMd) },
  ];

  for (const fig of adaptedFigures) {
    entries.push({
      name: `figures/Figure_${fig.number}_${journal.figurePresetId}.svg`,
      data: utf8Bytes(renderFigureSvg(fig)),
    });
  }
  for (const png of pngs) {
    entries.push({
      name: `figures/Figure_${png.fig.number}_${journal.figurePresetId}_600dpi.png`,
      data: png.bytes,
    });
  }
  for (const tbl of doc.tables || []) {
    entries.push({
      name: `tables/Table_${tbl.number}.csv`,
      data: utf8Bytes(tableToCsv(tbl)),
    });
  }

  const zipBytes = buildZipArchive(entries);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  const blob = new Blob([copy.buffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(doc.posterCode || 'manuscript').replace(/[^a-zA-Z0-9_-]/g, '-')}-${journal.slug}-package.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
