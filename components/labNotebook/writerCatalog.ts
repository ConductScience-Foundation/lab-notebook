export type WriterEnginePreference = 'auto' | 'gemini' | 'vllm-lora' | 'anthropic' | 'openai';

export const WRITER_ENGINE_OPTIONS: Array<{
  id: WriterEnginePreference;
  label: string;
  hint: string;
}> = [
  {
    id: 'auto',
    label: 'Automatic (Recommended)',
    hint: 'Matches target journal structure, reporting checklist rules, and statistical formatting automatically.',
  },
  {
    id: 'gemini',
    label: 'Fast Draft (Gemini Flash)',
    hint: 'Low-latency drafting and line editing aligned to your selected journal rules.',
  },
  {
    id: 'vllm-lora',
    label: 'ConductScience Writer v2 (GPU LoRA)',
    hint: 'Trained across 7 clinical and biomedical journal families with 100% numeric locking.',
  },
  {
    id: 'anthropic',
    label: 'Claude Sonnet 4 (Anthropic)',
    hint: 'Routes directly to Anthropic Claude Sonnet 4 with Journal Style DNA.',
  },
  {
    id: 'openai',
    label: 'GPT-4.1 (OpenAI)',
    hint: 'Routes directly to OpenAI GPT-4.1 with Journal Style DNA.',
  },
];

export type WriterJournalFamilyId =
  | 'default'
  | 'npj-digital-medicine'
  | 'jama-house'
  | 'nature-npj'
  | 'bmj-clinical'
  | 'plos-open'
  | 'jamsa-brief'
  | 'csj-reproducible';

export type WriterPieceTypeId =
  | 'original-research'
  | 'brief-communication'
  | 'brief-report'
  | 'review'
  | 'systematic-review'
  | 'perspective'
  | 'editorial'
  | 'letter'
  | 'case-report'
  | 'study-protocol'
  | 'cover-letter'
  | 'rebuttal';

export interface WriterProfileSpec {
  id: WriterJournalFamilyId;
  name: string;
  shortLabel: string;
  tierRequired: 'free' | 'researcher_plus';
  adapterName: string;
  houseStyleSummary: string;
  abstractRule: string;
  citationStyle: string;
  sentenceTarget: string;
  trainingCorpus: string;
}

export interface WriterPieceSpec {
  id: WriterPieceTypeId;
  code: string;
  label: string;
  wordGuide: string;
  structureHint: string;
  canonicalStorePiece: boolean;
}

export interface StyleDnaProfile {
  issn: string | null;
  journalName: string;
  publisherFamily: string;
  pieceType: string;
  abstractMode: 'structured' | 'unstructured' | 'none';
  abstractHeadings: string[];
  abstractWordLimit: number;
  sectionOrder: Array<'abstract' | 'introduction' | 'methods' | 'results' | 'discussion' | 'references'>;
  avgSentenceWords: number;
  activeVoiceRatio: number;
  resultsSubheadingStyle: 'declarative_finding' | 'topical_neutral';
  pValueFormat: string;
  ciFormat: string;
  extraElements: string[];
  source: 'europe_pmc_oa' | 'author_exemplars' | 'house_prior';
  sampleCount: number;
  exemplarSnippets: Array<{ pmcid?: string; section: string; excerpt: string }>;
}

export interface WriterStoreJournalEntry {
  id: string;
  nlmId: string;
  title: string;
  issn: string | null;
  publisher: string;
  policyId: string | null;
  specialty: string;
  active: boolean;
  cslStyleId: string | null;
  cslStyleTitle: string | null;
  abstractWordsLimit: number | null;
  manuscriptWordsLimit: number | null;
  anyFormatFirstSubmission: boolean;
  writerFamily: WriterJournalFamilyId;
  figurePresetId: string;
  iconMonogram: string;
  paletteKey: string;
  featured?: boolean;
}

