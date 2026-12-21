'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FileText,
  GitBranch,
  Globe,
  Lock,
  Maximize2,
  RefreshCw,
  Search,
  Wand2,
  X,
} from 'lucide-react';
import WriterImprintIcon from './WriterImprintIcon';
import PersonalizeBriefPanel from './PersonalizeBriefPanel';
import AuthorVoicePanel from './AuthorVoicePanel';
import ApparatusFactPacketPicker from './ApparatusFactPacketPicker';
import type { SectionKey } from './labNotebookData';
import type { LabEquipmentItem } from './structuredTableEngine';
import type {
  AuthorVoiceProfile,
  EvaluatorCritiqueResult,
  PersonalizedWriterBrief,
  WriterDestinationMode,
} from '@/lib/labNotebook/personalizeAndVoiceEngine';
import {
  CANONICAL_STORE_PIECE_TYPES,
  getWriterPiece,
  getWriterProfile,
  WRITER_ENGINE_OPTIONS,
  WRITER_SPECIALTIES,
  type StyleDnaProfile,
  type WriterEnginePreference,
  type WriterJournalFamilyId,
  type WriterPieceTypeId,
  type WriterStoreJournalEntry,
} from './writerCatalog';

export interface SelectedJournalImprint {
  id: string;
  nlmId: string;
  title: string;
  issn: string | null;
  publisher: string;
  policyId: string | null;
  cslStyleTitle: string | null;
  writerFamily: WriterJournalFamilyId;
  figurePresetId: string;
  paletteKey: string;
  iconMonogram: string;
}

export interface WriterStorePickerProps {
  selectedJournal: SelectedJournalImprint;
  pieceType: WriterPieceTypeId;
  preferredEngine?: WriterEnginePreference;
  styleDna: StyleDnaProfile | null;
  authorExemplars: string;
  isResearcherPlus: boolean;
  aiLoading: boolean;
  activeSectionLabel: string;
  commitCount?: number;
  writerDestination?: WriterDestinationMode;
  personalizedBrief?: PersonalizedWriterBrief | null;
  activeVoiceProfile?: AuthorVoiceProfile | null;
  zeroEgressOnly?: boolean;
  critiqueResult?: EvaluatorCritiqueResult | null;
  critiqueLoading?: boolean;
  conjectureSealedSummary?: string | null;
  lockedEquipment?: LabEquipmentItem[];
  onChangeDestination?: (dest: WriterDestinationMode) => void;
  onApplyPersonalizedBrief?: (brief: PersonalizedWriterBrief) => void;
  onRunRubricCritique?: (brief: PersonalizedWriterBrief) => void;
  onApplyCritiqueLift?: (targetSection: SectionKey, actionPrompt: string, liftTitle: string) => void;
  onLockConjecturePreregistration?: () => void;
  onCompileConjectureOutcome?: () => void;
  onLockAndInsertApparatus?: (item: LabEquipmentItem, verbatimSpecLine: string) => void;
  onSelectVoiceProfile?: (voice: AuthorVoiceProfile | null) => void;
  onToggleZeroEgress?: (enabled: boolean) => void;
  onInsertSpokenDraft?: (cleanedText: string) => void;
  onSelectJournal: (journal: SelectedJournalImprint) => void;
  onSelectPieceType: (piece: WriterPieceTypeId) => void;
  onSelectEngine?: (engine: WriterEnginePreference) => void;
  onChangeAuthorExemplars: (value: string) => void;
  onApplyStyleDnaOrder?: () => void;
  onOpenVersionHistory?: () => void;
  onOpenSurgery?: () => void;
  onRestyleSection: () => void;
  onEqualizeEsl: () => void;
  onJournalPivot: () => void;
  onOpenUpgrade: () => void;
}

export const DEFAULT_SELECTED_IMPRINT: SelectedJournalImprint = {
  id: 'cs-conductscience-journal',
  nlmId: 'cs-0001',
  title: 'ConductScience Journal',
  issn: '3067-9915',
  publisher: 'ConductScience',
  policyId: null,
  cslStyleTitle: 'American Medical Association 11th edition',
  writerFamily: 'csj-reproducible',
  figurePresetId: 'conductscience',
  paletteKey: 'conductscience',
  iconMonogram: 'CSJ',
};

