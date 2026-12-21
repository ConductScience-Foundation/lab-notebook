'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ClipboardCheck,
  FileCheck2,
  FileUp,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SectionKey } from './labNotebookData';
import {
  loadLocalWriterPresets,
  PERSONALIZE_PRESETS,
  saveLocalWriterPresets,
  type EvaluationRubricCriterion,
  type EvaluatorCritiqueResult,
  type PersonalizePresetId,
  type PersonalizedWriterBrief,
} from '@/lib/labNotebook/personalizeAndVoiceEngine';

export interface PersonalizeBriefPanelProps {
  activeBrief: PersonalizedWriterBrief | null;
  critiqueResult: EvaluatorCritiqueResult | null;
  critiqueLoading: boolean;
  aiLoading: boolean;
  conjectureSealedSummary?: string | null;
  onApplyBrief: (brief: PersonalizedWriterBrief) => void;
  onRunRubricCritique: (brief: PersonalizedWriterBrief) => void;
  onApplyCritiqueLift: (targetSection: SectionKey, actionPrompt: string, liftTitle: string) => void;
  onLockConjecturePreregistration?: () => void;
  onCompileConjectureOutcome?: () => void;
}

const SECTION_KEYS: Array<{ key: SectionKey; fallback: string }> = [
  { key: 'abstract', fallback: 'Section 1' },
  { key: 'introduction', fallback: 'Section 2' },
  { key: 'methods', fallback: 'Section 3' },
  { key: 'results', fallback: 'Section 4' },
  { key: 'discussion', fallback: 'Section 5' },
];