export const WRITER_JOURNAL_PROFILES: WriterProfileSpec[] = [
  {
    id: 'default',
    name: 'Standard Scientific Writer',
    shortLabel: 'Standard (Free / Pro)',
    tierRequired: 'free',
    adapterName: 'base-scientific',
    houseStyleSummary: 'Clear, matter-of-fact biomedical prose with strict number preservation and zero filler.',
    abstractRule: 'Structured IMRaD abstract (250 to 350 words)',
    citationStyle: 'AMA superscript [1]',
    sentenceTarget: '18 to 22 words average',
    trainingCorpus: 'General biomedical editing rubric',
  },
  {
    id: 'npj-digital-medicine',
    name: 'npj Digital Medicine Writer (Trained LoRA)',
    shortLabel: 'npj Digital Medicine',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-v2-foundational',
    houseStyleSummary:
      'Trained v2 QLoRA on JATS-DOM CC BY papers across Original Research, Brief Communication, Review, and Perspective; Methods after Discussion, declarative Results subheadings, and 100% restyle numeric, equation, and citation lock.',
    abstractRule: 'Unstructured 150 to 200 word high-impact abstract',
    citationStyle: 'Nature / Vancouver numbered [1]',
    sentenceTarget: '17 to 21 words average',
    trainingCorpus:
      '15-house CC BY JATS-DOM v2 corpus (718 examples, 131 PMCIDs; PMCID-isolated val ppl 16.24 to 2.40; 100% math, citation, and restyle numeric lock)',
  },
  {
    id: 'jama-house',
    name: 'JAMA Network House Writer',
    shortLabel: 'JAMA Network House',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-jama-v2',
    houseStyleSummary: 'Restrained clinical voice: Key Points discipline, exact 95% CIs, P = .003 format, zero causal overclaiming.',
    abstractRule: 'Importance, Objective, Design/Setting/Participants, Main Outcomes, Results, Conclusions (350 words)',
    citationStyle: 'AMA superscript [1]',
    sentenceTarget: '16 to 20 words average',
    trainingCorpus: 'PMC OA CC BY JAMA Network Open and AMA clinical trials corpus',
  },
  {
    id: 'nature-npj',
    name: 'Nature Portfolio Writer',
    shortLabel: 'Nature Portfolio',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-nature-v2',
    houseStyleSummary: 'Declarative Results subheadings, translational opening, Methods placed after Discussion, active voice.',
    abstractRule: 'Unstructured 150-word high-impact abstract',
    citationStyle: 'Nature numbered [1]',
    sentenceTarget: '17 to 21 words average',
    trainingCorpus: 'PMC OA CC BY Nature Portfolio, Nature Communications, and Scientific Reports corpus',
  },
  {
    id: 'bmj-clinical',
    name: 'BMJ Clinical Practice Writer',
    shortLabel: 'BMJ Clinical Practice',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-bmj-v2',
    houseStyleSummary: 'Plain-English clinical clarity, patient involvement framing, transparent limitations, Strengths and limitations box.',
    abstractRule: 'Objectives, Design, Setting, Participants, Primary Outcome, Results, Conclusions (300 words)',
    citationStyle: 'Vancouver / BMJ [1]',
    sentenceTarget: '15 to 19 words average',
    trainingCorpus: 'PMC OA CC BY BMJ and BMJ Open clinical practice corpus',
  },
  {
    id: 'plos-open',
    name: 'PLOS Open Science Writer',
    shortLabel: 'PLOS Open Science',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-plos-v2',
    houseStyleSummary: 'Methods-first transparency, explicit data/code availability, exhaustive statistical reporting, and Author Summary.',
    abstractRule: 'Background, Methods and Findings, Conclusions (300 words)',
    citationStyle: 'Vancouver / PLOS [1]',
    sentenceTarget: '18 to 23 words average',
    trainingCorpus: 'PMC OA CC BY PLOS Medicine and PLOS ONE open-data corpus',
  },
  {
    id: 'jamsa-brief',
    name: 'JAMSA Clinical Writer',
    shortLabel: 'JAMSA',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-jamsa-v2',
    houseStyleSummary: 'Tight clinical pacing tailored for student-led clinical cohorts, brief reports, and poster-to-paper submissions.',
    abstractRule: 'Background, Methods, Results, Conclusion (250 words)',
    citationStyle: 'AMA numbered [1]',
    sentenceTarget: '15 to 19 words average',
    trainingCorpus: 'JAMSA and ConductScience peer-reviewed brief report corpus',
  },
  {
    id: 'csj-reproducible',
    name: 'ConductScience Journal Writer',
    shortLabel: 'ConductScience Journal',
    tierRequired: 'researcher_plus',
    adapterName: 'cs-writer-csj-v2',
    houseStyleSummary: 'Reproducibility-forward scientific reporting linking datasets, exact effect sizes, and open analysis code.',
    abstractRule: 'Background, Methods, Results, Conclusions (300 words)',
    citationStyle: 'AMA / DOI-linked [1]',
    sentenceTarget: '17 to 21 words average',
    trainingCorpus: 'ConductScience Journal and PMC OA CC BY reproducible methods corpus',
  },
];

