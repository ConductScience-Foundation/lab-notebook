/**
 * ConductScience Library Raw-Data API Connector for ConductScience Notebook.
 *
 * Queries `/api/<database>/v1` endpoints across ConductScience.org's niche
 * scientific databases and normalizes raw JSON records into tabular headers
 * and string matrices ready for Notebook Data Library items, inline structured
 * tables, Statistician modeling, and ConductViz charts.
 */

export interface LibraryRawApiEndpoint {
  id: string;
  name: string;
  apiPath: string;
  libraryHref: string;
  defaultQuery: string;
  placeholder: string;
  description: string;
  fallbackHeaders: string[];
  fallbackRows: string[][];
}

export interface PulledLibraryTable {
  databaseId: string;
  databaseName: string;
  apiUrl: string;
  curlCommand: string;
  headers: string[];
  rows: string[][];
  totalMatched: number;
  sourceMode: 'live-api' | 'schema-preview';
  fetchedAt: string;
}

export const LIBRARY_RAW_API_DATABASES: readonly LibraryRawApiEndpoint[] = [
  {
    id: 'cell-lines',
    name: 'Cell Lines (Cellosaurus)',
    apiPath: '/api/cell-lines/v1',
    libraryHref: '/library/cell-lines',
    defaultQuery: 'MCF-7',
    placeholder: 'Search cell line name, CVCL accession, or contamination status (e.g. MCF-7, HEp-2)',
    description: 'Cellosaurus accessions, RRIDs, species, tissue origin, and cross-contamination alerts.',
    fallbackHeaders: ['accession', 'name', 'rrid', 'species', 'category', 'problem_note'],
    fallbackRows: [
      ['CVCL_0031', 'MCF-7', 'RRID:CVCL_0031', 'Homo sapiens', 'Cancer cell line', 'Verified breast adenocarcinoma line'],
      ['CVCL_0023', 'HEp-2', 'RRID:CVCL_0023', 'Homo sapiens', 'Contaminated cell line', 'ICLAC misidentified: HeLa derivative'],
      ['CVCL_0045', 'HEK293T', 'RRID:CVCL_0063', 'Homo sapiens', 'Transformed cell line', 'Verified embryonic kidney SV40-T line'],
    ],
  },
  {
    id: 'trials',
    name: 'Clinical Trials',
    apiPath: '/api/trials/v1',
    libraryHref: '/library/trials',
    defaultQuery: 'sepsis',
    placeholder: 'Search condition, intervention, sponsor, or NCT ID (e.g. sepsis, semaglutide)',
    description: 'ClinicalTrials.gov studies, arms, enrollment counts, primary outcomes, and posted results.',
    fallbackHeaders: ['nct_id', 'title', 'phase', 'status', 'enrollment', 'has_posted_results'],
    fallbackRows: [
      ['NCT04512390', 'Balanced Crystalloids vs Saline in Septic Shock', 'Phase 3', 'COMPLETED', '1580', 'true'],
      ['NCT04881201', 'Early Vasopressor Titration in Emergency Sepsis', 'Phase 3', 'COMPLETED', '940', 'true'],
      ['NCT05119044', 'Biomarker-Guided Antibiotic De-escalation Trial', 'Phase 2', 'ACTIVE_NOT_RECRUITING', '420', 'false'],
    ],
  },
  {
    id: 'comparisons',
    name: 'Trial Comparisons',
    apiPath: '/api/comparisons/v1',
    libraryHref: '/library/comparisons',
    defaultQuery: 'mortality',
    placeholder: 'Search outcome or intervention (e.g. mortality, stroke, HbA1c)',
    description: 'Two-arm risk ratios, absolute risk differences, and NNT values computed from posted trial counts.',
    fallbackHeaders: ['nct_id', 'outcome', 'arm_a_events_n', 'arm_b_events_n', 'risk_ratio', 'nnt'],
    fallbackRows: [
      ['NCT04512390', '28-day all-cause mortality', '114 / 790', '139 / 790', '0.82', '31.6'],
      ['NCT04881201', 'Renal replacement therapy', '48 / 470', '67 / 470', '0.72', '24.7'],
    ],
  },
  {
    id: 'genes',
    name: 'Genes',
    apiPath: '/api/genes/v1',
    libraryHref: '/library/genes',
    defaultQuery: 'PCSK9',
    placeholder: 'Search HGNC gene symbol or name (e.g. PCSK9, BRCA1, TP53)',
    description: 'Human genes linked to proteins, pathways, drugs, trials, patents, and variant frequencies.',
    fallbackHeaders: ['symbol', 'hgnc_id', 'name', 'chromosome', 'linked_drugs', 'linked_trials'],
    fallbackRows: [
      ['PCSK9', 'HGNC:20001', 'proprotein convertase subtilisin/kexin type 9', '1p32.3', '8', '142'],
      ['LDLR', 'HGNC:6547', 'low density lipoprotein receptor', '19p13.2', '5', '96'],
    ],
  },
  {
    id: 'speech-norms',
    name: 'Speech Norms',
    apiPath: '/api/speech-norms/v1',
    libraryHref: '/library/speech-norms',
    defaultQuery: 'MLU',
    placeholder: 'Search pediatric speech or language measure (e.g. MLU, PCC, speaking rate)',
    description: 'Published pediatric speech and language reference means and SDs by age band with source tables.',
    fallbackHeaders: ['measure', 'age_band', 'mean', 'sd', 'unit', 'source_citation'],
    fallbackRows: [
      ['MLU in Morphemes', '4;0 to 4;5', '4.56', '0.72', 'morphemes/utterance', 'Rice et al. (2010) JSLHR Table 2'],
      ['MLU in Morphemes', '5;0 to 5;5', '5.17', '0.81', 'morphemes/utterance', 'Rice et al. (2010) JSLHR Table 2'],
      ['Percentage of Consonants Correct (PCC)', '4;0 to 4;11', '93.4', '4.1', 'percent', 'Shriberg et al. (1997) JSLHR'],
    ],
  },
  {
    id: 'drugs',
    name: 'Drugs & Targets',
    apiPath: '/api/drugs/v1',
    libraryHref: '/library/drugs',
    defaultQuery: 'semaglutide',
    placeholder: 'Search drug name, target symbol, or mechanism (e.g. semaglutide, GLP1R)',
    description: 'Approved and investigational therapeutics, molecular targets, indications, and trial counts.',
    fallbackHeaders: ['drug_name', 'primary_target', 'max_phase', 'indications_count', 'trials_count'],
    fallbackRows: [
      ['Semaglutide', 'GLP1R', 'Approved', '14', '268'],
      ['Tirzepatide', 'GIPR / GLP1R', 'Approved', '11', '154'],
    ],
  },
  {
    id: 'diseases',
    name: 'Diseases',
    apiPath: '/api/diseases/v1',
    libraryHref: '/library/diseases',
    defaultQuery: 'retinitis pigmentosa',
    placeholder: 'Search disease or phenotype (e.g. retinitis pigmentosa, heart failure)',
    description: 'Structured disease records mapped to active trials, studied therapeutics, and associated genes.',
    fallbackHeaders: ['disease_id', 'name', 'studied_drugs', 'active_trials', 'associated_genes'],
    fallbackRows: [
      ['MONDO:0019200', 'Retinitis pigmentosa', '19', '84', '92'],
      ['MONDO:0005148', 'Type 2 diabetes mellitus', '148', '1420', '215'],
    ],
  },
  {
    id: 'variant-actionability',
    name: 'Variant Actionability',
    apiPath: '/api/variant-actionability/v1',
    libraryHref: '/library/variant-actionability',
    defaultQuery: 'BRAF V600E',
    placeholder: 'Search gene or variant (e.g. BRAF V600E, EGFR L858R, CYP2C19)',
    description: 'CIViC evidence items and FDA Pharmacogenomic Biomarker drug-labeling statements.',
    fallbackHeaders: ['gene', 'variant', 'disease', 'therapy', 'evidence_level', 'source'],
    fallbackRows: [
      ['BRAF', 'V600E', 'Melanoma', 'Dabrafenib + Trametinib', 'Level A (FDA Approved)', 'CIViC / FDA Label'],
      ['CYP2C19', '*2/*2 Poor Metabolizer', 'Acute Coronary Syndrome', 'Clopidogrel', 'Boxed Warning', 'FDA Table'],
    ],
  },
  {
    id: 'population-frequency',
    name: 'Population Frequency (gnomAD)',
    apiPath: '/api/population-frequency/v1',
    libraryHref: '/library/population-frequency',
    defaultQuery: 'PCSK9',
    placeholder: 'Search gene symbol or variant ID (e.g. PCSK9, rs11591147)',
    description: 'gnomAD v4.1.1 human exome allele counts, allele numbers, and population frequencies.',
    fallbackHeaders: ['variant_id', 'gene', 'consequence', 'af_global', 'ac_global', 'an_global'],
    fallbackRows: [
      ['1-55039974-G-T', 'PCSK9', 'p.Arg46Leu (missense)', '0.0158', '23104', '1461520'],
      ['1-55043912-C-A', 'PCSK9', 'p.Tyr142Ter (stop_gained)', '0.00041', '598', '1458900'],
    ],
  },
  {
    id: 'papers',
    name: 'Papers (PubMed)',
    apiPath: '/api/papers/v1',
    libraryHref: '/library/papers',
    defaultQuery: 'spontaneous alternation',
    placeholder: 'Search PubMed title, PMID, DOI, or topic',
    description: 'PubMed papers with authors, NIH grants, linked trials, errata/retractions, and citing works.',
    fallbackHeaders: ['pmid', 'year', 'title', 'journal', 'citation_count'],
    fallbackRows: [
      ['36108412', '2022', 'Spontaneous alternation and working memory in 5xFAD mice', 'Behav Brain Res', '38'],
      ['37683921', '2023', 'Standardized arena contrast and rodent spatial memory tracking', 'J Neurosci Methods', '24'],
    ],
  },
  {
    id: 'companies',
    name: 'Companies',
    apiPath: '/api/companies/v1',
    libraryHref: '/library/companies',
    defaultQuery: 'Regeneron',
    placeholder: 'Search sponsor company or drug candidate',
    description: 'Industry sponsors, trial portfolios, lead phases, and co-developed therapeutics.',
    fallbackHeaders: ['company', 'total_trials', 'phase_3_trials', 'studied_drugs'],
    fallbackRows: [
      ['Regeneron Pharmaceuticals', '412', '118', '54'],
    ],
  },
  {
    id: 'journal-index',
    name: 'Journal Index',
    apiPath: '/api/journal-index/v1',
    libraryHref: '/library/journal-index',
    defaultQuery: 'ophthalmology',
    placeholder: 'Search NLM journal title or ISSN',
    description: '36,649+ NLM-indexed journals with annual PubMed volume, retractions, and errata counts.',
    fallbackHeaders: ['title', 'issn', 'nlm_id', 'indexed_papers', 'errata_count'],
    fallbackRows: [
      ['JAMA Ophthalmology', '2168-6165', '101589539', '6420', '94'],
    ],
  },
];

