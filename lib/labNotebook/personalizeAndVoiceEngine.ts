import type { CitationStyle, DocumentMetaHeader, SectionKey } from '@/components/labNotebook/labNotebookData';

export type WriterDestinationMode = 'journal' | 'personalized';

export type PersonalizePresetId =
  | 'custom'
  | 'nih-challenge'
  | 'nih-grant'
  | 'federal-concept'
  | 'datathon'
  | 'iacuc-arrive'
  | 'conjecture-rfp';

export interface EvaluationRubricCriterion {
  id: string;
  name: string;
  weightPct: number | null;
  maxPoints: number | null;
  description: string;
  mustInclude: string[];
  sourceQuote?: string;
  verifiedQuote?: boolean;
}

export interface TargetBriefLimits {
  maxWords: number | null;
  maxPages: number | null;
  maxFigures: number | null;
  maxTables: number | null;
  citationStyle: CitationStyle;
  formattingRules: string[];
  wordLimitQuote?: string;
  pageLimitQuote?: string;
  verifiedLimits?: boolean;
}

export interface PersonalizedWriterBrief {
  id: string;
  presetId: PersonalizePresetId;
  name: string;
  sponsorOrAudience: string;
  deadline?: string;
  evaluatorPersona: string;
  priorities: string[];
  requiredSections: Partial<Record<SectionKey, string>>;
  rubricCriteria: EvaluationRubricCriterion[];
  limits: TargetBriefLimits;
  complianceItems: string[];
  rawBriefExcerpt?: string;
  extractionMode?: 'preset' | 'deterministic' | 'llm-cached' | 'llm-sliced';
  updatedAt: string;
}

export interface RubricCriterionScore {
  criterionId: string;
  criterionName: string;
  weightPct: number | null;
  score: number;
  maxScore: number;
  verdict: 'strong' | 'competitive' | 'needs-work' | 'missing';
  evidenceFound: string;
  gapSummary: string;
  concreteLift: string;
  targetSection: SectionKey;
}

export interface EvaluatorCritiqueResult {
  overallScore: number;
  maxOverallScore: number;
  weightedPercent: number;
  readinessLevel: 'ready' | 'borderline' | 'high-risk';
  evaluatorLabel: string;
  executiveSummary: string;
  criteriaScores: RubricCriterionScore[];
  complianceGaps: string[];
  topThreeLifts: Array<{
    title: string;
    targetSection: SectionKey;
    estimatedGain: string;
    actionPrompt: string;
  }>;
  via?: string;
  engineLabel?: string;
}

export interface AuthorVoiceProfile {
  id: string;
  name: string;
  sourceKind: 'writing' | 'speech' | 'orcid' | 'hybrid';
  avgSentenceWords: number;
  sentenceLengthStdDev: number;
  activeVoiceRatio: number;
  firstPersonMode: 'we' | 'i' | 'third-person';
  hedgingLevel: 'direct' | 'balanced' | 'cautious';
  cadenceDial: 'terse' | 'balanced' | 'measured';
  registerDial: 'plain-clinical' | 'balanced' | 'formal-academic';
  arcDial: 'lead-finding' | 'balanced' | 'narrative-arc';
  signatureVocabulary: string[];
  avoidPhrases: string[];
  spokenFramingNotes?: string;
  signatureExcerpts: string[];
  sampleWordCount: number;
  isDefault?: boolean;
  updatedAt: string;
}

export interface StudyEvidenceGraphSummary {
  schemaVersion: '1.0.0';
  workspaceZone: 'zone-b';
  zeroEgressOnly: boolean;
  formularyConstraints?: Array<{
    agent: string;
    dose: string;
    route: string;
    species: string;
    source: string;
  }>;
}

export interface PersonalizePresetTemplate {
  id: PersonalizePresetId;
  label: string;
  shortLabel: string;
  description: string;
  defaultBrief: Omit<PersonalizedWriterBrief, 'id' | 'updatedAt'>;
  defaultMetaHeaders: DocumentMetaHeader[];
}