export const WRITER_PIECE_WORD_TARGETS: Record<WriterPieceTypeId, number> = {
  'original-research': 3500,
  'brief-communication': 1600,
  'brief-report': 1200,
  review: 4500,
  'systematic-review': 4500,
  perspective: 2000,
  editorial: 1500,
  letter: 700,
  'case-report': 1400,
  'study-protocol': 2200,
  'cover-letter': 500,
  rebuttal: 2500,
};

export const WRITER_PIECE_TYPES: WriterPieceSpec[] = [
  {
    id: 'original-research',
    code: 'OR',
    label: 'Original Research',
    wordGuide: '2,500 to 4,500 words',
    structureHint: 'Full IMRaD with declarative Results subheadings and sensitivity analyses',
    canonicalStorePiece: true,
  },
  {
    id: 'brief-communication',
    code: 'BC',
    label: 'Brief Communication',
    wordGuide: '1,200 to 2,000 words',
    structureHint: 'Compact high-impact Nature / npj format with 1 to 2 display items',
    canonicalStorePiece: true,
  },
  {
    id: 'brief-report',
    code: 'RL',
    label: 'Research Letter / Brief Report',
    wordGuide: '600 to 1,200 words',
    structureHint: 'Ultra-compact 600 to 1,200 word report, up to 2 tables/figures, 6 to 12 references',
    canonicalStorePiece: true,
  },
  {
    id: 'review',
    code: 'RV',
    label: 'Review / Systematic Review',
    wordGuide: '3,000 to 5,000 words',
    structureHint: 'Evidence synthesis or PRISMA 2020 systematic review with heterogeneity reporting',
    canonicalStorePiece: true,
  },
  {
    id: 'perspective',
    code: 'PS',
    label: 'Perspective / Viewpoint',
    wordGuide: '1,200 to 2,500 words',
    structureHint: 'Forward-looking clinical or methodological thesis without primary Methods section',
    canonicalStorePiece: true,
  },
  {
    id: 'editorial',
    code: 'ED',
    label: 'Comment / Editorial',
    wordGuide: '800 to 1,500 words',
    structureHint: 'Contextual appraisal of a clinical advance and practical implications',
    canonicalStorePiece: true,
  },
  {
    id: 'letter',
    code: 'LT',
    label: 'Correspondence / Letter',
    wordGuide: '400 to 800 words',
    structureHint: 'Focused scholarly reply or concise empirical observation (< 5 references)',
    canonicalStorePiece: true,
  },
  {
    id: 'case-report',
    code: 'CR',
    label: 'Case Report',
    wordGuide: '1,000 to 1,500 words',
    structureHint: 'CARE de-identified timeline, diagnostic workup, intervention, and clinical lesson',
    canonicalStorePiece: true,
  },
  {
    id: 'study-protocol',
    code: 'SP',
    label: 'Study Protocol / Resource',
    wordGuide: '1,800 to 3,000 words',
    structureHint: 'SPIRIT prospective design, benchmark specification, or open dataset descriptor',
    canonicalStorePiece: true,
  },
  {
    id: 'systematic-review',
    code: 'SR',
    label: 'Systematic Review (PRISMA)',
    wordGuide: '3,000 to 4,500 words',
    structureHint: 'PRISMA 2020 + PROSPERO + pooled forest plot synthesis',
    canonicalStorePiece: false,
  },
  {
    id: 'cover-letter',
    code: 'CL',
    label: 'Editor Cover Letter',
    wordGuide: '250 to 400 words',
    structureHint: 'Novelty, journal scope alignment, ethics, and competing interest disclosures',
    canonicalStorePiece: false,
  },
  {
    id: 'rebuttal',
    code: 'RB',
    label: 'Point-by-Point Rebuttal',
    wordGuide: '1,000 to 3,000 words',
    structureHint: 'Numbered Reviewer 1/2/3 responses paired with verbatim manuscript changes',
    canonicalStorePiece: false,
  },
];