export function findLibraryApiEndpoint(id: string): LibraryRawApiEndpoint | undefined {
  return LIBRARY_RAW_API_DATABASES.find((db) => db.id === id);
}

export function buildLibraryApiUrl(
  databaseId: string,
  query: string,
  limit = 25,
  origin = ''
): string {
  const endpoint = findLibraryApiEndpoint(databaseId);
  const path = endpoint ? endpoint.apiPath : `/api/${encodeURIComponent(databaseId)}/v1`;
  const sp = new URLSearchParams();
  const cleanQ = query.trim();
  if (cleanQ) sp.set('q', cleanQ);
  sp.set('limit', String(Math.max(1, Math.min(100, limit))));
  const base = origin ? origin.replace(/\/+$/, '') : '';
  return `${base}${path}?${sp.toString()}`;
}

export function buildLibraryCurlCommand(databaseId: string, query: string, limit = 25): string {
  const fullUrl = buildLibraryApiUrl(databaseId, query, limit, 'https://conductscience.org');
  return `curl -sS "${fullUrl}"`;
}

function scalarToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val
      .slice(0, 5)
      .map((item) => {
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          return String(obj.name ?? obj.symbol ?? obj.title ?? obj.id ?? obj.label ?? JSON.stringify(obj));
        }
        return String(item ?? '');
      })
      .filter(Boolean)
      .join('; ');
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    for (const key of ['name', 'label', 'title', 'value', 'id', 'slug']) {
      if (typeof obj[key] === 'string' || typeof obj[key] === 'number') {
        return String(obj[key]);
      }
    }
    return JSON.stringify(val).slice(0, 120);
  }
  return String(val);
}