export default function WriterStorePicker({
  selectedJournal,
  pieceType,
  preferredEngine = 'auto',
  styleDna,
  authorExemplars,
  isResearcherPlus,
  aiLoading,
  activeSectionLabel,
  commitCount,
  writerDestination = 'journal',
  personalizedBrief = null,
  activeVoiceProfile = null,
  zeroEgressOnly = false,
  critiqueResult = null,
  critiqueLoading = false,
  conjectureSealedSummary = null,
  lockedEquipment = [],
  onChangeDestination,
  onApplyPersonalizedBrief,
  onRunRubricCritique,
  onApplyCritiqueLift,
  onLockConjecturePreregistration,
  onCompileConjectureOutcome,
  onLockAndInsertApparatus,
  onSelectVoiceProfile,
  onToggleZeroEgress,
  onInsertSpokenDraft,
  onSelectJournal,
  onSelectPieceType,
  onSelectEngine,
  onChangeAuthorExemplars,
  onApplyStyleDnaOrder,
  onOpenVersionHistory,
  onOpenSurgery,
  onRestyleSection,
  onEqualizeEsl,
  onJournalPivot,
  onOpenUpgrade,
}: WriterStorePickerProps) {
  const [inlineOpen, setInlineOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [exemplarOpen, setExemplarOpen] = useState(false);
  const [localDestination, setLocalDestination] = useState<WriterDestinationMode>(writerDestination);

  useEffect(() => {
    setLocalDestination(writerDestination);
  }, [writerDestination]);

  const effectiveDestination: WriterDestinationMode = onChangeDestination ? writerDestination : localDestination;
  const switchDestination = (next: WriterDestinationMode) => {
    setLocalDestination(next);
    onChangeDestination?.(next);
  };
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState<string>('All Specialties');
  const [results, setResults] = useState<WriterStoreJournalEntry[]>([]);
  const [totalCatalog, setTotalCatalog] = useState<number>(36651);
  const [totalMatched, setTotalMatched] = useState<number>(36651);
  const [searching, setSearching] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const modalInputRef = useRef<HTMLInputElement | null>(null);

  const fetchStore = useCallback(async (q: string, spec: string, limitCount: number) => {
    setSearching(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (spec && spec !== 'All Specialties') params.set('specialty', spec);
      params.set('limit', String(limitCount));
      const res = await fetch(`/api/lab-notebook/writers/search?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.journals)) setResults(data.journals);
      if (typeof data.totalCatalogJournals === 'number') setTotalCatalog(data.totalCatalogJournals);
      if (typeof data.totalMatched === 'number') setTotalMatched(data.totalMatched);
    } catch {
      // Ignore transient network errors
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!inlineOpen && !modalOpen) return;
    const limitCount = modalOpen ? 48 : 24;
    const t = setTimeout(() => {
      void fetchStore(query, specialty, limitCount);
    }, 160);
    return () => clearTimeout(t);
  }, [inlineOpen, modalOpen, query, specialty, fetchStore]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (modalOpen) {
      if (typeof dlg.showModal === 'function') {
        if (!dlg.open) {
          try {
            dlg.showModal();
          } catch {
            dlg.setAttribute('open', '');
          }
        }
      } else {
        dlg.setAttribute('open', '');
      }
      setTimeout(() => modalInputRef.current?.focus(), 40);
    } else if (dlg.open) {
      if (typeof dlg.close === 'function') {
        dlg.close();
      } else {
        dlg.removeAttribute('open');
      }
    }
  }, [modalOpen]);

  const handleChooseEntry = (item: WriterStoreJournalEntry) => {
    onSelectJournal({
      id: item.id,
      nlmId: item.nlmId,
      title: item.title,
      issn: item.issn,
      publisher: item.publisher,
      policyId: item.policyId,
      cslStyleTitle: item.cslStyleTitle,
      writerFamily: item.writerFamily,
      figurePresetId: item.figurePresetId,
      paletteKey: item.paletteKey,
      iconMonogram: item.iconMonogram,
    });
    setInlineOpen(false);
    setModalOpen(false);
  };

  const activePiece = getWriterPiece(pieceType);
  const activeProfile = getWriterProfile(selectedJournal.writerFamily);
  const isSevenFamilyTrained =
    selectedJournal.writerFamily !== 'default' && Boolean(selectedJournal.writerFamily);
  const methodsAfterDiscussion =
    styleDna && styleDna.sectionOrder.indexOf('methods') > styleDna.sectionOrder.indexOf('discussion');

  return (
    <div className="space-y-3 pb-2">
      {/* Top Destination Switch: Journals (36,651) vs Personalize */}
      <div
        role="tablist"
        aria-label="Writer target mode"
        className="flex border-b border-slate-200 text-[13px]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveDestination === 'journal'}
          onClick={() => switchDestination('journal')}
          className={`min-h-[38px] flex-1 border-b-2 px-2.5 py-1.5 font-medium transition-colors duration-150 ${
            effectiveDestination === 'journal'
              ? 'border-[#4F46E5] text-slate-900 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Journals ({totalCatalog.toLocaleString()})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveDestination === 'personalized'}
          onClick={() => switchDestination('personalized')}
          className={`min-h-[38px] flex-1 border-b-2 px-2.5 py-1.5 font-medium transition-colors duration-150 ${
            effectiveDestination === 'personalized'
              ? 'border-[#4F46E5] text-slate-900 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Personalize
        </button>
      </div>

      {effectiveDestination === 'personalized' ? (
        <PersonalizeBriefPanel
          activeBrief={personalizedBrief}
          critiqueResult={critiqueResult}
          critiqueLoading={critiqueLoading}
          aiLoading={aiLoading}
          conjectureSealedSummary={conjectureSealedSummary}
          onApplyBrief={(brief) => onApplyPersonalizedBrief?.(brief)}
          onRunRubricCritique={(brief) => onRunRubricCritique?.(brief)}
          onApplyCritiqueLift={(sec, prompt, title) => onApplyCritiqueLift?.(sec, prompt, title)}
          onLockConjecturePreregistration={onLockConjecturePreregistration}
          onCompileConjectureOutcome={onCompileConjectureOutcome}
        />
      ) : (
      <>
      {/* Active Journal Imprint Header */}
      <div className="flex items-center gap-3">
        <WriterImprintIcon
          title={selectedJournal.title}
          paletteKey={selectedJournal.paletteKey}
          monogram={selectedJournal.iconMonogram}
          pieceType={pieceType}
          size={36}
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-snug text-slate-900">
            {selectedJournal.title}
          </h3>
          <p className="mt-0.5 text-[13px] text-slate-600">
            {selectedJournal.publisher}
            {selectedJournal.issn ? ` · ISSN ${selectedJournal.issn}` : ''}
          </p>
        </div>
      </div>

      {/* Full-Width Spacious Journal Search Input (Never Squeezed Side-by-Side) */}
      <div className="space-y-2">
        <label htmlFor="writer-inline-journal-search" className="block text-[13px] font-medium text-slate-800">
          Find target journal writer ({totalCatalog.toLocaleString()} indexed)
        </label>
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
          <input
            id="writer-inline-journal-search"
            type="search"
            value={query}
            onFocus={() => setInlineOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!inlineOpen) setInlineOpen(true);
            }}
            placeholder="Search journal, publisher, or ISSN..."
            aria-label="Search scholarly journals by title, publisher, or ISSN"
            className="min-h-[44px] w-full rounded-md border border-slate-300 bg-white pl-9 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#1E42A8] focus:outline-none"
          />
          {(query || inlineOpen) && (
            <button
              type="button"
              aria-label="Clear or collapse inline search"
              onClick={() => {
                if (query) {
                  setQuery('');
                } else {
                  setInlineOpen(false);
                }
              }}
              className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          aria-label="Browse 36,649 Journal Writers & Rules (Full View)"
          className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-medium text-[#4F46E5] transition-colors duration-150 hover:text-[#4338CA] hover:underline"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Browse all {totalCatalog.toLocaleString()} journals &amp; rules</span>
        </button>
      </div>

      {/* Inline Full-Width Quick Search Dropdown */}
      {inlineOpen && !modalOpen && (
        <div className="space-y-2.5 border-t border-slate-200 pt-2.5">
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            aria-label="Filter journals by specialty"
            className="min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-800 focus:border-[#1E42A8] focus:outline-none"
          >
            {WRITER_SPECIALTIES.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between text-[13px] text-slate-600">
            <span className="tabular-nums">
              {searching ? 'Searching catalog...' : `${totalMatched.toLocaleString()} matching journals`}
            </span>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="font-medium text-[#1E42A8] hover:underline"
            >
              Expand window
            </button>
          </div>

          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {results.map((item) => {
              const isSelected = item.nlmId === selectedJournal.nlmId || item.title === selectedJournal.title;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleChooseEntry(item)}
                  className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors duration-150 ${
                    isSelected
                      ? 'border-[#1E42A8] bg-blue-50/70'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <WriterImprintIcon
                    title={item.title}
                    paletteKey={item.paletteKey}
                    monogram={item.iconMonogram}
                    size={36}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold leading-snug text-slate-900">
                      {item.title}
                    </div>
                    <div className="mt-0.5 truncate text-[13px] text-slate-600">
                      {item.publisher}
                      {item.issn ? ` · ${item.issn}` : ''}
                      {` · ${item.specialty}`}
                    </div>
                  </div>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-[#1E42A8]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 9-Piece-Type Selector */}
      <div>
        <label htmlFor="writer-piece-select" className="block text-[13px] font-medium text-slate-800">
          Submission piece type
        </label>
        <select
          id="writer-piece-select"
          value={pieceType}
          onChange={(e) => onSelectPieceType(e.target.value as WriterPieceTypeId)}
          className="mt-1 min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] font-medium text-slate-900 focus:border-[#4F46E5] focus:outline-none"
        >
          {CANONICAL_STORE_PIECE_TYPES.map((pt) => (
            <option key={pt.id} value={pt.id}>
              {pt.label} ({pt.wordGuide})
            </option>
          ))}
        </select>
      </div>

      {/* Compact 1-Line Style DNA & 7-Family Writer Summary */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[13px] text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
          <BookOpen className="h-3.5 w-3.5 text-[#4F46E5]" />
          <span>{isSevenFamilyTrained ? '7-family style profile' : 'Style DNA'}</span>
        </span>
        <span className="tabular-nums">
          {styleDna
            ? `${styleDna.avgSentenceWords}w avg · ${Math.round(styleDna.activeVoiceRatio * 100)}% active`
            : activeProfile.sentenceTarget}
        </span>
      </div>
      {methodsAfterDiscussion && onApplyStyleDnaOrder && (
        <div>
          <button
            type="button"
            onClick={onApplyStyleDnaOrder}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[13px] font-medium text-[#4F46E5] transition-colors duration-150 hover:bg-indigo-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Order Methods after Discussion ({selectedJournal.title})</span>
          </button>
        </div>
      )}
      </>
      )}

      {/* Compact Single-Row Engine Selector (1-click access to 7-Family Cloud Run L4 GPU LoRA) */}
      {onSelectEngine && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label htmlFor="writer-engine-select" className="shrink-0 text-[13px] font-medium text-slate-700">
            Writer engine
          </label>
          <select
            id="writer-engine-select"
            aria-label="Writer AI engine"
            value={preferredEngine}
            onChange={(e) => {
              const nextEng = e.target.value as WriterEnginePreference;
              onSelectEngine(nextEng);
              if (
                nextEng === 'vllm-lora' &&
                typeof document !== 'undefined' &&
                document.visibilityState === 'visible'
              ) {
                void fetch('/api/lab-notebook/warmup', { method: 'POST', cache: 'no-store' }).catch(
                  () => {}
                );
              }
            }}
            className="min-h-[38px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-900 focus:border-[#4F46E5] focus:outline-none"
          >
            {WRITER_ENGINE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {preferredEngine === 'vllm-lora' && (
        <p className="text-[13px] text-emerald-800">
          7-family GPU LoRA active (numeric lock · warming on Cloud Run L4).
        </p>
      )}

      {/* Primary Reviewable Writer Action */}
      <div className="pt-1">
        <button
          type="button"
          disabled={aiLoading}
          onClick={() => (isResearcherPlus ? onRestyleSection() : onOpenUpgrade())}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md bg-[#4F46E5] px-3.5 py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#4338CA] disabled:opacity-50"
        >
          {!isResearcherPlus && <Lock className="h-4 w-4" />}
          <span>
            {effectiveDestination === 'personalized' && personalizedBrief?.name
              ? `Review Personalized Rewrite for ${activeSectionLabel} (3u)`
              : `Review ${selectedJournal.iconMonogram} Restyle Diff for ${activeSectionLabel} (3u)`}
          </span>
        </button>
      </div>

      {/* Collapsible Advanced Writer, Voice, Apparatus & History Options */}
      <details className="group border-t border-slate-200 pt-2">
        <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:text-slate-900">
          <span>More writer, voice &amp; style options</span>
          <span className="text-slate-700 transition-transform duration-150 group-open:rotate-180" aria-hidden="true">▾</span>
        </summary>
        <div className="mt-2.5 space-y-3">
          {effectiveDestination !== 'personalized' && (
            <div className="space-y-1 rounded-md bg-slate-50 p-2.5 text-[13px] text-slate-600">
              <div>
                <strong className="font-medium text-slate-800">Abstract:</strong>{' '}
                {styleDna
                  ? styleDna.abstractMode === 'none'
                    ? 'No separate abstract for this piece type'
                    : styleDna.abstractMode === 'unstructured'
                      ? `Unstructured (${typeof styleDna.abstractWordLimit === 'number' ? styleDna.abstractWordLimit : 250} words max)`
                      : `${styleDna.abstractHeadings.join(' / ')} (${typeof styleDna.abstractWordLimit === 'number' ? styleDna.abstractWordLimit : 300} words)`
                  : activeProfile.abstractRule}
              </div>
              <div>
                <strong className="font-medium text-slate-800">Statistics &amp; layout:</strong>{' '}
                {styleDna
                  ? `${styleDna.pValueFormat}, ${styleDna.ciFormat} · Order: ${styleDna.sectionOrder.join(' -> ')}`
                  : activeProfile.citationStyle}
              </div>
            </div>
          )}

          {effectiveDestination !== 'personalized' && (
            <div>
              <button
                type="button"
                onClick={() => setExemplarOpen((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:text-slate-900"
              >
                <FileText className="h-4 w-4 text-slate-500" />
                <span>
                  {authorExemplars.trim()
                    ? 'Author voice exemplar active (edit)'
                    : 'Pin published paper excerpt (voice anchor)'}
                </span>
              </button>
              {exemplarOpen && (
                <textarea
                  value={authorExemplars}
                  onChange={(e) => onChangeAuthorExemplars(e.target.value)}
                  rows={3}
                  placeholder="Paste 1 to 2 paragraphs from one of your published papers to anchor sentence cadence..."
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white p-2.5 text-[13px] text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                />
              )}
            </div>
          )}

          {onSelectVoiceProfile && (
            <AuthorVoicePanel
              activeVoice={activeVoiceProfile}
              onSelectVoice={onSelectVoiceProfile}
              onInsertSpokenDraft={onInsertSpokenDraft}
            />
          )}

          {onLockAndInsertApparatus && (
            <ApparatusFactPacketPicker
              lockedEquipment={lockedEquipment}
              highlightForProtocol={
                effectiveDestination === 'personalized' &&
                (personalizedBrief?.presetId === 'iacuc-arrive' ||
                  personalizedBrief?.presetId === 'conjecture-rfp')
              }
              onLockAndInsertApparatus={onLockAndInsertApparatus}
            />
          )}

          {onToggleZeroEgress && (
            <label className="flex min-h-[38px] cursor-pointer items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[13px] text-slate-700">
              <span className="font-medium text-slate-800">
                Private Writer mode (zero third-party egress)
              </span>
              <input
                type="checkbox"
                checked={zeroEgressOnly}
                onChange={(e) => onToggleZeroEgress(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#4F46E5]"
              />
            </label>
          )}

          <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-2.5">
            {onOpenSurgery && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={onOpenSurgery}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-[#4F46E5] bg-white px-3 py-2 text-[13px] font-semibold text-[#4F46E5] transition-colors duration-150 hover:bg-indigo-50 disabled:opacity-50"
              >
                <Wand2 className="h-4 w-4" />
                <span>
                  {effectiveDestination === 'personalized'
                    ? 'Make Submission-Ready (Full Pass)'
                    : `Make ${selectedJournal.iconMonogram}-Ready (Full Pass)`}
                </span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => (isResearcherPlus ? onEqualizeEsl() : onOpenUpgrade())}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
              >
                <Globe className="h-3.5 w-3.5 text-slate-600" />
                <span>ESL Equalize</span>
              </button>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => (isResearcherPlus ? onJournalPivot() : onOpenUpgrade())}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5 text-slate-600" />
                <span>Journal Pivot</span>
              </button>
            </div>
            {onOpenVersionHistory && (
              <button
                type="button"
                onClick={onOpenVersionHistory}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-[13px] font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-100"
              >
                <GitBranch className="h-3.5 w-3.5 text-[#4F46E5]" />
                <span className="tabular-nums">
                  Version History &amp; Diffs{typeof commitCount === 'number' ? ` (${commitCount})` : ''}
                </span>
              </button>
            )}
          </div>
        </div>
      </details>

      {/* Full-Screen Spacious Journal Writer Store Dialog */}
      <dialog
        ref={dialogRef}
        onClose={() => setModalOpen(false)}
        aria-label="ConductScience Journal Writer Store"
        className="m-auto w-[min(94vw,860px)] max-w-4xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45"
      >
        {modalOpen && (
          <div className="flex max-h-[86vh] flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  ConductScience Journal Writer Store
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Search {totalCatalog.toLocaleString()} NLM journals by title, publisher, or ISSN. Selecting a journal syncs Style DNA, citation format, and figure column widths.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close Journal Writer Store"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 sm:grid-cols-[1fr_220px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-500" />
                <input
                  ref={modalInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${totalCatalog.toLocaleString()} journals, publishers, or ISSNs (e.g. npj Digital Medicine, JAMA, 2398-6352)...`}
                  aria-label="Search full journal catalog"
                  className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white pl-11 pr-4 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
                />
              </div>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                aria-label="Filter full catalog by specialty"
                className="min-h-[48px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-[#1E42A8] focus:outline-none"
              >
                {WRITER_SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2 text-[13px] text-slate-600">
              <span className="tabular-nums font-medium text-slate-700">
                {searching ? 'Searching catalog...' : `${totalMatched.toLocaleString()} matching journals`}
              </span>
              <span>Active selection: {selectedJournal.title}</span>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto p-5 sm:grid-cols-2">
              {results.map((item) => {
                const isSelected = item.nlmId === selectedJournal.nlmId || item.title === selectedJournal.title;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleChooseEntry(item)}
                    className={`flex min-h-[72px] items-start gap-3 rounded-lg border p-3 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'border-[#1E42A8] bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <WriterImprintIcon
                      title={item.title}
                      paletteKey={item.paletteKey}
                      monogram={item.iconMonogram}
                      size={48}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold leading-snug text-slate-900">
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[13px] text-slate-600">
                        {item.publisher}
                        {item.issn ? ` · ISSN ${item.issn}` : ''}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {item.specialty}
                        {item.cslStyleTitle ? ` · ${item.cslStyleTitle}` : ''}
                      </div>
                    </div>
                    {isSelected && <Check className="mt-1 h-5 w-5 shrink-0 text-[#1E42A8]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