export const CANONICAL_STORE_PIECE_TYPES: WriterPieceSpec[] = WRITER_PIECE_TYPES.filter((p) => p.canonicalStorePiece);

export const WRITER_SPECIALTIES = [
  'All Specialties',
  'Digital Medicine & AI',
  'Internal & General Medicine',
  'Cardiology & Vascular',
  'Oncology',
  'Neurology & Psychiatry',
  'Surgery & Emergency',
  'Public Health & Epidemiology',
  'Genomics & Molecular Biology',
  'Engineering & Computing',
  'Multidisciplinary Science',
] as const;

export function inferJournalSpecialty(title: string, publisher?: string | null): string {
  const t = `${title} ${publisher || ''}`.toLowerCase();
  if (/\b(digital|informatics|artificial intelligence|machine learning|comput|telemed|mhealth|jmir|jamia|biomedical engineering|ieee|acm)\b/.test(t)) {
    return /\b(ieee|acm|software|robotics|signal|circuits)\b/.test(t) && !/\b(med|clin|health|bio)\b/.test(t)
      ? 'Engineering & Computing'
      : 'Digital Medicine & AI';
  }
  if (/\b(cardio|heart|circulation|vascular|hypertension|stroke|arrhythmia|thrombos)\b/.test(t)) return 'Cardiology & Vascular';
  if (/\b(oncol|cancer|tumor|tumour|leukemia|lymphoma|carcinoma|neoplasm)\b/.test(t)) return 'Oncology';
  if (/\b(neuro|brain|psychiatr|psychol|mental|alzheimer|dementia|epilep|cognit)\b/.test(t)) return 'Neurology & Psychiatry';
  if (/\b(surg|emerg|trauma|anesthes|orthop|transplant|critical care|intensive care|resuscitation)\b/.test(t)) return 'Surgery & Emergency';
  if (/\b(public health|epidemiol|global health|preventive|hygiene|health policy|environmental health|population)\b/.test(t)) {
    return 'Public Health & Epidemiology';
  }
  if (/\b(genom|gene|molecular|cell|biochem|proteom|microbiol|immunol|virol|biotechnol|nucleic)\b/.test(t)) {
    return 'Genomics & Molecular Biology';
  }
  if (/\b(nature|science|pnas|plos one|scientific reports|elife|conductscience|royal society)\b/.test(t) && !/\bmedicine\b/.test(t)) {
    return 'Multidisciplinary Science';
  }
  return 'Internal & General Medicine';
}