export const PERSONALIZE_PRESETS: Record<PersonalizePresetId, PersonalizePresetTemplate> = {
  custom: {
    id: 'custom',
    label: 'Custom Brief / Call',
    shortLabel: 'Custom',
    description: 'Any call for papers, special issue, white paper, or custom rubric',
    defaultBrief: {
      presetId: 'custom',
      name: 'Custom Target Brief',
      sponsorOrAudience: 'Review Committee',
      evaluatorPersona: 'Domain reviewers evaluating clarity, rigor, and practical impact',
      priorities: ['Clarity', 'Evidence Rigor', 'Feasibility', 'Impact'],
      requiredSections: {
        abstract: 'Executive Summary',
        introduction: 'Background & Unmet Need',
        methods: 'Proposed Solution',
        results: 'Evidence & Execution Plan',
        discussion: 'Impact & Next Steps',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: 'Problem Clarity & Need',
          weightPct: 25,
          maxPoints: 10,
          description: 'Defines the concrete gap with verifiable evidence.',
          mustInclude: ['Target population or domain', 'Quantified baseline gap'],
        },
        {
          id: 'cr-2',
          name: 'Methodological Rigor & Evidence',
          weightPct: 35,
          maxPoints: 10,
          description: 'Approach is concrete, reproducible, and backed by data.',
          mustInclude: ['Explicit methods or workflow', 'Primary outcome metrics'],
        },
        {
          id: 'cr-3',
          name: 'Feasibility & Execution Plan',
          weightPct: 20,
          maxPoints: 10,
          description: 'Realistic milestones, team capability, and risk mitigation.',
          mustInclude: ['Timeline and milestones', 'Key risks and mitigations'],
        },
        {
          id: 'cr-4',
          name: 'Impact & Differentiation',
          weightPct: 20,
          maxPoints: 10,
          description: 'Clear value over existing alternatives.',
          mustInclude: ['Comparison against status quo', 'Measurable downstream benefit'],
        },
      ],
      limits: {
        maxWords: 2500,
        maxPages: 6,
        maxFigures: 3,
        maxTables: 2,
        citationStyle: 'vancouver',
        formattingRules: ['Plain matter-of-fact prose', 'Zero em-dashes or promotional fluff'],
      },
      complianceItems: [
        'All required sections completed within stated word or page cap',
        'Every quantitative claim backed by verified source data or DOI',
      ],
      extractionMode: 'preset',
    },
    defaultMetaHeaders: [
      { id: 'mh-audience', label: 'Sponsor / Audience', value: '' },
      { id: 'mh-org', label: 'Organization', value: '' },
      { id: 'mh-deadline', label: 'Target Date', value: '' },
      { id: 'mh-limit', label: 'Limit', value: '2,500 words / 6 pages' },
    ],
  },
  'nih-challenge': {
    id: 'nih-challenge',
    label: 'Competition / NIH Challenge',
    shortLabel: 'Competition',
    description: 'Weighted judging criteria, live prototype evidence, feasibility & equity',
    defaultBrief: {
      presetId: 'nih-challenge',
      name: 'NIH Challenge Submission',
      sponsorOrAudience: 'NIH Challenge Judging Panel',
      evaluatorPersona: 'Federal challenge judges scoring scientific rigor, live usability, equity, and real-world deployability',
      priorities: ['Feasibility', 'Clinical Impact', 'Reproducibility', 'Health Equity', 'Innovation'],
      requiredSections: {
        abstract: '1. Problem, Scientific Rationale, and Scope',
        introduction: '2. Prototype, User Workflow, and Architecture',
        methods: '3. Scientific Rigor, Validation, and Safety',
        results: '4. Engagement, Impact, and Feasibility',
        discussion: '5. Innovation and Differentiation',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: 'Problem & Scientific Rationale',
          weightPct: 20,
          maxPoints: 20,
          description: 'Clear public health need grounded in peer-reviewed evidence.',
          mustInclude: ['Quantified clinical or public health burden', 'Explicit target users'],
        },
        {
          id: 'cr-2',
          name: 'Prototype & User Workflow',
          weightPct: 20,
          maxPoints: 20,
          description: 'Concrete working workflow, screenshots/links, and usability.',
          mustInclude: ['End-to-end user journey', 'Live URL or reproducible demo evidence'],
        },
        {
          id: 'cr-3',
          name: 'Scientific Rigor, Validation & Safety',
          weightPct: 20,
          maxPoints: 20,
          description: 'Benchmarks, error bounds, bias checks, and privacy/safety controls.',
          mustInclude: ['Quantitative validation metrics', 'Failure modes and privacy safeguards'],
        },
        {
          id: 'cr-4',
          name: 'Impact, Equity & Feasibility',
          weightPct: 20,
          maxPoints: 20,
          description: 'Deployment realism, cost, accessibility, and broad reach.',
          mustInclude: ['Deployment cost and timeline', 'Accessibility across underserved groups'],
        },
        {
          id: 'cr-5',
          name: 'Innovation & Differentiation',
          weightPct: 20,
          maxPoints: 20,
          description: 'What is genuinely new relative to existing tools.',
          mustInclude: ['Explicit comparison to existing alternatives'],
        },
      ],
      limits: {
        maxWords: 3000,
        maxPages: 6,
        maxFigures: 4,
        maxTables: 2,
        citationStyle: 'vancouver',
        formattingRules: ['6-page narrative maximum', 'Use direct evidence-first prose'],
      },
      complianceItems: [
        'All 5 weighted judging criteria addressed explicitly',
        'Live prototype or validation artifact linked and verified',
        'No confidential PHI or unverified performance claims',
      ],
      extractionMode: 'preset',
    },
    defaultMetaHeaders: [
      { id: 'mh-program', label: 'Challenge / Sponsor', value: 'NIH Challenge' },
      { id: 'mh-entrant', label: 'Entrant', value: '' },
      { id: 'mh-deadline', label: 'Deadline', value: '' },
      { id: 'mh-limit', label: 'Page Limit', value: '6 pages max' },
      { id: 'mh-prototype', label: 'Live Prototype', value: '' },
    ],
  },
  'nih-grant': {
    id: 'nih-grant',
    label: 'Grant / NIH SBIR / R01 / NSF',
    shortLabel: 'Grant / SBIR',
    description: 'Specific Aims, Significance, Innovation, Approach & Preliminary Data',
    defaultBrief: {
      presetId: 'nih-grant',
      name: 'NIH SBIR / R01 Proposal',
      sponsorOrAudience: 'NIH Study Section Reviewers',
      evaluatorPersona: 'Skeptical NIH study section reviewers grading Significance, Innovation, Approach, Preliminary Data, and Investigator rigor',
      priorities: ['Scientific Rigor', 'Preliminary Data', 'Feasibility', 'Statistical Power', 'Commercial / Clinical Impact'],
      requiredSections: {
        abstract: 'Specific Aims',
        introduction: 'Significance',
        methods: 'Innovation',
        results: 'Approach & Preliminary Data',
        discussion: 'Milestones, Pitfalls & Team',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: 'Specific Aims & Hypothesis',
          weightPct: 20,
          maxPoints: 9,
          description: 'Testable aims with quantitative go/no-go milestones.',
          mustInclude: ['Central hypothesis', '2-3 non-dependent Aims with quantitative success criteria'],
        },
        {
          id: 'cr-2',
          name: 'Significance & Clinical Burden',
          weightPct: 20,
          maxPoints: 9,
          description: 'Why solving this gap shifts clinical practice or science.',
          mustInclude: ['Verified epidemiology/burden citations', 'Clear scientific premise'],
        },
        {
          id: 'cr-3',
          name: 'Innovation',
          weightPct: 15,
          maxPoints: 9,
          description: 'Technical or conceptual advance beyond incremental work.',
          mustInclude: ['Concrete comparison to current gold standards'],
        },
        {
          id: 'cr-4',
          name: 'Approach, Power & Preliminary Data',
          weightPct: 30,
          maxPoints: 9,
          description: 'Detailed protocol, statistical power, sex as biological variable, and preliminary evidence.',
          mustInclude: ['Sample size / power calculation', 'Potential pitfalls and alternative strategies'],
        },
        {
          id: 'cr-5',
          name: 'Investigators, Timeline & Commercialization',
          weightPct: 15,
          maxPoints: 9,
          description: 'Team track record, Gantt milestones, and translation path.',
          mustInclude: ['Quarter-by-quarter milestones', 'Team roles and environment'],
        },
      ],
      limits: {
        maxWords: 3600,
        maxPages: 6,
        maxFigures: 4,
        maxTables: 2,
        citationStyle: 'vancouver',
        formattingRules: ['1-page Specific Aims + 6-page (Phase I SBIR) or 12-page (R01) Research Strategy'],
      },
      complianceItems: [
        'Specific Aims fits cleanly on 1 page (~450-550 words)',
        'Sex as a biological variable (SABV) and authentication of key resources addressed',
        'Potential pitfalls and alternative strategies stated for every Aim',
      ],
      extractionMode: 'preset',
    },
    defaultMetaHeaders: [
      { id: 'mh-mechanism', label: 'Mechanism', value: 'NIH SBIR / R01' },
      { id: 'mh-agency', label: 'Institute / Agency', value: 'NIH' },
      { id: 'mh-deadline', label: 'Due Date', value: '' },
      { id: 'mh-limit', label: 'Page Limit', value: '1-page Aims + 6/12-page Strategy' },
    ],
  },
  'federal-concept': {
    id: 'federal-concept',
    label: 'Federal RFA / Concept Paper',
    shortLabel: 'Federal RFA',
    description: 'FHWA / ARPA-H / DoD / NSF concept papers with milestones, ROI & risk mitigation',
    defaultBrief: {
      presetId: 'federal-concept',
      name: 'Federal Concept Paper / RFA',
      sponsorOrAudience: 'Federal Program Officers',
      evaluatorPersona: 'Federal program officers screening concept papers for mission alignment, technical credibility, cost realism, and 12-24 month deployability',
      priorities: ['Mission Alignment', 'Technical Credibility', 'Schedule & Budget Realism', 'Risk Mitigation', 'Transition Path'],
      requiredSections: {
        abstract: 'Executive Summary',
        introduction: 'Technical Need & Agency Alignment',
        methods: 'Technical Approach & Architecture',
        results: 'Milestones, Validation & Deliverables',
        discussion: 'Team Capability, Budget & Risk Mitigation',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: 'Mission & Solicitation Alignment',
          weightPct: 25,
          maxPoints: 10,
          description: 'Maps directly to agency topic goals and operational priorities.',
          mustInclude: ['Explicit tie to RFA topic objectives', 'Measurable operational KPI'],
        },
        {
          id: 'cr-2',
          name: 'Technical Approach & Credibility',
          weightPct: 30,
          maxPoints: 10,
          description: 'Concrete engineering/scientific plan with clear baselines.',
          mustInclude: ['System architecture or test protocol', 'Baseline metrics and target lift'],
        },
        {
          id: 'cr-3',
          name: 'Milestones, Schedule & Budget Realism',
          weightPct: 25,
          maxPoints: 10,
          description: 'Phased deliverables and realistic resource allocation.',
          mustInclude: ['Phase/quarter milestone table', 'High-level budget justification'],
        },
        {
          id: 'cr-4',
          name: 'Risk Mitigation & Transition',
          weightPct: 20,
          maxPoints: 10,
          description: 'Identifies technical/regulatory risks and adoption path.',
          mustInclude: ['Top 3 technical risks and fallbacks', 'Post-award transition plan'],
        },
      ],
      limits: {
        maxWords: 2200,
        maxPages: 5,
        maxFigures: 2,
        maxTables: 2,
        citationStyle: 'vancouver',
        formattingRules: ['Concise concept-paper length (3-5 pages)', 'Plain direct engineering prose'],
      },
      complianceItems: [
        'Explicit alignment to solicitation topic number and agency objectives',
        'Quantified go/no-go milestones and rough-order-of-magnitude budget included',
      ],
      extractionMode: 'preset',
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
    shortLabel: 'Datathon',
    description: 'Clinical question, cohort pipeline, reproducible metrics, figures & limitations',
    defaultBrief: {
      presetId: 'datathon',
      name: 'Datathon Submission',
      sponsorOrAudience: 'Datathon Clinical & Data Science Judges',
      evaluatorPersona: 'Clinicians and ML researchers scoring clinical relevance, leakage-free validation, statistical honesty, and reproducibility',
      priorities: ['Clinical Relevance', 'Leakage-Free Validation', 'Reproducibility', 'Clear Visuals', 'Honest Limitations'],
      requiredSections: {
        abstract: 'Clinical Question & Headline Finding',
        introduction: 'Dataset & Cohort Definition',
        methods: 'Methodology & Validation Hygiene',
        results: 'Key Results & Visualizations',
        discussion: 'Clinical Translation & Limitations',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: 'Clinical Significance',
          weightPct: 25,
          maxPoints: 10,
          description: 'Actionable clinical problem with clear bedside decision point.',
          mustInclude: ['Target patient cohort', 'Actionable clinical workflow impact'],
        },
        {
          id: 'cr-2',
          name: 'Data Hygiene & Validation Rigor',
          weightPct: 30,
          maxPoints: 10,
          description: 'Patient-level split, missingness handling, calibration, and subgroup checks.',
          mustInclude: ['No data leakage proof', '95% CIs and subgroup performance'],
        },
        {
          id: 'cr-3',
          name: 'Reproducibility & Clarity',
          weightPct: 25,
          maxPoints: 10,
          description: 'Clear figures, code/notebook provenance, and exact numbers.',
          mustInclude: ['Exact N and exclusion flow', 'Reproducible code or table link'],
        },
        {
          id: 'cr-4',
          name: 'Limitations & Bias Assessment',
          weightPct: 20,
          maxPoints: 10,
          description: 'Transparent confounding, generalizability, and equity analysis.',
          mustInclude: ['Primary bias/confounding risks', 'Prospective validation next step'],
        },
      ],
      limits: {
        maxWords: 1500,
        maxPages: 4,
        maxFigures: 3,
        maxTables: 2,
        citationStyle: 'ama',
        formattingRules: ['Concise high-signal report (<= 1,500 words)', 'Zero causal overclaiming on retrospective data'],
      },
      complianceItems: [
        'De-identified dataset confirmed (zero PHI)',
        'Patient-level train/test split and missingness strategy reported',
      ],
      extractionMode: 'preset',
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
    label: 'IACUC / ARRIVE 2.0 / Clinical Protocol',
    shortLabel: 'IACUC / ARRIVE',
    description: 'NRC Guide (8th ed.), AVMA 2020, USDA AWA, 3Rs, humane endpoints & formulary lock',
    defaultBrief: {
      presetId: 'iacuc-arrive',
      name: 'IACUC & ARRIVE 2.0 Protocol',
      sponsorOrAudience: 'Institutional Animal Care & Use Committee (IACUC)',
      evaluatorPersona: 'IACUC veterinarians and welfare reviewers auditing 3Rs justification, statistical power, apparatus safety, analgesia/anesthesia formulary accuracy, and humane endpoints',
      priorities: ['3Rs Justification', 'Statistical Power (N)', 'Humane Endpoints', 'AVMA / NRC Compliance', 'Zero Ungrounded Drug Doses'],
      requiredSections: {
        abstract: '1. Lay Summary & Scientific Justification',
        introduction: '2. Species, Strain, Sex & Power Justification (Reduction)',
        methods: '3. Experimental Procedures, Apparatus & Refinement (3Rs)',
        results: '4. Anesthesia, Analgesia, Monitoring & Humane Endpoints',
        discussion: '5. Euthanasia (AVMA), Housing, Personnel & ARRIVE 2.0',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: '3Rs Justification (Replacement, Reduction, Refinement)',
          weightPct: 25,
          maxPoints: 10,
          description: 'Explicit literature search for alternatives, minimum N power math, and pain/distress minimization.',
          mustInclude: ['Database search terms/date for alternatives', 'Concrete refinement methods'],
        },
        {
          id: 'cr-2',
          name: 'Species, Strain, Sex & Sample Size Power',
          weightPct: 20,
          maxPoints: 10,
          description: 'Exact animal counts, sex justification, randomization, and blinding.',
          mustInclude: ['Exact total N and per-group N', 'Power analysis inputs (alpha, power, effect size)'],
        },
        {
          id: 'cr-3',
          name: 'Procedures & Apparatus Specifications',
          weightPct: 20,
          maxPoints: 10,
          description: 'Stepwise timeline, apparatus dimensions/voltages, restraint limits, and acclimatization.',
          mustInclude: ['Exact session durations and recovery intervals', 'Sanitization and calibration'],
        },
        {
          id: 'cr-4',
          name: 'Analgesia, Monitoring & Humane Endpoints',
          weightPct: 20,
          maxPoints: 10,
          description: 'Objective clinical scoring triggers and institutional formulary-locked doses only.',
          mustInclude: ['Objective weight-loss/BCS endpoint thresholds', 'Approved formulary agents only (never invent doses)'],
        },
        {
          id: 'cr-5',
          name: 'AVMA Euthanasia & ARRIVE 2.0 Completeness',
          weightPct: 15,
          maxPoints: 10,
          description: 'Primary + secondary physical confirmation method and USDA pain category.',
          mustInclude: ['AVMA 2020 compliant primary + secondary method', 'USDA pain/distress category'],
        },
      ],
      limits: {
        maxWords: 4000,
        maxPages: null,
        maxFigures: 3,
        maxTables: 3,
        citationStyle: 'vancouver',
        formattingRules: [
          'Align with NRC Guide (8th ed.), AVMA Guidelines (2020), USDA AWA, and ARRIVE 2.0',
          'HARD GUARDRAIL: Never invent veterinary or clinical drug doses outside user-supplied formulary tables',
        ],
      },
      complianceItems: [
        'Literature search for alternatives to painful/distressful procedures documented (database, date, keywords)',
        'Power analysis justifies exact animal count N and sex as biological variable',
        'Humane endpoint scoring criteria and AVMA 2020 primary + secondary euthanasia methods specified',
        'All drug doses verified against institutional veterinary formulary (zero AI-invented dosages)',
      ],
      extractionMode: 'preset',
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
    shortLabel: 'Conjecture RFP',
    description: 'Falsifiable conjecture, atomic sub-questions, 4-page lab test, negative-result plan & CryptoSeal',
    defaultBrief: {
      presetId: 'conjecture-rfp',
      name: 'Conjecture & Registered Test Proposal',
      sponsorOrAudience: 'Open Science Funders & Conjecture Review Panel',
      evaluatorPersona: 'Experimental domain scientists scoring falsifiability, atomic sub-questions, control rigor, negative-result interpretation plan, milestone budget realism, and open deliverables',
      priorities: [
        'Falsifiable Sub-Questions',
        'Controls & Negative-Result Plan',
        'Candidate Selection Rationale',
        'Milestone Budget & Open Data',
        'CryptoSeal Preregistration',
      ],
      requiredSections: {
        abstract: '1. Conjecture, Candidates & Prior Evidence',
        introduction: '2. Experimental Approach, Controls & Negative-Result Plan',
        methods: '3. Team & Relevant Track Record',
        results: '4. Milestone Budget, Timeline & Open Deliverables',
        discussion: '5. Biosafety, IACUC / IRB & Preregistration',
        references: 'References',
      },
      rubricCriteria: [
        {
          id: 'cr-1',
          name: 'Falsifiable Conjecture & Atomic Sub-Questions',
          weightPct: 25,
          maxPoints: 10,
          description: 'Breaks the conjecture into 2 to 5 crisp go/no-go sub-questions with explicit epistemic status and candidate selection.',
          mustInclude: ['2 to 5 atomic sub-questions', 'Explicit candidate selection rationale and prior supporting/refuting evidence'],
        },
        {
          id: 'cr-2',
          name: 'Experimental Controls & Negative-Result Plan',
          weightPct: 30,
          maxPoints: 10,
          description: 'Specifies positive/negative controls, statistical power, and how null or inconclusive outcomes will be interpreted and reported.',
          mustInclude: ['Positive and negative controls', 'Explicit negative/inconclusive result reporting plan'],
        },
        {
          id: 'cr-3',
          name: 'Team Track Record & Assay Readiness',
          weightPct: 15,
          maxPoints: 10,
          description: 'Demonstrates direct hands-on capability with the proposed assay, organism, or apparatus.',
          mustInclude: ['Prior assay publications or technical track record', 'Confirmed access to required equipment'],
        },
        {
          id: 'cr-4',
          name: 'Milestone Budget, Timeline & Open Deliverables',
          weightPct: 20,
          maxPoints: 10,
          description: 'Clear stage-gated milestones, itemized budget, and raw data/code/protocol release commitments.',
          mustInclude: ['Stage-by-stage milestone budget and timeline', 'Open raw data, gel/sequencing/table, and protocol deliverables'],
        },
        {
          id: 'cr-5',
          name: 'Biosafety, Regulatory & CryptoSeal Preregistration',
          weightPct: 10,
          maxPoints: 10,
          description: 'Documents biosafety/IACUC/IRB approvals and pre-registered criteria for Confirmed, Refuted, or Partial outcomes.',
          mustInclude: ['Biosafety level and institutional approval status', 'Preregistered falsification thresholds locked via CryptoSeal'],
        },
      ],
      limits: {
        maxWords: 2000,
        maxPages: 4,
        maxFigures: 3,
        maxTables: 2,
        citationStyle: 'vancouver',
        formattingRules: [
          'Keep lab test proposal concise (up to 4 pages / 2,000 words)',
          'State explicit negative-result and inconclusive interpretation criteria before running experiments',
        ],
      },
      complianceItems: [
        'Conjecture decomposed into 2 to 5 falsifiable atomic sub-questions',
        'Positive/negative controls and explicit negative-result reporting plan defined',
        'Milestone budget, timeline, and open raw-data deliverables itemized',
        'Biosafety / IACUC / IRB status documented and preregistration locked with CryptoSeal',
      ],
      extractionMode: 'preset',
    },
    defaultMetaHeaders: [
      { id: 'mh-conjecture', label: 'Conjecture / RFP', value: '' },
      { id: 'mh-status', label: 'Epistemic Status', value: 'Computational prediction / Testable hypothesis' },
      { id: 'mh-limit', label: 'Proposal Cap', value: '4 pages max (<= 2,000 words)' },
      { id: 'mh-prereg', label: 'Preregistration', value: 'CryptoSeal pre-experiment lock' },
    ],
  },
};