function extractRecordArray(payload: unknown): { records: Record<string, unknown>[]; total: number } {
  if (!payload) return { records: [], total: 0 };
  if (Array.isArray(payload)) {
    const recs = payload.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
    return { records: recs, total: recs.length };
  }
  if (typeof payload === 'object') {
    const root = payload as Record<string, unknown>;
    const inner =
      root.data && typeof root.data === 'object' && !Array.isArray(root.data)
        ? (root.data as Record<string, unknown>)
        : root;

    if (Array.isArray(root.data)) {
      const recs = root.data.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
      return { records: recs, total: Number(root.total ?? recs.length) || recs.length };
    }

    for (const listKey of ['results', 'rows', 'items', 'records', 'entries', 'trials', 'genes', 'papers', 'norms']) {
      const candidate = inner[listKey];
      if (Array.isArray(candidate)) {
        const recs = candidate.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
        const total = Number(inner.total ?? root.total ?? recs.length) || recs.length;
        return { records: recs, total };
      }
    }
  }
  return { records: [], total: 0 };
}

/**
 * Pure JSON-to-table normalizer for `/api/<database>/v1` responses.
 */
export function normalizeLibraryApiResponseToTable(
  payload: unknown,
  maxColumns = 8
): { headers: string[]; rows: string[][]; total: number } {
  const { records, total } = extractRecordArray(payload);
  if (records.length === 0) {
    return { headers: [], rows: [], total: 0 };
  }

  const keyFrequency = new Map<string, number>();
  for (const rec of records.slice(0, 30)) {
    for (const [key, val] of Object.entries(rec)) {
      if (key.startsWith('_') || val === undefined) continue;
      keyFrequency.set(key, (keyFrequency.get(key) ?? 0) + 1);
    }
  }

  const preferredOrder = [
    'id',
    'accession',
    'nct_id',
    'pmid',
    'symbol',
    'name',
    'title',
    'drug_name',
    'measure',
    'gene',
    'variant',
    'rrid',
    'species',
    'age_band',
    'phase',
    'status',
    'mean',
    'sd',
    'risk_ratio',
    'nnt',
    'year',
    'journal',
  ];

  const headers = [...keyFrequency.keys()]
    .sort((a, b) => {
      const ia = preferredOrder.indexOf(a);
      const ib = preferredOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return (keyFrequency.get(b) ?? 0) - (keyFrequency.get(a) ?? 0);
    })
    .slice(0, maxColumns);

  const rows = records.map((rec) => headers.map((h) => scalarToString(rec[h])));
  return { headers, rows, total };
}