export function mapJournalToWriterFamily(params: {
  title: string;
  policyId?: string | null;
  publisher?: string | null;
}): WriterJournalFamilyId {
  const lowTitle = params.title.toLowerCase();
  const pol = (params.policyId || '').toLowerCase();
  const pub = (params.publisher || '').toLowerCase();

  if (lowTitle.includes('npj digital medicine')) return 'npj-digital-medicine';
  if (lowTitle.includes('conductscience')) return 'csj-reproducible';
  if (lowTitle.includes('jamsa') || lowTitle.includes('medical student')) return 'jamsa-brief';
  if (pol === 'jama-network' || lowTitle.startsWith('jama') || pub.includes('american medical association')) return 'jama-house';
  if (pol === 'nature-portfolio' || lowTitle.startsWith('nature') || lowTitle.startsWith('npj ') || pub.includes('nature')) return 'nature-npj';
  if (pol === 'bmj' || lowTitle.startsWith('bmj') || pub.includes('bmj')) return 'bmj-clinical';
  if (pol === 'plos' || lowTitle.startsWith('plos') || pub.includes('public library of science')) return 'plos-open';
  if (pol === 'nejm' || pol === 'the-lancet') return 'jama-house';
  return 'csj-reproducible';
}

export function mapJournalToPublisherPreset(params: {
  title: string;
  policyId?: string | null;
  publisher?: string | null;
}): string {
  const pol = (params.policyId || '').toLowerCase();
  if (pol) return pol;
  const low = `${params.title} ${params.publisher || ''}`.toLowerCase();
  if (low.includes('npj') || low.includes('nature')) return 'nature-portfolio';
  if (low.includes('jama')) return 'jama-network';
  if (low.includes('nejm') || low.includes('new england journal')) return 'nejm';
  if (low.includes('lancet')) return 'the-lancet';
  if (low.includes('bmj')) return 'bmj';
  if (low.includes('plos')) return 'plos';
  if (low.includes('elsevier') || low.includes('cell')) return 'elsevier';
  if (low.includes('ieee')) return 'ieee';
  if (low.includes('wiley')) return 'wiley';
  if (low.includes('springer')) return 'springer-nature';
  if (low.includes('oxford')) return 'oxford-university-press';
  return 'conductscience';
}

export function computeImprintMonogram(title: string): string {
  const trimmed = title.trim();
  if (/^npj\s+/i.test(trimmed)) return 'npj';
  if (/^eLife$/i.test(trimmed)) return 'eL';
  if (/^JAMA\s+Network\s+Open/i.test(trimmed)) return 'JNO';
  if (/^JAMA$/i.test(trimmed)) return 'JAM';
  if (/^BMJ/i.test(trimmed)) return 'BMJ';
  if (/^PLOS/i.test(trimmed)) return 'PLO';
  if (/^PNAS/i.test(trimmed)) return 'PNA';
  if (/ConductScience/i.test(trimmed)) return 'CSJ';
  if (/JAMSA|American Medical Student/i.test(trimmed)) return 'JMS';
  if (/New England Journal/i.test(trimmed)) return 'NEJ';
  if (/^The Lancet/i.test(trimmed)) return 'LAN';

  const stop = new Set(['of', 'the', 'and', 'in', 'for', 'on', 'to', 'a', 'an', 'international']);
  const tokens = trimmed
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !stop.has(w.toLowerCase()));
  if (tokens.length === 0) return 'JNL';
  if (tokens.length === 1) return tokens[0].slice(0, 3).toUpperCase();
  return tokens
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function getWriterProfile(id?: string): WriterProfileSpec {
  return WRITER_JOURNAL_PROFILES.find((p) => p.id === id) || WRITER_JOURNAL_PROFILES[0];
}

export function getWriterPiece(id?: string): WriterPieceSpec {
  return WRITER_PIECE_TYPES.find((p) => p.id === id) || WRITER_PIECE_TYPES[0];
}