function makeBriefFromPreset(presetId: PersonalizePresetId): PersonalizedWriterBrief {
  const tpl = PERSONALIZE_PRESETS[presetId] || PERSONALIZE_PRESETS.custom;
  return {
    ...tpl.defaultBrief,
    id: `brief-${presetId}-${Date.now()}`,
    requiredSections: { ...tpl.defaultBrief.requiredSections },
    rubricCriteria: tpl.defaultBrief.rubricCriteria.map((c) => ({ ...c, mustInclude: [...c.mustInclude] })),
    limits: { ...tpl.defaultBrief.limits, formattingRules: [...tpl.defaultBrief.limits.formattingRules] },
    priorities: [...tpl.defaultBrief.priorities],
    complianceItems: [...tpl.defaultBrief.complianceItems],
    updatedAt: new Date().toISOString(),
  };
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export default function PersonalizeBriefPanel({
  activeBrief,
  critiqueResult,
  critiqueLoading,
  aiLoading,
  conjectureSealedSummary = null,
  onApplyBrief,
  onRunRubricCritique,
  onApplyCritiqueLift,
  onLockConjecturePreregistration,
  onCompileConjectureOutcome,
}: PersonalizeBriefPanelProps) {
  const [draft, setDraft] = useState<PersonalizedWriterBrief>(() =>
    activeBrief ? activeBrief : makeBriefFromPreset('custom')
  );
  const [rawInput, setRawInput] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');
  const [extractError, setExtractError] = useState('');
  const [savedPresets, setSavedPresets] = useState<PersonalizedWriterBrief[]>([]);
  const [savingPreset, setSavingPreset] = useState(false);
  const [appliedToast, setAppliedToast] = useState('');
  const [showAdvancedSections, setShowAdvancedSections] = useState(false);
  const [oppOpen, setOppOpen] = useState(true);
  const [oppQuery, setOppQuery] = useState('');
  const [oppLoading, setOppLoading] = useState(false);
  const [oppSource, setOppSource] = useState('');
  const [oppResults, setOppResults] = useState<
    Array<{
      opportunityId: string;
      source: 'grants-gov' | 'sam-gov';
      title: string;
      agency: string;
      opportunityNumber: string;
      closeDate: string | null;
      awardCeiling?: number | null;
      descriptionExcerpt: string;
      url: string;
      suggestedPresetId: PersonalizePresetId;
    }>
  >([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSearchLiveOpportunities = async () => {
    const q = oppQuery.trim();
    if (!q) return;
    setOppLoading(true);
    setExtractError('');
    try {
      const res = await fetch(
        `/api/lab-notebook/opportunities/search?q=${encodeURIComponent(q)}&limit=6`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        setOppResults([]);
        setOppSource('');
        return;
      }
      const data = (await res.json()) as {
        items?: typeof oppResults;
        source?: string;
      };
      const todayIso = new Date().toISOString().slice(0, 10);
      const activeItems = (Array.isArray(data.items) ? data.items : []).filter((item) => {
        const rawClose = (item.closeDate || '').trim();
        if (!rawClose) return true;
        if (/^\d{4}-\d{2}-\d{2}/.test(rawClose) && rawClose.slice(0, 10) < todayIso) {
          return false;
        }
        return true;
      });
      setOppResults(activeItems);
      setOppSource(String(data.source || ''));
    } catch {
      setOppResults([]);
    } finally {
      setOppLoading(false);
    }
  };

  const handleLoadOpportunity = (item: (typeof oppResults)[number]) => {
    const base = makeBriefFromPreset(item.suggestedPresetId || 'nih-grant');
    const next: PersonalizedWriterBrief = {
      ...base,
      name: `${item.opportunityNumber}: ${item.title}`.slice(0, 96),
      sponsorOrAudience: item.agency,
      deadline: item.closeDate || undefined,
      rawBriefExcerpt: `${item.title}\nAgency: ${item.agency}\nOpportunity: ${item.opportunityNumber}\nClose Date: ${item.closeDate || 'Check solicitation'}\nURL: ${item.url}\n${item.descriptionExcerpt}`,
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);
    setRawInput(next.rawBriefExcerpt || '');
    setExtractNote(`Loaded live ${item.source === 'sam-gov' ? 'SAM.gov' : 'Grants.gov'} solicitation (${item.opportunityNumber}).`);
    setOppOpen(false);
  };

  useEffect(() => {
    if (activeBrief && activeBrief.id !== draft.id) {
      setDraft(activeBrief);
    }
  }, [activeBrief, draft.id]);

  useEffect(() => {
    const local = loadLocalWriterPresets();
    setSavedPresets(local);
    fetch('/api/lab-notebook/writer-presets', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { presets?: Array<{ brief?: PersonalizedWriterBrief }> } | null) => {
        if (!data || !Array.isArray(data.presets)) return;
        const remote = data.presets
          .map((p) => p.brief)
          .filter((b): b is PersonalizedWriterBrief => Boolean(b && b.name));
        if (remote.length > 0) {
          const mergedMap = new Map<string, PersonalizedWriterBrief>();
          for (const item of [...remote, ...local]) {
            mergedMap.set(item.id, item);
          }
          setSavedPresets([...mergedMap.values()].slice(0, 30));
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectBuiltInPreset = (presetId: PersonalizePresetId) => {
    const next = makeBriefFromPreset(presetId);
    setDraft(next);
    setExtractNote(`Loaded ${PERSONALIZE_PRESETS[presetId].label} preset (0ms, $0).`);
    setExtractError('');
  };

  const handleUploadBriefFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setExtractError('');
    setExtractNote(`Reading ${file.name}...`);
    try {
      const lower = file.name.toLowerCase();
      let extractedText = '';
      if (lower.endsWith('.pdf')) {
        const buf = await file.arrayBuffer();
        const res = await fetch('/api/lab-notebook/import-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, dataBase64: arrayBufferToBase64(buf) }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || `Could not extract text from ${file.name}.`);
        }
        const payload = (await res.json()) as { text?: string };
        extractedText = String(payload.text || '').trim();
      } else if (lower.endsWith('.docx')) {
        const { readZipEntries, extractEntryBytes } = await import('@/lib/labNotebook/parseLabItemZip');
        const entries = readZipEntries(new Uint8Array(await file.arrayBuffer()));
        const wordDoc = entries.get('word/document.xml');
        if (!wordDoc) throw new Error(`Invalid .docx file: ${file.name}`);
        const docXml = new TextDecoder('utf-8').decode(await extractEntryBytes(wordDoc));
        extractedText = docXml
          .replace(/<w:p\b[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      } else {
        extractedText = (await file.text()).trim();
      }
      if (!extractedText) {
        throw new Error(`No selectable text found in ${file.name}.`);
      }
      setRawInput(extractedText);
      await runExtract(extractedText, draft.presetId);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Could not read uploaded file.');
      setExtractNote('');
    }
  };

  const runExtract = async (textToParse: string, presetHint: PersonalizePresetId) => {
    const clean = textToParse.trim();
    if (!clean) {
      setExtractError('Paste a call, FOA, rubric, or short goal first.');
      return;
    }
    setExtracting(true);
    setExtractError('');
    try {
      const res = await fetch('/api/lab-notebook/personalize/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: clean, presetHint }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not extract brief.');
      }
      const data = (await res.json()) as {
        brief?: PersonalizedWriterBrief;
        stats?: {
          originalChars: number;
          slicedChars: number;
          reductionPct: number;
          cached: boolean;
          verifiedQuotesCount: number;
        };
      };
      if (data.brief) {
        setDraft(data.brief);
        const s = data.stats;
        const parts = [
          s?.cached ? 'Cached hit (20ms, $0)' : data.brief.extractionMode === 'deterministic' ? 'Instant parse ($0)' : 'Extracted',
          s && s.reductionPct > 0 ? `sliced ${s.reductionPct}% boilerplate` : '',
          s && s.verifiedQuotesCount > 0 ? `${s.verifiedQuotesCount} verbatim quote(s) verified` : '',
        ].filter(Boolean);
        setExtractNote(parts.join(' · '));
      }
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Brief extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSavePreset = async () => {
    setSavingPreset(true);
    const toSave: PersonalizedWriterBrief = {
      ...draft,
      id: draft.id || `preset-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    const nextLocal = [toSave, ...savedPresets.filter((p) => p.id !== toSave.id)].slice(0, 30);
    setSavedPresets(nextLocal);
    saveLocalWriterPresets(nextLocal);
    try {
      await fetch('/api/lab-notebook/writer-presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: toSave.id,
          name: toSave.name,
          sponsor: toSave.sponsorOrAudience,
          brief: toSave,
        }),
      });
    } catch {
      // Local fallback already saved
    } finally {
      setSavingPreset(false);
      setAppliedToast('Saved reusable preset');
      setTimeout(() => setAppliedToast(''), 2400);
    }
  };

  const handleApply = () => {
    const cleanBrief: PersonalizedWriterBrief = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    onApplyBrief(cleanBrief);
    setAppliedToast('Applied to notebook & checklist');
    setTimeout(() => setAppliedToast(''), 2600);
  };

  const updateCriterion = (idx: number, patch: Partial<EvaluationRubricCriterion>) => {
    setDraft((prev) => ({
      ...prev,
      rubricCriteria: prev.rubricCriteria.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  };

  const addCriterion = () => {
    setDraft((prev) => ({
      ...prev,
      rubricCriteria: [
        ...prev.rubricCriteria,
        {
          id: `cr-${Date.now()}`,
          name: 'New Criterion',
          weightPct: null,
          maxPoints: 10,
          description: '',
          mustInclude: [],
        },
      ],
    }));
  };

  const removeCriterion = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      rubricCriteria: prev.rubricCriteria.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-3">
      {/* Starting Template & Saved Presets */}
      <div className="space-y-2">
        <label htmlFor="personalize-preset-select" className="block text-[13px] font-medium text-slate-800">
          Starting template
        </label>
        <select
          id="personalize-preset-select"
          value={draft.presetId}
          onChange={(e) => handleSelectBuiltInPreset(e.target.value as PersonalizePresetId)}
          className="min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] font-medium text-slate-900 focus:border-[#1E42A8] focus:outline-none"
        >
          {Object.values(PERSONALIZE_PRESETS).map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>

        {savedPresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500">Saved:</span>
            {savedPresets.slice(0, 5).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDraft(preset);
                  setExtractNote(`Loaded saved preset "${preset.name}".`);
                }}
                className="min-h-[32px] rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100"
              >
                {preset.name}
              </button>
            ))}
          </div>
        )}

        {/* Live Federal RFA / Grants.gov & SAM.gov Search (ConductGraph Thin Reader) */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setOppOpen((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-medium text-[#4F46E5] hover:underline"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{oppOpen ? 'Hide live Grants.gov / SAM.gov search' : 'Search live Grants.gov / SAM.gov RFAs'}</span>
          </button>
          {oppOpen && (
            <div className="mt-1.5 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex gap-1.5">
                <input
                  type="search"
                  value={oppQuery}
                  onChange={(e) => setOppQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchLiveOpportunities();
                    }
                  }}
                  placeholder="Search NIH SBIR, clinical decision, DARPA..."
                  aria-label="Search live federal opportunities"
                  className="min-h-[40px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-[#4F46E5] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={oppLoading || !oppQuery.trim()}
                  onClick={() => void handleSearchLiveOpportunities()}
                  className="min-h-[40px] rounded bg-[#4F46E5] px-3 py-1.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#4338CA] disabled:opacity-50"
                >
                  {oppLoading ? 'Searching...' : 'Search'}
                </button>
              </div>
              {oppResults.length > 0 && (
                <div className="divide-y divide-slate-200 border-t border-slate-200">
                  {oppResults.map((item) => {
                    const sourceLabel = item.source === 'sam-gov' ? 'SAM.gov' : 'Grants.gov';
                    const ceilingLabel =
                      typeof item.awardCeiling === 'number' && item.awardCeiling > 0
                        ? `Up to $${item.awardCeiling.toLocaleString()}`
                        : null;
                    return (
                      <button
                        key={`${item.source}-${item.opportunityId}`}
                        type="button"
                        onClick={() => handleLoadOpportunity(item)}
                        className="group flex w-full flex-col items-start gap-1 py-2.5 px-1.5 text-left transition-colors duration-150 hover:bg-white"
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <span className="text-[13px] font-semibold leading-snug text-slate-900 group-hover:text-[#4F46E5]">
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[13px] font-medium text-[#4F46E5]">
                            Use brief
                          </span>
                        </div>
                        <span className="text-[13px] tabular-nums text-slate-600">
                          {[
                            sourceLabel,
                            item.agency,
                            item.opportunityNumber,
                            ceilingLabel,
                            item.closeDate ? `Closes ${item.closeDate}` : 'Open',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </button>
                    );
                  })}
                  {oppSource && (
                    <p className="pt-1.5 text-[13px] text-slate-500">
                      Source: {oppSource === 'conductgraph' ? 'ConductGraph daily Grants.gov & SAM.gov index' : 'Grants.gov Live API'}
                    </p>
                  )}
                </div>
              )}
              {!oppLoading && oppQuery.trim() && oppResults.length === 0 && oppSource && (
                <p className="text-[13px] text-slate-500">No open opportunities matched that query.</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Paste or Upload Call / Rubric / FOA (Lean Slicer + SourceQuote Verification) */}
      <div className="space-y-2 border-t border-slate-200 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="personalize-raw-rubric" className="text-[13px] font-medium text-slate-800">
            Paste or upload brief / rubric
          </label>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={extracting}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>Upload .pdf / .docx</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.md,.txt,application/pdf,text/plain,text/markdown"
            onChange={handleUploadBriefFile}
            className="hidden"
          />
        </div>
        <textarea
          id="personalize-raw-rubric"
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          rows={3}
          placeholder="Paste a call for papers, NIH FOA, competition judging rubric, IACUC instructions, or 2 sentences describing your audience and limits..."
          className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
        />
        <button
          type="button"
          disabled={extracting || !rawInput.trim()}
          onClick={() => void runExtract(rawInput, draft.presetId)}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-[13px] font-medium text-slate-900 transition-colors duration-150 hover:bg-slate-100 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-[#1E42A8]" />
          <span>{extracting ? 'Slicing & extracting rules...' : 'Extract Criteria, Limits & Sections'}</span>
        </button>
        {extractNote && <p className="text-xs text-emerald-700">{extractNote}</p>}
        {extractError && <p className="text-xs text-red-700">{extractError}</p>}
      </div>

      {/* Block 1: Target & Audience */}
      <div className="space-y-2 border-t border-slate-200 pt-2.5">
        <div className="grid grid-cols-1 gap-2">
          <div>
            <label htmlFor="personalize-target-name" className="block text-xs font-medium text-slate-700">
              Target name
            </label>
            <input
              id="personalize-target-name"
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., NIH NOURISH Challenge, FHWA EAR 2027"
              className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-900 focus:border-[#1E42A8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="personalize-sponsor" className="block text-xs font-medium text-slate-700">
              Sponsor / evaluator audience
            </label>
            <input
              id="personalize-sponsor"
              type="text"
              value={draft.sponsorOrAudience}
              onChange={(e) => setDraft((p) => ({ ...p, sponsorOrAudience: e.target.value }))}
              placeholder="e.g., NIH Judging Panel, Program Officer, IACUC"
              className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-900 focus:border-[#1E42A8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="personalize-persona" className="block text-xs font-medium text-slate-700">
              Evaluator priorities (who scores this &amp; what wins)
            </label>
            <textarea
              id="personalize-persona"
              rows={2}
              value={draft.evaluatorPersona}
              onChange={(e) => setDraft((p) => ({ ...p, evaluatorPersona: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2 text-[13px] text-slate-800 focus:border-[#1E42A8] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Block 2: Hard Limits */}
      <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2.5">
        <div>
          <label htmlFor="personalize-max-words" className="block text-xs font-medium text-slate-700">
            Max words
          </label>
          <input
            id="personalize-max-words"
            type="number"
            min={100}
            max={25000}
            value={draft.limits.maxWords ?? ''}
            title={draft.limits.wordLimitQuote || 'Target narrative word ceiling'}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                limits: { ...p.limits, maxWords: e.target.value ? Number(e.target.value) : null },
              }))
            }
            placeholder="e.g. 2500"
            className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-[13px] tabular-nums text-slate-900 focus:border-[#1E42A8] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="personalize-max-pages" className="block text-xs font-medium text-slate-700">
            Max pages
          </label>
          <input
            id="personalize-max-pages"
            type="number"
            min={1}
            max={60}
            value={draft.limits.maxPages ?? ''}
            title={draft.limits.pageLimitQuote || 'Target page cap'}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                limits: { ...p.limits, maxPages: e.target.value ? Number(e.target.value) : null },
              }))
            }
            placeholder="e.g. 6"
            className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-[13px] tabular-nums text-slate-900 focus:border-[#1E42A8] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="personalize-max-figs" className="block text-xs font-medium text-slate-700">
            Max figures
          </label>
          <input
            id="personalize-max-figs"
            type="number"
            min={0}
            max={20}
            value={draft.limits.maxFigures ?? ''}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                limits: { ...p.limits, maxFigures: e.target.value ? Number(e.target.value) : null },
              }))
            }
            placeholder="e.g. 3"
            className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-[13px] tabular-nums text-slate-900 focus:border-[#1E42A8] focus:outline-none"
          />
        </div>
      </div>

      {/* Block 3: Required Sections (Collapsible to Keep Panel Compact) */}
      <div className="border-t border-slate-200 pt-2">
        <button
          type="button"
          onClick={() => setShowAdvancedSections((v) => !v)}
          className="inline-flex min-h-[36px] items-center text-xs font-medium text-slate-700 hover:text-slate-900"
        >
          {showAdvancedSections ? 'Hide required section names' : 'Edit required section names (5 tabs)'}
        </button>
        {showAdvancedSections && (
          <div className="mt-2 space-y-1.5">
            {SECTION_KEYS.map(({ key, fallback }) => (
              <input
                key={key}
                type="text"
                aria-label={`${fallback} title`}
                value={draft.requiredSections[key] || ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    requiredSections: { ...p.requiredSections, [key]: e.target.value },
                  }))
                }
                placeholder={fallback}
                className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-800 focus:border-[#1E42A8] focus:outline-none"
              />
            ))}
          </div>
        )}
      </div>

      {/* Block 4: Scoring Criteria (Compact Editable List) */}
      <div className="space-y-2 border-t border-slate-200 pt-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-700">
            Scoring criteria ({draft.rubricCriteria.length})
          </span>
          <button
            type="button"
            onClick={addCriterion}
            className="inline-flex min-h-[32px] items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
        <div className="space-y-1.5">
          {draft.rubricCriteria.map((c, idx) => (
            <div key={c.id} className="rounded-md border border-slate-200 bg-slate-50/60 p-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label={`Criterion ${idx + 1} name`}
                  value={c.name}
                  onChange={(e) => updateCriterion(idx, { name: e.target.value })}
                  className="min-h-[36px] min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-[#1E42A8] focus:outline-none"
                />
                <input
                  type="number"
                  aria-label={`Criterion ${idx + 1} weight percent`}
                  value={c.weightPct ?? ''}
                  onChange={(e) =>
                    updateCriterion(idx, { weightPct: e.target.value ? Number(e.target.value) : null })
                  }
                  placeholder="%"
                  className="min-h-[36px] w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs tabular-nums text-slate-900 focus:border-[#1E42A8] focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={`Remove criterion ${c.name}`}
                  onClick={() => removeCriterion(idx)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {c.sourceQuote && (
                <p
                  className={`mt-1 text-[11px] ${
                    c.verifiedQuote ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {c.verifiedQuote ? 'Verified quote: ' : 'Unverified (confirm): '}
                  &ldquo;{c.sourceQuote.slice(0, 95)}&rdquo;
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Conjecture-to-Evidence Loop Controls (CryptoSeal Preregistration + Null-Safe Outcome Compiler) */}
      {draft.presetId === 'conjecture-rfp' && (
        <div className="space-y-2 border-t border-slate-200 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              Conjecture-to-Evidence Loop
            </span>
            {conjectureSealedSummary && (
              <span className="text-[11px] font-medium text-emerald-700">
                {conjectureSealedSummary}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            Cryptographically timestamp your conjecture, sub-questions, and controls before running experiments, then compile a null-safe Registered Outcome Report once lab data arrives.
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            {onLockConjecturePreregistration && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={onLockConjecturePreregistration}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span>Lock Preregistration (CryptoSeal)</span>
              </button>
            )}
            {onCompileConjectureOutcome && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={onCompileConjectureOutcome}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-[#1E42A8] bg-white px-3 py-2 text-xs font-semibold text-[#1E42A8] transition-colors duration-150 hover:bg-blue-50 disabled:opacity-50"
              >
                <FileCheck2 className="h-4 w-4" />
                <span>Compile Null-Safe Outcome Report</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Apply, Save Preset, and Run Rubric Critique Buttons */}
      <div className="space-y-2 border-t border-slate-200 pt-2.5">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#1E42A8] px-3 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#17358A]"
          >
            <Check className="h-4 w-4" />
            <span>Apply to Notebook</span>
          </button>
          <button
            type="button"
            disabled={savingPreset}
            onClick={() => void handleSavePreset()}
            title="Save as reusable preset across notebooks"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
          >
            <BookmarkPlus className="h-4 w-4" />
            <span>Save</span>
          </button>
        </div>

        <button
          type="button"
          disabled={critiqueLoading || aiLoading}
          onClick={() => onRunRubricCritique(draft)}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-[13px] font-medium text-slate-900 transition-colors duration-150 hover:bg-slate-100 disabled:opacity-50"
        >
          <ClipboardCheck className="h-4 w-4 text-[#1E42A8]" />
          <span>{critiqueLoading ? 'Scoring draft against rubric...' : 'Run Rubric Critique'}</span>
        </button>

        {appliedToast && <p className="text-xs font-medium text-emerald-700">{appliedToast}</p>}
      </div>

      {/* Inline Rubric Critique Scorecard + One-Click Apply Lift */}
      {critiqueResult && (
        <div className="space-y-2.5 border-t border-slate-200 pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-[13px] font-semibold text-slate-900">
                Rubric Critique ({critiqueResult.evaluatorLabel})
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{critiqueResult.executiveSummary}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <div className="text-base font-bold text-slate-900">{critiqueResult.weightedPercent}%</div>
              <div className="text-[11px] uppercase tracking-wide text-slate-600">
                {critiqueResult.readinessLevel}
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {critiqueResult.criteriaScores.map((cs) => (
              <div key={cs.criterionId} className="py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{cs.criterionName}</span>
                  <span className="shrink-0 font-medium tabular-nums text-slate-700">
                    {cs.score}/{cs.maxScore}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-600">{cs.gapSummary}</p>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() =>
                    onApplyCritiqueLift(
                      cs.targetSection,
                      `Revise this section to strengthen "${cs.criterionName}": ${cs.concreteLift}`,
                      `Lift ${cs.criterionName}`
                    )
                  }
                  className="mt-1.5 inline-flex min-h-[34px] items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#1E42A8] transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
                >
                  Apply Lift to {cs.targetSection}
                </button>
              </div>
            ))}
          </div>

          {critiqueResult.complianceGaps.length > 0 && (
            <div className="text-xs text-amber-800">
              <strong className="font-semibold">Compliance gaps:</strong>{' '}
              {critiqueResult.complianceGaps.join(' · ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