export interface SlicedBriefResult {
  slicedText: string;
  originalChars: number;
  slicedChars: number;
  reductionPct: number;
  deterministicLimits: {
    maxWords: number | null;
    wordLimitQuote?: string;
    maxPages: number | null;
    pageLimitQuote?: string;
    maxFigures: number | null;
    deadline?: string;
    extractedCriteriaHints: Array<{ name: string; weightPct: number | null; sourceQuote: string }>;
  };
}

const HIGH_SIGNAL_HEADING_RE =
  /\b(evaluation|judging|review\s+criteria|scoring|rubric|selection\s+criteria|submission\s+requirements?|page\s+limit|word\s+limit|format(?:ting)?|required\s+sections?|application\s+components?|eligibility|deliverables?|scope|objective|purpose|deadline|due\s+date|budget|milestones?|3rs|humane\s+endpoints?|arrive|iacuc)\b/i;

/**
 * Stage 0 Deterministic Section Slicer (< 8ms, $0.00).
 * Shrinks a 40-page FOA/PDF (~30,000 tokens) to <= ~2,500 high-signal tokens
 * while deterministically capturing verbatim hard limits and scoring weights.
 */
export function sliceBriefHighSignalSections(rawText: string, maxChars = 9500): SlicedBriefResult {
  const normalized = (rawText || '').replace(/\r\n/g, '\n').trim();
  const originalChars = normalized.length;

  // Deterministic regex extraction with verbatim source quotes
  let maxWords: number | null = null;
  let wordLimitQuote: string | undefined;
  const wordRe = /([^\n.]{0,60}?\b(\d{1,2},?\d{3}|\d{3})\s*(?:-|\s)?words?(?:\s+(?:max(?:imum)?|limit|or\s+fewer|cap))?[^\n.]{0,50})/i;
  const wordMatch = normalized.match(wordRe);
  if (wordMatch) {
    const parsed = Number(wordMatch[2].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed >= 150 && parsed <= 25000) {
      maxWords = parsed;
      wordLimitQuote = wordMatch[1].trim().slice(0, 140);
    }
  }

  let maxPages: number | null = null;
  let pageLimitQuote: string | undefined;
  const pageRe = /([^\n.]{0,60}?\b(?:maximum\s+of\s+|up\s+to\s+|limit(?:ed)?\s+to\s+|not\s+(?:to\s+)?exceed\s+)?(\d{1,2})\s*(?:-|\s)?pages?(?:\s+(?:max(?:imum)?|limit|excluding))?[^\n.]{0,50})/i;
  const pageMatch = normalized.match(pageRe);
  if (pageMatch) {
    const parsed = Number(pageMatch[2]);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 60) {
      maxPages = parsed;
      pageLimitQuote = pageMatch[1].trim().slice(0, 140);
    }
  }

  let maxFigures: number | null = null;
  const figMatch = normalized.match(/\b(?:at\s+most|maximum\s+of|up\s+to|no\s+more\s+than)\s+(\d{1,2})\s+figures?\b/i);
  if (figMatch) {
    const parsed = Number(figMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) maxFigures = parsed;
  }

  let deadline: string | undefined;
  const deadMatch = normalized.match(
    /\b(?:deadline|due\s+date|submission\s+closes?|applications?\s+due)[:\s]+([A-Za-z0-9,/\-\s]{6,36})/i
  );
  if (deadMatch) {
    deadline = deadMatch[1].trim().replace(/[.;]+$/, '').slice(0, 48);
  }

  const extractedCriteriaHints: Array<{ name: string; weightPct: number | null; sourceQuote: string }> = [];
  const pctLineRe = /^[^\n]{4,140}?\b(\d{1,2})\s*(?:%|percent|points?|pts)(?![a-z0-9])[^\n]{0,60}$/gim;
  let pm: RegExpExecArray | null;
  while ((pm = pctLineRe.exec(normalized)) !== null && extractedCriteriaHints.length < 8) {
    const line = pm[0].trim();
    const pct = Number(pm[1]);
    if (pct >= 5 && pct <= 60) {
      const cleanedName = line
        .replace(/^[-*\u2022\d.)\s]+/, '')
        .replace(/\s*\(?\s*\d{1,2}\s*(?:%|percent|points?|pts)\s*\)?.*$/i, '')
        .replace(/[:\-–—\s]+$/, '')
        .trim()
        .slice(0, 64);
      if (cleanedName.length >= 3) {
        extractedCriteriaHints.push({
          name: cleanedName,
          weightPct: pct,
          sourceQuote: line.slice(0, 140),
        });
      }
    }
  }

  if (originalChars <= maxChars) {
    return {
      slicedText: normalized,
      originalChars,
      slicedChars: originalChars,
      reductionPct: 0,
      deterministicLimits: {
        maxWords,
        wordLimitQuote,
        maxPages,
        pageLimitQuote,
        maxFigures,
        deadline,
        extractedCriteriaHints,
      },
    };
  }

  // Split into paragraphs/blocks and rank by high-signal rubric/limit keywords
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 15);

  const scored = blocks.map((text, idx) => {
    let score = 0;
    if (idx <= 2) score += 4; // Title / overview / sponsor header
    if (HIGH_SIGNAL_HEADING_RE.test(text)) score += 6;
    if (/\b\d{1,2}\s*(?:%|percent|points|pts)\b/i.test(text)) score += 5;
    if (/\b(?:word|page|figure|table)s?\s+(?:limit|max|cap|count)\b/i.test(text)) score += 5;
    if (/\b(?:required|must\s+include|shall\s+include|criteria|rubric|judge|reviewer)\b/i.test(text)) score += 3;
    if (/\b(?:privacy\s+act|paperwork\s+reduction|omb\s+control|sam\.gov|grants\.gov\s+registration|sf424)\b/i.test(text)) {
      score -= 6; // Federal boilerplate penalty
    }
    return { idx, text, score };
  });

  const chosenIndices = new Set<number>();
  let usedChars = 0;
  for (const item of [...scored].sort((a, b) => b.score - a.score || a.idx - b.idx)) {
    if (item.score <= 0 && usedChars > maxChars * 0.5) continue;
    if (usedChars + item.text.length + 2 > maxChars) continue;
    chosenIndices.add(item.idx);
    usedChars += item.text.length + 2;
    // Also grab immediate neighbor paragraph following a high-signal heading
    if (item.score >= 6 && item.idx + 1 < blocks.length && !chosenIndices.has(item.idx + 1)) {
      const nextText = blocks[item.idx + 1];
      if (usedChars + nextText.length + 2 <= maxChars) {
        chosenIndices.add(item.idx + 1);
        usedChars += nextText.length + 2;
      }
    }
  }

  const slicedText = [...chosenIndices]
    .sort((a, b) => a - b)
    .map((i) => blocks[i])
    .join('\n\n')
    .slice(0, maxChars);

  return {
    slicedText: slicedText || normalized.slice(0, maxChars),
    originalChars,
    slicedChars: slicedText.length,
    reductionPct: originalChars > 0 ? Math.max(0, Math.round((1 - slicedText.length / originalChars) * 100)) : 0,
    deterministicLimits: {
      maxWords,
      wordLimitQuote,
      maxPages,
      pageLimitQuote,
      maxFigures,
      deadline,
      extractedCriteriaHints,
    },
  };
}