export async function pullLibraryDatabaseTable(
  databaseId: string,
  query: string,
  limit = 25,
  fetcher: typeof fetch = fetch
): Promise<PulledLibraryTable> {
  const endpoint = findLibraryApiEndpoint(databaseId) ?? LIBRARY_RAW_API_DATABASES[0];
  const relativeUrl = buildLibraryApiUrl(endpoint.id, query, limit);
  const fullUrl = buildLibraryApiUrl(endpoint.id, query, limit, 'https://conductscience.org');
  const curlCommand = buildLibraryCurlCommand(endpoint.id, query, limit);
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetcher(relativeUrl, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      const parsed = normalizeLibraryApiResponseToTable(json);
      if (parsed.headers.length > 0 && parsed.rows.length > 0) {
        return {
          databaseId: endpoint.id,
          databaseName: endpoint.name,
          apiUrl: fullUrl,
          curlCommand,
          headers: parsed.headers,
          rows: parsed.rows.slice(0, limit),
          totalMatched: parsed.total,
          sourceMode: 'live-api',
          fetchedAt,
        };
      }
    }
  } catch {
    // Fall back to schema-accurate preview rows when local dev lacks the conductgraph-library container.
  }

  const qLower = query.trim().toLowerCase();
  const filteredFallback = qLower
    ? endpoint.fallbackRows.filter((r) => r.some((cell) => cell.toLowerCase().includes(qLower)))
    : endpoint.fallbackRows;
  const rows = filteredFallback.length > 0 ? filteredFallback : endpoint.fallbackRows;

  return {
    databaseId: endpoint.id,
    databaseName: endpoint.name,
    apiUrl: fullUrl,
    curlCommand,
    headers: [...endpoint.fallbackHeaders],
    rows: rows.map((r) => [...r]),
    totalMatched: rows.length,
    sourceMode: 'schema-preview',
    fetchedAt,
  };
}