function normalizeForQuoteMatch(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^a-z0-9%\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Programmatic Verbatim Grounding Check (< 1ms, $0.00).
 * Verifies every extracted sourceQuote actually exists in the uploaded brief/call.
 */
export function verifyBriefSourceQuotes(
  brief: PersonalizedWriterBrief,
  rawSourceText: string
): PersonalizedWriterBrief {
  const normSource = normalizeForQuoteMatch(rawSourceText);
  if (!normSource) return brief;

  const quoteExists = (quote?: string): boolean => {
    const q = normalizeForQuoteMatch(quote || '');
    if (q.length < 8) return false;
    if (normSource.includes(q)) return true;
    // Allow 4-word contiguous anchor match to handle PDF line-wrap artifacts
    const words = q.split(' ').filter((w) => w.length >= 2);
    if (words.length >= 4) {
      const anchor = words.slice(0, 4).join(' ');
      if (normSource.includes(anchor)) return true;
    }
    return false;
  };

  const verifiedCriteria = brief.rubricCriteria.map((c) => ({
    ...c,
    verifiedQuote: c.sourceQuote ? quoteExists(c.sourceQuote) : false,
  }));

  const wordOk = brief.limits.wordLimitQuote ? quoteExists(brief.limits.wordLimitQuote) : false;
  const pageOk = brief.limits.pageLimitQuote ? quoteExists(brief.limits.pageLimitQuote) : false;

  return {
    ...brief,
    rubricCriteria: verifiedCriteria,
    limits: {
      ...brief.limits,
      verifiedLimits: Boolean(wordOk || pageOk),
    },
  };
}

const DEFAULT_AVOID_SLOP = [
  'delve',
  'tapestry',
  'underscore',
  'paramount',
  'seamlessly',
  'leverage',
  'pivotal',
  'in conclusion',
  'it is worth noting',
];

const COMMON_STOP = new Set([
  'about', 'after', 'their', 'there', 'these', 'those', 'which', 'while', 'where', 'through',
  'between', 'within', 'without', 'using', 'based', 'study', 'results', 'methods', 'however',
  'although', 'because', 'should', 'would', 'could', 'other', 'first', 'second', 'three',
  'across', 'during', 'under', 'above', 'below', 'among', 'being', 'having', 'including',
]);

/**
 * Strips spoken disfluencies (um, uh, like, you know) while preserving natural
 * scientific framing, thesis vocabulary, and analogies.
 */
export function cleanSpokenTranscript(rawSpeech: string): {
  cleanedText: string;
  framingNotes: string;
  wordCount: number;
} {
  let text = (rawSpeech || '')
    .replace(/\r\n/g, '\n')
    .replace(/\b(?:um+|uh+|er+|ah+|hmm+)\b[,.]?\s*/gi, '')
    .replace(/\b(?:you\s+know|i\s+mean|sort\s+of\s+like|kind\s+of\s+like|basically|literally)\b[,.]?\s*/gi, '')
    .replace(/,\s*like,\s*/gi, ', ')
    .replace(/\b(\w+)\s+\1\b/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;?!])/g, '$1')
    .trim();

  if (text && !/[.!?]$/.test(text)) {
    text = `${text}.`;
  }
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const lead = sentences.slice(0, 2).join(' ').slice(0, 260);
  const framingNotes = lead
    ? `Natural spoken framing (${wordCount}w): "${lead}"`
    : '';

  return { cleanedText: text, framingNotes, wordCount };
}

/**
 * Deterministic Author Voice Fingerprint (< 5ms, $0.00).
 * Computes sentence cadence, burstiness (std dev), active voice ratio,
 * first-person habits, signature vocabulary, and picks 2 crisp 100-150w excerpts.
 */
export function computeAuthorVoiceFingerprint(
  sampleTexts: string[],
  opts?: {
    id?: string;
    name?: string;
    sourceKind?: AuthorVoiceProfile['sourceKind'];
    cadenceDial?: AuthorVoiceProfile['cadenceDial'];
    registerDial?: AuthorVoiceProfile['registerDial'];
    arcDial?: AuthorVoiceProfile['arcDial'];
    spokenTranscript?: string;
    avoidPhrases?: string[];
  }
): AuthorVoiceProfile {
  const cleanedSpoken = opts?.spokenTranscript ? cleanSpokenTranscript(opts.spokenTranscript) : null;
  const combinedSamples = [
    ...sampleTexts.map((t) => (t || '').trim()).filter(Boolean),
    ...(cleanedSpoken?.cleanedText ? [cleanedSpoken.cleanedText] : []),
  ];

  const joined = combinedSamples.join('\n\n').trim();
  const sentences = joined
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.split(/\s+/).length >= 4);

  const lengths = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const sampleWordCount = joined ? joined.split(/\s+/).filter(Boolean).length : 0;

  const avgSentenceWords =
    lengths.length > 0
      ? Number((lengths.reduce((a, b) => a + b, 0) / lengths.length).toFixed(1))
      : 17.5;

  const variance =
    lengths.length > 1
      ? lengths.reduce((sum, l) => sum + (l - avgSentenceWords) ** 2, 0) / lengths.length
      : 36;
  const sentenceLengthStdDev = Number(Math.sqrt(variance).toFixed(1));

  const passiveCount = sentences.filter((s) =>
    /\b(?:was|were|been|being|is|are)\s+[a-z]+(?:ed|en)\b/i.test(s)
  ).length;
  const activeVoiceRatio =
    sentences.length > 0 ? Number(Math.max(0.2, Math.min(0.98, 1 - passiveCount / sentences.length)).toFixed(2)) : 0.74;

  const weCount = (joined.match(/\b(?:we|our|ours)\b/gi) || []).length;
  const iCount = (joined.match(/\b(?:I|my|mine)\b/g) || []).length;
  const firstPersonMode: AuthorVoiceProfile['firstPersonMode'] =
    iCount >= 2 && iCount > weCount
      ? 'i'
      : weCount >= 1
        ? 'we'
        : 'third-person';

  const hedgeCount = (
    joined.match(/\b(?:may|might|could|potentially|possibly|appears?\s+to|suggests?\s+that|seem(?:s|ed)?)\b/gi) || []
  ).length;
  const hedgePer100 = sampleWordCount > 0 ? (hedgeCount / sampleWordCount) * 100 : 1.0;
  const hedgingLevel: AuthorVoiceProfile['hedgingLevel'] =
    hedgePer100 <= 0.7 ? 'direct' : hedgePer100 <= 1.8 ? 'balanced' : 'cautious';

  // Extract distinctive content vocabulary (length >= 6, not boilerplate stop words)
  const freq = new Map<string, number>();
  for (const w of joined.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/)) {
    if (w.length < 6 || COMMON_STOP.has(w) || DEFAULT_AVOID_SLOP.includes(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  const signatureVocabulary = [...freq.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  // Pick up to 2 crisp 70-160 word paragraphs as verbatim human signature excerpts
  const paragraphs = combinedSamples
    .flatMap((t) => t.split(/\n{2,}/))
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => {
      const wc = p.split(/\s+/).length;
      return wc >= 35 && wc <= 220 && !/^references\b/i.test(p);
    });

  const signatureExcerpts = paragraphs
    .sort((a, b) => {
      const scorePara = (p: string) => {
        const wc = p.split(/\s+/).length;
        return 100 - Math.abs(110 - wc);
      };
      return scorePara(b) - scorePara(a);
    })
    .slice(0, 2)
    .map((p) => p.split(/\s+/).slice(0, 145).join(' '));

  const inferredCadence: AuthorVoiceProfile['cadenceDial'] =
    opts?.cadenceDial || (avgSentenceWords <= 16.5 ? 'terse' : avgSentenceWords >= 21 ? 'measured' : 'balanced');

  return {
    id: opts?.id || `voice-${Date.now()}`,
    name: (opts?.name || 'My Writing Voice').trim(),
    sourceKind:
      opts?.sourceKind ||
      (cleanedSpoken?.cleanedText && sampleTexts.some((t) => t.trim())
        ? 'hybrid'
        : cleanedSpoken?.cleanedText
          ? 'speech'
          : 'writing'),
    avgSentenceWords,
    sentenceLengthStdDev,
    activeVoiceRatio,
    firstPersonMode,
    hedgingLevel,
    cadenceDial: inferredCadence,
    registerDial: opts?.registerDial || 'balanced',
    arcDial: opts?.arcDial || 'lead-finding',
    signatureVocabulary,
    avoidPhrases: opts?.avoidPhrases && opts.avoidPhrases.length > 0 ? opts.avoidPhrases : DEFAULT_AVOID_SLOP,
    ...(cleanedSpoken?.framingNotes ? { spokenFramingNotes: cleanedSpoken.framingNotes } : {}),
    signatureExcerpts,
    sampleWordCount,
    updatedAt: new Date().toISOString(),
  };
}

const LOCAL_PRESETS_KEY = 'conductscience:lab-notebook:writer-presets:v1';
const LOCAL_VOICES_KEY = 'conductscience:lab-notebook:writer-voices:v1';

export function loadLocalWriterPresets(): PersonalizedWriterBrief[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_PRESETS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as PersonalizedWriterBrief[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalWriterPresets(items: PersonalizedWriterBrief[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_PRESETS_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalWriterVoices(): AuthorVoiceProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_VOICES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AuthorVoiceProfile[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalWriterVoices(items: AuthorVoiceProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_VOICES_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}
