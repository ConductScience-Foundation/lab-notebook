'use client';

import { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  Compass,
  Database,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  History,
  Link2,
  List,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Minimize2,
  PenLine,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Store,
  Table2,
  Users,
} from 'lucide-react';
import styles from './labNotebook.module.css';
import { FigureStudio } from './FigureStudio';
import { TableStudio } from './TableStudio';
import { SubmissionNavigator } from './SubmissionNavigator';
import { SmartCitationPanel } from './SmartCitationPanel';
import { DataLibraryPanel } from './DataLibraryPanel';
import { NotebookStorePanel } from './NotebookStorePanel';
import { InlineStructuredTableBlock } from './InlineStructuredTableBlock';
import { LinkedItemsStrip, MentionLinkModal } from './MentionLinkPopover';
import {
  createStructuredTable,
  structuredTableToDataLibraryItem,
  structuredTableToNotebookTable,
  type DataLibraryItem,
  type LabEquipmentItem,
  type LinkedMentionItem,
  type StructuredTableBlock,
  type StructuredTableKind,
} from './structuredTableEngine';
import {
  CANONICAL_STORE_PIECE_TYPES,
  WRITER_JOURNAL_PROFILES,
  WRITER_PIECE_TYPES,
  WRITER_PIECE_WORD_TARGETS,
  getWriterProfile,
  type StyleDnaProfile,
  type WriterEnginePreference,
  type WriterJournalFamilyId,
  type WriterPieceTypeId,
} from './writerCatalog';
import WriterStorePicker, {
  DEFAULT_SELECTED_IMPRINT,
  type SelectedJournalImprint,
} from './WriterStorePicker';
import type {
  AuthorVoiceProfile,
  EvaluatorCritiqueResult,
  PersonalizedWriterBrief,
  WriterDestinationMode,
} from '@/lib/labNotebook/personalizeAndVoiceEngine';
import StatisticianWorkbench from './StatisticianWorkbench';
import ReviewableDiffCard, {
  verifyClientDiffFallback,
  type DiffVerificationBadgeState,
  type PendingSectionDiffState,
} from './ReviewableDiffCard';
import VersionHistoryModal, {
  buildAutomatedDiffNotes,
  countSectionsWords,
  makeShortCommitSha,
} from './VersionHistoryModal';
import StoryAnglesModal, {
  type StoryAngleOption,
  type StoryRewriteProgress,
} from './StoryAnglesModal';
import SubmissionSurgeryModal, {
  type SurgeryApiResponse,
  type SurgeryHunk,
} from './SubmissionSurgeryModal';
import CiteGraphBadgeStrip, { type CiteGraphPacket } from './CiteGraphBadgeStrip';
import {
  InlineCommentComposer,
  InlineCommentThreadList,
  type ActiveCommentDraft,
  type InlineCommentMode,
} from './InlineCommentPanel';
import {
  InlineFigureComposer,
  type InlineFigureComposerSeed,
} from './InlineFigureComposer';
import { VisualRecommendationRibbon } from './VisualRecommendationRibbon';
import {
  VISUAL_CATALOG,
  rankVisualizationsForData,
} from '@/lib/labNotebook/visualRecommendationEngine';
import { projectRowsAcrossChartKind } from '@/lib/labNotebook/figureDataCompiler';
import CommandPaletteModal from './CommandPaletteModal';
import {
  buildCloudSyncSignature,
  extractEquationsFromText,
  extractSectionCitationNumbers,
  findCitationOccurrence,
  findCitationsAtCursor,
  formatAuthorsSummary,
  getAffiliationIndexMap,
  hasRichMarkdownSyntax,
  parseAuthorEntries,
  parseManuscriptBlocks,
  parseReferenceLines,
  prettifyMathExpression,
  shortCitationLabel,
  stripClientSessionFields,
  tokenizeInlineCitations,
  tokenizeMathExpression,
  tokenizeRichScientificText,
  type AuthorEntry,
  type RichInlineToken,
} from './editorHelpers';
import type { JournalStoreItem } from './submissionNavigatorEngine';
import { UpgradeProModal, type BillingEntitlementsState } from './UpgradeProModal';
import {
  deriveSearchKeywordsFromManuscript,
  importUniversalManuscriptFile,
} from '@/lib/labNotebook/importManuscriptFile';
import { consumePendingNotebookHandoff } from '@/lib/labNotebook/addProtocol';
import { notStoredReason, storeNotebookFile } from '@/lib/labNotebook/blobStore';
import EntryFiles from './EntryFiles';
import {
  createChainedSeal,
  shortFingerprint,
  type CryptoSealEnvelope,
} from '@/lib/labNotebook/cryptoSeal';
import { CollaborateModal, type CollaboratorRole } from './CollaborateModal';
import elnStyles from './elnWorkspace.module.css';
import ElnEntriesWorkspace from './ElnEntriesWorkspace';
import ElnProtocolsWorkspace from './ElnProtocolsWorkspace';
import ElnInventoryWorkspace from './ElnInventoryWorkspace';
import {
  ENTRY_FORMAT,
  STARTER_PROTOCOL_TEMPLATES,
  amendBenchEntry,
  applySignedEntryStockDeductions,
  buildDefaultRegistryEntities,
  buildDefaultStorageBoxes,
  generateUlid,
  instantiateProtocolToEntry,
  promoteEntriesToManuscript,
  signBenchEntry,
  slugifyEntryTitle,
  witnessBenchEntry,
  type BenchEntry,
  type ProtocolTemplate,
  type RegistryEntity,
  type StorageBox,
} from '@/lib/labNotebook/elnDomain';
import {
  exportProjectToElnZip,
  importElnOrCompetitorZip,
} from '@/lib/labNotebook/elnArchiveBridge';
import type { TimestampContractRecord } from '@/lib/labNotebook/rfc3161';
import { RichSectionEditor } from './RichSectionEditor';
import { labNotebookAppUrl } from '@/lib/platform/labNotebookUrl';
import {
  downloadBlindedDocx,
  downloadJournalSubmissionBundleZip,
  downloadRealDocx,
} from './exportEngine';
import {
  DEFAULT_PRISMA_DATA,
  PRO_FIGURE_KINDS,
  downloadCompositeFigurePng,
  downloadCompositeFigureSvg,
  downloadFigurePng,
  downloadFigureSvg,
  extractFigureFromText,
  groupNotebookFigures,
  renderCompositeFigureSvg,
  renderFigureSvg,
  type FigureDataRow,
  type FigureDisplayCluster,
  type FigureKind,
  type JournalPresetId,
  type NotebookFigure,
} from './figureEngine';
import {
  consumeQueuedConductVizBundleForLabNotebook,
  consumeQueuedSchematicForLabNotebook,
} from '@/lib/labNotebook/schematicEngine';
import {
  FREE_PDF_SOURCE_LIMIT,
  extractTextFromUploadedSource,
  type NotebookPdfSource,
} from './pdfExtract';
import { downloadTableCsv, type NotebookTable } from './tableEngine';
import {
  FORMAT_WORD_TARGETS,
  PROPOSAL_PRESETS,
  SECTION_LABELS,
  SECTION_ORDER,
  buildDocumentFromSeed,
  buildMainSiteSubmissionHref,
  buildManuscriptMarkdown,
  buildPreprintSubmissionHref,
  countDocumentWords,
  countReadySections,
  formatAmaCitation,
  getSectionLabel,
  insertAtCursor,
  loadStoredDocuments,
  lookupMainSiteDoi,
  reformatCitationsByStyle,
  renumberInlineCitations,
  runPreSubmissionStructuralChecks,
  saveStoredDocuments,
  saveSubmissionHandoffDraft,
  searchMainSiteLibrary,
  triggerDownload,
  type CitationStyle,
  type DocumentMetaHeader,
  type DocumentMode,
  type InitialNotebookSeed,
  type InlineWriterComment,
  type LibraryPaperResult,
  type ManuscriptCommit,
  type ManuscriptFormat,
  type NotebookChatMessage,
  type NotebookCitation,
  type NotebookDocument,
  type NotebookView,
  type ProposalPresetId,
  type RightPanelTab,
  type SectionKey,
  type StatisticalFactLedgerState,
  type SuggestedEditItem,
} from './labNotebookData';

const JAMSA_SELECTED_IMPRINT: SelectedJournalImprint = {
  id: 'cs-jamsa',
  nlmId: 'cs-0002',
  title: 'JAMSA',
  issn: '2998-4110',
  publisher: 'ConductScience / AMSA',
  policyId: null,
  cslStyleTitle: 'American Medical Association 11th edition',
  writerFamily: 'jamsa-brief',
  figurePresetId: 'jamsa',
  paletteKey: 'conductscience',
  iconMonogram: 'JAMSA',
};

function inferImprintForDocument(doc: NotebookDocument): SelectedJournalImprint {
  if (doc.selectedJournalImprint && doc.selectedJournalImprint.title) {
    return {
      ...(doc.selectedJournalImprint as SelectedJournalImprint),
      writerFamily: (doc.selectedJournalImprint.writerFamily || 'default') as WriterJournalFamilyId,
    };
  }
  if (doc.selectedJournalMeta && doc.selectedJournalMeta.title) {
    return {
      ...doc.selectedJournalMeta,
      writerFamily: (doc.selectedJournalMeta.writerFamily || 'default') as WriterJournalFamilyId,
    };
  }
  const fam = (doc.writerJournalFamily || '').toLowerCase();
  const track = (doc.track || '').toLowerCase();
  if (fam === 'npj-digital-medicine' || track.includes('npj digital medicine')) {
    return {
      id: 'nlm-npj-digital-medicine',
      nlmId: '101731738',
      title: 'npj Digital Medicine',
      issn: '2398-6352',
      publisher: 'Nature Portfolio',
      policyId: 'nature-portfolio',
      cslStyleTitle: 'Nature',
      writerFamily: 'npj-digital-medicine',
      figurePresetId: 'nature-npj',
      paletteKey: 'nature',
      iconMonogram: 'NPJ',
    };
  }
  if (fam === 'jama-house' || track.includes('jama')) {
    return {
      id: 'nlm-jama-network-open',
      nlmId: '101729235',
      title: 'JAMA Network Open',
      issn: '2574-3805',
      publisher: 'AMA / JAMA Network',
      policyId: 'jama-network',
      cslStyleTitle: 'American Medical Association 11th edition',
      writerFamily: 'jama-house',
      figurePresetId: 'jama',
      paletteKey: 'jama',
      iconMonogram: 'JAMA',
    };
  }
  if (fam === 'bmj-clinical') {
    return {
      id: 'nlm-bmj-open',
      nlmId: '101552874',
      title: 'BMJ Open',
      issn: '2044-6055',
      publisher: 'BMJ Group',
      policyId: 'bmj',
      cslStyleTitle: 'BMJ',
      writerFamily: 'bmj-clinical',
      figurePresetId: 'bmj',
      paletteKey: 'bmj',
      iconMonogram: 'BMJ',
    };
  }
  if (fam === 'plos-open') {
    return {
      id: 'nlm-plos-medicine',
      nlmId: '101231360',
      title: 'PLOS Medicine',
      issn: '1549-1676',
      publisher: 'PLOS',
      policyId: 'plos',
      cslStyleTitle: 'PLOS',
      writerFamily: 'plos-open',
      figurePresetId: 'plos',
      paletteKey: 'plos',
      iconMonogram: 'PLOS',
    };
  }
  if (
    fam === 'jamsa-brief' ||
    doc.source === 'amsa-2026' ||
    doc.journalSlug === 'jamsa' ||
    doc.journalSlug === 'amsa-journal'
  ) {
    return JAMSA_SELECTED_IMPRINT;
  }
  return DEFAULT_SELECTED_IMPRINT;
}

const DEFAULT_BILLING: BillingEntitlementsState = {
  signedIn: false,
  plan: 'free',
  isPro: false,
  isResearcherPlus: false,
  reason: 'free',
  status: 'inactive',
  billingInterval: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  canManageBilling: false,
  stripeConfigured: true,
  aiDailyUsed: 0,
  aiDailyLimit: 10,
  cloudDocCount: 0,
  cloudDocLimit: 2,
  prices: {
    monthly: { amountCents: 1200, label: '$12 / month', perMonthLabel: '$12/mo' },
    annual: { amountCents: 9600, label: '$96 / year ($8/mo, save 33%)', perMonthLabel: '$8/mo' },
    pro: {
      monthly: { amountCents: 1200, label: '$12 / month', perMonthLabel: '$12/mo' },
      annual: { amountCents: 9600, label: '$96 / year ($8/mo, save 33%)', perMonthLabel: '$8/mo' },
    },
    researcher_plus: {
      monthly: { amountCents: 2900, label: '$29 / month', perMonthLabel: '$29/mo' },
      annual: { amountCents: 24000, label: '$240 / year ($20/mo, save 31%)', perMonthLabel: '$20/mo' },
    },
  },
};

interface TextSelectionState {
  section: SectionKey;
  start: number;
  end: number;
  text: string;
}

interface GhostState {
  section: SectionKey;
  text: string;
  variantIndex: number;
  loading: boolean;
}

interface State {
  documents: NotebookDocument[];
  activeDocId: string;
  view: NotebookView;
  editingFigureId: string | null;
  editingTableId: string | null;
  activeSection: SectionKey;
  sidebarCollapsed: boolean;
  rightPanelOpen: boolean;
  rightTab: RightPanelTab;
  showOutline: boolean;
  showSearchModal: boolean;
  showPreviewModal: boolean;
  showReviewModal: boolean;
  reviewText: string;
  reviewLoading: boolean;
  cloudSyncStatus: 'local' | 'syncing' | 'synced';
  slashSection: SectionKey | null;
  ghost: GhostState | null;
  paperQuery: string;
  paperResults: LibraryPaperResult[];
  paperLoading: boolean;
  paperProvider: 'conductscience' | 'crossref' | null;
  paperError: string;
  doiInput: string;
  doiLoading: boolean;
  chatMessages: NotebookChatMessage[];
  chatInput: string;
  chatLoading: boolean;
  statusBanner: string;
  datathonPrompt: string;
  datathonPinned: boolean;
}

type Action =
  | { type: 'hydrateStored'; stored: NotebookDocument[]; preferredDocId?: string }
  | { type: 'setView'; view: NotebookView }
  | { type: 'openFigureStudio'; figureId: string | null }
  | { type: 'saveFigure'; figure: NotebookFigure }
  | { type: 'saveManyFigures'; figures: NotebookFigure[] }
  | { type: 'deleteFigure'; id: string }
  | { type: 'updateFigureCaption'; id: string; caption: string }
  | { type: 'openTableStudio'; tableId: string | null }
  | { type: 'saveTable'; table: NotebookTable }
  | { type: 'deleteTable'; id: string }
  | { type: 'addPdfSource'; source: NotebookPdfSource }
  | { type: 'removePdfSource'; id: string }
  | { type: 'setCitationStyle'; style: CitationStyle }
  | { type: 'setWriterProfile'; family?: string; pieceType?: string }
  | { type: 'applyJournalBranch'; journal: JournalStoreItem; citationStyle: CitationStyle; writerFamilyId: WriterJournalFamilyId }
  | { type: 'importCitations'; citations: NotebookCitation[]; countAdded: number }
  | { type: 'upgradeCitationDoi'; id: string; doi: string; venue?: string }
  | { type: 'applyClaimRewrite'; oldSentence: string; newSentence: string }
  | { type: 'setShareToken'; token: string; versionRev?: number }
  | { type: 'patchDocMeta'; patch: Partial<NotebookDocument> }
  | { type: 'setCloudSyncStatus'; status: 'local' | 'syncing' | 'synced' }
  | { type: 'setReviewModal'; open: boolean }
  | { type: 'setReviewResult'; text: string; loading: boolean }
  | { type: 'deleteAttachedFigure'; id: string }
  | { type: 'updateAttachedFigureCaption'; id: string; caption: string }
  | { type: 'toggleSidebar' }
  | { type: 'toggleOutline' }
  | { type: 'openRight'; tab: RightPanelTab }
  | { type: 'closeRight' }
  | { type: 'setSearchModal'; open: boolean }
  | { type: 'setPreviewModal'; open: boolean }
  | { type: 'setActiveSection'; section: SectionKey }
  | { type: 'setSlashSection'; section: SectionKey | null }
  | { type: 'selectDoc'; id: string }
  | { type: 'deleteDoc'; id: string }
  | { type: 'createDoc'; doc: NotebookDocument }
  | { type: 'updateTitle'; value: string }
  | { type: 'updateAuthors'; value: string }
  | { type: 'updateSchool'; value: string }
  | { type: 'setAuthorEntries'; entries: AuthorEntry[] }
  | { type: 'setFormat'; format: ManuscriptFormat }
  | { type: 'updateSection'; section: SectionKey; value: string }
  | { type: 'replaceSelection'; section: SectionKey; start: number; end: number; text: string }
  | { type: 'appendSection'; section: SectionKey; text: string }
  | { type: 'toggleSectionLock'; section: SectionKey }
  | { type: 'toggleChecklist'; id: string }
  | { type: 'startGhost'; section: SectionKey; variantIndex: number }
  | { type: 'resolveGhost'; section: SectionKey; text: string; variantIndex: number }
  | { type: 'acceptGhost' }
  | { type: 'dismissGhost' }
  | { type: 'setPaperQuery'; value: string }
  | { type: 'startPaperSearch' }
  | { type: 'resolvePaperSearch'; results: LibraryPaperResult[]; provider: 'conductscience' | 'crossref'; error?: string }
  | { type: 'setDoiInput'; value: string }
  | { type: 'setDoiLoading'; loading: boolean }
  | { type: 'insertCitation'; item: LibraryPaperResult; cursorStart?: number; cursorEnd?: number }
  | { type: 'removeCitation'; id: string }
  | { type: 'setChatInput'; value: string }
  | { type: 'pushChat'; message: NotebookChatMessage }
  | { type: 'applySuggestedEdit'; messageId: string; edit: SuggestedEditItem }
  | { type: 'applyAllSuggestedEdits'; messageId: string }
  | { type: 'dismissSuggestedEdit'; messageId: string; editId: string }
  | { type: 'setChatLoading'; loading: boolean }
  | { type: 'setBanner'; text: string }
  | { type: 'setDatathonPrompt'; value: string }
  | { type: 'pinDatathonResult' };

function getActiveDoc(state: State): NotebookDocument {
  return state.documents.find((d) => d.id === state.activeDocId) || state.documents[0];
}

function patchActiveDoc(
  state: State,
  updater: (doc: NotebookDocument) => NotebookDocument
): NotebookDocument[] {
  return state.documents.map((doc) =>
    doc.id === state.activeDocId
      ? { ...updater(doc), updatedAt: new Date().toISOString() }
      : doc
  );
}

function makeInitialState(seed: InitialNotebookSeed): State {
  const rawDoc = buildDocumentFromSeed(seed);
  const deterministicId =
    seed.posterCode || seed.documentId || seed.source === 'datathon'
      ? rawDoc.id
      : 'doc-draft';
  const initialDoc: NotebookDocument = {
    ...rawDoc,
    id: deterministicId,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const isDefaultTitle =
    initialDoc.title.trim().toLowerCase() === 'untitled research manuscript';
  const initialQuery = isDefaultTitle
    ? ''
    : initialDoc.title
        .replace(/[^a-zA-Z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .slice(0, 4)
        .join(' ');

  return {
    documents: [initialDoc],
    activeDocId: initialDoc.id,
    view: 'editor',
    editingFigureId: null,
    editingTableId: null,
    activeSection:
      initialDoc.source === 'conductvision'
        ? 'results'
        : initialDoc.sections.introduction
          ? 'methods'
          : initialDoc.sections.abstract
            ? 'introduction'
            : 'abstract',
    sidebarCollapsed: false,
    rightPanelOpen: true,
    rightTab: 'ai',
    showOutline: true,
    showSearchModal: false,
    showPreviewModal: false,
    showReviewModal: false,
    reviewText: '',
    reviewLoading: false,
    cloudSyncStatus: seed.isSignedIn ? 'syncing' : 'local',
    slashSection: null,
    ghost: null,
    paperQuery: initialQuery,
    paperResults: [],
    paperLoading: false,
    paperProvider: null,
    paperError: '',
    doiInput: '',
    doiLoading: false,
    chatMessages: [
      {
        id: 'welcome-1',
        role: 'assistant',
        content:
          initialDoc.source === 'conductvision'
            ? `Loaded your ConductVision analysis (${initialDoc.title}) with Abstract, Methods, Results, ${initialDoc.attachedFigures?.length ?? 0} publication figure(s), and the ${initialDoc.checklistName} checklist. Ask me to refine your Results narrative, expand Discussion, or search ConductScience Library for citations.`
            : initialDoc.source === 'amsa-2026'
              ? `Loaded your full AMSA 2026 poster (${initialDoc.posterCode || initialDoc.title}) with the ${initialDoc.checklistName} checklist. Ask me to expand any section, tighten word count for a JAMSA Brief Report, or find live citations in ConductScience Library.`
              : `ConductScience Lab Notebook is ready. Ask me to draft a section, check your ${initialDoc.checklistName} reporting items, or search ConductScience Library for verified references.`,
      },
    ],
    chatInput: '',
    chatLoading: false,
    statusBanner:
      seed.handoffNotice ||
      (initialDoc.source === 'conductvision'
        ? `Loaded ConductVision analysis: ${initialDoc.title}`
        : ''),
    datathonPrompt:
      'Does linked GitHub analysis code predict higher clinical AI readiness across public datasets?',
    datathonPinned: false,
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrateStored': {
      if (action.stored.length === 0) return state;
      const normalizedStored = action.stored.map((d) => ({
        ...d,
        citationStyle: d.citationStyle || ('ama' as CitationStyle),
        figures: Array.isArray(d.figures) ? d.figures : [],
        tables: Array.isArray(d.tables) ? d.tables : [],
        pdfSources: Array.isArray(d.pdfSources) ? d.pdfSources : [],
        attachedFigures: Array.isArray(d.attachedFigures) ? d.attachedFigures : [],
      }));
      const current = getActiveDoc(state);
      const preferredMatch = action.preferredDocId
        ? normalizedStored.find((d) => d.id === action.preferredDocId)
        : undefined;
      if (preferredMatch) {
        const mergedList = [
          preferredMatch,
          ...normalizedStored.filter((d) => d.id !== preferredMatch.id),
        ];
        return {
          ...state,
          documents: mergedList,
          activeDocId: preferredMatch.id,
        };
      }
      const match = normalizedStored.find(
        (d) => (current.posterCode && d.posterCode === current.posterCode) || d.id === current.id
      );
      if (match) {
        const merged: NotebookDocument = {
          ...match,
          authors: match.authors || current.authors,
          school: match.school || current.school,
          authorEntries:
            Array.isArray(match.authorEntries) && match.authorEntries.length > 0
              ? match.authorEntries
              : current.authorEntries,
          doi: match.doi || current.doi,
          claimToken: current.claimToken || match.claimToken,
          sourceUrl: current.sourceUrl || match.sourceUrl,
          citationStyle: match.citationStyle || current.citationStyle || 'ama',
          figures: Array.isArray(match.figures) ? match.figures : current.figures,
          tables: Array.isArray(match.tables) ? match.tables : current.tables,
          pdfSources: Array.isArray(match.pdfSources) ? match.pdfSources : current.pdfSources,
          attachedFigures:
            current.attachedFigures && current.attachedFigures.length > 0
              ? current.attachedFigures
              : match.attachedFigures,
          sections: {
            abstract: match.sections.abstract || current.sections.abstract,
            introduction: match.sections.introduction || current.sections.introduction,
            methods: match.sections.methods || current.sections.methods,
            results: match.sections.results || current.sections.results,
            discussion: match.sections.discussion || current.sections.discussion,
            references: match.sections.references || current.sections.references,
          },
        };
        return {
          ...state,
          documents: [merged, ...normalizedStored.filter((d) => d.id !== merged.id)],
          activeDocId: merged.id,
        };
      }
      // If the user opened blank /lab-notebook (no poster/handoff) and has existing manuscripts,
      // auto-resume the most recently updated real document instead of spawning empty Untitled drafts.
      const isUntouchedBlankPlaceholder =
        current.source === 'blank' &&
        current.title === 'Untitled Research Manuscript' &&
        countDocumentWords(current) === 0 &&
        current.figures.length === 0 &&
        current.tables.length === 0 &&
        current.citations.length === 0;
      if (isUntouchedBlankPlaceholder) {
        const sortedStored = [...normalizedStored].sort((a, b) => {
          const aHasContent = countDocumentWords(a) > 0 || a.title !== 'Untitled Research Manuscript' ? 1 : 0;
          const bHasContent = countDocumentWords(b) > 0 || b.title !== 'Untitled Research Manuscript' ? 1 : 0;
          if (aHasContent !== bHasContent) return bHasContent - aHasContent;
          return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
        });
        return {
          ...state,
          documents: sortedStored,
          activeDocId: sortedStored[0].id,
        };
      }
      return {
        ...state,
        documents: [current, ...normalizedStored.filter((d) => d.id !== current.id)],
      };
    }

    case 'setView':
      return { ...state, view: action.view, slashSection: null };
    case 'openFigureStudio':
      return {
        ...state,
        view: 'figures',
        editingFigureId: action.figureId,
        slashSection: null,
      };
    case 'saveFigure': {
      const current = getActiveDoc(state);
      const existingIndex = current.figures.findIndex((f) => f.id === action.figure.id);
      const rawList =
        existingIndex >= 0
          ? current.figures.map((f) => (f.id === action.figure.id ? action.figure : f))
          : [...current.figures, action.figure];
      const numbered = rawList.map((f, idx) => ({ ...f, number: idx + 1 }));
      const saved = numbered.find((f) => f.id === action.figure.id) ?? numbered[numbered.length - 1];
      return {
        ...state,
        view: 'editor',
        activeSection: 'results',
        editingFigureId: null,
        documents: patchActiveDoc(state, (d) => ({ ...d, figures: numbered })),
        statusBanner: `Saved Figure ${saved.number} into Results & Figures.`,
      };
    }
    case 'saveManyFigures': {
      const numbered = action.figures.map((f, idx) => ({ ...f, number: idx + 1 }));
      return {
        ...state,
        view: 'editor',
        activeSection: 'results',
        editingFigureId: null,
        documents: patchActiveDoc(state, (d) => ({ ...d, figures: numbered })),
        statusBanner: `Auto-built ${numbered.length} publication figure(s) directly from your manuscript results.`,
      };
    }
    case 'openTableStudio':
      return {
        ...state,
        view: 'tables',
        editingTableId: action.tableId,
        slashSection: null,
      };
    case 'saveTable': {
      const current = getActiveDoc(state);
      const existingIdx = current.tables.findIndex((t) => t.id === action.table.id);
      const rawList =
        existingIdx >= 0
          ? current.tables.map((t) => (t.id === action.table.id ? action.table : t))
          : [...current.tables, action.table];
      const numbered = rawList.map((t, idx) => ({ ...t, number: idx + 1 }));
      const saved = numbered.find((t) => t.id === action.table.id) ?? numbered[numbered.length - 1];
      return {
        ...state,
        view: 'editor',
        activeSection: 'results',
        editingTableId: null,
        documents: patchActiveDoc(state, (d) => ({ ...d, tables: numbered })),
        statusBanner: `Saved Table ${saved.number} into Results & Figures.`,
      };
    }
    case 'deleteTable':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          tables: d.tables
            .filter((t) => t.id !== action.id)
            .map((t, idx) => ({ ...t, number: idx + 1 })),
        })),
        statusBanner: 'Removed table from manuscript.',
      };
    case 'addPdfSource':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          pdfSources: [action.source, ...(d.pdfSources || [])],
        })),
        statusBanner: `Added "${action.source.name}" (${action.source.wordCount} words indexed for AI Chat & Figure extraction).`,
      };
    case 'removePdfSource':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          pdfSources: (d.pdfSources || []).filter((s) => s.id !== action.id),
        })),
      };
    case 'setCitationStyle':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const reformatted = reformatCitationsByStyle(d.citations, action.style);
          return {
            ...d,
            citationStyle: action.style,
            citations: reformatted,
            sections: {
              ...d.sections,
              references: reformatted.map((c) => c.ama).join('\n'),
            },
          };
        }),
        statusBanner: `Switched references to ${action.style.toUpperCase()} citation style.`,
      };
    case 'setWriterProfile':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          writerJournalFamily: action.family ?? d.writerJournalFamily ?? 'default',
          writerPieceType: action.pieceType ?? d.writerPieceType ?? d.format,
        })),
      };
    case 'applyJournalBranch':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const reformatted = reformatCitationsByStyle(d.citations, action.citationStyle);
          const nextFigures = (d.figures || []).map((f) => ({
            ...f,
            presetId: action.journal.figurePresetId,
          }));
          return {
            ...d,
            journalSlug: action.journal.directJournalSlug || d.journalSlug,
            citationStyle: action.citationStyle,
            writerJournalFamily: action.writerFamilyId,
            citations: reformatted,
            figures: nextFigures,
            sections: {
              ...d.sections,
              references: reformatted.map((c) => c.ama).join('\n'),
            },
          };
        }),
        statusBanner: `Branched manuscript for ${action.journal.name}: updated references (${action.citationStyle.toUpperCase()}), figure presets, and active Writer voice.`,
      };
    case 'importCitations':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const reformatted = reformatCitationsByStyle(action.citations, d.citationStyle || 'ama');
          return {
            ...d,
            citations: reformatted,
            sections: {
              ...d.sections,
              references: reformatted.map((c) => c.ama).join('\n'),
            },
          };
        }),
        statusBanner:
          action.countAdded > 0
            ? `Imported ${action.countAdded} unique reference(s) and updated bibliography.`
            : 'All imported references were already in your library (deduplicated).',
      };
    case 'upgradeCitationDoi':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const updated = d.citations.map((c) =>
            c.id === action.id
              ? {
                  ...c,
                  doi: action.doi,
                  url: `https://doi.org/${action.doi}`,
                  venue: action.venue || c.venue,
                }
              : c
          );
          const reformatted = reformatCitationsByStyle(updated, d.citationStyle || 'ama');
          return {
            ...d,
            citations: reformatted,
            sections: {
              ...d.sections,
              references: reformatted.map((c) => c.ama).join('\n'),
            },
          };
        }),
        statusBanner: `Upgraded preprint reference to published DOI ${action.doi}.`,
      };
    case 'applyClaimRewrite':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const nextSections = { ...d.sections };
          for (const key of SECTION_ORDER) {
            if (nextSections[key].includes(action.oldSentence)) {
              nextSections[key] = nextSections[key].replace(action.oldSentence, action.newSentence);
            }
          }
          return { ...d, sections: nextSections };
        }),
        statusBanner: 'Applied faithful citation rewrite to manuscript text.',
      };
    case 'setShareToken':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          shareToken: action.token || d.shareToken,
          ...(typeof action.versionRev === 'number' ? { versionRev: action.versionRev } : {}),
        })),
      };
    case 'patchDocMeta':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          ...action.patch,
        })),
      };
    case 'setCloudSyncStatus':
      return { ...state, cloudSyncStatus: action.status };
    case 'setReviewModal':
      return { ...state, showReviewModal: action.open };
    case 'setReviewResult':
      return { ...state, reviewText: action.text, reviewLoading: action.loading };
    case 'deleteFigure': {
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          figures: d.figures
            .filter((f) => f.id !== action.id)
            .map((f, idx) => ({ ...f, number: idx + 1 })),
        })),
        statusBanner: 'Removed figure from manuscript.',
      };
    }
    case 'updateFigureCaption': {
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          figures: d.figures.map((f) =>
            f.id === action.id ? { ...f, caption: action.caption } : f
          ),
        })),
      };
    }
    case 'deleteAttachedFigure': {
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          attachedFigures: (d.attachedFigures ?? []).filter((f) => f.id !== action.id),
        })),
        statusBanner: 'Removed imported figure from manuscript.',
      };
    }
    case 'updateAttachedFigureCaption': {
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          attachedFigures: (d.attachedFigures ?? []).map((f) =>
            f.id === action.id ? { ...f, caption: action.caption } : f
          ),
        })),
      };
    }
    case 'toggleSidebar':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };
    case 'toggleOutline':
      return { ...state, showOutline: !state.showOutline };
    case 'openRight':
      return { ...state, rightPanelOpen: true, rightTab: action.tab };
    case 'closeRight':
      return { ...state, rightPanelOpen: false };
    case 'setSearchModal':
      return { ...state, showSearchModal: action.open };
    case 'setPreviewModal':
      return { ...state, showPreviewModal: action.open };
    case 'setActiveSection':
      return { ...state, activeSection: action.section };
    case 'setSlashSection':
      return { ...state, slashSection: action.section };
    case 'selectDoc':
      return { ...state, activeDocId: action.id, view: 'editor', ghost: null, slashSection: null };
    case 'deleteDoc': {
      const remaining = state.documents.filter((d) => d.id !== action.id);
      if (remaining.length === 0) {
        const fresh = buildDocumentFromSeed({
          source: 'blank',
          posterCode: '',
          title: 'Untitled Research Manuscript',
          track: 'ConductScience Lab Notebook',
          authors: '',
          school: '',
          checklistName: 'STROBE',
          checklistFocus: [],
          journalSlug: 'amsa-journal',
          doi: '',
          claimToken: '',
          background: '',
          methods: '',
          results: '',
          conclusions: '',
          structuredAbstract: '',
          question: '',
          specialty: '',
          datasetName: '',
          isSignedIn: false,
        });
        return {
          ...state,
          documents: [fresh],
          activeDocId: fresh.id,
          statusBanner: 'Deleted manuscript.',
        };
      }
      const nextActive = state.activeDocId === action.id ? remaining[0].id : state.activeDocId;
      return {
        ...state,
        documents: remaining,
        activeDocId: nextActive,
        statusBanner: 'Deleted manuscript.',
      };
    }
    case 'createDoc':
      return {
        ...state,
        documents: [action.doc, ...state.documents.filter((d) => d.id !== action.doc.id)],
        activeDocId: action.doc.id,
        view: 'editor',
        activeSection: 'introduction',
        ghost: null,
        slashSection: null,
        statusBanner: `Created "${action.doc.title}".`,
      };
    case 'updateTitle':
      return { ...state, documents: patchActiveDoc(state, (d) => ({ ...d, title: action.value })) };
    case 'updateAuthors':
      return { ...state, documents: patchActiveDoc(state, (d) => ({ ...d, authors: action.value })) };
    case 'updateSchool':
      return { ...state, documents: patchActiveDoc(state, (d) => ({ ...d, school: action.value })) };
    case 'setAuthorEntries': {
      const { authors, school } = formatAuthorsSummary(action.entries);
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          authorEntries: action.entries,
          authors,
          school,
        })),
      };
    }
    case 'setFormat':
      return { ...state, documents: patchActiveDoc(state, (d) => ({ ...d, format: action.format })) };
    case 'updateSection':
      return {
        ...state,
        activeSection: action.section,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          sections: { ...d.sections, [action.section]: action.value },
        })),
      };
    case 'replaceSelection':
      return {
        ...state,
        activeSection: action.section,
        documents: patchActiveDoc(state, (d) => {
          const cur = d.sections[action.section];
          const next = `${cur.slice(0, action.start)}${action.text}${cur.slice(action.end)}`;
          return {
            ...d,
            sections: { ...d.sections, [action.section]: next },
          };
        }),
        statusBanner: `Updated selected text in ${SECTION_LABELS[action.section]}.`,
      };
    case 'appendSection':
      return {
        ...state,
        activeSection: action.section,
        documents: patchActiveDoc(state, (d) => {
          const prev = d.sections[action.section].trim();
          return {
            ...d,
            sections: {
              ...d.sections,
              [action.section]: prev ? `${prev}\n\n${action.text.trim()}` : action.text.trim(),
            },
          };
        }),
        statusBanner: `Inserted into ${SECTION_LABELS[action.section]}.`,
      };
    case 'toggleSectionLock':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          sectionLocks: { ...d.sectionLocks, [action.section]: !d.sectionLocks[action.section] },
        })),
      };
    case 'toggleChecklist':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          checklistItems: d.checklistItems.map((item) =>
            item.id === action.id ? { ...item, checked: !item.checked } : item
          ),
        })),
      };
    case 'startGhost':
      return {
        ...state,
        activeSection: action.section,
        slashSection: null,
        ghost: { section: action.section, text: '', variantIndex: action.variantIndex, loading: true },
      };
    case 'resolveGhost':
      return {
        ...state,
        ghost: {
          section: action.section,
          text: action.text,
          variantIndex: action.variantIndex,
          loading: false,
        },
      };
    case 'acceptGhost': {
      if (!state.ghost || !state.ghost.text.trim()) return { ...state, ghost: null };
      const { section, text } = state.ghost;
      return {
        ...state,
        ghost: null,
        documents: patchActiveDoc(state, (d) => {
          const prev = d.sections[section].trim();
          return {
            ...d,
            sections: { ...d.sections, [section]: prev ? `${prev}\n\n${text.trim()}` : text.trim() },
          };
        }),
      };
    }
    case 'dismissGhost':
      return { ...state, ghost: null };
    case 'setPaperQuery':
      return { ...state, paperQuery: action.value };
    case 'startPaperSearch':
      return { ...state, paperLoading: true, paperError: '' };
    case 'resolvePaperSearch':
      return {
        ...state,
        paperLoading: false,
        paperResults: action.results,
        paperProvider: action.provider,
        paperError: action.error || '',
      };
    case 'setDoiInput':
      return { ...state, doiInput: action.value };
    case 'setDoiLoading':
      return { ...state, doiLoading: action.loading };
    case 'insertCitation': {
      const doc = getActiveDoc(state);
      const target = state.activeSection === 'references' ? 'introduction' : state.activeSection;
      const style = doc.citationStyle || 'ama';
      const existingIdx = doc.citations.findIndex(
        (c) => (action.item.doi && c.doi === action.item.doi) || c.id === action.item.id
      );
      const num = existingIdx >= 0 ? doc.citations[existingIdx].number : doc.citations.length + 1;
      const nextCitations =
        existingIdx >= 0 ? doc.citations : [...doc.citations, formatAmaCitation(action.item, num, style)];
      const refText = nextCitations.map((c) => c.ama).join('\n');
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const nextTargetText = insertAtCursor(
            d.sections[target],
            action.cursorStart,
            action.cursorEnd,
            `[${num}]`
          );
          return {
            ...d,
            citations: nextCitations,
            sections: {
              ...d.sections,
              [target]: nextTargetText,
              references: refText,
            },
            sectionLocks: { ...d.sectionLocks, references: nextCitations.length > 0 },
          };
        }),
        statusBanner: `Inserted citation [${num}] at cursor and synchronized ${style.toUpperCase()} References.`,
      };
    }
    case 'removeCitation':
      return {
        ...state,
        documents: patchActiveDoc(state, (d) => {
          const removed = d.citations.find((c) => c.id === action.id);
          const style = d.citationStyle || 'ama';
          const next = reformatCitationsByStyle(
            d.citations.filter((c) => c.id !== action.id),
            style
          );
          const syncedSections = removed
            ? renumberInlineCitations(d.sections, removed.number)
            : d.sections;
          return {
            ...d,
            citations: next,
            sections: {
              ...syncedSections,
              references: next.map((c) => c.ama).join('\n'),
            },
          };
        }),
        statusBanner: 'Removed citation and renumbered all inline [n] markers.',
      };
    case 'setChatInput':
      return { ...state, chatInput: action.value };
    case 'pushChat':
      return { ...state, chatMessages: [...state.chatMessages, action.message] };
    case 'applySuggestedEdit': {
      const { messageId, edit } = action;
      let applied = false;
      const nextDocs = patchActiveDoc(state, (d) => {
        const nextSections = { ...d.sections };
        const preferred = edit.section as SectionKey;
        if (preferred in nextSections && nextSections[preferred].includes(edit.original)) {
          nextSections[preferred] = nextSections[preferred].replace(edit.original, edit.replacement);
          applied = true;
        } else {
          for (const key of SECTION_ORDER) {
            if (nextSections[key].includes(edit.original)) {
              nextSections[key] = nextSections[key].replace(edit.original, edit.replacement);
              applied = true;
              break;
            }
          }
        }
        return applied ? { ...d, sections: nextSections } : d;
      });
      const nextMessages = state.chatMessages.map((m) =>
        m.id === messageId
          ? {
              ...m,
              appliedEditIds: Array.from(new Set([...(m.appliedEditIds || []), edit.id])),
            }
          : m
      );
      return {
        ...state,
        documents: nextDocs,
        chatMessages: nextMessages,
        statusBanner: applied
          ? `Applied edit: "${edit.original}" -> "${edit.replacement}".`
          : `Could not locate "${edit.original}" (it may have already been edited).`,
      };
    }
    case 'applyAllSuggestedEdits': {
      const targetMsg = state.chatMessages.find((m) => m.id === action.messageId);
      if (!targetMsg?.edits?.length) return state;
      const dismissed = new Set(targetMsg.dismissedEditIds || []);
      const alreadyApplied = new Set(targetMsg.appliedEditIds || []);
      const pending = targetMsg.edits.filter((e) => !dismissed.has(e.id) && !alreadyApplied.has(e.id));
      let appliedCount = 0;
      const newlyApplied: string[] = [];
      const nextDocs = patchActiveDoc(state, (d) => {
        const nextSections = { ...d.sections };
        for (const edit of pending) {
          const preferred = edit.section as SectionKey;
          if (preferred in nextSections && nextSections[preferred].includes(edit.original)) {
            nextSections[preferred] = nextSections[preferred].replace(edit.original, edit.replacement);
            appliedCount += 1;
            newlyApplied.push(edit.id);
          } else {
            for (const key of SECTION_ORDER) {
              if (nextSections[key].includes(edit.original)) {
                nextSections[key] = nextSections[key].replace(edit.original, edit.replacement);
                appliedCount += 1;
                newlyApplied.push(edit.id);
                break;
              }
            }
          }
        }
        return appliedCount > 0 ? { ...d, sections: nextSections } : d;
      });
      return {
        ...state,
        documents: nextDocs,
        chatMessages: state.chatMessages.map((m) =>
          m.id === action.messageId
            ? { ...m, appliedEditIds: Array.from(new Set([...(m.appliedEditIds || []), ...newlyApplied])) }
            : m
        ),
        statusBanner:
          appliedCount > 0
            ? `Applied ${appliedCount} suggested edit${appliedCount === 1 ? '' : 's'} to your manuscript.`
            : 'No matching edits remained to apply.',
      };
    }
    case 'dismissSuggestedEdit':
      return {
        ...state,
        chatMessages: state.chatMessages.map((m) =>
          m.id === action.messageId
            ? {
                ...m,
                dismissedEditIds: Array.from(new Set([...(m.dismissedEditIds || []), action.editId])),
              }
            : m
        ),
      };
    case 'setChatLoading':
      return { ...state, chatLoading: action.loading };
    case 'setBanner':
      return { ...state, statusBanner: action.text };
    case 'setDatathonPrompt':
      return { ...state, datathonPrompt: action.value };
    case 'pinDatathonResult': {
      const current = getActiveDoc(state);
      const rocFig = extractFigureFromText({
        title: state.datathonPrompt || current.title,
        abstractText: current.sections.abstract,
        resultsText: current.sections.results,
        checklistName: current.checklistName,
        preferredKind: 'bar',
        figureNumber: current.figures.length + 1,
      });
      rocFig.title = state.datathonPrompt.slice(0, 62) || 'Datathon benchmark comparison';
      rocFig.rows = [
        { id: 'd1', label: 'Verified code + open data', value: 0.89, low: 0.85, high: 0.93, highlight: true },
        { id: 'd2', label: 'Open data only', value: 0.76, low: 0.71, high: 0.81 },
        { id: 'd3', label: 'Unverified public cohort', value: 0.62, low: 0.56, high: 0.68 },
      ];
      rocFig.xAxisLabel = 'Validation ROC AUC (95% CI)';
      rocFig.caption = `Figure ${rocFig.number}. Datathon validation benchmark for "${state.datathonPrompt}" (horizontal bars show 95% CI).`;
      return {
        ...state,
        datathonPinned: true,
        documents: patchActiveDoc(state, (d) => ({
          ...d,
          figures: [...d.figures, rocFig],
        })),
        statusBanner: `Generated live Figure ${rocFig.number} in Results & Figures (edit data or upload CSV in Figure Studio).`,
      };
    }
  }
}

function placeholderFor(section: SectionKey, checklist: string, isProposal = false): string {
  if (isProposal) {
    switch (section) {
      case 'abstract':
        return 'State the unmet problem, target population, scientific rationale, and measurable project scope.';
      case 'introduction':
        return 'Describe your technical approach, prototype architecture, and end-user workflow.';
      case 'methods':
        return 'Detail scientific rigor, evaluation metrics, benchmark datasets, and validation milestones.';
      case 'results':
        return 'Outline team roles, institutional resources, timeline, and risk mitigation plan.';
      case 'discussion':
        return 'Summarize expected impact, deliverables, dissemination, and next steps.';
      case 'references':
        return 'Use Find papers or @ Cite to insert supporting literature and solicitation references.';
    }
  }
  switch (section) {
    case 'abstract':
      return 'Structured summary (Background, Methods, Results, Conclusions). Type / for commands or click Continue writing.';
    case 'introduction':
      return 'Introduce the clinical gap, current evidence, and study objective. Press Ctrl+J to continue with AI or @ to cite.';
    case 'methods':
      return `Describe study design, eligibility criteria, outcomes, and statistics following ${checklist} guidelines.`;
    case 'results':
      return 'Report primary findings, effect estimates, confidence intervals, tables, and figures.';
    case 'discussion':
      return 'Interpret your results against prior literature, state limitations, and summarize clinical takeaways.';
    case 'references':
      return 'Use Find papers or @ Cite to insert verified AMA references automatically.';
  }
}

export function LabNotebookStudio({ seed }: { seed: InitialNotebookSeed }) {
  const [state, dispatch] = useReducer(reducer, seed, makeInitialState);
  const [billing, setBilling] = useState<BillingEntitlementsState>({
    ...DEFAULT_BILLING,
    signedIn: seed.isSignedIn,
    plan: seed.initialIsStaff ? 'researcher_plus' : 'free',
    isPro: Boolean(seed.initialIsStaff),
    isResearcherPlus: Boolean(seed.initialIsStaff),
    reason: seed.initialIsStaff ? 'staff' : 'free',
    status: seed.initialIsStaff ? 'active' : 'inactive',
    aiDailyLimit: seed.initialIsStaff ? null : DEFAULT_BILLING.aiDailyLimit,
    cloudDocLimit: seed.initialIsStaff ? null : DEFAULT_BILLING.cloudDocLimit,
  });
  const [upgradeModalState, setUpgradeModalState] = useState<{
    feature: string;
    requiredTier: 'pro' | 'researcher_plus';
  } | null>(null);
  const [restyleLoading, setRestyleLoading] = useState<SectionKey | null>(null);
  const [studioRole, setStudioRole] = useState<'statistician' | 'dataviz' | 'writer'>('writer');
  const [selectedImprint, setSelectedImprint] = useState<SelectedJournalImprint>(() =>
    inferImprintForDocument(getActiveDoc(state))
  );
  const [styleDna, setStyleDna] = useState<StyleDnaProfile | null>(null);
  const [pendingDiff, setPendingDiff] = useState<PendingSectionDiffState | null>(null);
  const [sectionUndoStack, setSectionUndoStack] = useState<Partial<Record<SectionKey, string[]>>>({});
  const [verifierSummary, setVerifierSummary] = useState<{
    bleedCount: number;
    phiCount: number;
    leadMessage: string;
  } | null>(null);
  const [selection, setSelection] = useState<TextSelectionState | null>(null);
  const [rewriteLoading, setRewriteLoading] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [surgeryOpen, setSurgeryOpen] = useState(false);
  const [surgeryLoading, setSurgeryLoading] = useState(false);
  const [surgeryError, setSurgeryError] = useState('');
  const [surgeryResult, setSurgeryResult] = useState<SurgeryApiResponse | null>(null);
  const [surgeryUndoSnapshot, setSurgeryUndoSnapshot] = useState<{
    title: string;
    sections: Record<SectionKey, string>;
  } | null>(null);
  const [citeGraphPackets, setCiteGraphPackets] = useState<Record<string, CiteGraphPacket>>({});
  const [citeGraphBatchLoading, setCiteGraphBatchLoading] = useState(false);
  const [collaborateOpen, setCollaborateOpen] = useState(false);
  const [storyAnglesOpen, setStoryAnglesOpen] = useState(false);
  const [storyAnglesLoading, setStoryAnglesLoading] = useState(false);
  const [storyAnglesSummary, setStoryAnglesSummary] = useState('');
  const [storyAngles, setStoryAngles] = useState<StoryAngleOption[]>([]);
  const [storyAnglesEngineLabel, setStoryAnglesEngineLabel] = useState<string | undefined>(undefined);
  const [storyRewriteProgress, setStoryRewriteProgress] = useState<StoryRewriteProgress>({
    active: false,
    angleLabel: '',
    currentSection: null,
    completedCount: 0,
    totalCount: 0,
    statusMessage: '',
  });
  const [collaboratorCount, setCollaboratorCount] = useState(0);
  const [sharedSession, setSharedSession] = useState<{
    docId: string;
    shareToken: string;
    inviteToken?: string;
    effectiveRole: CollaboratorRole;
    collaboratorEmail?: string | null;
  } | null>(null);
  const [privateAccessGate, setPrivateAccessGate] = useState<{
    status: 401 | 403;
    message: string;
    nextPath: string;
  } | null>(null);
  const [activeCommentDraft, setActiveCommentDraft] = useState<ActiveCommentDraft | null>(null);
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentReplyLoadingId, setCommentReplyLoadingId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [readingMode, setReadingMode] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedSigRef = useRef<string>('');
  const [dragActive, setDragActive] = useState(false);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(380);
  const [activeAuthorId, setActiveAuthorId] = useState<string | null>(null);
  const [activeCitePopover, setActiveCitePopover] = useState<{ section: SectionKey; number: number } | null>(null);
  const [cursorCiteMatch, setCursorCiteMatch] = useState<{
    section: SectionKey;
    raw: string;
    numbers: number[];
  } | null>(null);
  const [expandedSectionRefs, setExpandedSectionRefs] = useState<SectionKey | null>(null);
  const [openSectionMenu, setOpenSectionMenu] = useState<{
    section: SectionKey;
    menu: 'review' | 'insert';
  } | null>(null);
  const [sectionPreviewMap, setSectionPreviewMap] = useState<Partial<Record<SectionKey, boolean>>>({});
  const [rawMarkdownMap, setRawMarkdownMap] = useState<Partial<Record<SectionKey, boolean>>>({});
  const [editingMetaHeaders, setEditingMetaHeaders] = useState(false);
  const [editingSectionTitle, setEditingSectionTitle] = useState<SectionKey | null>(null);
  const [sectionTitleDraft, setSectionTitleDraft] = useState('');
  const [highlightedFigureId, setHighlightedFigureId] = useState<string | null>(null);
  const sectionTextareaRefs = useRef<Partial<Record<SectionKey, HTMLTextAreaElement | null>>>({});
  const cursorMapRef = useRef<Partial<Record<SectionKey, { start: number; end: number }>>>({});
  const labItemInputRef = useRef<HTMLInputElement | null>(null);
  const requestedDocIdRef = useRef<string | null>(null);
  const doc = getActiveDoc(state);
  const isProposalMode = doc.documentMode === 'proposal';
  const docMetaHeaders: DocumentMetaHeader[] = Array.isArray(doc.metaHeaders) ? doc.metaHeaders : [];
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Keep mobile and tablet (< 1024px) uncluttered on load and across viewport resizes:
  // the left sidebar acts as a slide-over drawer (closed by default) and the right panel starts closed.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let wasCompact = window.innerWidth < 1024;
    if (wasCompact) {
      dispatch({ type: 'closeRight' });
    }
    const onResize = () => {
      const nowCompact = window.innerWidth < 1024;
      if (nowCompact && !wasCompact) {
        setMobileNavOpen(false);
        dispatch({ type: 'closeRight' });
      } else if (!nowCompact && wasCompact) {
        setMobileNavOpen(false);
      }
      wasCompact = nowCompact;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleSetDocumentMode = (nextMode: DocumentMode) => {
    if (nextMode === 'proposal') {
      const hasHeaders = Array.isArray(doc.metaHeaders) && doc.metaHeaders.length > 0;
      const hasLabels = doc.sectionLabels && Object.keys(doc.sectionLabels).length > 0;
      const preset = PROPOSAL_PRESETS['nih-challenge'];
      dispatch({
        type: 'patchDocMeta',
        patch: {
          documentMode: 'proposal',
          writerDestination: 'personalized',
          ...(!hasHeaders ? { metaHeaders: preset.defaultMetaHeaders.map((h) => ({ ...h })) } : {}),
          ...(!hasLabels ? { sectionLabels: { ...preset.sectionLabels } } : {}),
        },
      });
      setStudioRole('writer');
      if (typeof window === 'undefined' || window.innerWidth >= 1024) {
        dispatch({ type: 'openRight', tab: 'ai' });
      }
      dispatch({
        type: 'setBanner',
        text: 'Switched to Proposal mode with live Grants.gov and SAM.gov brief search.',
      });
    } else {
      dispatch({
        type: 'patchDocMeta',
        patch: { documentMode: 'manuscript', writerDestination: 'journal' },
      });
      setEditingMetaHeaders(false);
      dispatch({ type: 'setBanner', text: 'Switched to Journal Manuscript mode.' });
    }
  };

  const [critiqueResult, setCritiqueResult] = useState<EvaluatorCritiqueResult | null>(null);
  const [critiqueLoading, setCritiqueLoading] = useState(false);
  const [audioProofSpeaking, setAudioProofSpeaking] = useState(false);

  const handleApplyProposalPreset = (presetId: ProposalPresetId) => {
    const preset = PROPOSAL_PRESETS[presetId];
    if (!preset) return;
    const existingHeaders = Array.isArray(doc.metaHeaders) && doc.metaHeaders.length > 0;
    dispatch({
      type: 'patchDocMeta',
      patch: {
        documentMode: 'proposal',
        sectionLabels: { ...preset.sectionLabels },
        ...(!existingHeaders ? { metaHeaders: preset.defaultMetaHeaders.map((h) => ({ ...h })) } : {}),
      },
    });
    dispatch({ type: 'setBanner', text: `Applied ${preset.label} section structure.` });
  };

  const handleApplyPersonalizedBrief = (brief: PersonalizedWriterBrief) => {
    const checklistFromBrief = [
      ...brief.rubricCriteria.map((c, idx) => ({
        id: `rb-${idx + 1}`,
        text: `${c.name}${c.weightPct ? ` (${c.weightPct}%)` : ''}: ${c.description || 'Address explicitly with verifiable evidence.'}`,
        checked: false,
      })),
      ...brief.complianceItems.map((item, idx) => ({
        id: `rc-${idx + 1}`,
        text: item,
        checked: false,
      })),
    ];
    const nextMetaHeaders: DocumentMetaHeader[] = [
      { id: 'mh-target', label: 'Target', value: brief.name },
      { id: 'mh-sponsor', label: 'Sponsor / Audience', value: brief.sponsorOrAudience || '' },
      ...(brief.deadline ? [{ id: 'mh-deadline', label: 'Deadline', value: brief.deadline }] : []),
      ...(brief.limits.maxWords || brief.limits.maxPages
        ? [
            {
              id: 'mh-limit',
              label: 'Limit',
              value: [
                brief.limits.maxWords ? `${brief.limits.maxWords.toLocaleString()} words max` : '',
                brief.limits.maxPages ? `${brief.limits.maxPages} pages max` : '',
              ]
                .filter(Boolean)
                .join(' / '),
            },
          ]
        : []),
    ];
    dispatch({
      type: 'patchDocMeta',
      patch: {
        writerDestination: 'personalized',
        documentMode: 'proposal',
        personalizedBrief: brief,
        sectionLabels: { ...brief.requiredSections },
        proposalWordBudget: brief.limits.maxWords ?? null,
        checklistName: brief.name,
        ...(checklistFromBrief.length > 0 ? { checklistItems: checklistFromBrief } : {}),
        metaHeaders: nextMetaHeaders,
        citationStyle: brief.limits.citationStyle || doc.citationStyle,
      },
    });
    dispatch({
      type: 'setBanner',
      text: `Personalized notebook for "${brief.name}" (${brief.rubricCriteria.length} rubric criteria & limits applied).`,
    });
  };

  const handleSelectVoiceProfile = (voice: AuthorVoiceProfile | null) => {
    dispatch({
      type: 'patchDocMeta',
      patch: {
        activeVoiceProfile: voice,
        ...(voice?.signatureExcerpts?.length
          ? { authorExemplars: voice.signatureExcerpts.join('\n\n') }
          : {}),
      },
    });
    dispatch({
      type: 'setBanner',
      text: voice
        ? `Activated personal voice "${voice.name}" (${voice.avgSentenceWords}w avg, ±${voice.sentenceLengthStdDev}w burstiness).`
        : 'Switched back to Target House Style voice.',
    });
  };

  const handleInsertSpokenDraft = (cleanedText: string) => {
    if (!cleanedText.trim()) return;
    const sec = state.activeSection;
    const current = doc.sections[sec] || '';
    const next = current.trim() ? `${current.trim()}\n\n${cleanedText.trim()}` : cleanedText.trim();
    dispatch({ type: 'updateSection', section: sec, value: next });
    dispatch({
      type: 'setBanner',
      text: `Inserted cleaned spoken draft into ${getSectionLabel(doc, sec)}.`,
    });
  };

  const handleToggleAudioProof = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      dispatch({ type: 'setBanner', text: 'Browser speech synthesis is unavailable in this browser.' });
      return;
    }
    if (audioProofSpeaking) {
      window.speechSynthesis.cancel();
      setAudioProofSpeaking(false);
      return;
    }
    const textToRead = [
      doc.title,
      ...activeSectionOrder
        .filter((k) => k !== 'references')
        .map((k) => `${getSectionLabel(doc, k)}. ${doc.sections[k] || ''}`),
    ]
      .join('\n\n')
      .replace(/[#*_`[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 12000);
    if (!textToRead) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(textToRead);
    utter.rate = 1.02;
    utter.onend = () => setAudioProofSpeaking(false);
    utter.onerror = () => setAudioProofSpeaking(false);
    setAudioProofSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleUpdateMetaHeaders = (nextHeaders: DocumentMetaHeader[]) => {
    dispatch({ type: 'patchDocMeta', patch: { metaHeaders: nextHeaders } });
  };

  const handleCommitSectionTitle = (section: SectionKey) => {
    const trimmed = sectionTitleDraft.trim();
    const nextLabels: Partial<Record<SectionKey, string>> = { ...(doc.sectionLabels || {}) };
    if (trimmed && trimmed !== SECTION_LABELS[section]) {
      nextLabels[section] = trimmed;
    } else {
      delete nextLabels[section];
    }
    dispatch({ type: 'patchDocMeta', patch: { sectionLabels: nextLabels } });
    setEditingSectionTitle(null);
  };
  // Keep WriterStorePicker imprint synchronized with the active document's persisted journal/writer selection.
  useEffect(() => {
    const resolved = inferImprintForDocument(doc);
    setSelectedImprint((prev) =>
      prev.id === resolved.id && prev.title === resolved.title && prev.writerFamily === resolved.writerFamily
        ? prev
        : resolved
    );
  }, [
    doc.id,
    doc.selectedJournalImprint,
    doc.selectedJournalMeta,
    doc.writerJournalFamily,
    doc.track,
    doc.journalSlug,
  ]);
  const authorEntries: AuthorEntry[] =
    Array.isArray(doc.authorEntries) && doc.authorEntries.length > 0
      ? doc.authorEntries
      : parseAuthorEntries(doc.authors, doc.school);
  const activeAuthor =
    authorEntries.find((a) => a.id === activeAuthorId) ?? authorEntries[0] ?? null;
  const { affiliations: uniqueAffiliations, indexByAuthorId } =
    getAffiliationIndexMap(authorEntries);
  const parsedRefLines = parseReferenceLines(doc.sections.references);
  const isPro = billing.isPro ?? (billing.plan === 'pro' || billing.plan === 'researcher_plus');
  const isResearcherPlus = billing.isResearcherPlus ?? billing.plan === 'researcher_plus';
  const activeWriterFamily = (doc.writerJournalFamily || 'default') as WriterJournalFamilyId;
  const activeWriterPiece = (doc.writerPieceType || doc.format || 'brief-report') as WriterPieceTypeId;
  const activeWriterProfile = getWriterProfile(activeWriterFamily);
  const activeSectionOrder: SectionKey[] =
    Array.isArray(doc.sectionOrder) && doc.sectionOrder.length > 0 ? doc.sectionOrder : SECTION_ORDER;
  const attachedFigures = doc.attachedFigures ?? [];
  const figureClusters = useMemo(() => groupNotebookFigures(doc.figures || []), [doc.figures]);
  const jumpToFigurePanel = useCallback((figureNumber: number, panelLetter?: string) => {
    if (typeof document === 'undefined') return;
    const panelId = panelLetter
      ? `ln-fig-${figureNumber}-${panelLetter.toLowerCase()}`
      : `ln-fig-${figureNumber}`;
    const el =
      document.getElementById(panelId) || document.getElementById(`ln-fig-${figureNumber}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const activeKey = el.id;
      setHighlightedFigureId(activeKey);
      window.setTimeout(() => {
        setHighlightedFigureId((prev) => (prev === activeKey ? null : prev));
      }, 2400);
    }
  }, []);
  const totalWords = countDocumentWords(doc);
  const targetWords =
    WRITER_PIECE_WORD_TARGETS[activeWriterPiece] ?? FORMAT_WORD_TARGETS[doc.format] ?? 3000;
  const readyCount = countReadySections(doc);
  const readyPct = Math.round((readyCount / SECTION_ORDER.length) * 100);
  const structuralChecks = runPreSubmissionStructuralChecks(doc);

  // Hydrate persisted right-hand panel width
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedW = Number.parseInt(window.localStorage.getItem('cs.ln.rightWidth') || '', 10);
      if (Number.isFinite(savedW) && savedW >= 320 && savedW <= 560) {
        setRightPanelWidth(savedW);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleSelectJournalImprint = useCallback((j: SelectedJournalImprint) => {
    setSelectedImprint(j);
    const lowerTitle = j.title.toLowerCase();
    const lowerPub = (j.publisher || '').toLowerCase();
    const nextSlug =
      lowerTitle.includes('jamsa') || lowerTitle.includes('american medical student')
        ? 'amsa-journal'
        : lowerTitle.includes('conductscience journal') || lowerPub.includes('conductscience')
          ? 'conductscience-journal'
          : 'external-nlm';
    dispatch({
      type: 'patchDocMeta',
      patch: {
        selectedJournalMeta: { ...j },
        selectedJournalImprint: { ...j },
        journalSlug: nextSlug,
        writerJournalFamily: j.writerFamily,
        figures: (doc.figures || []).map((f) => ({
          ...f,
          presetId: (j.figurePresetId || f.presetId) as JournalPresetId,
        })),
      },
    });
  }, [doc.figures]);

  const handleStartRightPanelResize = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = rightPanelWidth;
      const onMove = (ev: MouseEvent) => {
        const delta = startX - ev.clientX;
        const clamped = Math.max(320, Math.min(560, startW + delta));
        setRightPanelWidth(clamped);
        try {
          window.localStorage.setItem('cs.ln.rightWidth', String(clamped));
        } catch {
          // Ignore storage access restrictions
        }
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [rightPanelWidth]
  );

  const [inlineFigureSeed, setInlineFigureSeed] = useState<InlineFigureComposerSeed | null>(null);
  const [studioSeedDraft, setStudioSeedDraft] = useState<NotebookFigure | null>(null);
  const [inlineRibbonFigureId, setInlineRibbonFigureId] = useState<string | null>(null);
  const [mentionModalSection, setMentionModalSection] = useState<SectionKey | null>(null);
  const [initialJournalQuery, setInitialJournalQuery] = useState('');
  const [isMobileAppWebView, setIsMobileAppWebView] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && /ConductScienceApp\//i.test(navigator.userAgent)) {
      setIsMobileAppWebView(true);
    }
  }, []);

  const structuredTables = doc.structuredTables || [];
  const dataLibraryItems = doc.dataLibraryItems || [];
  const equipmentItems = doc.equipmentItems || [];
  const linkedMentions = doc.linkedMentions || [];

  const handleAddStructuredTable = useCallback(
    (kind: StructuredTableKind, section: SectionKey) => {
      const next = createStructuredTable(kind, section, structuredTables.length + 1);
      dispatch({
        type: 'patchDocMeta',
        patch: { structuredTables: [...structuredTables, next] },
      });
      dispatch({
        type: 'setBanner',
        text: `Inserted ${next.title} (${next.code}) in ${SECTION_LABELS[section]}.`,
      });
    },
    [structuredTables]
  );

  const handleUpdateStructuredTable = useCallback(
    (nextTable: StructuredTableBlock) => {
      dispatch({
        type: 'patchDocMeta',
        patch: {
          structuredTables: structuredTables.map((t) =>
            t.id === nextTable.id ? nextTable : t
          ),
        },
      });
    },
    [structuredTables]
  );

  const handleDeleteStructuredTable = useCallback(
    (tableId: string) => {
      dispatch({
        type: 'patchDocMeta',
        patch: {
          structuredTables: structuredTables.filter((t) => t.id !== tableId),
        },
      });
      dispatch({ type: 'setBanner', text: 'Removed structured table from section.' });
    },
    [structuredTables]
  );

  const handleSubmitStructuredTableToLibrary = useCallback(
    (table: StructuredTableBlock) => {
      const now = new Date().toISOString();
      const submittedTable: StructuredTableBlock = {
        ...table,
        status: 'submitted',
        submittedAt: now,
        updatedAt: now,
      };
      const libraryEntry = structuredTableToDataLibraryItem(submittedTable);
      const nextLibrary = [
        libraryEntry,
        ...dataLibraryItems.filter((item) => item.id !== libraryEntry.id),
      ];
      dispatch({
        type: 'patchDocMeta',
        patch: {
          structuredTables: structuredTables.map((t) =>
            t.id === submittedTable.id ? submittedTable : t
          ),
          dataLibraryItems: nextLibrary,
        },
      });
      dispatch({
        type: 'setBanner',
        text: `Submitted ${submittedTable.title} (${submittedTable.code}) to the Notebook Data Library.`,
      });
    },
    [structuredTables, dataLibraryItems]
  );

  const handlePlotStructuredTable = useCallback(
    (table: StructuredTableBlock) => {
      const converted = structuredTableToNotebookTable(table, (doc.tables?.length ?? 0) + 1);
      setInlineFigureSeed({ section: table.section, table: converted });
      dispatch({ type: 'setView', view: 'editor' });
      dispatch({ type: 'setActiveSection', section: table.section });
    },
    [doc.tables?.length]
  );

  const handleAddDataLibraryItem = useCallback(
    (item: DataLibraryItem) => {
      const next = [item, ...dataLibraryItems.filter((d) => d.id !== item.id)];
      dispatch({ type: 'patchDocMeta', patch: { dataLibraryItems: next } });
    },
    [dataLibraryItems]
  );

  const handleMountTableFromDataLibrary = useCallback(
    (table: StructuredTableBlock) => {
      dispatch({
        type: 'patchDocMeta',
        patch: { structuredTables: [...structuredTables, table] },
      });
      dispatch({ type: 'setView', view: 'editor' });
      dispatch({ type: 'setActiveSection', section: table.section });
      dispatch({
        type: 'setBanner',
        text: `Mounted "${table.title}" as structured table ${table.code} in ${SECTION_LABELS[table.section]}.`,
      });
    },
    [structuredTables]
  );

  const handleAddEquipmentItem = useCallback(
    (eq: LabEquipmentItem) => {
      const next = [eq, ...equipmentItems.filter((e) => e.sku !== eq.sku)];
      dispatch({ type: 'patchDocMeta', patch: { equipmentItems: next } });
    },
    [equipmentItems]
  );

  const handleLockAndInsertApparatus = useCallback(
    (eq: LabEquipmentItem, verbatimSpecLine: string) => {
      handleAddEquipmentItem(eq);
      const targetSec: SectionKey =
        state.activeSection === 'references' ? 'methods' : state.activeSection;
      const existing = doc.sections[targetSec] || '';
      const nextVal = existing.trim()
        ? `${existing.trim()}\n\n${verbatimSpecLine}`
        : verbatimSpecLine;
      dispatch({ type: 'updateSection', section: targetSec, value: nextVal });
      dispatch({
        type: 'setBanner',
        text: `Pinned equipment spec (${eq.sku}) and inserted verbatim details into ${getSectionLabel(doc, targetSec)}.`,
      });
    },
    [doc, handleAddEquipmentItem, state.activeSection]
  );

  const prefetchedCiteIdsRef = useRef<Set<string>>(new Set());

  const storeCiteGraphResults = useCallback((results: CiteGraphPacket[]) => {
    if (!results || results.length === 0) return;
    setCiteGraphPackets((prev) => {
      const map: Record<string, CiteGraphPacket> = { ...prev };
      for (const pkt of results) {
        const keys = [pkt.identifier, pkt.doi, pkt.pmid ? String(pkt.pmid) : '']
          .map((v) => (v || '').trim().toLowerCase())
          .filter(Boolean);
        for (const k of keys) {
          map[k] = pkt;
          prefetchedCiteIdsRef.current.add(k);
        }
      }
      return map;
    });
  }, []);

  // Automatically prefetch CiteGraph Evidence for visible search results and manuscript citations.
  useEffect(() => {
    const candidates = [
      ...(doc.citations || []).map((c) => (c.doi || c.pmid || '').trim()),
      ...(state.paperResults || []).map((p) => (p.doi || p.pmid || '').trim()),
    ].filter(Boolean);
    const missing = [...new Set(candidates)].filter((id) => {
      const key = id.toLowerCase();
      return !citeGraphPackets[key] && !prefetchedCiteIdsRef.current.has(key);
    }).slice(0, 12);
    if (missing.length === 0) return;
    for (const id of missing) {
      prefetchedCiteIdsRef.current.add(id.toLowerCase());
    }
    let cancelled = false;
    setCiteGraphBatchLoading(true);
    fetch('/api/lab-notebook/cite-graph/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: missing, includeCitingContexts: true }),
    })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data: { results?: CiteGraphPacket[] } | null) => {
        if (!cancelled && data?.results) {
          storeCiteGraphResults(data.results);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCiteGraphBatchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [citeGraphPackets, doc.citations, state.paperResults, storeCiteGraphResults]);

  const handleMountDatasetPack = useCallback(
    (dataItem: DataLibraryItem, table: StructuredTableBlock) => {
      const nextData = [dataItem, ...dataLibraryItems.filter((d) => d.id !== dataItem.id)];
      dispatch({
        type: 'patchDocMeta',
        patch: {
          dataLibraryItems: nextData,
          structuredTables: [...structuredTables, table],
        },
      });
      dispatch({ type: 'setView', view: 'editor' });
      dispatch({ type: 'setActiveSection', section: table.section });
      dispatch({
        type: 'setBanner',
        text: `Mounted "${dataItem.title}" into your Data Library and ${SECTION_LABELS[table.section]}.`,
      });
    },
    [dataLibraryItems, structuredTables]
  );

  const handleInsertMention = useCallback(
    (
      section: SectionKey,
      code: string,
      label: string,
      kind: LinkedMentionItem['kind'],
      url?: string
    ) => {
      const token = `[@${code}: ${label}]`;
      const existingText = doc.sections[section] || '';
      const nextText = existingText.trim().length > 0 ? `${existingText}\n${token}` : token;
      const mention: LinkedMentionItem = {
        id: `m-${code}-${section}`,
        code,
        label,
        kind,
        section,
        url,
      };
      dispatch({ type: 'updateSection', section, value: nextText });
      dispatch({
        type: 'patchDocMeta',
        patch: {
          linkedMentions: [
            mention,
            ...linkedMentions.filter((m) => m.id !== mention.id),
          ],
        },
      });
      dispatch({
        type: 'setBanner',
        text: `Linked @${code} in ${SECTION_LABELS[section]}.`,
      });
    },
    [doc.sections, linkedMentions]
  );

  const isJamsaTarget =
    doc.source === 'amsa-2026' ||
    selectedImprint.id === 'cs-jamsa' ||
    selectedImprint.title.toUpperCase().includes('JAMSA');
  const isConductScienceHostedTarget =
    doc.source === 'datathon' ||
    isJamsaTarget ||
    selectedImprint.id === 'cs-conductscience-journal' ||
    (selectedImprint.publisher || '').toLowerCase().includes('conductscience');
  const dynamicTargetSubmissionHref =
    doc.source === 'datathon'
      ? buildMainSiteSubmissionHref(doc)
      : isJamsaTarget
        ? buildMainSiteSubmissionHref({ ...doc, journalSlug: 'amsa-journal' })
        : `/submission?journal=conductscience-journal&labNotebookDraft=${encodeURIComponent(doc.id)}`;
  const primarySubmissionCtaLabel =
    doc.source === 'datathon'
      ? 'Submit to Datathon'
      : isJamsaTarget
        ? 'Submit to JAMSA'
        : isConductScienceHostedTarget
          ? `Submit to ${selectedImprint.title}`
          : `Export ${selectedImprint.iconMonogram} Submission Package`;

  const docCommits: ManuscriptCommit[] = useMemo(() => {
    if (Array.isArray(doc.versionCommits) && doc.versionCommits.length > 0) {
      return doc.versionCommits;
    }
    const baseWords = countSectionsWords(doc.sections);
    return [
      {
        id: `commit-base-${doc.id}`,
        shortSha: makeShortCommitSha(`${doc.id}:${doc.title}:${baseWords}`),
        message: 'Initial manuscript baseline',
        createdAt: doc.updatedAt || new Date().toISOString(),
        source: 'baseline',
        journalTitle: selectedImprint.title,
        wordCount: baseWords,
        deltaWords: 0,
        title: doc.title,
        sections: { ...doc.sections },
      },
    ];
  }, [doc.id, doc.sections, doc.title, doc.updatedAt, doc.versionCommits, selectedImprint.title]);

  const recordManuscriptCommit = useCallback(
    (params: {
      nextSections: Record<SectionKey, string>;
      message: string;
      source: ManuscriptCommit['source'];
      nextTitle?: string;
      journalTitle?: string;
      versionTag?: string;
      engineLabel?: string;
      modelId?: string;
      executionHost?: string;
      methodSummary?: string;
      verificationSummary?: string;
      priorSections?: Record<SectionKey, string>;
      cryptoSeal?: CryptoSealEnvelope;
    }) => {
      const existing =
        Array.isArray(doc.versionCommits) && doc.versionCommits.length > 0
          ? doc.versionCommits
          : [
              {
                id: `commit-base-${doc.id}`,
                shortSha: makeShortCommitSha(
                  `${doc.id}:${doc.title}:${countSectionsWords(params.priorSections || doc.sections)}`
                ),
                message: 'Initial manuscript baseline',
                createdAt: doc.updatedAt || new Date(Date.now() - 1000).toISOString(),
                source: 'baseline' as const,
                journalTitle: selectedImprint.title,
                engineLabel: 'Human author',
                executionHost: 'ConductScience Lab Notebook',
                methodSummary: 'Initial manuscript snapshot captured before edits.',
                wordCount: countSectionsWords(params.priorSections || doc.sections),
                deltaWords: 0,
                title: doc.title,
                sections: { ...(params.priorSections || doc.sections) },
              },
            ];
      const latest = existing[existing.length - 1];
      const nextWordCount = countSectionsWords(params.nextSections);
      const prevWordCount = latest ? latest.wordCount : countSectionsWords(doc.sections);
      const nowIso = new Date().toISOString();
      const titleVal = params.nextTitle ?? doc.title;
      const defaultEngine =
        params.source === 'checkpoint' || params.source === 'baseline' || params.source === 'restore'
          ? 'Human author'
          : 'ConductScience AI Writer';
      const prevSections = params.priorSections || (latest ? latest.sections : doc.sections);
      const computedDiffNotes = buildAutomatedDiffNotes(prevSections, params.nextSections);
      const newCommit: ManuscriptCommit = {
        id: `commit-${Date.now()}-${existing.length + 1}`,
        shortSha: makeShortCommitSha(`${nowIso}:${params.message}:${nextWordCount}:${existing.length}`),
        message: params.message,
        createdAt: nowIso,
        source: params.source,
        journalTitle: params.journalTitle || selectedImprint.title,
        ...(params.versionTag ? { versionTag: params.versionTag } : {}),
        engineLabel: params.engineLabel || defaultEngine,
        ...(params.modelId ? { modelId: params.modelId } : {}),
        executionHost:
          params.executionHost ||
          (params.source === 'checkpoint' || params.source === 'restore'
            ? 'ConductScience Lab Notebook (Browser)'
            : 'ConductScience Cloud API'),
        ...(params.methodSummary ? { methodSummary: params.methodSummary } : {}),
        ...(params.verificationSummary ? { verificationSummary: params.verificationSummary } : {}),
        ...(params.cryptoSeal ? { cryptoSeal: params.cryptoSeal } : {}),
        ...(computedDiffNotes.length > 0 ? { diffNotes: computedDiffNotes } : {}),
        wordCount: nextWordCount,
        deltaWords: nextWordCount - prevWordCount,
        title: titleVal,
        sections: { ...params.nextSections },
      };
      dispatch({
        type: 'patchDocMeta',
        patch: { versionCommits: [...existing.slice(-39), newCommit] },
      });
      return newCommit;
    },
    [doc.id, doc.sections, doc.title, doc.updatedAt, doc.versionCommits, selectedImprint.title]
  );

  const runOneClickSurgery = useCallback(async () => {
    setSurgeryLoading(true);
    setSurgeryError('');
    try {
      const destMode = (doc.writerDestination || 'journal') as WriterDestinationMode;
      const res = await fetch('/api/lab-notebook/surgery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: doc.title,
          sections: doc.sections,
          figureCount: (doc.figures?.length || 0) + (doc.attachedFigures?.length || 0),
          target: {
            destinationMode: destMode,
            journalTitle: selectedImprint.title,
            pieceType: activeWriterPiece,
            citationStyle: doc.citationStyle || 'vancouver',
            personalizedBrief: destMode === 'personalized' ? doc.personalizedBrief || null : null,
          },
          activeVoiceProfile: doc.activeVoiceProfile || null,
          zeroEgressOnly: Boolean(doc.zeroEgressOnly),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Submission Surgery failed.');
      }
      const data = (await res.json()) as SurgeryApiResponse;
      setSurgeryResult(data);
    } catch (err) {
      setSurgeryError(err instanceof Error ? err.message : 'Submission Surgery failed.');
    } finally {
      setSurgeryLoading(false);
    }
  }, [
    activeWriterPiece,
    doc.activeVoiceProfile,
    doc.attachedFigures,
    doc.citationStyle,
    doc.figures,
    doc.personalizedBrief,
    doc.sections,
    doc.title,
    doc.writerDestination,
    doc.zeroEgressOnly,
    selectedImprint.title,
  ]);

  const handleAcceptSurgeryHunks = useCallback(
    (selectedHunks: SurgeryHunk[], suggestedSubtitle?: string) => {
      if (selectedHunks.length === 0) return;
      const priorSections: Record<SectionKey, string> = { ...doc.sections };
      setSurgeryUndoSnapshot({ title: doc.title, sections: priorSections });

      const nextSections: Record<SectionKey, string> = { ...doc.sections };
      for (const hunk of selectedHunks) {
        nextSections[hunk.section] = hunk.proposedText;
        dispatch({ type: 'updateSection', section: hunk.section, value: hunk.proposedText });
      }

      const nextTitle =
        suggestedSubtitle && !doc.title.includes(':')
          ? `${doc.title.trim()}: ${suggestedSubtitle.trim()}`
          : doc.title;
      if (nextTitle !== doc.title) {
        dispatch({ type: 'patchDocMeta', patch: { title: nextTitle } });
      }

      recordManuscriptCommit({
        nextSections,
        nextTitle,
        priorSections,
        message: `One-Click Submission Surgery (${selectedHunks.length} section patch${selectedHunks.length === 1 ? '' : 'es'})`,
        source: 'ai-writer',
        engineLabel: surgeryResult?.engineLabel || 'ConductScience Submission Surgery',
        verificationSummary: surgeryResult
          ? `Compliance ${surgeryResult.before.score}/100 -> ${surgeryResult.after.score}/100`
          : undefined,
      });

      setSurgeryOpen(false);
      dispatch({
        type: 'setBanner',
        text: `Applied ${selectedHunks.length} verified Submission Surgery patch(es) (compliance ${surgeryResult?.before.score ?? 0} -> ${surgeryResult?.after.score ?? 100}/100). Open Surgery or Version History to undo.`,
      });
    },
    [doc.sections, doc.title, recordManuscriptCommit, surgeryResult]
  );

  const handleUndoLastSurgery = useCallback(() => {
    if (!surgeryUndoSnapshot) return;
    for (const key of Object.keys(surgeryUndoSnapshot.sections) as SectionKey[]) {
      dispatch({
        type: 'updateSection',
        section: key,
        value: surgeryUndoSnapshot.sections[key] || '',
      });
    }
    if (surgeryUndoSnapshot.title !== doc.title) {
      dispatch({ type: 'patchDocMeta', patch: { title: surgeryUndoSnapshot.title } });
    }
    recordManuscriptCommit({
      nextSections: surgeryUndoSnapshot.sections,
      nextTitle: surgeryUndoSnapshot.title,
      priorSections: doc.sections,
      message: 'Undo One-Click Submission Surgery patch',
      source: 'restore',
    });
    setSurgeryUndoSnapshot(null);
    setSurgeryOpen(false);
    dispatch({
      type: 'setBanner',
      text: 'Restored manuscript to pre-surgery snapshot.',
    });
  }, [doc.sections, doc.title, recordManuscriptCommit, surgeryUndoSnapshot]);

  const handleSaveCheckpoint = useCallback(
    (message: string) => {
      const created = recordManuscriptCommit({
        nextSections: doc.sections,
        message,
        source: 'checkpoint',
      });
      dispatch({
        type: 'setBanner',
        text: `Saved commit ${created.shortSha}: "${created.message}".`,
      });
    },
    [doc.sections, recordManuscriptCommit]
  );

  const handleSignSealRevision = useCallback(
    (params: { message: string; kind: 'sign' | 'witness'; sealEnvelope: CryptoSealEnvelope }) => {
      const created = recordManuscriptCommit({
        nextSections: doc.sections,
        message: params.message,
        source: 'signed-seal',
        engineLabel: params.kind === 'witness' ? 'Human witness seal' : 'Human author seal',
        executionHost: 'ConductScience Lab Notebook (Web Crypto)',
        methodSummary: params.sealEnvelope.seal.meaning,
        verificationSummary: `Seal #${params.sealEnvelope.seal.seq} (${params.sealEnvelope.signatureAlg}) ${shortFingerprint(params.sealEnvelope.sealHash)}`,
        cryptoSeal: params.sealEnvelope,
      });
      dispatch({
        type: 'setBanner',
        text: `Signed and sealed revision #${params.sealEnvelope.seal.seq} (${created.shortSha}, SHA-256 ${shortFingerprint(params.sealEnvelope.sealHash)}).`,
      });
    },
    [doc.sections, recordManuscriptCommit]
  );

  const handleRestoreVersion = useCallback(
    (commit: ManuscriptCommit) => {
      const prior = { ...doc.sections };
      if (commit.title && commit.title !== doc.title) {
        dispatch({ type: 'updateTitle', value: commit.title });
      }
      for (const sec of SECTION_ORDER) {
        if ((commit.sections[sec] || '') !== (doc.sections[sec] || '')) {
          dispatch({ type: 'updateSection', section: sec, value: commit.sections[sec] || '' });
        }
      }
      recordManuscriptCommit({
        nextSections: commit.sections,
        priorSections: prior,
        nextTitle: commit.title,
        message: `Restored commit ${commit.shortSha} (${commit.message})`,
        source: 'restore',
      });
      setVersionHistoryOpen(false);
      dispatch({
        type: 'setBanner',
        text: `Restored manuscript to commit ${commit.shortSha} (${commit.message}).`,
      });
    },
    [doc.sections, doc.title, recordManuscriptCommit]
  );

  const handleRestoreSection = useCallback(
    (commit: ManuscriptCommit, section: SectionKey) => {
      const prior = { ...doc.sections };
      const restoredVal = commit.sections[section] || '';
      const nextSections = { ...doc.sections, [section]: restoredVal };
      dispatch({ type: 'updateSection', section, value: restoredVal });
      recordManuscriptCommit({
        nextSections,
        priorSections: prior,
        message: `Restored ${SECTION_LABELS[section]} from ${commit.shortSha}`,
        source: 'restore',
      });
      dispatch({
        type: 'setBanner',
        text: `Restored ${SECTION_LABELS[section]} from commit ${commit.shortSha}.`,
      });
    },
    [doc.sections, recordManuscriptCommit]
  );

  const openUpgradeModal = useCallback(
    (featureLabel: string, requiredTier: 'pro' | 'researcher_plus' = 'pro') => {
      setUpgradeModalState({ feature: featureLabel, requiredTier });
    },
    []
  );

  const openProModal = useCallback(
    (featureLabel: string) => {
      openUpgradeModal(featureLabel, 'pro');
    },
    [openUpgradeModal]
  );

  const handleImportUniversalFile = useCallback(
    async (file: File | null, stayInSubmit = false) => {
      if (!file) return;
      try {
        const outcome = await importUniversalManuscriptFile(file, {
          defaultAuthor: seed.authors || doc.authors,
          isSignedIn: seed.isSignedIn,
        });
        if (outcome.kind === 'document') {
          dispatch({ type: 'createDoc', doc: outcome.doc });
          if (outcome.doc.title && outcome.doc.title !== 'Untitled Research Manuscript') {
            const combinedBody = Object.values(outcome.doc.sections || {}).join('\n');
            dispatch({
              type: 'setPaperQuery',
              value: deriveSearchKeywordsFromManuscript(outcome.doc.title, combinedBody),
            });
          }
          dispatch({ type: 'setView', view: stayInSubmit ? 'submit' : 'editor' });
          dispatch({ type: 'setBanner', text: outcome.summary });
        } else {
          dispatch({ type: 'saveTable', table: outcome.table });
          if (outcome.figure) {
            dispatch({ type: 'saveFigure', figure: outcome.figure });
          }
          dispatch({ type: 'setView', view: stayInSubmit ? 'submit' : 'editor' });
          dispatch({ type: 'setActiveSection', section: 'results' });
          dispatch({ type: 'setBanner', text: outcome.summary });
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not import the selected manuscript or dataset file.';
        dispatch({ type: 'setBanner', text: message });
      } finally {
        if (labItemInputRef.current) {
          labItemInputRef.current.value = '';
        }
      }
    },
    [doc.authors, seed.authors, seed.isSignedIn]
  );

  // Collapse the right slide-over panel on mobile/tablet viewports (mount + resize) so it never covers the manuscript.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 1024px)');
    const sync = () => {
      if (mq.matches) dispatch({ type: 'closeRight' });
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Hydrate previously saved browser drafts, billing entitlements, and cloud docs once on mount.
  useEffect(() => {
    let requestedDocId: string | undefined = seed.preferredDocId;
    if (requestedDocId) requestedDocIdRef.current = requestedDocId;
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const rawDocParam = (qs.get('doc') || qs.get('open-entry'))?.trim();
      if (rawDocParam) {
        requestedDocId = rawDocParam;
        requestedDocIdRef.current = rawDocParam;
      }
      const rawViewParam = qs.get('view')?.trim();
      if (
        rawViewParam === 'figures' ||
        rawViewParam === 'tables' ||
        rawViewParam === 'library' ||
        rawViewParam === 'data-library' ||
        rawViewParam === 'store' ||
        rawViewParam === 'submit'
      ) {
        dispatch({ type: 'setView', view: rawViewParam });
      }
      const journalQueryParam = qs.get('journalQuery')?.trim();
      if (journalQueryParam) {
        setInitialJournalQuery(journalQueryParam);
      }
      const pinTitle = qs.get('pinTitle')?.trim();
      if (pinTitle) {
        const pinDb = qs.get('pinDb')?.trim() || 'ConductScience Libraries';
        const pinUrl = qs.get('pinUrl')?.trim() || undefined;
        const fromKind = qs.get('kind')?.trim() || 'data';
        const code =
          fromKind === 'paper'
            ? `REF-${Date.now().toString(36).slice(-4).toUpperCase()}`
            : `DATA-${Date.now().toString(36).slice(-4).toUpperCase()}`;
        const pinnedItem: DataLibraryItem = {
          id: `dl-search-${Date.now()}`,
          code,
          shelf: 'cs-libraries',
          title: pinTitle,
          subtitle: `Opened from ConductScience Search (${pinDb})`,
          sourceDatabase: pinDb,
          url: pinUrl,
          addedAt: new Date().toISOString(),
          pinned: true,
        };
        dispatch({
          type: 'patchDocMeta',
          patch: {
            dataLibraryItems: [
              pinnedItem,
              ...(doc.dataLibraryItems || []).filter((item) => item.title !== pinTitle),
            ],
            linkedMentions: [
              {
                id: `m-search-${code}`,
                code,
                label: pinTitle,
                kind: fromKind === 'paper' ? 'paper' : 'data',
                section: 'introduction',
                url: pinUrl,
              },
              ...(doc.linkedMentions || []).filter((m) => m.label !== pinTitle),
            ],
          },
        });
        dispatch({
          type: 'setBanner',
          text: `Pinned "${pinTitle}" from ConductScience Search into your Notebook Data Library (${code}).`,
        });
      }
      if (qs.get('importConductViz') === '1') {
        const queuedBundle = consumeQueuedConductVizBundleForLabNotebook<NotebookFigure>();
        if (queuedBundle && queuedBundle.length > 0) {
          for (const fig of queuedBundle) {
            dispatch({ type: 'saveFigure', figure: fig });
          }
          setStudioSeedDraft(queuedBundle[0]);
          dispatch({ type: 'setView', view: 'figures' });
          dispatch({
            type: 'setBanner',
            text: `Imported ${queuedBundle.length} ConductViz panel${queuedBundle.length === 1 ? '' : 's'} into Figure Studio.`,
          });
        }
      }
      if (qs.get('importSchematic') === '1') {
        const queued = consumeQueuedSchematicForLabNotebook();
        if (queued) {
          const importedFig: NotebookFigure = {
            id: `fig-sch-${Date.now()}`,
            number: 1,
            kind: 'schematic',
            presetId: 'conductscience-journal',
            widthMode: 'double',
            title: queued.scene.title || 'Biological mechanism schematic',
            xAxisLabel: '',
            yAxisLabel: '',
            nullLine: 0,
            caption: queued.caption,
            rows: [],
            prisma: { ...DEFAULT_PRISMA_DATA },
            schematic: queued.scene,
            updatedAt: new Date().toISOString(),
          };
          setStudioSeedDraft(importedFig);
          dispatch({ type: 'setView', view: 'figures' });
          dispatch({
            type: 'setBanner',
            text: `Imported "${importedFig.title}" from Scientific Illustrator into Figure Studio.`,
          });
        }
      }
      if (qs.get('billing') === 'success') {
        dispatch({
          type: 'setBanner',
          text: 'Welcome to ConductScience Lab Notebook Pro! All Pro AI, Figure Studio, and export features are unlocked.',
        });
      }
      // /pricing sends a person here with the plan they chose.
      const plan = qs.get('plan');
      if (plan === 'pro' || plan === 'researcher_plus') setUpgradeModalState({ feature: '', requiredTier: plan });
      const shareToken = seed.preferredShareToken || qs.get('share');
      const inviteToken = qs.get('invite')?.trim() || undefined;
      if (shareToken) {
        const sharedUrl = inviteToken
          ? `/api/lab-notebook/shared/${encodeURIComponent(shareToken)}?invite=${encodeURIComponent(inviteToken)}`
          : `/api/lab-notebook/shared/${encodeURIComponent(shareToken)}`;
        const nextPath = `/notebook?share=${encodeURIComponent(shareToken)}${
          inviteToken ? `&invite=${encodeURIComponent(inviteToken)}` : ''
        }`;
        void fetch(sharedUrl, { cache: 'no-store' })
          .then(async (res) => {
            if (res.status === 401 || res.status === 403) {
              const errBody = (await res.json().catch(() => ({}))) as { error?: string };
              const msg =
                errBody.error ||
                (res.status === 401
                  ? 'Sign in with an invited ConductScience account to open this private workspace.'
                  : 'This workspace is private. Only the owner and invited collaborators can open it.');
              setPrivateAccessGate({
                status: res.status as 401 | 403,
                message: msg,
                nextPath,
              });
              dispatch({ type: 'setBanner', text: msg });
              return null;
            }
            return res.ok ? res.json() : null;
          })
          .then(
            (
              data: {
                document?: {
                  id?: string;
                  shareToken?: string;
                  shareRole?: 'private' | CollaboratorRole;
                  effectiveRole?: CollaboratorRole;
                  collaboratorEmail?: string | null;
                  collaboratorCount?: number;
                  isOwner?: boolean;
                  versionRev?: number;
                  payload?: NotebookDocument;
                };
              } | null
            ) => {
              if (data?.document?.payload) {
                setPrivateAccessGate(null);
                const loadedDoc: NotebookDocument = {
                  ...stripClientSessionFields(data.document.payload as unknown as Record<string, unknown>) as unknown as NotebookDocument,
                  shareToken: data.document.shareToken || shareToken,
                  ...(data.document.shareRole ? { shareRole: data.document.shareRole } : {}),
                  ...(!data.document.isOwner
                    ? {
                        isSharedWithMe: true,
                        sharedAccessRole: data.document.effectiveRole || 'viewer',
                        ...(inviteToken ? { collaboratorInviteToken: inviteToken } : {}),
                      }
                    : {}),
                  ...(typeof data.document.versionRev === 'number'
                    ? { versionRev: data.document.versionRev }
                    : {}),
                };
                const role = data.document.effectiveRole || 'viewer';
                setSharedSession({
                  docId: loadedDoc.id,
                  shareToken,
                  inviteToken,
                  effectiveRole: role,
                  collaboratorEmail: data.document.collaboratorEmail ?? null,
                });
                if (typeof data.document.collaboratorCount === 'number') {
                  setCollaboratorCount(data.document.collaboratorCount);
                }
                lastSyncedSigRef.current = buildCloudSyncSignature(
                  loadedDoc as unknown as Record<string, unknown>
                );
                dispatch({ type: 'createDoc', doc: loadedDoc });
                const roleMsg =
                  role === 'coauthor'
                    ? 'Collaborative workspace: editing as co-author (live sync enabled).'
                    : role === 'commenter'
                      ? 'Collaborative workspace: commenter access enabled.'
                      : `Loaded shared manuscript (read-only): ${loadedDoc.title}`;
                dispatch({ type: 'setBanner', text: roleMsg });
              }
            }
          )
          .catch(() => {
            // Ignore invalid share tokens.
          });
      } else if (requestedDocId) {
        const docUrl = inviteToken
          ? `/api/lab-notebook/documents/${encodeURIComponent(requestedDocId)}?invite=${encodeURIComponent(inviteToken)}`
          : `/api/lab-notebook/documents/${encodeURIComponent(requestedDocId)}`;
        const nextPath = `/notebook/${encodeURIComponent(requestedDocId)}${
          inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ''
        }`;
        void fetch(docUrl, { cache: 'no-store' })
          .then(async (res) => {
            if (res.status === 401 || res.status === 403) {
              const errBody = (await res.json().catch(() => ({}))) as { error?: string };
              const msg =
                errBody.error ||
                (res.status === 401
                  ? 'Sign in with an invited ConductScience account to open this private workspace.'
                  : 'This workspace is private. Only the owner and invited collaborators can open it.');
              setPrivateAccessGate({
                status: res.status as 401 | 403,
                message: msg,
                nextPath,
              });
              dispatch({ type: 'setBanner', text: msg });
              return null;
            }
            return res.ok ? res.json() : null;
          })
          .then(
            (
              data: {
                document?: {
                  id?: string;
                  shareToken?: string;
                  shareRole?: 'private' | CollaboratorRole;
                  effectiveRole?: CollaboratorRole;
                  collaboratorEmail?: string | null;
                  collaboratorCount?: number;
                  isOwner?: boolean;
                  versionRev?: number;
                  payload?: NotebookDocument;
                };
              } | null
            ) => {
              if (data?.document?.payload) {
                setPrivateAccessGate(null);
                const resolvedShareToken = data.document.shareToken || data.document.payload.shareToken || '';
                const isOwner = Boolean(data.document.isOwner);
                const role = data.document.effectiveRole || (isOwner ? 'coauthor' : 'viewer');
                const loadedDoc: NotebookDocument = {
                  ...stripClientSessionFields(data.document.payload as unknown as Record<string, unknown>) as unknown as NotebookDocument,
                  ...(resolvedShareToken ? { shareToken: resolvedShareToken } : {}),
                  ...(data.document.shareRole ? { shareRole: data.document.shareRole } : {}),
                  ...(!isOwner
                    ? {
                        isSharedWithMe: true,
                        sharedAccessRole: role,
                        ...(inviteToken ? { collaboratorInviteToken: inviteToken } : {}),
                      }
                    : {}),
                  ...(typeof data.document.versionRev === 'number'
                    ? { versionRev: data.document.versionRev }
                    : {}),
                };
                if (!isOwner && resolvedShareToken) {
                  setSharedSession({
                    docId: loadedDoc.id,
                    shareToken: resolvedShareToken,
                    inviteToken,
                    effectiveRole: role,
                    collaboratorEmail: data.document.collaboratorEmail ?? null,
                  });
                }
                if (typeof data.document.collaboratorCount === 'number') {
                  setCollaboratorCount(data.document.collaboratorCount);
                }
                lastSyncedSigRef.current = buildCloudSyncSignature(
                  loadedDoc as unknown as Record<string, unknown>
                );
                dispatch({ type: 'createDoc', doc: loadedDoc });
                if (!isOwner) {
                  const roleMsg =
                    role === 'coauthor'
                      ? 'Collaborative workspace: editing as co-author (live sync enabled).'
                      : role === 'commenter'
                        ? 'Collaborative workspace: commenter access enabled.'
                        : `Loaded shared manuscript (read-only): ${loadedDoc.title}`;
                  dispatch({ type: 'setBanner', text: roleMsg });
                }
              }
            }
          )
          .catch(() => {
            // Keep local hydration fallback on network failure.
          });
      }
    }

    const stored = loadStoredDocuments();
    if (stored.length > 0) {
      dispatch({ type: 'hydrateStored', stored, preferredDocId: requestedDocId });
    }

    const pendingHandoff = consumePendingNotebookHandoff();
    if (pendingHandoff) {
      dispatch({ type: 'createDoc', doc: pendingHandoff.document });
      dispatch({ type: 'setView', view: 'editor' });
      dispatch({ type: 'setBanner', text: pendingHandoff.banner });
    }

    // Do NOT auto-warm the GPU on page mount or background tab restore.
    // Warmup fires strictly when an active user explicitly selects the GPU LoRA engine.
    void fetch('/api/lab-notebook/billing', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: BillingEntitlementsState | null) => {
        if (data && typeof data.plan === 'string') {
          setBilling(data);
        }
      })
      .catch(() => {
        // Keep default Free entitlements offline.
      });

    if (seed.isSignedIn) {
      void fetch('/api/lab-notebook/documents', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              documents?: Array<{
                shareToken?: string;
                shareRole?: 'private' | CollaboratorRole;
                accessRole?: CollaboratorRole;
                collaboratorInviteToken?: string;
                isSharedWithMe?: boolean;
                versionRev?: number;
                payload?: NotebookDocument;
              }>;
            } | null
          ) => {
            const cloudDocs: NotebookDocument[] = [];
            for (const entry of data?.documents || []) {
              const payload = entry.payload;
              if (!payload || !payload.id || !payload.sections) continue;
              const token = entry.shareToken || payload.shareToken;
              cloudDocs.push({
                ...payload,
                ...(token ? { shareToken: token } : {}),
                ...(entry.shareRole ? { shareRole: entry.shareRole } : {}),
                ...(entry.isSharedWithMe
                  ? {
                      isSharedWithMe: true,
                      ...(entry.accessRole ? { sharedAccessRole: entry.accessRole } : {}),
                      ...(entry.collaboratorInviteToken
                        ? { collaboratorInviteToken: entry.collaboratorInviteToken }
                        : {}),
                    }
                  : {}),
                ...(typeof entry.versionRev === 'number' ? { versionRev: entry.versionRev } : {}),
              });
            }
            if (cloudDocs.length > 0) {
              const preferred = requestedDocIdRef.current
                ? cloudDocs.find((d) => d.id === requestedDocIdRef.current)
                : cloudDocs[0];
              if (preferred && !lastSyncedSigRef.current) {
                lastSyncedSigRef.current = buildCloudSyncSignature(
                  preferred as unknown as Record<string, unknown>
                );
              }
              dispatch({
                type: 'hydrateStored',
                stored: cloudDocs,
                preferredDocId: requestedDocIdRef.current || undefined,
              });
            }
            dispatch({ type: 'setCloudSyncStatus', status: 'synced' });
          }
        )
        .catch(() => {
          dispatch({ type: 'setCloudSyncStatus', status: 'local' });
        });
    }
  }, [seed.isSignedIn]);

  // Keep a dedicated per-paper URL (?doc=<id>) in the browser address bar for bookmarking and switching.
  useEffect(() => {
    if (typeof window === 'undefined' || !doc.id) return;
    const isUntouchedEmpty =
      doc.source === 'blank' &&
      doc.title === 'Untitled Research Manuscript' &&
      countDocumentWords(doc) === 0 &&
      doc.figures.length === 0 &&
      doc.tables.length === 0 &&
      doc.citations.length === 0;
    if (isUntouchedEmpty) return;
    try {
      const url = new URL(window.location.href);
      const existingShare = url.searchParams.get('share');
      if (existingShare && doc.shareToken && existingShare === doc.shareToken) return;
      const pathHasDocId = url.pathname.endsWith(`/${doc.id}`);
      if (pathHasDocId && !existingShare && !url.searchParams.has('doc')) return;
      if (url.searchParams.get('doc') === doc.id && !existingShare && !pathHasDocId) return;
      url.searchParams.delete('share');
      if (pathHasDocId) {
        url.searchParams.delete('doc');
      } else {
        url.searchParams.set('doc', doc.id);
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore restricted history APIs in test/sandbox contexts.
    }
  }, [doc]);

  // Auto-save documents to localStorage on change. It says so once when the browser has no room.
  const storageFullSaid = useRef(false);
  useEffect(() => {
    const kept = saveStoredDocuments(state.documents);
    if (!kept && !storageFullSaid.current) {
      dispatch({ type: 'setBanner', text: 'This browser has no room left, so your last changes are not kept here. Sign in to keep them in your account, or export your work.' });
    }
    storageFullSaid.current = !kept;
  }, [state.documents]);

  // Close the topbar Tools dropdown on outside click or Escape.
  useEffect(() => {
    if (!toolsMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setToolsMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolsMenuOpen]);

  // Close any open section header dropdown on outside click or Escape.
  useEffect(() => {
    if (!openSectionMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-section-menu="true"]')) return;
      setOpenSectionMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenSectionMenu(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openSectionMenu]);

  // Debounced cloud sync to pub-postgres for signed-in owners OR invited collaborative co-authors/commenters.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isSessionSharedCollab =
      sharedSession !== null &&
      sharedSession.docId === doc.id &&
      (sharedSession.effectiveRole === 'coauthor' || sharedSession.effectiveRole === 'commenter');
    const isListSharedCollab =
      Boolean(doc.isSharedWithMe && doc.shareToken) &&
      (doc.sharedAccessRole === 'coauthor' || doc.sharedAccessRole === 'commenter');
    const isActiveSharedCollab = isSessionSharedCollab || isListSharedCollab;
    const activeShareToken = isSessionSharedCollab
      ? sharedSession.shareToken
      : isListSharedCollab
        ? doc.shareToken || ''
        : '';
    const activeInviteToken = isSessionSharedCollab
      ? sharedSession.inviteToken
      : doc.collaboratorInviteToken;
    const activeCollabEmail = isSessionSharedCollab ? sharedSession.collaboratorEmail : undefined;
    if (doc.isSharedWithMe && !isActiveSharedCollab) return;
    if (!seed.isSignedIn && !isActiveSharedCollab) return;
    const isUntouchedEmpty =
      doc.source === 'blank' &&
      doc.title === 'Untitled Research Manuscript' &&
      countDocumentWords(doc) === 0 &&
      doc.figures.length === 0 &&
      doc.tables.length === 0 &&
      doc.citations.length === 0;
    if (isUntouchedEmpty) return;
    // Ignore revision-only/shareToken-only metadata echoes and client-only session fields
    // so hydrating or completing a save does not re-trigger another PUT.
    const sanitizedDoc = stripClientSessionFields(doc as unknown as Record<string, unknown>) as unknown as NotebookDocument;
    const contentSig = buildCloudSyncSignature(sanitizedDoc as unknown as Record<string, unknown>);
    if (contentSig === lastSyncedSigRef.current) return;
    const timer = window.setTimeout(() => {
      dispatch({ type: 'setCloudSyncStatus', status: 'syncing' });
      const syncUrl = isActiveSharedCollab
        ? `/api/lab-notebook/shared/${encodeURIComponent(activeShareToken)}`
        : `/api/lab-notebook/documents/${encodeURIComponent(doc.id)}`;
      const syncBody = isActiveSharedCollab
        ? {
            title: sanitizedDoc.title,
            payload: sanitizedDoc,
            ...(activeInviteToken ? { inviteToken: activeInviteToken } : {}),
            ...(activeCollabEmail ? { actorEmail: activeCollabEmail } : {}),
            ...(typeof doc.versionRev === 'number' ? { expectedRev: doc.versionRev } : {}),
          }
        : {
            document: sanitizedDoc,
            ...(typeof doc.versionRev === 'number' ? { expectedRev: doc.versionRev } : {}),
          };
      void fetch(syncUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(syncBody),
      })
        .then(async (res) => {
          if (res.status === 402 || res.status === 403) {
            dispatch({ type: 'setCloudSyncStatus', status: 'local' });
            return;
          }
          if (res.status === 409) {
            dispatch({ type: 'setCloudSyncStatus', status: 'local' });
            dispatch({
              type: 'setBanner',
              text: 'A co-author saved a newer version of this manuscript. Refresh before overwriting.',
            });
            return;
          }
          if (res.status === 503) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
          dispatch({
            type: 'setBanner',
            text:
              errData.error ||
              errData.message ||
              'AI writer is temporarily unavailable. Your draft was not altered; retry shortly.',
          });
          return null;
        }
        if (res.ok) {
            lastSyncedSigRef.current = contentSig;
            const json = (await res.json()) as { document?: { shareToken?: string; versionRev?: number } };
            if (
              (json.document?.shareToken && json.document.shareToken !== doc.shareToken) ||
              (typeof json.document?.versionRev === 'number' && json.document.versionRev !== doc.versionRev)
            ) {
              dispatch({
                type: 'setShareToken',
                token: json.document?.shareToken || doc.shareToken || '',
                versionRev: json.document?.versionRev,
              });
            }
            dispatch({ type: 'setCloudSyncStatus', status: 'synced' });
          }
        })
        .catch(() => {
          dispatch({ type: 'setCloudSyncStatus', status: 'local' });
        });
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [doc, seed.isSignedIn, sharedSession]);

  // Zero-GPU visibility sync: when returning to a background tab, pull newer co-author edits automatically.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isSharedActive = sharedSession !== null && sharedSession.docId === doc.id;
    if (!seed.isSignedIn && !isSharedActive) return;

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (isSharedActive && sharedSession) {
        const qs = sharedSession.inviteToken
          ? `?invite=${encodeURIComponent(sharedSession.inviteToken)}`
          : '';
        void fetch(`/api/lab-notebook/shared/${encodeURIComponent(sharedSession.shareToken)}${qs}`, {
          cache: 'no-store',
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { document?: { versionRev?: number; shareToken?: string; payload?: NotebookDocument } } | null) => {
            const remote = data?.document;
            if (
              remote?.payload &&
              typeof remote.versionRev === 'number' &&
              remote.versionRev > (doc.versionRev || 0)
            ) {
              const pulledDoc: NotebookDocument = {
                ...stripClientSessionFields(remote.payload as unknown as Record<string, unknown>) as unknown as NotebookDocument,
                shareToken: remote.shareToken || sharedSession.shareToken,
                isSharedWithMe: true,
                sharedAccessRole: sharedSession.effectiveRole,
                ...(sharedSession.inviteToken ? { collaboratorInviteToken: sharedSession.inviteToken } : {}),
                versionRev: remote.versionRev,
              };
              lastSyncedSigRef.current = buildCloudSyncSignature(
                pulledDoc as unknown as Record<string, unknown>
              );
              dispatch({
                type: 'hydrateStored',
                stored: [pulledDoc],
                preferredDocId: remote.payload.id,
              });
              dispatch({
                type: 'setBanner',
                text: `Synced newer co-author updates (rev ${remote.versionRev}).`,
              });
            }
          })
          .catch(() => {
            // Best-effort sync only.
          });
      } else if (seed.isSignedIn) {
        void fetch('/api/lab-notebook/documents', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (
              data: {
                documents?: Array<{ id?: string; shareToken?: string; versionRev?: number; payload?: NotebookDocument }>;
              } | null
            ) => {
              const match = (data?.documents || []).find(
                (entry) => entry.payload?.id === doc.id || entry.id === doc.id
              );
              if (
                match?.payload &&
                typeof match.versionRev === 'number' &&
                match.versionRev > (doc.versionRev || 0)
              ) {
                const pulledDoc: NotebookDocument = {
                  ...stripClientSessionFields(match.payload as unknown as Record<string, unknown>) as unknown as NotebookDocument,
                  ...(match.shareToken ? { shareToken: match.shareToken } : {}),
                  versionRev: match.versionRev,
                };
                lastSyncedSigRef.current = buildCloudSyncSignature(
                  pulledDoc as unknown as Record<string, unknown>
                );
                dispatch({
                  type: 'hydrateStored',
                  stored: [pulledDoc],
                  preferredDocId: doc.id,
                });
                dispatch({
                  type: 'setBanner',
                  text: `Synced newer collaborator changes (rev ${match.versionRev}).`,
                });
              }
            }
          )
          .catch(() => {
            // Best-effort sync only.
          });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [doc.id, doc.versionRev, seed.isSignedIn, sharedSession]);

  // Fetch per-ISSN Style DNA whenever target journal, piece type, or author exemplar changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch('/api/lab-notebook/writers/style-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issn: selectedImprint.issn,
          journalName: selectedImprint.title,
          publisherFamily: selectedImprint.policyId || selectedImprint.figurePresetId,
          pieceType: activeWriterPiece,
          authorExemplarExcerpts: doc.authorExemplars ? [doc.authorExemplars] : undefined,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { styleDna?: StyleDnaProfile } | null) => {
          if (data?.styleDna) setStyleDna(data.styleDna);
        })
        .catch(() => {});
    }, 220);
    return () => window.clearTimeout(timer);
  }, [selectedImprint, activeWriterPiece, doc.authorExemplars]);

  // Run lightweight Verifier bleed + Tier-0 HIPAA PHI scan across active manuscript sections
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch('/api/lab-notebook/verifier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sections: doc.sections,
          factLedger: doc.factLedger ?? null,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              sectionIssues?: Array<{ message: string }>;
              phiWarnings?: Array<{ message: string }>;
            } | null
          ) => {
            const bleedCount = data?.sectionIssues?.length ?? 0;
            const phiCount = data?.phiWarnings?.length ?? 0;
            if (bleedCount > 0 || phiCount > 0) {
              setVerifierSummary({
                bleedCount,
                phiCount,
                leadMessage:
                  data?.phiWarnings?.[0]?.message ||
                  data?.sectionIssues?.[0]?.message ||
                  'Verifier noticed a section boundary or PHI warning.',
              });
            } else {
              setVerifierSummary(null);
            }
          }
        )
        .catch(() => {});
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [doc.sections, doc.factLedger]);

  const callAiRich = useCallback(
    async (
      section: SectionKey,
      prompt: string,
      variantIndex = 0,
      extra?: {
        mode?:
          | 'continue'
          | 'chat'
          | 'copyedit'
          | 'rewrite'
          | 'inline-comment'
          | 'pre-submission-review'
          | 'evaluator-critique'
          | 'judge-critique'
          | 'conjecture-outcome'
          | 'restyle'
          | 'equalize-esl'
          | 'journal-pivot'
          | 'story-angles'
          | 'story-rewrite'
          | 'cover-letter';
        rewriteAction?: 'paraphrase' | 'shorten' | 'scientific' | 'cite-claim';
        selectedText?: string;
        fullManuscript?: string;
        targetJournalName?: string;
        writerJournalFamily?: string;
        writerPieceType?: string;
        personalizedBrief?: PersonalizedWriterBrief | null;
        storyAngle?: Partial<StoryAngleOption>;
        threadHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
      }
    ): Promise<{
      text: string;
      edits?: SuggestedEditItem[];
      inlineComment?: { reply: string; proposedReplacement: string | null };
      storyAngles?: StoryAngleOption[];
      evaluatorCritique?: EvaluatorCritiqueResult;
      verification?: DiffVerificationBadgeState;
      engineLabel?: string;
    } | null> => {
      try {
        const res = await fetch('/api/lab-notebook/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: extra?.mode || 'chat',
            preferredEngine: doc.preferredWriterEngine || 'auto',
            writerDestination: doc.writerDestination || 'journal',
            personalizedBrief: extra?.personalizedBrief ?? doc.personalizedBrief ?? undefined,
            activeVoiceProfile: doc.activeVoiceProfile ?? undefined,
            zeroEgressOnly: Boolean(doc.zeroEgressOnly),
            apparatusPackets: (doc.equipmentItems || []).slice(0, 8).map((eq) => ({
              sku: eq.sku,
              name: eq.name,
              category: eq.category,
              specs: eq.specs,
              storeUrl: eq.storeUrl,
              sourceZone: 'zone-a-readonly' as const,
            })),
            rewriteAction: extra?.rewriteAction,
            selectedText: extra?.selectedText,
            fullManuscript: extra?.fullManuscript,
            storyAngle: extra?.storyAngle,
            sectionsMap: doc.sections,
            tablesSummary: (doc.tables || [])
              .slice(0, 4)
              .map((t) => `${t.title}: ${t.columns.join(' | ')} (${t.rows.length} rows)`)
              .join('\n'),
            targetJournalName: extra?.targetJournalName || selectedImprint.title,
            targetJournalIssn: selectedImprint.issn,
            writerJournalFamily: extra?.writerJournalFamily || doc.writerJournalFamily || 'default',
            writerPieceType: extra?.writerPieceType || doc.writerPieceType || doc.format,
            factLedger: doc.factLedger ?? undefined,
            styleDna: styleDna ?? undefined,
            authorExemplarExcerpts: doc.authorExemplars ? [doc.authorExemplars] : undefined,
            title: doc.title,
            track: doc.track,
            checklistName: doc.checklistName,
            format: doc.format,
            section,
            sectionText: doc.sections[section],
            abstractText: doc.sections.abstract,
            prompt,
            variantIndex,
            citations: doc.citations,
            checklistItems: doc.checklistItems,
            pdfSources: (doc.pdfSources || []).map((s) => ({ name: s.name, excerpt: s.excerpt })),
            history: extra?.threadHistory || state.chatMessages.slice(-6),
          }),
        });
        if (res.status === 402) {
          const errData = (await res.json()) as {
            error?: string;
            used?: number;
            limit?: number;
            requiredTier?: 'pro' | 'researcher_plus';
          };
          setBilling((prev) => ({
            ...prev,
            aiDailyUsed: errData.used ?? prev.aiDailyUsed,
          }));
          openUpgradeModal(
            errData.error || 'Additional monthly AI writing & Custom Journal Writer units',
            errData.requiredTier || 'pro'
          );
          return null;
        }
        if (res.status === 503) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
          dispatch({
            type: 'setBanner',
            text:
              errData.error ||
              errData.message ||
              'AI writer is temporarily unavailable. Your draft was not altered; retry shortly.',
          });
          return null;
        }
        if (res.ok) {
          const data = (await res.json()) as {
            text?: string;
            edits?: SuggestedEditItem[];
            inlineComment?: { reply: string; proposedReplacement: string | null };
            storyAngles?: StoryAngleOption[];
            evaluatorCritique?: EvaluatorCritiqueResult;
            verification?: DiffVerificationBadgeState;
            engineLabel?: string;
            quota?: { used?: number; limit?: number | null };
          };
          if (data.quota && typeof data.quota.used === 'number') {
            setBilling((prev) => ({
              ...prev,
              aiDailyUsed: data.quota?.used ?? prev.aiDailyUsed,
            }));
          }
          if (
            data.text ||
            Array.isArray(data.edits) ||
            data.inlineComment ||
            Array.isArray(data.storyAngles) ||
            data.evaluatorCritique
          ) {
            return {
              text: data.text || data.inlineComment?.reply || '',
              ...(Array.isArray(data.edits) ? { edits: data.edits } : {}),
              ...(data.inlineComment ? { inlineComment: data.inlineComment } : {}),
              ...(Array.isArray(data.storyAngles) ? { storyAngles: data.storyAngles } : {}),
              ...(data.evaluatorCritique ? { evaluatorCritique: data.evaluatorCritique } : {}),
              ...(data.verification ? { verification: data.verification } : {}),
              ...(data.engineLabel ? { engineLabel: data.engineLabel } : {}),
            };
          }
        }
      } catch {
        // The same words as any other answer that did not come.
      }
      dispatch({ type: 'setBanner', text: 'The AI is not available right now. Your draft was not changed. Try again in a few minutes.' });
      return null;
    },
    [doc, openUpgradeModal, selectedImprint, state.chatMessages, styleDna]
  );

  const callAi = useCallback(
    async (
      section: SectionKey,
      prompt: string,
      variantIndex = 0,
      extra?: {
        mode?: 'continue' | 'chat' | 'copyedit' | 'rewrite' | 'pre-submission-review' | 'restyle' | 'cover-letter';
        rewriteAction?: 'paraphrase' | 'shorten' | 'scientific' | 'cite-claim';
        selectedText?: string;
        fullManuscript?: string;
        targetJournalName?: string;
        writerJournalFamily?: string;
        writerPieceType?: string;
      }
    ): Promise<string | null> => {
      const res = await callAiRich(section, prompt, variantIndex, extra);
      return res ? res.text : null;
    },
    [callAiRich]
  );

  const handleContinue = useCallback(
    (section: SectionKey, variantIndex = 0) => {
      dispatch({ type: 'startGhost', section, variantIndex });
      const prompt = `Write the next concise, matter-of-fact biomedical paragraph (2 to 4 sentences) continuing the ${SECTION_LABELS[section]} section.`;
      void callAi(section, prompt, variantIndex, { mode: 'continue' }).then((text) => {
        if (text === null) {
          dispatch({ type: 'dismissGhost' });
          return;
        }
        dispatch({ type: 'resolveGhost', section, text, variantIndex });
      });
    },
    [callAi]
  );

  const handleRewriteSelection = useCallback(
    async (action: 'paraphrase' | 'shorten' | 'scientific' | 'cite-claim' | 'bold' | 'italic') => {
      if (!selection) return;
      if (action === 'bold') {
        dispatch({
          type: 'replaceSelection',
          section: selection.section,
          start: selection.start,
          end: selection.end,
          text: `**${selection.text}**`,
        });
        setSelection(null);
        return;
      }
      if (action === 'italic') {
        dispatch({
          type: 'replaceSelection',
          section: selection.section,
          start: selection.start,
          end: selection.end,
          text: `*${selection.text}*`,
        });
        setSelection(null);
        return;
      }
      if (action === 'cite-claim') {
        dispatch({ type: 'setActiveSection', section: selection.section });
        dispatch({ type: 'openRight', tab: 'papers' });
        const query = selection.text
          .replace(/[^a-zA-Z0-9\s-]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 3)
          .slice(0, 5)
          .join(' ');
        if (query) {
          dispatch({ type: 'setPaperQuery', value: query });
          dispatch({ type: 'startPaperSearch' });
          void searchMainSiteLibrary(query).then(({ results, provider }) => {
            dispatch({ type: 'resolvePaperSearch', results, provider });
          });
        }
        setSelection(null);
        return;
      }

      setRewriteLoading(true);
      const rewritten = await callAi(selection.section, `Rewrite selected text (${action}).`, 0, {
        mode: 'rewrite',
        rewriteAction: action,
        selectedText: selection.text,
      });
      setRewriteLoading(false);
      if (rewritten) {
        const prior = { ...doc.sections };
        const secVal = doc.sections[selection.section] || '';
        const updatedSecVal =
          secVal.slice(0, selection.start) + rewritten + secVal.slice(selection.end);
        dispatch({
          type: 'replaceSelection',
          section: selection.section,
          start: selection.start,
          end: selection.end,
          text: rewritten,
        });
        recordManuscriptCommit({
          nextSections: { ...doc.sections, [selection.section]: updatedSecVal },
          priorSections: prior,
          message: `Highlight ${action} in ${SECTION_LABELS[selection.section]}`,
          source: 'highlight-rewrite',
        });
      }
      setSelection(null);
    },
    [callAi, doc.sections, recordManuscriptCommit, selection]
  );

  const currentCollaboratorLabel = useMemo(() => {
    const email = (sharedSession?.collaboratorEmail || '').trim().toLowerCase();
    if (email) {
      const matched = authorEntries.find((a) => (a.email || '').trim().toLowerCase() === email);
      if (matched?.name) return matched.name.split(',')[0].trim();
      return email.split('@')[0];
    }
    if (billing.reason === 'staff') {
      const ownerEntry = authorEntries.find((a) =>
        (a.email || '').trim().toLowerCase().endsWith('@conductscience.com')
      );
      if (ownerEntry?.name) return ownerEntry.name.split(',')[0].trim();
    }
    return seed.isSignedIn ? 'You' : 'Co-author';
  }, [authorEntries, billing.reason, seed.isSignedIn, sharedSession?.collaboratorEmail]);

  const handleOpenInlineCommentForSection = useCallback(
    (section: SectionKey, initialMode: InlineCommentMode = 'ai') => {
      if (selection && selection.section === section && selection.text.trim()) {
        setActiveCommentDraft({
          section,
          quotedText: selection.text,
          start: selection.start,
          end: selection.end,
          mode: initialMode,
        });
        setSelection(null);
        return;
      }
      const raw = (doc.sections[section] || '').trim();
      if (!raw) {
        dispatch({
          type: 'setBanner',
          text: `Write or highlight a passage in ${SECTION_LABELS[section]} to add a note, suggestion, or AI comment.`,
        });
        return;
      }
      const firstPara = raw.split(/\n\s*\n/)[0] || raw.slice(0, 320);
      setActiveCommentDraft({
        section,
        quotedText: firstPara.slice(0, 360),
        start: 0,
        end: Math.min(raw.length, 360),
        mode: initialMode,
      });
    },
    [doc.sections, selection]
  );

  const handleSubmitHumanNote = useCallback(
    (noteText: string) => {
      if (!activeCommentDraft) return;
      const nowIso = new Date().toISOString();
      const newThread: InlineWriterComment = {
        id: `ic-${Date.now()}`,
        section: activeCommentDraft.section,
        kind: 'note',
        quotedText: activeCommentDraft.quotedText,
        resolved: false,
        createdAt: nowIso,
        turns: [
          {
            id: `ict-${Date.now()}-n`,
            role: 'author',
            authorName: currentCollaboratorLabel,
            text: noteText,
            createdAt: nowIso,
          },
        ],
      };
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      dispatch({
        type: 'patchDocMeta',
        patch: { inlineComments: [newThread, ...existing] },
      });
      setActiveCommentDraft(null);
      dispatch({
        type: 'setBanner',
        text: `Added co-author note on ${SECTION_LABELS[activeCommentDraft.section]}.`,
      });
    },
    [activeCommentDraft, currentCollaboratorLabel, doc.inlineComments]
  );

  const handleSubmitHumanSuggestion = useCallback(
    (proposedText: string, noteText: string) => {
      if (!activeCommentDraft) return;
      const nowIso = new Date().toISOString();
      const newThread: InlineWriterComment = {
        id: `ic-${Date.now()}`,
        section: activeCommentDraft.section,
        kind: 'suggestion',
        quotedText: activeCommentDraft.quotedText,
        resolved: false,
        createdAt: nowIso,
        turns: [
          {
            id: `ict-${Date.now()}-s`,
            role: 'author',
            authorName: currentCollaboratorLabel,
            text: noteText || 'Suggested an edit for co-author review.',
            createdAt: nowIso,
            proposedReplacement: proposedText,
            applied: false,
            rejected: false,
          },
        ],
      };
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      dispatch({
        type: 'patchDocMeta',
        patch: { inlineComments: [newThread, ...existing] },
      });
      setActiveCommentDraft(null);
      dispatch({
        type: 'setBanner',
        text: `Posted tracked edit suggestion in ${SECTION_LABELS[activeCommentDraft.section]}.`,
      });
    },
    [activeCommentDraft, currentCollaboratorLabel, doc.inlineComments]
  );

  const handleReplyHumanComment = useCallback(
    (commentId: string, replyText: string) => {
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      const nowIso = new Date().toISOString();
      const updated = existing.map((c) =>
        c.id === commentId
          ? {
              ...c,
              turns: [
                ...c.turns,
                {
                  id: `ict-${Date.now()}-h`,
                  role: 'author' as const,
                  authorName: currentCollaboratorLabel,
                  text: replyText,
                  createdAt: nowIso,
                },
              ],
            }
          : c
      );
      dispatch({ type: 'patchDocMeta', patch: { inlineComments: updated } });
    },
    [currentCollaboratorLabel, doc.inlineComments]
  );

  const handleRejectCommentProposal = useCallback(
    (commentId: string, turnId: string) => {
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      const updated = existing.map((c) =>
        c.id === commentId
          ? {
              ...c,
              turns: c.turns.map((t) => (t.id === turnId ? { ...t, rejected: true } : t)),
            }
          : c
      );
      dispatch({ type: 'patchDocMeta', patch: { inlineComments: updated } });
      dispatch({ type: 'setBanner', text: 'Marked suggested edit as rejected.' });
    },
    [doc.inlineComments]
  );

  const handleSubmitNewInlineComment = useCallback(
    async (commentText: string) => {
      if (!activeCommentDraft) return;
      setCommentLoading(true);
      const { section, quotedText } = activeCommentDraft;
      const nowIso = new Date().toISOString();
      const res = await callAiRich(section, commentText, 0, {
        mode: 'inline-comment',
        selectedText: quotedText,
        targetJournalName: selectedImprint.title,
        writerJournalFamily: selectedImprint.writerFamily || activeWriterFamily,
        writerPieceType: activeWriterPiece,
      });
      setCommentLoading(false);
      // No reply: the page has said why, and the comment stays open to send again.
      const aiReply = res?.inlineComment?.reply || res?.text;
      if (!res || !aiReply) return;
      const proposed = res.inlineComment?.proposedReplacement ?? null;

      const newThread: InlineWriterComment = {
        id: `ic-${Date.now()}`,
        section,
        quotedText,
        resolved: false,
        createdAt: nowIso,
        journalTitle: selectedImprint.title,
        turns: [
          {
            id: `ict-${Date.now()}-u`,
            role: 'author',
            text: commentText,
            createdAt: nowIso,
          },
          {
            id: `ict-${Date.now()}-a`,
            role: 'ai-writer',
            text: aiReply,
            createdAt: new Date().toISOString(),
            engineLabel: res?.engineLabel,
            proposedReplacement: proposed,
            applied: false,
          },
        ],
      };

      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      dispatch({
        type: 'patchDocMeta',
        patch: { inlineComments: [newThread, ...existing] },
      });
      setActiveCommentDraft(null);
    },
    [activeCommentDraft, activeWriterFamily, activeWriterPiece, callAiRich, doc.inlineComments, selectedImprint]
  );

  const handleReplyInlineComment = useCallback(
    async (commentId: string, replyText: string) => {
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      const thread = existing.find((c) => c.id === commentId);
      if (!thread) return;

      setCommentReplyLoadingId(commentId);
      const threadHistory = thread.turns.map((t) => ({
        role: (t.role === 'author' ? 'user' : 'assistant') as 'user' | 'assistant',
        content:
          typeof t.proposedReplacement === 'string'
            ? `${t.text}\nProposed ${t.proposedReplacement === '' ? 'deletion of highlighted passage' : `text: ${t.proposedReplacement}`}`
            : t.text,
      }));
      const res = await callAiRich(thread.section, replyText, 0, {
        mode: 'inline-comment',
        selectedText: thread.quotedText,
        targetJournalName: selectedImprint.title,
        writerJournalFamily: selectedImprint.writerFamily || activeWriterFamily,
        writerPieceType: activeWriterPiece,
        threadHistory,
      });
      setCommentReplyLoadingId(null);
      const aiReply = res?.inlineComment?.reply || res?.text;
      if (!res || !aiReply) return;

      const nowIso = new Date().toISOString();
      const proposed = res.inlineComment?.proposedReplacement ?? null;

      const updated = existing.map((c) =>
        c.id === commentId
          ? {
              ...c,
              turns: [
                ...c.turns,
                {
                  id: `ict-${Date.now()}-u`,
                  role: 'author' as const,
                  text: replyText,
                  createdAt: nowIso,
                },
                {
                  id: `ict-${Date.now()}-a`,
                  role: 'ai-writer' as const,
                  text: aiReply,
                  createdAt: new Date().toISOString(),
                  engineLabel: res?.engineLabel,
                  proposedReplacement: proposed,
                  applied: false,
                },
              ],
            }
          : c
      );
      dispatch({ type: 'patchDocMeta', patch: { inlineComments: updated } });
    },
    [activeWriterFamily, activeWriterPiece, callAiRich, doc.inlineComments, selectedImprint]
  );

  const handleApplyCommentProposal = useCallback(
    (commentId: string, turnId: string, proposedText: string) => {
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      const thread = existing.find((c) => c.id === commentId);
      if (!thread) return;
      const prior = { ...doc.sections };
      const currentSecText = doc.sections[thread.section] || '';
      if (!currentSecText.includes(thread.quotedText)) {
        dispatch({
          type: 'setBanner',
          text: `The highlighted passage in ${SECTION_LABELS[thread.section]} changed since this comment opened. Copy or re-select to apply.`,
        });
        return;
      }
      const isDeletion = proposedText === '';
      const rawNextSecText = currentSecText.replace(thread.quotedText, proposedText);
      const nextSecText = isDeletion
        ? rawNextSecText
            .replace(/[ \t]{2,}/g, ' ')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n[ \t]+/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
        : rawNextSecText;
      dispatch({ type: 'updateSection', section: thread.section, value: nextSecText });

      const updatedComments = existing.map((c) =>
        c.id === commentId
          ? {
              ...c,
              quotedText: isDeletion ? c.quotedText : proposedText,
              turns: c.turns.map((t) => (t.id === turnId ? { ...t, applied: true } : t)),
            }
          : c
      );
      dispatch({ type: 'patchDocMeta', patch: { inlineComments: updatedComments } });

      const appliedTurn = thread.turns.find((t) => t.id === turnId);
      const isHumanSuggestion = thread.kind === 'suggestion';
      const commit = recordManuscriptCommit({
        nextSections: { ...doc.sections, [thread.section]: nextSecText },
        priorSections: prior,
        message: isDeletion
          ? `Deleted highlighted passage in ${SECTION_LABELS[thread.section]}`
          : isHumanSuggestion
            ? `Accepted co-author suggestion in ${SECTION_LABELS[thread.section]}`
            : `Applied AI Writer inline comment edit in ${SECTION_LABELS[thread.section]}`,
        source: 'inline-comment',
        journalTitle: thread.journalTitle || selectedImprint.title,
        engineLabel: isHumanSuggestion
          ? appliedTurn?.authorName || 'Co-author suggestion'
          : appliedTurn?.engineLabel || 'ConductScience AI Writer',
        methodSummary: isDeletion
          ? `Inline passage deletion in ${SECTION_LABELS[thread.section]}.`
          : isHumanSuggestion
            ? `Accepted tracked co-author suggestion in ${SECTION_LABELS[thread.section]}.`
            : `Inline comment targeted rewrite in ${SECTION_LABELS[thread.section]} (${thread.journalTitle || selectedImprint.title}).`,
      });
      dispatch({
        type: 'setBanner',
        text: isDeletion
          ? `Deleted highlighted passage in ${SECTION_LABELS[thread.section]} (commit ${commit.shortSha}).`
          : isHumanSuggestion
            ? `Accepted co-author suggestion in ${SECTION_LABELS[thread.section]} (commit ${commit.shortSha}).`
            : `Applied AI Writer edit in ${SECTION_LABELS[thread.section]} (commit ${commit.shortSha}).`,
      });
    },
    [doc.inlineComments, doc.sections, recordManuscriptCommit, selectedImprint.title]
  );

  const handleResolveInlineComment = useCallback(
    (commentId: string) => {
      const existing = Array.isArray(doc.inlineComments) ? doc.inlineComments : [];
      const updated = existing.map((c) => (c.id === commentId ? { ...c, resolved: true } : c));
      dispatch({ type: 'patchDocMeta', patch: { inlineComments: updated } });
    },
    [doc.inlineComments]
  );

  const runReviewableSectionTransform = useCallback(
    async (
      section: SectionKey,
      mode: 'restyle' | 'equalize-esl' | 'journal-pivot',
      actionLabel: string,
      customPrompt?: string
    ) => {
      if (!isResearcherPlus && (mode !== 'restyle' || activeWriterFamily !== 'default')) {
        openUpgradeModal(`${selectedImprint.title} (${actionLabel})`, 'researcher_plus');
        return;
      }
      const originalText = doc.sections[section];
      if (!originalText.trim()) {
        dispatch({
          type: 'setBanner',
          text: `Write or import text in ${SECTION_LABELS[section]} before running ${actionLabel}.`,
        });
        return;
      }
      setRestyleLoading(section);
      const result = await callAiRich(
        section,
        customPrompt ||
          `${actionLabel} for ${SECTION_LABELS[section]} targeting ${
            doc.writerDestination === 'personalized' && doc.personalizedBrief?.name
              ? doc.personalizedBrief.name
              : `${selectedImprint.title} (${activeWriterPiece})`
          }.`,
        0,
        {
          mode,
          targetJournalName: selectedImprint.title,
          writerJournalFamily: selectedImprint.writerFamily || activeWriterFamily,
          writerPieceType: activeWriterPiece,
        }
      );
      setRestyleLoading(null);
      if (result?.text) {
        const verification =
          result.verification || verifyClientDiffFallback(originalText, result.text);
        setPendingDiff({
          section,
          actionLabel,
          originalText,
          proposedText: result.text,
          engineLabel: result.engineLabel,
          verification,
        });
        dispatch({ type: 'openRight', tab: 'ai' });
        setStudioRole('writer');
      }
    },
    [activeWriterFamily, activeWriterPiece, callAiRich, doc.sections, isResearcherPlus, openUpgradeModal, selectedImprint]
  );

  const handleTrimSectionToLimit = useCallback(
    async (section: SectionKey, wordLimit: number) => {
      const originalText = doc.sections[section];
      if (!originalText.trim()) return;
      setRestyleLoading(section);
      const result = await callAiRich(
        section,
        `Tighten and compress this ${SECTION_LABELS[section]} section to strictly ${wordLimit} words or fewer for ${selectedImprint.title} (${activeWriterPiece}), preserving 100% of reported numbers, confidence intervals, p-values, equations, and [n] citations verbatim.`,
        0,
        {
          mode: 'restyle',
          targetJournalName: selectedImprint.title,
          writerJournalFamily: selectedImprint.writerFamily || activeWriterFamily,
          writerPieceType: activeWriterPiece,
        }
      );
      setRestyleLoading(null);
      if (result?.text) {
        const verification =
          result.verification || verifyClientDiffFallback(originalText, result.text);
        setPendingDiff({
          section,
          actionLabel: `Trim to ${wordLimit}w (${selectedImprint.iconMonogram})`,
          originalText,
          proposedText: result.text,
          engineLabel: result.engineLabel,
          verification,
        });
        dispatch({ type: 'openRight', tab: 'ai' });
        setStudioRole('writer');
      }
    },
    [activeWriterFamily, activeWriterPiece, callAiRich, doc.sections, selectedImprint]
  );

  const handleGenerateStoryAngles = useCallback(
    async (customFocus: string) => {
      setStoryAnglesLoading(true);
      const res = await callAiRich(
        state.activeSection,
        customFocus || 'Suggest 4 distinct, publication-ready narrative perspectives from my verified manuscript data.',
        0,
        {
          mode: 'story-angles',
          targetJournalName: selectedImprint.title,
          writerJournalFamily: selectedImprint.writerFamily || activeWriterFamily,
          writerPieceType: activeWriterPiece,
        }
      );
      setStoryAnglesLoading(false);
      if (res?.storyAngles && res.storyAngles.length > 0) {
        setStoryAngles(res.storyAngles);
        setStoryAnglesSummary(res.text || '');
        setStoryAnglesEngineLabel(res.engineLabel);
      } else if (res?.text) {
        setStoryAnglesSummary(res.text);
      }
    },
    [activeWriterFamily, activeWriterPiece, callAiRich, selectedImprint, state.activeSection]
  );

  const handleRewriteFullPaperFromStory = useCallback(
    async (angle: StoryAngleOption, customInstruction: string) => {
      const targetSections: SectionKey[] = (
        ['abstract', 'introduction', 'results', 'discussion', 'methods'] as SectionKey[]
      ).filter((key) => (doc.sections[key] || '').trim().length > 0);
      if (targetSections.length === 0) {
        dispatch({
          type: 'setBanner',
          text: 'Add text to at least one section before running a full-paper story rewrite.',
        });
        return;
      }

      const priorSections = { ...doc.sections };
      const nextSections: Record<SectionKey, string> = { ...doc.sections };
      let acceptedCount = 0;
      let preservedCount = 0;
      let lastEngine = storyAnglesEngineLabel || 'ConductScience AI Writer';

      setStoryRewriteProgress({
        active: true,
        angleLabel: angle.label,
        currentSection: targetSections[0],
        completedCount: 0,
        totalCount: targetSections.length,
        statusMessage: `Rewriting ${SECTION_LABELS[targetSections[0]]} around "${angle.label}"...`,
      });

      for (let i = 0; i < targetSections.length; i += 1) {
        const sec = targetSections[i];
        setStoryRewriteProgress({
          active: true,
          angleLabel: angle.label,
          currentSection: sec,
          completedCount: i,
          totalCount: targetSections.length,
          statusMessage: `Rewriting ${SECTION_LABELS[sec]} (${i + 1} of ${targetSections.length}) with numeric & citation lock...`,
        });

        const res = await callAiRich(
          sec,
          customInstruction || `Reframe ${SECTION_LABELS[sec]} around the "${angle.label}" story angle.`,
          0,
          {
            mode: 'story-rewrite',
            storyAngle: angle,
            targetJournalName: angle.recommendedJournal || selectedImprint.title,
            writerJournalFamily: angle.recommendedJournalFamily || selectedImprint.writerFamily || activeWriterFamily,
            writerPieceType: activeWriterPiece,
          }
        );

        // The page has said why. What was not rewritten stays as it was.
        if (!res) break;
        if (res?.engineLabel) lastEngine = res.engineLabel;
        if (res?.text && res.text.trim().length > 20) {
          const check = res.verification || verifyClientDiffFallback(priorSections[sec], res.text);
          const citesBroken =
            check.citationsOriginal > 0 && check.citationsPreserved < check.citationsOriginal;
          if (!citesBroken) {
            nextSections[sec] = res.text.trim();
            acceptedCount += 1;
          } else {
            preservedCount += 1;
          }
        } else {
          preservedCount += 1;
        }
      }

      if (acceptedCount === 0) {
        setStoryRewriteProgress({ active: false, angleLabel: '', currentSection: null, completedCount: 0, totalCount: targetSections.length, statusMessage: '' });
        if (preservedCount > 0) dispatch({ type: 'setBanner', text: 'Nothing was rewritten: each new version lost a citation or was too short. Your paper was not changed.' });
        return;
      }

      const nextTitle =
        angle.suggestedTitle && angle.suggestedTitle.trim().length > 5
          ? angle.suggestedTitle.trim()
          : doc.title;

      if (nextTitle !== doc.title) {
        dispatch({ type: 'updateTitle', value: nextTitle });
      }
      for (const sec of targetSections) {
        if (nextSections[sec] !== priorSections[sec]) {
          setSectionUndoStack((prev) => ({
            ...prev,
            [sec]: [...(prev[sec] || []), priorSections[sec]],
          }));
          dispatch({ type: 'updateSection', section: sec, value: nextSections[sec] });
        }
      }

      const commit = recordManuscriptCommit({
        nextSections,
        priorSections,
        nextTitle,
        message: `Story rewrite: ${angle.label} (${angle.recommendedJournal || selectedImprint.title})`,
        source: 'ai-writer',
        engineLabel: lastEngine,
        modelId: lastEngine,
        executionHost:
          lastEngine.includes('ConductScience Journal Writer') || lastEngine.includes('GPU LoRA')
            ? 'ConductScience Dedicated GPU Host (Private)'
            : lastEngine.includes('Gemini')
              ? 'Google Gemini API'
              : 'ConductScience Cloud API',
        methodSummary: `Full-manuscript ConductStory rewrite around "${angle.label}" (${angle.coreThesis.slice(0, 140)}).`,
        verificationSummary: `${acceptedCount}/${targetSections.length} sections rewritten (${preservedCount} preserved under strict citation/numeric lock).`,
      });

      setStoryRewriteProgress({
        active: false,
        angleLabel: '',
        currentSection: null,
        completedCount: targetSections.length,
        totalCount: targetSections.length,
        statusMessage: '',
      });
      setStoryAnglesOpen(false);
      dispatch({
        type: 'setBanner',
        text: `Rewrote ${acceptedCount}/${targetSections.length} sections around "${angle.label}" (commit ${commit.shortSha} with automated diff notes saved in History).`,
      });
    },
    [
      activeWriterFamily,
      activeWriterPiece,
      callAiRich,
      doc.sections,
      doc.title,
      recordManuscriptCommit,
      selectedImprint,
      storyAnglesEngineLabel,
    ]
  );

  const handleRestyleSection = useCallback(
    async (section: SectionKey) => {
      await runReviewableSectionTransform(section, 'restyle', `${selectedImprint.iconMonogram} Restyle`);
    },
    [runReviewableSectionTransform, selectedImprint.iconMonogram]
  );

  const handleAcceptPendingDiff = useCallback(() => {
    if (!pendingDiff) return;
    const sec = pendingDiff.section;
    const prevText = doc.sections[sec];
    const prior = { ...doc.sections };
    setSectionUndoStack((prev) => ({
      ...prev,
      [sec]: [...(prev[sec] || []), prevText],
    }));
    dispatch({ type: 'updateSection', section: sec, value: pendingDiff.proposedText });
    const engineSuffix = pendingDiff.engineLabel ? ` via ${pendingDiff.engineLabel}` : '';
    const commit = recordManuscriptCommit({
      nextSections: { ...doc.sections, [sec]: pendingDiff.proposedText },
      priorSections: prior,
      message: `${pendingDiff.actionLabel} in ${SECTION_LABELS[sec]}${engineSuffix}`,
      source: 'ai-writer',
      engineLabel: pendingDiff.engineLabel || 'ConductScience AI Writer',
      modelId: pendingDiff.engineLabel || undefined,
      executionHost:
        pendingDiff.engineLabel?.includes('ConductScience Journal Writer') ||
        pendingDiff.engineLabel?.includes('GPU LoRA')
          ? 'ConductScience Dedicated GPU Host (Private)'
          : pendingDiff.engineLabel?.includes('Gemini')
            ? 'Google Gemini API'
            : 'ConductScience Cloud API',
      methodSummary: `${pendingDiff.actionLabel} applied to ${SECTION_LABELS[sec]} formatted to ${selectedImprint.title} journal rules.`,
      verificationSummary: pendingDiff.verification
        ? `${pendingDiff.verification.passed ? 'Verifier passed' : 'Verifier flagged'}; ${pendingDiff.verification.citationsPreserved} citations & ${pendingDiff.verification.equationsPreserved} equations preserved.`
        : undefined,
    });
    dispatch({
      type: 'setBanner',
      text: `Accepted verified ${pendingDiff.actionLabel} into ${SECTION_LABELS[sec]} (commit ${commit.shortSha} saved in History).`,
    });
    setPendingDiff(null);
  }, [doc.sections, pendingDiff, recordManuscriptCommit]);

  const handleUndoSectionChange = useCallback(
    (section: SectionKey) => {
      const stack = sectionUndoStack[section] || [];
      if (stack.length === 0) return;
      const previous = stack[stack.length - 1];
      setSectionUndoStack((prev) => ({
        ...prev,
        [section]: stack.slice(0, -1),
      }));
      dispatch({ type: 'updateSection', section, value: previous });
      dispatch({
        type: 'setBanner',
        text: `Restored previous ${SECTION_LABELS[section]} version.`,
      });
    },
    [sectionUndoStack]
  );

  const handleDraftCoverLetter = useCallback(
    async (journal: JournalStoreItem): Promise<string> => {
      const letter = await callAi(
        'abstract',
        `Draft a concise, high-impact editor cover letter submitting this manuscript to ${journal.name}.`,
        0,
        {
          mode: 'cover-letter',
          targetJournalName: journal.name,
          writerJournalFamily: journal.writerFamilyId,
          writerPieceType: 'cover-letter',
        }
      );
      return letter ?? '';
    },
    [callAi]
  );

  const handleRunPeerReview = useCallback(async () => {
    if (!isPro) {
      openProModal('AI Pre-Submission Peer-Review Simulator');
      return;
    }
    dispatch({ type: 'setReviewResult', text: '', loading: true });
    const full = buildManuscriptMarkdown(doc);
    const critique = await callAi(
      'methods',
      'Run a thorough pre-submission peer review and return 3 concrete improvements.',
      0,
      { mode: 'pre-submission-review', fullManuscript: full }
    );
    dispatch({
      type: 'setReviewResult',
      text: critique || 'The AI is not available right now, so there is no review. Try again in a few minutes.',
      loading: false,
    });
  }, [callAi, doc, isPro, openProModal]);

  const handleUploadPdfSource = useCallback(
    async (file: File | null) => {
      if (!file) return;
      if (!isPro && (doc.pdfSources?.length ?? 0) >= FREE_PDF_SOURCE_LIMIT) {
        openProModal('Unlimited Source PDF Library uploads');
        return;
      }
      try {
        const extracted = await extractTextFromUploadedSource(file);
        dispatch({ type: 'addPdfSource', source: extracted });
      } catch {
        dispatch({ type: 'setBanner', text: `Could not read ${file.name}.` });
      }
    },
    [doc.pdfSources?.length, isPro, openProModal]
  );

  const handleCopyShareLink = useCallback(() => {
    if (!doc.shareToken) {
      dispatch({
        type: 'setBanner',
        text: seed.isSignedIn
          ? 'Syncing manuscript to cloud. Try Share again in a moment.'
          : 'Sign in to sync this manuscript to your account and generate a mentor share link.',
      });
      return;
    }
    const shareUrl = `${window.location.origin}/notebook?share=${encodeURIComponent(doc.shareToken)}`;
    void navigator.clipboard?.writeText(shareUrl);
    dispatch({ type: 'setBanner', text: `Copied mentor share link: ${shareUrl}` });
  }, [doc.shareToken, seed.isSignedIn]);

  const handleSearchPapers = useCallback((query: string) => {
    const clean = query.trim();
    if (!clean) return;
    dispatch({ type: 'startPaperSearch' });
    void searchMainSiteLibrary(clean).then(({ results, provider }) => {
      dispatch({
        type: 'resolvePaperSearch',
        results,
        provider,
        error:
          results.length === 0
            ? 'No matching papers found. Try broader medical terms or paste a DOI.'
            : '',
      });
    });
  }, []);

  const handleLookupDoi = useCallback((doi: string) => {
    dispatch({ type: 'setDoiLoading', loading: true });
    void lookupMainSiteDoi(doi).then((item) => {
      dispatch({ type: 'setDoiLoading', loading: false });
      if (!item) {
        dispatch({ type: 'setBanner', text: `Could not find metadata for DOI "${doi}".` });
        return;
      }
      dispatch({ type: 'insertCitation', item });
      dispatch({ type: 'setDoiInput', value: '' });
    });
  }, []);

  const handleSendChat = useCallback(
    (prompt: string, explicitMode?: 'chat' | 'copyedit') => {
      dispatch({
        type: 'pushChat',
        message: { id: `u-${Date.now()}`, role: 'user', content: prompt },
      });
      dispatch({ type: 'setChatInput', value: '' });
      dispatch({ type: 'setChatLoading', loading: true });
      void callAiRich(state.activeSection, prompt, 0, { mode: explicitMode || 'chat' }).then((reply) => {
        dispatch({ type: 'setChatLoading', loading: false });
        if (reply === null) return;
        dispatch({
          type: 'pushChat',
          message: {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: reply.text,
            targetSection: state.activeSection,
            ...(reply.edits ? { edits: reply.edits, appliedEditIds: [], dismissedEditIds: [] } : {}),
          },
        });
      });
    },
    [callAiRich, state.activeSection]
  );

  const insertCitationAtCursor = useCallback(
    (item: LibraryPaperResult) => {
      const target = state.activeSection === 'references' ? 'introduction' : state.activeSection;
      const pos = cursorMapRef.current[target];
      dispatch({
        type: 'insertCitation',
        item,
        cursorStart: pos?.start,
        cursorEnd: pos?.end,
      });
    },
    [state.activeSection]
  );

  // Keyboard shortcuts: Ctrl+K (Palette), Ctrl+S (Checkpoint Commit), Ctrl+Alt+M (AI Comment), Ctrl+Shift+H (History), Ctrl+J (Continue), Tab (Accept ghost), Esc (Dismiss).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'k') {
        event.preventDefault();
        dispatch({ type: 'setSearchModal', open: !state.showSearchModal });
      } else if ((event.metaKey || event.ctrlKey) && !event.shiftKey && key === 's') {
        event.preventDefault();
        handleSaveCheckpoint('Saved checkpoint (Ctrl+S)');
      } else if ((event.metaKey || event.ctrlKey) && (event.altKey || event.shiftKey) && key === 'm') {
        event.preventDefault();
        handleOpenInlineCommentForSection(selection?.section || state.activeSection);
      } else if ((event.metaKey || event.ctrlKey) && event.shiftKey && key === 'h') {
        event.preventDefault();
        setVersionHistoryOpen((v) => !v);
      } else if ((event.metaKey || event.ctrlKey) && key === 'j') {
        event.preventDefault();
        handleContinue(state.activeSection, (state.ghost?.variantIndex ?? -1) + 1);
      } else if (event.key === 'Tab' && state.ghost && !state.ghost.loading) {
        event.preventDefault();
        dispatch({ type: 'acceptGhost' });
      } else if (event.key === 'Escape') {
        if (state.showSearchModal) dispatch({ type: 'setSearchModal', open: false });
        else if (versionHistoryOpen) setVersionHistoryOpen(false);
        else if (state.showPreviewModal) dispatch({ type: 'setPreviewModal', open: false });
        else if (state.slashSection) dispatch({ type: 'setSlashSection', section: null });
        else if (state.ghost) dispatch({ type: 'dismissGhost' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.showSearchModal,
    state.showPreviewModal,
    state.slashSection,
    state.ghost,
    state.activeSection,
    selection,
    versionHistoryOpen,
    handleContinue,
    handleSaveCheckpoint,
    handleOpenInlineCommentForSection,
  ]);

  const jumpToSection = (section: SectionKey) => {
    dispatch({ type: 'setView', view: 'editor' });
    dispatch({ type: 'setActiveSection', section });
    window.setTimeout(() => {
      document.getElementById(`ln-sec-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const createWorkflowDoc = (kind: 'blank' | 'poster' | 'lit' | 'protocol' | 'datathon') => {
    const nextDoc = buildDocumentFromSeed({
      ...seed,
      source: kind === 'datathon' ? 'datathon' : 'blank',
      posterCode: '',
      title:
        kind === 'datathon'
          ? 'Auditing Public Clinical Datasets for Medical AI Safety'
          : kind === 'lit'
            ? 'Systematic Literature Review Draft'
            : kind === 'protocol'
              ? 'Study Protocol & Reporting Methods Draft'
              : kind === 'poster'
                ? 'Research Letter / Brief Report (800-1,200 words)'
                : 'Untitled Research Manuscript',
      track:
        kind === 'datathon'
          ? 'MD+ × AMSA Research Datathon'
          : kind === 'lit'
            ? 'Literature Review · PRISMA 2020'
            : kind === 'protocol'
              ? 'Study Protocol · STROBE'
              : 'ConductScience Lab Notebook',
      checklistName: kind === 'datathon' ? 'TRIPOD+AI' : kind === 'lit' ? 'PRISMA 2020' : 'STROBE',
      checklistFocus: [],
      doi: '',
      claimToken: '',
      background: '',
      methods: '',
      results: '',
      conclusions: '',
      structuredAbstract: '',
      question:
        kind === 'datathon'
          ? 'Which public clinical datasets contain hidden scanner-site leakage or missing analysis code?'
          : '',
    });
    if (kind === 'protocol') nextDoc.format = 'study-protocol';
    dispatch({ type: 'createDoc', doc: nextDoc });
    if (kind === 'lit') dispatch({ type: 'openRight', tab: 'papers' });
    if (kind === 'protocol') dispatch({ type: 'openRight', tab: 'checklist' });
  };

  const handleExportWord = () => {
    if (!isPro) {
      openProModal('Genuine Word (.docx) with embedded 600-DPI figures & Table 1');
      return;
    }
    void downloadRealDocx(doc);
    dispatch({ type: 'setBanner', text: 'Exported genuine Word (.docx) with embedded figures and tables.' });
  };

  const handleExportBlindedWord = () => {
    if (!isPro) {
      openProModal('Double-blind anonymized Word (.docx) export');
      return;
    }
    void downloadBlindedDocx(doc);
    dispatch({
      type: 'setBanner',
      text: 'Exported double-blind anonymized Word (.docx) with author and institutional identifiers redacted.',
    });
  };

  const handleExportBundleZip = () => {
    if (!isPro) {
      openProModal('Journal Submission Bundle (.zip)');
      return;
    }
    void downloadJournalSubmissionBundleZip(doc);
    dispatch({
      type: 'setBanner',
      text: 'Exported Journal Submission Bundle (.zip) with manuscript.docx, 600-DPI PNGs, SVGs, CSV tables, and checklist.',
    });
  };

  const handleExportMd = () => {
    triggerDownload(
      `${doc.posterCode || 'conductscience-manuscript'}.md`,
      buildManuscriptMarkdown(doc),
      'text/markdown;charset=utf-8'
    );
  };

  const submissionHref = buildMainSiteSubmissionHref(doc);
  const handlePrepareSubmissionHandoff = () => {
    saveSubmissionHandoffDraft(doc);
  };

  // --- ConductScience Notebook v1.0 Bench ELN State (Entries | Protocols | Inventory | Papers) ---
  type WorkspaceTopMode = 'entries' | 'protocols' | 'inventory' | 'papers';
  const ELN_LOCAL_KEY = 'cs.notebook.eln.v1';

  const defaultAuthorAccount = useMemo(
    () => ({
      account:
        seed.isSignedIn && doc.authorEntries?.[0]?.email
          ? doc.authorEntries[0].email.trim()
          : null,
      name: (doc.authors || seed.authors || 'Lab Researcher').split(',')[0].trim() || 'Lab Researcher',
    }),
    [doc.authorEntries, doc.authors, seed.authors, seed.isSignedIn]
  );

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceTopMode>('papers');
  const [elnProtocols, setElnProtocols] = useState<ProtocolTemplate[]>(() => [
    ...STARTER_PROTOCOL_TEMPLATES,
  ]);
  const [activeElnProtocolId, setActiveElnProtocolId] = useState<string>(
    STARTER_PROTOCOL_TEMPLATES[0].id
  );
  const [elnEntities, setElnEntities] = useState<RegistryEntity[]>(() =>
    buildDefaultRegistryEntities()
  );
  const [elnBoxes, setElnBoxes] = useState<StorageBox[]>(() => buildDefaultStorageBoxes());
  const [activeElnBoxFilter, setActiveElnBoxFilter] = useState<string | null>(null);
  const [elnEntries, setElnEntries] = useState<BenchEntry[]>(() => {
    const starter = instantiateProtocolToEntry({
      protocol: STARTER_PROTOCOL_TEMPLATES[0],
      scaleFactor: 1,
      author: {
        account: null,
        name: (seed.authors || 'Lab Researcher').split(',')[0].trim() || 'Lab Researcher',
      },
      projectSlug: 'hippocampal-synaptic-study',
      workDate: '2026-12-21',
      customTitle: 'CA1 Whole-Cell AMPA/NMDA EPSC Run 01',
    });
    return [
      {
        ...starter,
        bodyMarkdown:
          'Objective: Measure baseline AMPA/NMDA evoked EPSC amplitude in dorsal CA1 pyramidal neurons from @SAMP-0001 (@MICE-0001 cohort) perfused with oxygenated @CHEM-0001.\n\nObservations: Stable whole-cell configurations achieved across 4 cells with series resistance drift below 12%.',
        assayTables: [
          {
            id: 'tbl-ca1-epsc',
            code: 'ASSAY-1',
            title: 'CA1 Pyramidal Evoked EPSC Measurements',
            headers: ['Cell ID', 'Peak EPSC (pA)', 'SD (pA)', 'Rs (MOhm)', 'Included'],
            rows: [
              ['CA1-Cell-01', '184.5', '14.2', '13.4', 'Yes'],
              ['CA1-Cell-02', '212.0', '16.8', '11.9', 'Yes'],
              ['CA1-Cell-03', '196.2', '12.5', '14.8', 'Yes'],
              ['CA1-Cell-04', '142.8', '11.0', '15.2', 'Yes'],
            ],
          },
        ],
      },
    ];
  });
  const [activeElnEntryId, setActiveElnEntryId] = useState<string>('');
  const [showAllElnLedger, setShowAllElnLedger] = useState<boolean>(false);
  const [elnStatusFilter, setElnStatusFilter] = useState<'all' | 'draft' | 'signed' | 'witnessed'>(
    'all'
  );
  const [elnBlobBytesCache, setElnBlobBytesCache] = useState<Map<string, Uint8Array>>(
    () => new Map()
  );
  const elnImportInputRef = useRef<HTMLInputElement | null>(null);
  const elnHydratedRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlMode = sp.get('mode');
      if (
        urlMode === 'entries' ||
        urlMode === 'protocols' ||
        urlMode === 'inventory' ||
        urlMode === 'papers'
      ) {
        setWorkspaceMode(urlMode);
      }
      const urlEntry = sp.get('entry');
      if (urlEntry) {
        setActiveElnEntryId(urlEntry);
      }
    } catch {
      // Ignore malformed URL query
    }

    try {
      const raw = window.localStorage.getItem(ELN_LOCAL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          entries?: BenchEntry[];
          protocols?: ProtocolTemplate[];
          entities?: RegistryEntity[];
          boxes?: StorageBox[];
        };
        if (Array.isArray(parsed.entries) && parsed.entries.length > 0) {
          setElnEntries(parsed.entries);
        }
        if (Array.isArray(parsed.protocols) && parsed.protocols.length > 0) {
          setElnProtocols(parsed.protocols);
        }
        if (Array.isArray(parsed.entities) && parsed.entities.length > 0) {
          setElnEntities(parsed.entities);
        }
        if (Array.isArray(parsed.boxes) && parsed.boxes.length > 0) {
          setElnBoxes(parsed.boxes);
        }
      }
    } catch {
      // Ignore storage read restrictions
    }
    elnHydratedRef.current = true;

    if (!window.location.pathname.includes('notebook')) return;

    let cancelled = false;
    void Promise.all([
      fetch('/api/notebook/entries').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/notebook/protocols').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/notebook/registry/entities').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/notebook/registry/boxes').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([entriesRes, protosRes, entsRes, boxesRes]) => {
      if (cancelled) return;
      if (entriesRes && Array.isArray(entriesRes.entries) && entriesRes.entries.length > 0) {
        setElnEntries((prev) => {
          const byId = new Map(prev.map((e) => [e.id, e]));
          for (const rem of entriesRes.entries as BenchEntry[]) byId.set(rem.id, rem);
          return Array.from(byId.values()).sort((a, b) => b.workDate.localeCompare(a.workDate));
        });
      }
      if (protosRes && Array.isArray(protosRes.protocols) && protosRes.protocols.length > 0) {
        setElnProtocols((prev) => {
          const byId = new Map(prev.map((p) => [p.id, p]));
          for (const rem of protosRes.protocols as ProtocolTemplate[]) byId.set(rem.id, rem);
          return Array.from(byId.values());
        });
      }
      if (entsRes && Array.isArray(entsRes.entities) && entsRes.entities.length > 0) {
        setElnEntities((prev) => {
          const byCode = new Map(prev.map((e) => [e.code.toUpperCase(), e]));
          for (const rem of entsRes.entities as RegistryEntity[]) {
            byCode.set(rem.code.toUpperCase(), rem);
          }
          return Array.from(byCode.values());
        });
      }
      if (boxesRes && Array.isArray(boxesRes.boxes) && boxesRes.boxes.length > 0) {
        setElnBoxes((prev) => {
          const byCode = new Map(prev.map((b) => [b.code.toUpperCase(), b]));
          for (const rem of boxesRes.boxes as StorageBox[]) {
            byCode.set(rem.code.toUpperCase(), rem);
          }
          return Array.from(byCode.values());
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!elnHydratedRef.current || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        ELN_LOCAL_KEY,
        JSON.stringify({
          entries: elnEntries,
          protocols: elnProtocols,
          entities: elnEntities,
          boxes: elnBoxes,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [elnEntries, elnProtocols, elnEntities, elnBoxes]);

  const switchWorkspaceMode = useCallback((nextMode: WorkspaceTopMode) => {
    setWorkspaceMode(nextMode);
    setMobileNavOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname.includes('notebook')) {
      try {
        const url = new URL(window.location.href);
        if (nextMode === 'papers') {
          url.searchParams.delete('mode');
        } else {
          url.searchParams.set('mode', nextMode);
        }
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // Ignore history state errors
      }
    }
  }, []);

  const activeElnEntry = useMemo(
    () => elnEntries.find((e) => e.id === activeElnEntryId) ?? elnEntries[0] ?? null,
    [elnEntries, activeElnEntryId]
  );

  const activeElnProtocol = useMemo(
    () => elnProtocols.find((p) => p.id === activeElnProtocolId) ?? elnProtocols[0] ?? null,
    [elnProtocols, activeElnProtocolId]
  );

  const filteredRailEntries = useMemo(
    () =>
      elnEntries.filter((e) =>
        elnStatusFilter === 'all' ? true : e.state === elnStatusFilter
      ),
    [elnEntries, elnStatusFilter]
  );

  const syncEntryToServer = useCallback((entryToSave: BenchEntry) => {
    if (typeof window === 'undefined' || !window.location.pathname.includes('notebook')) return;
    void fetch(`/api/notebook/entries/${encodeURIComponent(entryToSave.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entry: entryToSave }),
    }).catch(() => null);
  }, []);

  const handleCreateBlankElnEntry = () => {
    const today = new Date().toISOString().slice(0, 10);
    const title = `Bench Experiment (${today})`;
    const created: BenchEntry = {
      format: ENTRY_FORMAT,
      id: generateUlid(),
      projectSlug: slugifyEntryTitle(doc.title || 'general-lab'),
      slug: slugifyEntryTitle(title),
      title,
      workDate: today,
      author: defaultAuthorAccount,
      template: 'blank-entry',
      tags: [],
      state: 'draft',
      currentVersion: 1,
      bodyMarkdown: 'Objective:\n\nProcedure & observations:\n',
      materials: [],
      assayTables: [],
      attachments: [],
      sequences: [],
      reactions: [],
      figures: [],
      versions: [],
      updatedAt: new Date().toISOString(),
    };
    setElnEntries((prev) => [created, ...prev]);
    setActiveElnEntryId(created.id);
    setShowAllElnLedger(false);
    switchWorkspaceMode('entries');
    syncEntryToServer(created);
  };

  const handleUpdateElnEntry = (updated: BenchEntry) => {
    const stamped: BenchEntry = { ...updated, updatedAt: new Date().toISOString() };
    setElnEntries((prev) => prev.map((e) => (e.id === stamped.id ? stamped : e)));
    syncEntryToServer(stamped);
  };

  const handleStoreElnBlobBytes = async (
    sha256: string,
    bytes: Uint8Array,
    fileName: string,
    mediaType: string
  ) => {
    setElnBlobBytesCache((prev) => {
      const next = new Map(prev);
      next.set(sha256, bytes);
      return next;
    });
    if (typeof window !== 'undefined' && window.location.pathname.includes('notebook')) {
      const outcome = await storeNotebookFile({ bytes, sha256, name: fileName, mediaType });
      if (outcome !== 'stored') {
        dispatch({
          type: 'setBanner',
          text: `${fileName} is only open in this tab. ${notStoredReason(outcome)}`,
        });
      }
    }
  };

  const handleSignActiveElnEntry = async () => {
    if (!activeElnEntry || activeElnEntry.state !== 'draft') return;
    try {
      const { entry: signed, versionRecord } = await signBenchEntry({
        entry: activeElnEntry,
        signer: defaultAuthorAccount,
      });
      const deductedEntities = applySignedEntryStockDeductions(
        signed,
        versionRecord.version,
        elnEntities
      );
      setElnEntities(deductedEntities);
      setElnEntries((prev) => prev.map((e) => (e.id === signed.id ? signed : e)));
      syncEntryToServer(signed);

      // Request zero-leakage RFC 3161 trusted timestamp over 32-byte sealHash when server is reachable
      if (typeof window !== 'undefined' && window.location.pathname.includes('notebook')) {
        const tsRes = await fetch(
          `/api/notebook/entries/${encodeURIComponent(signed.id)}/timestamp`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              version: versionRecord.version,
              sealHash: versionRecord.signEnvelope.sealHash,
            }),
          }
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

        if (tsRes?.entry) {
          setElnEntries((prev) =>
            prev.map((e) => (e.id === signed.id ? (tsRes.entry as BenchEntry) : e))
          );
        } else if (tsRes?.timestampRecord) {
          const tsRec = tsRes.timestampRecord as TimestampContractRecord;
          const authKind: 'external-rfc3161' | 'local-fallback' =
            tsRes.authority === 'external-rfc3161' ? 'external-rfc3161' : 'local-fallback';
          setElnEntries((prev) =>
            prev.map((e) => {
              if (e.id !== signed.id) return e;
              const nextVers = e.versions.map((v) =>
                v.version === versionRecord.version
                  ? {
                      ...v,
                      timestampRecord: tsRec,
                      timestampGenTimeIso:
                        (tsRes.genTimeIso as string | undefined) || new Date().toISOString(),
                      timestampAuthority: authKind,
                    }
                  : v
              );
              return { ...e, versions: nextVers };
            })
          );
        }
      }
      dispatch({
        type: 'setBanner',
        text: `Signed and locked ${signed.title} (v${versionRecord.version}, manifest SHA-256 ${versionRecord.manifestHash.slice(0, 12)}).`,
      });
    } catch (err) {
      dispatch({
        type: 'setBanner',
        text: err instanceof Error ? err.message : 'Unable to sign entry.',
      });
    }
  };

  const handleWitnessActiveElnEntry = async (witnessName: string, witnessEmail: string) => {
    if (!activeElnEntry) return;
    const { entry: witnessed } = await witnessBenchEntry({
      entry: activeElnEntry,
      witness: {
        account: witnessEmail.trim() || null,
        name: witnessName.trim(),
      },
    });
    setElnEntries((prev) => prev.map((e) => (e.id === witnessed.id ? witnessed : e)));
    if (typeof window !== 'undefined' && window.location.pathname.includes('notebook')) {
      void fetch(`/api/notebook/entries/${encodeURIComponent(witnessed.id)}/witness`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entry: witnessed }),
      }).catch(() => null);
    }
    dispatch({
      type: 'setBanner',
      text: `Recorded independent two-person witness countersignature by ${witnessName.trim()}.`,
    });
  };

  const handleAmendActiveElnEntry = (reason: string) => {
    if (!activeElnEntry) return;
    try {
      const amended = amendBenchEntry(activeElnEntry, reason);
      setElnEntries((prev) => prev.map((e) => (e.id === amended.id ? amended : e)));
      syncEntryToServer(amended);
      dispatch({
        type: 'setBanner',
        text: `Opened editable v${amended.currentVersion} amendment linked to v${amended.currentVersion - 1} manifest.`,
      });
    } catch (err) {
      dispatch({
        type: 'setBanner',
        text: err instanceof Error ? err.message : 'Unable to amend entry.',
      });
    }
  };

  const handleStartProtocolRun = (protocol: ProtocolTemplate, scaleFactor: number) => {
    const instantiated = instantiateProtocolToEntry({
      protocol,
      scaleFactor,
      author: defaultAuthorAccount,
      projectSlug: slugifyEntryTitle(doc.title || 'general-lab'),
    });
    setElnEntries((prev) => [instantiated, ...prev]);
    setActiveElnEntryId(instantiated.id);
    setShowAllElnLedger(false);
    switchWorkspaceMode('entries');
    syncEntryToServer(instantiated);
    dispatch({
      type: 'setBanner',
      text: `Started "${protocol.title}" run at ${scaleFactor}x reagent scale.`,
    });
  };

  const handleSaveNewProtocol = (created: ProtocolTemplate) => {
    setElnProtocols((prev) => [created, ...prev]);
    setActiveElnProtocolId(created.id);
    if (typeof window !== 'undefined' && window.location.pathname.includes('notebook')) {
      void fetch('/api/notebook/protocols', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protocol: created }),
      }).catch(() => null);
    }
    dispatch({ type: 'setBanner', text: `Saved reusable SOP "${created.title}".` });
  };

  const handlePromoteEntriesToPaper = (entriesToPromote: ReadonlyArray<BenchEntry>) => {
    if (entriesToPromote.length === 0) return;
    const promoted = promoteEntriesToManuscript({
      entries: entriesToPromote,
      manuscript: doc,
    });
    dispatch({
      type: 'patchDocMeta',
      patch: {
        sections: promoted.manuscript.sections,
        tables: promoted.manuscript.tables,
        figures: promoted.manuscript.figures,
      },
    });
    dispatch({ type: 'setView', view: 'editor' });
    dispatch({ type: 'setBanner', text: promoted.summaryBanner });
    switchWorkspaceMode('papers');
  };

  const handleExportElnArchive = async () => {
    try {
      const { zipBytes, fileName } = await exportProjectToElnZip({
        projectSlug: slugifyEntryTitle(doc.title || 'conductscience-notebook'),
        projectTitle: doc.title || 'ConductScience Notebook Project',
        entries: elnEntries,
        entities: elnEntities,
        blobBytesBySha256: elnBlobBytesCache,
      });
      const blob = new Blob([new Uint8Array(zipBytes)], {
        type: 'application/vnd.eln+zip',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      dispatch({
        type: 'setBanner',
        text: `Exported RO-Crate 1.1 .eln archive (${fileName}) with manifest and seal proofs.`,
      });
    } catch (err) {
      dispatch({
        type: 'setBanner',
        text: err instanceof Error ? err.message : 'Unable to export .eln archive.',
      });
    }
  };

  const handleImportElnArchive = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = await importElnOrCompetitorZip({
        zipBytes: bytes,
        archiveName: file.name,
        importer: defaultAuthorAccount,
        projectSlug: slugifyEntryTitle(doc.title || 'imported-lab'),
      });
      if (res.extractedBlobs.size > 0) {
        setElnBlobBytesCache((prev) => {
          const next = new Map(prev);
          for (const [sha, b] of res.extractedBlobs.entries()) next.set(sha, b);
          return next;
        });
      }
      if (res.entries.length > 0) {
        setElnEntries((prev) => [...res.entries, ...prev]);
        setActiveElnEntryId(res.entries[0].id);
        for (const importedEntry of res.entries) syncEntryToServer(importedEntry);
      }
      if (res.entities.length > 0) {
        setElnEntities((prev) => {
          const byCode = new Map(prev.map((e) => [e.code.toUpperCase(), e]));
          for (const ent of res.entities) byCode.set(ent.code.toUpperCase(), ent);
          return Array.from(byCode.values());
        });
      }
      setShowAllElnLedger(false);
      switchWorkspaceMode('entries');
      dispatch({ type: 'setBanner', text: res.summary });
    } catch (err) {
      dispatch({
        type: 'setBanner',
        text: err instanceof Error ? err.message : 'Unable to import .eln or ZIP archive.',
      });
    }
  };

  return (
    <div className={styles.shell}>
      {mobileNavOpen && (
        <div
          className={styles.mobileBackdrop}
          onClick={() => setMobileNavOpen(false)}
          aria-hidden='true'
        />
      )}
      {/* Alabaster Left Workspace Rail (slide-over drawer below 1024px) */}
      <aside
        className={[
          styles.sidebar,
          state.sidebarCollapsed ? styles.sidebarCollapsed : '',
          mobileNavOpen ? styles.sidebarMobileOpen : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label='ConductScience Lab Notebook navigation'
      >
        <div className={styles.sidebarTop}>
          {!state.sidebarCollapsed && (
            <span className={styles.railTitle}>Workspace</span>
          )}
          <button
            type='button'
            className={`${styles.collapseBtn} ${styles.desktopOnlyCollapse}`}
            onClick={() => dispatch({ type: 'toggleSidebar' })}
            aria-label={state.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {state.sidebarCollapsed ? '»' : '«'}
          </button>
          <button
            type='button'
            className={`${styles.collapseBtn} ${styles.mobileOnlyClose}`}
            onClick={() => setMobileNavOpen(false)}
            aria-label='Close workspace menu'
          >
            ×
          </button>
        </div>

        {(!state.sidebarCollapsed || mobileNavOpen) && (
          <>
            <button
              type='button'
              className={styles.searchPill}
              onClick={() => {
                setMobileNavOpen(false);
                dispatch({ type: 'setSearchModal', open: true });
              }}
            >
              <span className={styles.navIcon} aria-hidden='true'>⌕</span>
              <span className={styles.searchLabel}>Search</span>
              <kbd className={styles.kbd}>Ctrl K</kbd>
            </button>

            <div
              role='tablist'
              aria-label='Notebook workspace mode'
              className={elnStyles.modeSegment}
            >
              <button
                type='button'
                role='tab'
                aria-selected={workspaceMode === 'entries'}
                className={`${elnStyles.modeBtn} ${
                  workspaceMode === 'entries' ? elnStyles.modeBtnActive : ''
                }`}
                onClick={() => switchWorkspaceMode('entries')}
              >
                Entries
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={workspaceMode === 'protocols'}
                className={`${elnStyles.modeBtn} ${
                  workspaceMode === 'protocols' ? elnStyles.modeBtnActive : ''
                }`}
                onClick={() => switchWorkspaceMode('protocols')}
              >
                Protocols
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={workspaceMode === 'inventory'}
                className={`${elnStyles.modeBtn} ${
                  workspaceMode === 'inventory' ? elnStyles.modeBtnActive : ''
                }`}
                onClick={() => switchWorkspaceMode('inventory')}
              >
                Inventory
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={workspaceMode === 'papers'}
                className={`${elnStyles.modeBtn} ${
                  workspaceMode === 'papers' ? elnStyles.modeBtnActive : ''
                }`}
                onClick={() => switchWorkspaceMode('papers')}
              >
                Papers
              </button>
            </div>

            <input
              ref={elnImportInputRef}
              type='file'
              accept='.eln,.zip,application/zip,application/vnd.eln+zip'
              hidden
              aria-label='Import .eln RO-Crate or Benchling ZIP archive'
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                if (file) void handleImportElnArchive(file);
                event.currentTarget.value = '';
              }}
            />

            {workspaceMode === 'entries' && (
              <div className={elnStyles.railSection}>
                <button
                  type='button'
                  className={styles.newBtn}
                  style={{ margin: 0 }}
                  onClick={handleCreateBlankElnEntry}
                >
                  <span className={styles.plusRing} aria-hidden='true'>+</span>
                  <span>New entry</span>
                </button>
                <button
                  type='button'
                  className={styles.importBtn}
                  style={{ margin: 0 }}
                  onClick={() => elnImportInputRef.current?.click()}
                >
                  <span className={styles.navIcon} aria-hidden='true'>⇪</span>
                  <span>Import .eln or .zip</span>
                </button>
                <select
                  aria-label='Filter entries by status'
                  className={elnStyles.railFilterSelect}
                  value={elnStatusFilter}
                  onChange={(e) =>
                    setElnStatusFilter(
                      e.target.value as 'all' | 'draft' | 'signed' | 'witnessed'
                    )
                  }
                >
                  <option value='all'>All entries ({elnEntries.length})</option>
                  <option value='draft'>Drafts</option>
                  <option value='signed'>Signed</option>
                  <option value='witnessed'>Witnessed</option>
                </select>

                <div className={elnStyles.railGroupHeading}>Chronological Log</div>
                {filteredRailEntries.map((item) => {
                  const isActive = !showAllElnLedger && activeElnEntry?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type='button'
                      className={`${elnStyles.railEntryRow} ${
                        isActive ? elnStyles.railEntryRowActive : ''
                      }`}
                      onClick={() => {
                        setActiveElnEntryId(item.id);
                        setShowAllElnLedger(false);
                        setMobileNavOpen(false);
                      }}
                    >
                      <span className={elnStyles.railEntryTitle}>{item.title}</span>
                      <span className={elnStyles.railEntryMeta}>
                        <span>{item.workDate}</span>
                        <span className={item.state !== 'draft' ? elnStyles.verifiedText : ''}>
                          {item.state === 'witnessed'
                            ? `v${item.currentVersion} Witnessed`
                            : item.state === 'signed'
                              ? `v${item.currentVersion} Signed`
                              : 'Draft'}
                        </span>
                      </span>
                    </button>
                  );
                })}

                <div style={{ marginTop: 'auto', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <button
                    type='button'
                    className={styles.importBtn}
                    style={{ margin: 0 }}
                    onClick={() => {
                      setShowAllElnLedger((v) => !v);
                      setMobileNavOpen(false);
                    }}
                  >
                    <span>All entries ledger ({elnEntries.length})</span>
                  </button>
                  <button
                    type='button'
                    className={styles.importBtn}
                    style={{ margin: 0 }}
                    onClick={() => void handleExportElnArchive()}
                  >
                    <span>Export .eln archive</span>
                  </button>
                </div>
              </div>
            )}

            {workspaceMode === 'protocols' && (
              <div className={elnStyles.railSection}>
                {activeElnProtocol && (
                  <button
                    type='button'
                    className={styles.newBtn}
                    style={{ margin: 0 }}
                    onClick={() => handleStartProtocolRun(activeElnProtocol, 1)}
                  >
                    <span className={styles.plusRing} aria-hidden='true'>+</span>
                    <span>Run selected SOP</span>
                  </button>
                )}
                <div className={elnStyles.railGroupHeading}>
                  Protocol Library ({elnProtocols.length})
                </div>
                {elnProtocols.map((proto) => {
                  const isActive = activeElnProtocol?.id === proto.id;
                  return (
                    <button
                      key={proto.id}
                      type='button'
                      className={`${elnStyles.railEntryRow} ${
                        isActive ? elnStyles.railEntryRowActive : ''
                      }`}
                      onClick={() => {
                        setActiveElnProtocolId(proto.id);
                        setMobileNavOpen(false);
                      }}
                    >
                      <span className={elnStyles.railEntryTitle}>{proto.title}</span>
                      <span className={elnStyles.railEntryMeta}>
                        <span>{proto.category}</span>
                        <span>v{proto.version}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {workspaceMode === 'inventory' && (
              <div className={elnStyles.railSection}>
                <button
                  type='button'
                  className={`${elnStyles.railEntryRow} ${
                    activeElnBoxFilter === null ? elnStyles.railEntryRowActive : ''
                  }`}
                  onClick={() => {
                    setActiveElnBoxFilter(null);
                    setMobileNavOpen(false);
                  }}
                >
                  <span className={elnStyles.railEntryTitle}>All registered items</span>
                  <span className={elnStyles.railEntryMeta}>
                    <span>Workspace registry</span>
                    <span>{elnEntities.length}</span>
                  </span>
                </button>

                <div className={elnStyles.railGroupHeading}>Freezer Cryoboxes</div>
                {elnBoxes.map((box) => {
                  const isActive = activeElnBoxFilter === box.code;
                  return (
                    <button
                      key={box.id}
                      type='button'
                      className={`${elnStyles.railEntryRow} ${
                        isActive ? elnStyles.railEntryRowActive : ''
                      }`}
                      onClick={() => {
                        setActiveElnBoxFilter(box.code);
                        setMobileNavOpen(false);
                      }}
                    >
                      <span className={elnStyles.railEntryTitle}>{box.title}</span>
                      <span className={elnStyles.railEntryMeta}>
                        <span>{box.freezerName}</span>
                        <span>
                          {box.slots.length}/{box.rows * box.cols}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {workspaceMode === 'papers' && (
              <>
            <button
              type='button'
              className={styles.newBtn}
              onClick={() => {
                setMobileNavOpen(false);
                createWorkflowDoc('blank');
              }}
            >
              <span className={styles.plusRing} aria-hidden='true'>+</span>
              <span>New</span>
            </button>

            <input
              ref={labItemInputRef}
              type='file'
              accept='.pdf,.docx,.md,.markdown,.tex,.txt,.csv,.tsv,.zip,application/pdf,application/zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,text/markdown,text/plain'
              hidden
              aria-label='Import manuscript draft (.pdf, .docx, .md, .tex) or dataset (.csv, .labitem.zip)'
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                void handleImportUniversalFile(file);
                event.currentTarget.value = '';
              }}
            />
            <button
              type='button'
              className={styles.importBtn}
              aria-label='Import .pdf, .docx, .tex, .csv, or Import .labitem.zip'
              onClick={() => {
                setMobileNavOpen(false);
                labItemInputRef.current?.click();
              }}
            >
              <span className={styles.navIcon} aria-hidden='true'>⇪</span>
              <span>Import file or dataset</span>
            </button>

            {elnEntries.length > 0 && (
              <button
                type='button'
                className={styles.importBtn}
                onClick={() => {
                  setMobileNavOpen(false);
                  const signedEntries = elnEntries.filter((e) => e.state !== 'draft');
                  handlePromoteEntriesToPaper(
                    signedEntries.length > 0 ? signedEntries : [elnEntries[0]]
                  );
                }}
              >
                <span className={styles.navIcon} aria-hidden='true'>⊕</span>
                <span>Insert from entries ({elnEntries.length})</span>
              </button>
            )}

            <nav className={styles.navList} aria-label='Workspace'>
              <button
                type='button'
                className={state.view === 'documents' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'documents' });
                }}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon} aria-hidden='true'>▤</span>
                  <span>Documents</span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'library' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'library' });
                }}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon} aria-hidden='true'>▥</span>
                  <span>Citations &amp; PDFs</span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'data-library' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'data-library' });
                }}
              >
                <span className={styles.navLeft}>
                  <Database size={14} className={styles.navIcon} aria-hidden='true' />
                  <span>
                    Data Library{dataLibraryItems.length > 0 ? ` (${dataLibraryItems.length})` : ''}
                  </span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'store' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'store' });
                }}
              >
                <span className={styles.navLeft}>
                  <Store size={14} className={styles.navIcon} aria-hidden='true' />
                  <span>
                    Store{equipmentItems.length > 0 ? ` (${equipmentItems.length})` : ''}
                  </span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'figures' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'openFigureStudio', figureId: null });
                }}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon} aria-hidden='true'>◫</span>
                  <span>Figures{(doc.figures.length + attachedFigures.length) > 0 ? ` (${doc.figures.length + attachedFigures.length})` : ''}</span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'tables' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'openTableStudio', tableId: null });
                }}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon} aria-hidden='true'>▦</span>
                  <span>Tables{(doc.tables?.length ?? 0) > 0 ? ` (${doc.tables.length})` : ''}</span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'submit' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'submit' });
                }}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon} aria-hidden='true'>◈</span>
                  <span>Submit / Journals</span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>

              <button
                type='button'
                className={state.view === 'workflows' ? styles.navActive : styles.navItem}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'workflows' });
                }}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon} aria-hidden='true'>⊞</span>
                  <span>Workflows</span>
                </span>
                <span className={styles.chevron} aria-hidden='true'>›</span>
              </button>
            </nav>

            <div className={styles.sidebarFooter}>
              <button
                type='button'
                className={styles.readinessBtn}
                onClick={() => {
                  setMobileNavOpen(false);
                  dispatch({ type: 'setView', view: 'editor' });
                  dispatch({ type: 'openRight', tab: 'checklist' });
                }}
              >
                <div className={styles.readinessRow}>
                  <span>Paper readiness</span>
                  <span>{readyCount}/{SECTION_ORDER.length}</span>
                </div>
                <div className={styles.progressTrack}>
                  <div className={styles.progressFill} style={{ width: `${readyPct}%` }} />
                </div>
              </button>

              <button
                type='button'
                className={styles.planBtn}
                onClick={() => {
                  setMobileNavOpen(false);
                  openUpgradeModal('', 'researcher_plus');
                }}
              >
                <span>
                  {isResearcherPlus
                    ? 'Researcher Plus'
                    : isPro
                      ? 'Lab Notebook Pro · Plus'
                      : 'Free plan · Upgrade Pro'}
                </span>
                <span className={styles.mutedLine}>
                  {isResearcherPlus || isPro
                    ? billing.reason === 'staff'
                      ? 'Staff'
                      : billing.reason === 'invited_collaborator'
                        ? 'Co-author Plus'
                        : isResearcherPlus && billing.monthlyUsage
                          ? `${billing.monthlyUsage.custom_writer}/${billing.monthlyLimits?.custom_writer ?? 250}u`
                          : 'Active'
                    : `${billing.aiDailyUsed}/${billing.aiDailyLimit ?? 10} AI`}
                </span>
              </button>

              <details className={styles.exportDisclosure}>
                <summary className={styles.exportSummary}>
                  <span>Exports &amp; preprints</span>
                  <span className={styles.exportChevron} aria-hidden='true'>▾</span>
                </summary>
                <div className={styles.utilLinks}>
                  <button type='button' className={styles.utilLink} onClick={handleExportWord}>
                    <span>Export Word{!isPro ? ' (Pro)' : ''}</span>
                    <span className={styles.utilHint}>.docx</span>
                  </button>
                  <button type='button' className={styles.utilLink} onClick={handleExportBlindedWord}>
                    <span>Double-Blind{!isPro ? ' (Pro)' : ''}</span>
                    <span className={styles.utilHint}>.docx</span>
                  </button>
                  <button type='button' className={styles.utilLink} onClick={handleExportBundleZip}>
                    <span>Submission Bundle{!isPro ? ' (Pro)' : ''}</span>
                    <span className={styles.utilHint}>.zip</span>
                  </button>
                  <button type='button' className={styles.utilLink} onClick={handleExportMd}>
                    <span>Export Markdown</span>
                    <span className={styles.utilHint}>.md</span>
                  </button>
                  <Link
                    href={buildPreprintSubmissionHref(doc)}
                    className={styles.utilLink}
                    onClick={handlePrepareSubmissionHandoff}
                  >
                    <span>Post to Preprints</span>
                    <span className={styles.utilHint}>$0</span>
                  </Link>
                  <a href={labNotebookAppUrl()} className={styles.utilLink}>
                    Signed Electronic Lab Notebook
                  </a>
                  {doc.posterCode && (
                    <Link href={`/amsa-2026/p/${doc.posterCode}`} className={styles.utilLink}>
                      <span>Back to poster</span>
                      <span className={styles.utilHint}>{doc.posterCode}</span>
                    </Link>
                  )}
                </div>
              </details>

              {isProposalMode ? (
                <button
                  type='button'
                  className={styles.sidebarCta}
                  onClick={() => {
                    setMobileNavOpen(false);
                    dispatch({ type: 'setPreviewModal', open: true });
                  }}
                >
                  Open Proposal Proof &amp; Export
                </button>
              ) : isConductScienceHostedTarget ? (
                <Link
                  href={dynamicTargetSubmissionHref}
                  className={styles.sidebarCta}
                  onClick={() => {
                    setMobileNavOpen(false);
                    handlePrepareSubmissionHandoff();
                  }}
                >
                  {primarySubmissionCtaLabel}
                </Link>
              ) : (
                <button
                  type='button'
                  className={styles.sidebarCta}
                  onClick={() => {
                    setMobileNavOpen(false);
                    dispatch({ type: 'setView', view: 'submit' });
                  }}
                >
                  {primarySubmissionCtaLabel}
                </button>
              )}
            </div>
              </>
            )}
          </>
        )}
      </aside>

      {/* Bench ELN Modes (Entries | Protocols | Inventory) */}
      {workspaceMode === 'entries' && activeElnEntry && (
        <div className={styles.workspace}>
          {state.statusBanner && (
            <div className={styles.banner} role='status'>
              <span>{state.statusBanner}</span>
              <button
                type='button'
                className={styles.linkBtn}
                onClick={() => dispatch({ type: 'setBanner', text: '' })}
              >
                Dismiss
              </button>
            </div>
          )}
          <ElnEntriesWorkspace
            entry={activeElnEntry}
            allEntries={elnEntries}
            registryEntities={elnEntities}
            blobBytesCache={elnBlobBytesCache}
            showAllLedger={showAllElnLedger}
            onToggleAllLedger={setShowAllElnLedger}
            onSelectEntry={(id) => setActiveElnEntryId(id)}
            onUpdateEntry={handleUpdateElnEntry}
            onStoreBlobBytes={handleStoreElnBlobBytes}
            onSignEntry={handleSignActiveElnEntry}
            onWitnessEntry={handleWitnessActiveElnEntry}
            onAmendEntry={handleAmendActiveElnEntry}
            onPromoteToPaper={handlePromoteEntriesToPaper}
            onExportEln={() => void handleExportElnArchive()}
            onImportElnFile={handleImportElnArchive}
            onToggleMobileRail={() => setMobileNavOpen((prev) => !prev)}
          />
        </div>
      )}

      {workspaceMode === 'protocols' && activeElnProtocol && (
        <div className={styles.workspace}>
          {state.statusBanner && (
            <div className={styles.banner} role='status'>
              <span>{state.statusBanner}</span>
              <button
                type='button'
                className={styles.linkBtn}
                onClick={() => dispatch({ type: 'setBanner', text: '' })}
              >
                Dismiss
              </button>
            </div>
          )}
          <ElnProtocolsWorkspace
            protocol={activeElnProtocol}
            onStartRun={handleStartProtocolRun}
            onSaveNewProtocol={handleSaveNewProtocol}
            onToggleMobileRail={() => setMobileNavOpen((prev) => !prev)}
          />
        </div>
      )}

      {workspaceMode === 'inventory' && (
        <div className={styles.workspace}>
          {state.statusBanner && (
            <div className={styles.banner} role='status'>
              <span>{state.statusBanner}</span>
              <button
                type='button'
                className={styles.linkBtn}
                onClick={() => dispatch({ type: 'setBanner', text: '' })}
              >
                Dismiss
              </button>
            </div>
          )}
          <ElnInventoryWorkspace
            entities={elnEntities}
            boxes={elnBoxes}
            entries={elnEntries}
            activeBoxFilter={activeElnBoxFilter}
            onUpdateEntities={(next) => {
              setElnEntities(next);
              if (typeof window !== 'undefined' && window.location.pathname.includes('notebook') && next[0]) {
                void fetch('/api/notebook/registry/entities', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ entity: next[0] }),
                }).catch(() => null);
              }
            }}
            onUpdateBox={(box) => {
              setElnBoxes((prev) => prev.map((b) => (b.code === box.code ? box : b)));
              if (typeof window !== 'undefined' && window.location.pathname.includes('notebook')) {
                void fetch('/api/notebook/registry/boxes', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ box }),
                }).catch(() => null);
              }
            }}
            onOpenEntry={(entryId) => {
              setActiveElnEntryId(entryId);
              setShowAllElnLedger(false);
              switchWorkspaceMode('entries');
            }}
            onToggleMobileRail={() => setMobileNavOpen((prev) => !prev)}
          />
        </div>
      )}

      {/* Main Manuscript Workspace */}
      {workspaceMode === 'papers' && (
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type='button'
              className={styles.mobileMenuBtn}
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label='Toggle workspace menu'
              aria-expanded={mobileNavOpen}
            >
              <List size={16} aria-hidden='true' />
              <span>Files</span>
            </button>
            {doc.posterCode && (
              <Link href={`/amsa-2026/p/${doc.posterCode}`} className={styles.backLink}>
                AMSA 2026 /
              </Link>
            )}
            <button
              type='button'
              className={styles.docCrumb}
              onClick={() => dispatch({ type: 'setView', view: 'editor' })}
              title={doc.title}
            >
              {doc.title}
            </button>
            <span className={styles.saveStatus}>
              <span
                className={
                  state.cloudSyncStatus === 'synced'
                    ? styles.syncDotOk
                    : state.cloudSyncStatus === 'syncing'
                      ? styles.syncDotBusy
                      : styles.syncDotLocal
                }
                aria-hidden='true'
              />
              {state.cloudSyncStatus === 'synced'
                ? 'Synced'
                : state.cloudSyncStatus === 'syncing'
                  ? 'Syncing...'
                  : 'Local draft'}
            </span>
          </div>

          <div className={styles.topbarRight}>
            <div
              role='tablist'
              aria-label='Editor view mode'
              className='inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[13px]'
            >
              <button
                type='button'
                role='tab'
                aria-selected={!readingMode}
                onClick={() => {
                  setReadingMode(false);
                  setSectionPreviewMap({});
                  dispatch({ type: 'setView', view: 'editor' });
                }}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors duration-150 sm:min-h-[34px] ${
                  !readingMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenLine size={14} aria-hidden='true' />
                <span>Write</span>
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={readingMode}
                onClick={() => {
                  setReadingMode(true);
                  dispatch({ type: 'setView', view: 'editor' });
                }}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors duration-150 sm:min-h-[34px] ${
                  readingMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen size={14} aria-hidden='true' />
                <span>Read</span>
              </button>
            </div>

            <div className={styles.toolsMenuWrap} ref={toolsMenuRef}>
              <button
                type='button'
                className={toolsMenuOpen ? styles.topBtnActive : styles.topBtn}
                aria-haspopup='menu'
                aria-expanded={toolsMenuOpen}
                onClick={() => setToolsMenuOpen((prev) => !prev)}
              >
                <SlidersHorizontal size={15} aria-hidden='true' />
                <span>Tools</span>
                <ChevronDown size={14} aria-hidden='true' />
              </button>

              {toolsMenuOpen && (
                <div className={styles.toolsDropdown} role='menu' aria-label='Manuscript workspace tools'>
                  <div className={styles.toolsGroupLabel}>Workspace view</div>
                  <button
                    type='button'
                    role='menuitem'
                    className={styles.toolsMenuItem}
                    onClick={() => {
                      dispatch({ type: 'toggleOutline' });
                      setToolsMenuOpen(false);
                    }}
                  >
                    <List size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    <span className={styles.toolsMenuText}>
                      <strong>Outline</strong>
                      <span>Jump between manuscript sections</span>
                    </span>
                    {state.showOutline && <Check size={14} className={styles.toolsMenuCheck} aria-hidden='true' />}
                  </button>
                  <button
                    type='button'
                    role='menuitem'
                    className={styles.toolsMenuItem}
                    onClick={() => {
                      const next = !focusMode;
                      setFocusMode(next);
                      if (next) {
                        if (!state.sidebarCollapsed) dispatch({ type: 'toggleSidebar' });
                        if (state.rightPanelOpen) dispatch({ type: 'closeRight' });
                      } else {
                        if (state.sidebarCollapsed) dispatch({ type: 'toggleSidebar' });
                        dispatch({ type: 'openRight', tab: 'ai' });
                      }
                      setToolsMenuOpen(false);
                    }}
                  >
                    {focusMode ? (
                      <Minimize2 size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    ) : (
                      <Maximize2 size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    )}
                    <span className={styles.toolsMenuText}>
                      <strong>{focusMode ? 'Exit Focus mode' : 'Focus mode'}</strong>
                      <span>Hide side panels while drafting</span>
                    </span>
                    {focusMode && <Check size={14} className={styles.toolsMenuCheck} aria-hidden='true' />}
                  </button>

                  <div className={styles.toolsDivider} />
                  <div className={styles.toolsGroupLabel}>Manuscript &amp; review</div>
                  <button
                    type='button'
                    role='menuitem'
                    className={styles.toolsMenuItem}
                    onClick={() => {
                      setStoryAnglesOpen(true);
                      if (storyAngles.length === 0 && !storyAnglesLoading) {
                        void handleGenerateStoryAngles('');
                      }
                      setToolsMenuOpen(false);
                    }}
                    aria-label='Open ConductStory to explore alternative manuscript story angles and rewrite perspectives'
                  >
                    <Compass size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    <span className={styles.toolsMenuText}>
                      <strong>ConductStory</strong>
                      <span>Narrative angles and targeted rewrites</span>
                    </span>
                  </button>
                  <button
                    type='button'
                    role='menuitem'
                    className={styles.toolsMenuItem}
                    onClick={() => {
                      setVersionHistoryOpen(true);
                      setToolsMenuOpen(false);
                    }}
                    aria-label='Open GitHub-style manuscript version history and diffs'
                  >
                    <History size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    <span className={styles.toolsMenuText}>
                      <strong>Version History ({docCommits.length})</strong>
                      <span>Provenance log and per-section diffs</span>
                    </span>
                  </button>
                  <button
                    type='button'
                    role='menuitem'
                    className={styles.toolsMenuItem}
                    onClick={() => {
                      dispatch({ type: 'setView', view: 'submit' });
                      setToolsMenuOpen(false);
                    }}
                  >
                    <BookMarked size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    <span className={styles.toolsMenuText}>
                      <strong>Target Journals</strong>
                      <span>Compare journals and branch formatting</span>
                    </span>
                  </button>
                  <button
                    type='button'
                    role='menuitem'
                    className={styles.toolsMenuItem}
                    onClick={() => {
                      dispatch({ type: 'setReviewModal', open: true });
                      setToolsMenuOpen(false);
                    }}
                  >
                    <ClipboardCheck size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                    <span className={styles.toolsMenuText}>
                      <strong>Pre-Submit Check</strong>
                      <span>Reporting checklist and audit review</span>
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type='button'
              className={styles.topBtnBordered}
              onClick={() => setCollaborateOpen(true)}
            >
              <Users size={15} aria-hidden='true' />
              <span>{collaboratorCount > 0 ? `Share (${collaboratorCount})` : 'Share'}</span>
            </button>

            <button
              type='button'
              className={state.rightPanelOpen && state.rightTab === 'ai' ? styles.topBtnActive : styles.topBtn}
              onClick={() =>
                state.rightPanelOpen && state.rightTab === 'ai'
                  ? dispatch({ type: 'closeRight' })
                  : dispatch({ type: 'openRight', tab: 'ai' })
              }
            >
              <Sparkles size={15} aria-hidden='true' />
              <span>AI Chat</span>
            </button>

            <button
              type='button'
              className={styles.topBtnPrimary}
              onClick={() => dispatch({ type: 'setPreviewModal', open: true })}
            >
              <FileCheck2 size={15} aria-hidden='true' />
              <span>Proof</span>
            </button>
          </div>
        </header>

        <div className={styles.bodySplit}>
          <div
            className={styles.canvasColumn}
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragActive) setDragActive(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer?.files?.[0] ?? null;
              if (file) void handleImportUniversalFile(file);
            }}
          >
          {dragActive && (
            <div className='mx-4 mt-3 rounded-lg border-2 border-dashed border-[#5b34e0] bg-blue-50/80 px-4 py-3 text-center text-sm font-semibold text-[#5b34e0]'>
              Drop Word (.docx), Markdown (.md), LaTeX (.tex), Dataset (.csv), or .labitem.zip to import directly
            </div>
          )}
          <main className={styles.canvasScroll}>
            {state.statusBanner && (
              <div className={styles.statusStrip} role='status'>
                <span>{state.statusBanner}</span>
                <button
                  type='button'
                  className={styles.linkBtn}
                  onClick={() => dispatch({ type: 'setBanner', text: '' })}
                >
                  Dismiss
                </button>
              </div>
            )}

            {verifierSummary && state.view === 'editor' && (
              <div
                role='status'
                className='mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950'
              >
                <span>
                  <strong>Verifier Guard:</strong> {verifierSummary.leadMessage}
                  {verifierSummary.phiCount > 0 ? ` (${verifierSummary.phiCount} HIPAA PHI alert)` : ''}
                  {verifierSummary.bleedCount > 0 ? ` (${verifierSummary.bleedCount} section boundary alert)` : ''}
                </span>
                <button
                  type='button'
                  className={styles.linkBtn}
                  onClick={() => {
                    dispatch({ type: 'openRight', tab: 'ai' });
                    setStudioRole('statistician');
                  }}
                >
                  Open Statistician &amp; Verifier
                </button>
              </div>
            )}

            {state.view === 'figures' && (
              <FigureStudio
                key={`${doc.id}-${state.editingFigureId ?? studioSeedDraft?.id ?? 'new'}`}
                doc={doc}
                editingFigure={
                  state.editingFigureId
                    ? doc.figures.find((f) => f.id === state.editingFigureId) ?? null
                    : null
                }
                seedDraft={studioSeedDraft}
                activePresetId={(selectedImprint.figurePresetId || 'conductscience-journal') as JournalPresetId}
                isPro={isPro}
                onRequirePro={openProModal}
                onSaveToManuscript={(figure) => {
                  setStudioSeedDraft(null);
                  dispatch({ type: 'saveFigure', figure });
                  window.setTimeout(() => {
                    document
                      .getElementById('ln-sec-results')
                      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                  }, 40);
                }}
                onSaveManyToManuscript={(figures) => {
                  setStudioSeedDraft(null);
                  dispatch({ type: 'saveManyFigures', figures });
                  window.setTimeout(() => {
                    document
                      .getElementById('ln-sec-results')
                      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                  }, 40);
                }}
                onSelectExisting={(fig) => {
                  setStudioSeedDraft(null);
                  dispatch({ type: 'openFigureStudio', figureId: fig ? fig.id : null });
                }}
                onBackToEditor={() => {
                  setStudioSeedDraft(null);
                  dispatch({ type: 'setView', view: 'editor' });
                }}
              />
            )}

            {state.view === 'tables' && (
              <TableStudio
                key={`${doc.id}-${state.editingTableId ?? 'new-tbl'}`}
                doc={doc}
                editingTable={
                  state.editingTableId
                    ? doc.tables.find((t) => t.id === state.editingTableId) ?? null
                    : null
                }
                isPro={isPro}
                onRequirePro={openProModal}
                onSaveTable={(table) => {
                  dispatch({ type: 'saveTable', table });
                  window.setTimeout(() => {
                    document
                      .getElementById('ln-sec-results')
                      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                  }, 40);
                }}
                onVisualizeTable={(table) => {
                  dispatch({ type: 'saveTable', table });
                  setInlineFigureSeed({ section: 'results', table });
                  window.setTimeout(() => {
                    document
                      .getElementById('ln-sec-results')
                      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                  }, 40);
                }}
                onSelectExisting={(tbl) =>
                  dispatch({ type: 'openTableStudio', tableId: tbl ? tbl.id : null })
                }
                onBackToEditor={() => dispatch({ type: 'setView', view: 'editor' })}
              />
            )}

            {state.view === 'submit' && (
              <SubmissionNavigator
                doc={doc}
                isPro={isPro}
                isResearcherPlus={isResearcherPlus}
                initialJournalQuery={initialJournalQuery}
                onRequireUpgrade={openUpgradeModal}
                onApplyJournalBranch={({ journal, citationStyle, writerFamilyId }) =>
                  dispatch({
                    type: 'applyJournalBranch',
                    journal,
                    citationStyle,
                    writerFamilyId,
                  })
                }
                onDraftCoverLetter={handleDraftCoverLetter}
                onDropPaperForSubmission={(file) => handleImportUniversalFile(file, true)}
                onNavigateView={(nextView) => dispatch({ type: 'setView', view: nextView })}
                onBackToEditor={() => dispatch({ type: 'setView', view: 'editor' })}
              />
            )}

            {state.view === 'workflows' && (
              <section className={styles.centerSheet}>
                <h1 className={styles.sheetH1}>Workflows</h1>
                <p className={styles.mutedLine}>
                  Turn a poster, clinical question, or dataset into a cited manuscript inside ConductScience Lab Notebook.
                </p>
                <div className={styles.workflowGrid}>
                  <article className={styles.workflowCard}>
                    <h2 className={styles.sectionTitle}>Brief Report / Poster to Paper</h2>
                    <p className={styles.mutedLine}>
                      Expand an 800-1,200 word conference poster into a peer-reviewed JAMSA Brief Report.
                    </p>
                    <button
                      type='button'
                      className={styles.btnOutline}
                      onClick={() => createWorkflowDoc('poster')}
                    >
                      Set up
                    </button>
                  </article>

                  <article className={styles.workflowCard}>
                    <h2 className={styles.sectionTitle}>Literature review</h2>
                    <p className={styles.mutedLine}>
                      Search ConductScience Library and PubMed, insert AMA citations, and track PRISMA 2020 items.
                    </p>
                    <button
                      type='button'
                      className={styles.btnOutline}
                      onClick={() => createWorkflowDoc('lit')}
                    >
                      Set up
                    </button>
                  </article>

                  <article className={styles.workflowCard}>
                    <h2 className={styles.sectionTitle}>Study protocol &amp; methods</h2>
                    <p className={styles.mutedLine}>
                      Draft a preregistered protocol aligned to STROBE, PRISMA 2020, or CARE.
                    </p>
                    <button
                      type='button'
                      className={styles.btnOutline}
                      onClick={() => createWorkflowDoc('protocol')}
                    >
                      Set up
                    </button>
                  </article>

                  <article className={styles.workflowCard}>
                    <h2 className={styles.sectionTitle}>Datathon dataset &amp; model audit</h2>
                    <p className={styles.mutedLine}>
                      Analyze prepared clinical datasets, grade AI readiness, and pin results directly into your paper.
                    </p>
                    <button
                      type='button'
                      className={styles.btnOutline}
                      onClick={() => createWorkflowDoc('datathon')}
                    >
                      Set up
                    </button>
                  </article>
                </div>
              </section>
            )}

            {state.view === 'documents' && (
              <section className={styles.centerSheet}>
                <h1 className={styles.sheetH1}>Documents</h1>
                <p className={styles.mutedLine}>
                  Drafts save automatically in your browser while you work on conductscience.org.
                </p>
                <div className={styles.docList}>
                  {state.documents.map((item) => (
                    <div
                      key={item.id}
                      className={item.id === doc.id ? styles.docRowActive : styles.docRow}
                    >
                      <button
                        type='button'
                        style={{
                          all: 'unset',
                          cursor: 'pointer',
                          flex: 1,
                          minWidth: 0,
                        }}
                        onClick={() => dispatch({ type: 'selectDoc', id: item.id })}
                      >
                        <strong>{item.title}</strong>
                        <p className={styles.mutedLine}>
                          {item.track} · {item.checklistName} · {countDocumentWords(item)} words · {countReadySections(item)}/6 ready
                        </p>
                      </button>
                      <div className={styles.sectionActions}>
                        <button
                          type='button'
                          className={styles.sectionAction}
                          onClick={() => dispatch({ type: 'selectDoc', id: item.id })}
                        >
                          {item.id === doc.id ? 'Open' : 'Resume'}
                        </button>
                        <button
                          type='button'
                          className={styles.linkBtn}
                          aria-label={`Delete ${item.title}`}
                          onClick={() => {
                            dispatch({ type: 'deleteDoc', id: item.id });
                            if (seed.isSignedIn) {
                              void fetch(`/api/lab-notebook/documents/${encodeURIComponent(item.id)}`, {
                                method: 'DELETE',
                              }).catch(() => {});
                            }
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {state.view === 'data-library' && (
              <DataLibraryPanel
                items={dataLibraryItems}
                structuredTables={structuredTables}
                activeSection={state.activeSection}
                onAddDataItem={handleAddDataLibraryItem}
                onMountAsTable={handleMountTableFromDataLibrary}
                onInsertMention={(code, label, url) =>
                  handleInsertMention(state.activeSection, code, label, 'data', url)
                }
                onBackToEditor={() => dispatch({ type: 'setView', view: 'editor' })}
              />
            )}

            {state.view === 'store' && (
              <NotebookStorePanel
                equipment={equipmentItems}
                activeSection={state.activeSection}
                tableCount={structuredTables.length}
                isMobileAppWebView={isMobileAppWebView}
                onAddEquipment={handleAddEquipmentItem}
                onMountDatasetPack={handleMountDatasetPack}
                onInsertMention={(code, label, url) =>
                  handleInsertMention(state.activeSection, code, label, 'equipment', url)
                }
                onBackToEditor={() => dispatch({ type: 'setView', view: 'editor' })}
              />
            )}

            {state.view === 'library' && (
              <SmartCitationPanel
                doc={doc}
                isPro={isPro}
                isResearcherPlus={isResearcherPlus}
                onRequireUpgrade={openUpgradeModal}
                onSetCitationStyle={(style) => dispatch({ type: 'setCitationStyle', style })}
                onUploadPdf={handleUploadPdfSource}
                onRemovePdf={(id) => dispatch({ type: 'removePdfSource', id })}
                onExtractFigureFromPdf={(figure) => dispatch({ type: 'saveFigure', figure })}
                onRemoveCitation={(id) => dispatch({ type: 'removeCitation', id })}
                onImportCitations={(citations, countAdded) =>
                  dispatch({ type: 'importCitations', citations, countAdded })
                }
                onUpgradePreprintDoi={(id, doi, venue) =>
                  dispatch({ type: 'upgradeCitationDoi', id, doi, venue })
                }
                onAddSuggestedCitation={(paper) => insertCitationAtCursor(paper)}
                onApplyClaimRewrite={(oldSentence, newSentence) =>
                  dispatch({ type: 'applyClaimRewrite', oldSentence, newSentence })
                }
                onStatus={(text) => dispatch({ type: 'setBanner', text })}
              />
            )}

            {state.view === 'editor' && (
              <article className={styles.centerSheet}>
                {privateAccessGate && (
                  <div className={styles.sharedInviteAccountBar} role='alert' aria-live='polite'>
                    <div className={styles.sharedInviteAccountCopy}>
                      <strong>
                        {privateAccessGate.status === 401
                          ? 'Private workspace: sign-in required'
                          : 'Private workspace: access restricted'}
                      </strong>
                      <span>{privateAccessGate.message}</span>
                    </div>
                    <div className={styles.sharedInviteAccountActions}>
                      <a
                        className={styles.collabSubmitBtn}
                        href={`/auth/login?next=${encodeURIComponent(privateAccessGate.nextPath)}`}
                      >
                        Sign in
                      </a>
                      {privateAccessGate.status === 401 && (
                        <a
                          className={styles.collabCopyBtn}
                          href={`/auth/register?next=${encodeURIComponent(privateAccessGate.nextPath)}`}
                        >
                          Create free account
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {sharedSession && !seed.isSignedIn && (
                  <div className={styles.sharedInviteAccountBar} role='region' aria-label='Create a ConductScience account'>
                    <div className={styles.sharedInviteAccountCopy}>
                      <strong>Join as a co-author on ConductScience</strong>
                      <span>
                        {sharedSession.collaboratorEmail
                          ? `Create a free account with ${sharedSession.collaboratorEmail} to save this manuscript to your workspace and attribute your edits.`
                          : 'Create a free ConductScience account to keep this manuscript in your workspace and attribute your edits.'}
                      </span>
                    </div>
                    <div className={styles.sharedInviteAccountActions}>
                      <a
                        className={styles.collabSubmitBtn}
                        href={`/auth/register?next=${encodeURIComponent(
                          `/notebook?share=${encodeURIComponent(sharedSession.shareToken)}${
                            sharedSession.inviteToken
                              ? `&invite=${encodeURIComponent(sharedSession.inviteToken)}`
                              : ''
                          }`
                        )}`}
                      >
                        Create free account
                      </a>
                      <a
                        className={styles.collabCopyBtn}
                        href={`/auth/login?next=${encodeURIComponent(
                          `/notebook?share=${encodeURIComponent(sharedSession.shareToken)}${
                            sharedSession.inviteToken
                              ? `&invite=${encodeURIComponent(sharedSession.inviteToken)}`
                              : ''
                          }`
                        )}`}
                      >
                        Sign in
                      </a>
                    </div>
                  </div>
                )}

                <div className={styles.docModeBar}>
                  <div
                    className={styles.docModeToggle}
                    role='radiogroup'
                    aria-label='Workspace document mode'
                  >
                    <button
                      type='button'
                      role='radio'
                      aria-checked={!isProposalMode}
                      className={!isProposalMode ? styles.docModeOptionActive : styles.docModeOption}
                      onClick={() => handleSetDocumentMode('manuscript')}
                    >
                      Manuscript
                    </button>
                    <button
                      type='button'
                      role='radio'
                      aria-checked={isProposalMode}
                      className={isProposalMode ? styles.docModeOptionActive : styles.docModeOption}
                      onClick={() => handleSetDocumentMode('proposal')}
                    >
                      Proposal / Challenge
                    </button>
                  </div>

                  {!isProposalMode && (
                    <div className={styles.metaRow}>
                      {doc.posterCode && <span>AMSA 2026 · {doc.posterCode}</span>}
                      <span>{doc.track}</span>
                      <span>{doc.checklistName}</span>
                      {doc.doi && <span>{doc.doi}</span>}
                    </div>
                  )}

                  <div className={styles.docModeActions}>
                    {isProposalMode && (
                      <select
                        aria-label='Proposal section template'
                        className={styles.formatSelect}
                        defaultValue=''
                        onChange={(e) => {
                          const val = e.target.value as ProposalPresetId | '';
                          if (val) {
                            handleApplyProposalPreset(val);
                            e.target.value = '';
                          }
                        }}
                      >
                        <option value='' disabled>
                          Apply section template...
                        </option>
                        <option value='nih-challenge'>NIH Challenge (5 criteria + Refs)</option>
                        <option value='nih-grant'>NIH Grant / SBIR (Aims, Significance, Innovation, Approach)</option>
                        <option value='custom'>Custom Proposal (Executive Summary to Next Steps)</option>
                      </select>
                    )}
                    <button
                      type='button'
                      className={styles.sectionAction}
                      onClick={() => {
                        if (!editingMetaHeaders && docMetaHeaders.length === 0) {
                          handleUpdateMetaHeaders([
                            { id: `mh-${Date.now()}`, label: 'Sponsor / Program', value: '' },
                          ]);
                        }
                        setEditingMetaHeaders((prev) => !prev);
                      }}
                    >
                      {editingMetaHeaders
                        ? 'Done editing headers'
                        : docMetaHeaders.length > 0
                          ? 'Edit metaheaders'
                          : '+ Metaheaders'}
                    </button>
                  </div>
                </div>

                {(isProposalMode || docMetaHeaders.length > 0 || editingMetaHeaders) && (
                  <div className={styles.metaHeadersPanel} aria-label='Flexible document metaheaders'>
                    {editingMetaHeaders ? (
                      <div className={styles.metaHeadersEditor}>
                        {docMetaHeaders.map((field) => (
                          <div key={field.id} className={styles.metaHeaderEditRow}>
                            <input
                              type='text'
                              className={styles.inlineMetaInput}
                              value={field.label}
                              placeholder='Field label (e.g., Deadline, Funder, Page limit)'
                              aria-label={`Metaheader label for ${field.label || 'field'}`}
                              onChange={(e) =>
                                handleUpdateMetaHeaders(
                                  docMetaHeaders.map((h) =>
                                    h.id === field.id ? { ...h, label: e.target.value } : h
                                  )
                                )
                              }
                            />
                            <input
                              type='text'
                              className={styles.inlineMetaInput}
                              value={field.value}
                              placeholder='Value or URL (e.g., Jan 8, 2027 8:00 PM ET)'
                              aria-label={`Metaheader value for ${field.label || 'field'}`}
                              onChange={(e) => {
                                const val = e.target.value;
                                const urlMatch = val.match(/https?:\/\/[^\s)]+/i);
                                handleUpdateMetaHeaders(
                                  docMetaHeaders.map((h) =>
                                    h.id === field.id
                                      ? { ...h, value: val, url: urlMatch ? urlMatch[0] : undefined }
                                      : h
                                  )
                                );
                              }}
                            />
                            <button
                              type='button'
                              className={styles.linkBtn}
                              aria-label={`Remove ${field.label || 'metaheader'}`}
                              onClick={() =>
                                handleUpdateMetaHeaders(docMetaHeaders.filter((h) => h.id !== field.id))
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <div className={styles.metaHeaderAddRow}>
                          <button
                            type='button'
                            className={styles.sectionAction}
                            onClick={() =>
                              handleUpdateMetaHeaders([
                                ...docMetaHeaders,
                                { id: `mh-${Date.now()}-${docMetaHeaders.length + 1}`, label: '', value: '' },
                              ])
                            }
                          >
                            + Add metaheader field
                          </button>
                        </div>
                      </div>
                    ) : (
                      <dl className={styles.metaHeadersList}>
                        {docMetaHeaders
                          .filter((f) => f.label.trim() && f.value.trim())
                          .map((field) => {
                            const href =
                              field.url ||
                              (/^https?:\/\/\S+$/i.test(field.value.trim()) ? field.value.trim() : null);
                            return (
                              <div key={field.id} className={styles.metaHeaderItem}>
                                <dt className={styles.metaHeaderLabel}>{field.label}</dt>
                                <dd className={styles.metaHeaderValue}>
                                  {href ? (
                                    <a
                                      href={href}
                                      target='_blank'
                                      rel='noopener noreferrer'
                                      className={styles.richLink}
                                    >
                                      {field.value}
                                    </a>
                                  ) : (
                                    field.value.replace(/<=/g, '≤').replace(/>=/g, '≥')
                                  )}
                                </dd>
                              </div>
                            );
                          })}
                      </dl>
                    )}
                  </div>
                )}

                <textarea
                  className={styles.titleInput}
                  value={doc.title}
                  rows={Math.max(1, Math.min(6, Math.ceil(Math.max(doc.title.length, 1) / 38)))}
                  onChange={(event) => dispatch({ type: 'updateTitle', value: event.target.value })}
                  aria-label='Manuscript title'
                />

                <div className={styles.authorRoster}>
                  <div className={styles.authorRosterHead}>
                    <div className={styles.authorRosterMeta} role='tablist' aria-label='Manuscript authors'>
                      <strong>
                        {isProposalMode ? `Team & Authors (${authorEntries.length})` : `Authors (${authorEntries.length})`}
                      </strong>
                      {authorEntries.map((entry, idx) => {
                        const isActive = activeAuthor?.id === entry.id;
                        const affIdx = indexByAuthorId[entry.id];
                        return (
                          <button
                            key={entry.id}
                            type='button'
                            role='tab'
                            aria-selected={isActive}
                            className={isActive ? styles.authorTabActive : styles.authorTab}
                            onClick={() => setActiveAuthorId(isActive ? null : entry.id)}
                          >
                            <span>{entry.name || `Author ${idx + 1}`}</span>
                            {affIdx !== null && affIdx !== undefined && (
                              <sup className={styles.authorSup}>{affIdx}</sup>
                            )}
                          </button>
                        );
                      })}
                      <button
                        type='button'
                        className={styles.authorAddBtn}
                        onClick={() => {
                          const newEntry: AuthorEntry = {
                            id: `auth-${Date.now()}-${authorEntries.length + 1}`,
                            name: '',
                            affiliation: '',
                          };
                          dispatch({ type: 'setAuthorEntries', entries: [...authorEntries, newEntry] });
                          setActiveAuthorId(newEntry.id);
                        }}
                      >
                        + Add author
                      </button>
                    </div>
                    {!isProposalMode && (
                      <select
                        className={styles.formatSelect}
                        value={activeWriterPiece}
                        onChange={(event) => {
                          const nextPiece = event.target.value as WriterPieceTypeId;
                          dispatch({ type: 'setWriterProfile', pieceType: nextPiece });
                          if (
                            nextPiece === 'brief-report' ||
                            nextPiece === 'original-research' ||
                            nextPiece === 'study-protocol'
                          ) {
                            dispatch({ type: 'setFormat', format: nextPiece });
                          }
                        }}
                        aria-label='Target manuscript format'
                      >
                        {CANONICAL_STORE_PIECE_TYPES.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.label} ({pt.wordGuide})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {activeAuthor && (
                    <div className={styles.authorEditorRow} role='tabpanel' aria-label='Selected author details'>
                      <label className={styles.authorField}>
                        <span className={styles.authorFieldLabel}>Author name</span>
                        <input
                          type='text'
                          className={styles.inlineMetaInput}
                          value={activeAuthor.name}
                          onChange={(event) => {
                            const updated = authorEntries.map((a) =>
                              a.id === activeAuthor.id ? { ...a, name: event.target.value } : a
                            );
                            dispatch({ type: 'setAuthorEntries', entries: updated });
                          }}
                          placeholder='Full name and degrees (e.g., Cory Rohlfsen, MD)'
                          aria-label='Selected author name'
                        />
                      </label>
                      <label className={styles.authorField}>
                        <span className={styles.authorFieldLabel}>Institutional affiliation</span>
                        <input
                          type='text'
                          className={styles.inlineMetaInput}
                          value={activeAuthor.affiliation}
                          onChange={(event) => {
                            const updated = authorEntries.map((a) =>
                              a.id === activeAuthor.id ? { ...a, affiliation: event.target.value } : a
                            );
                            dispatch({ type: 'setAuthorEntries', entries: updated });
                          }}
                          placeholder='Department, Institution, City, State'
                          aria-label='Selected author affiliation'
                        />
                      </label>
                      <label className={styles.authorField}>
                        <span className={styles.authorFieldLabel}>Email (for invites)</span>
                        <input
                          type='email'
                          className={styles.inlineMetaInput}
                          value={activeAuthor.email || ''}
                          onChange={(event) => {
                            const updated = authorEntries.map((a) =>
                              a.id === activeAuthor.id ? { ...a, email: event.target.value } : a
                            );
                            dispatch({ type: 'setAuthorEntries', entries: updated });
                          }}
                          placeholder='coauthor@institution.edu'
                          aria-label='Selected author email'
                        />
                      </label>
                      {authorEntries.length > 1 && (
                        <button
                          type='button'
                          className={styles.sectionAction}
                          onClick={() => {
                            const idx = authorEntries.findIndex((a) => a.id === activeAuthor.id);
                            const remaining = authorEntries.filter((a) => a.id !== activeAuthor.id);
                            dispatch({ type: 'setAuthorEntries', entries: remaining });
                            const nextTab = remaining[Math.max(0, idx - 1)] ?? remaining[0] ?? null;
                            setActiveAuthorId(nextTab?.id ?? null);
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}

                  {uniqueAffiliations.length > 0 && (
                    <p className={styles.authorAffLegend}>
                      {uniqueAffiliations.map((aff, idx) => (
                        <span key={aff} className={styles.authorAffItem}>
                          <sup>{idx + 1}</sup> {aff}
                        </span>
                      ))}
                    </p>
                  )}
                </div>

                <LinkedItemsStrip
                  mentions={linkedMentions}
                  dataCount={dataLibraryItems.length}
                  equipmentCount={equipmentItems.length}
                  structuredTableCount={structuredTables.length}
                  onOpenDataLibrary={() => dispatch({ type: 'setView', view: 'data-library' })}
                  onOpenStore={() => dispatch({ type: 'setView', view: 'store' })}
                  onJumpToSection={(sec) => jumpToSection(sec)}
                />

                {state.showOutline && (
                  <div className={styles.outlineStrip} role='navigation' aria-label='Manuscript sections'>
                    {activeSectionOrder.map((section) => {
                      const fullLabel = getSectionLabel(doc, section);
                      return (
                        <button
                          key={section}
                          type='button'
                          title={fullLabel}
                          className={
                            state.activeSection === section ? styles.outlineBtnActive : styles.outlineBtn
                          }
                          onClick={() => jumpToSection(section)}
                        >
                          {doc.sectionLocks[section] && (
                            <span className={styles.checkDot} aria-hidden='true'>✓</span>
                          )}
                          <span className={styles.outlineBtnLabel}>{fullLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className={styles.sections}>
                  {activeSectionOrder.map((section) => {
                    const text = doc.sections[section];
                    const isLocked = doc.sectionLocks[section];
                    const showGhost = state.ghost?.section === section;
                    const showSlash = state.slashSection === section;
                    const rows = Math.max(
                      6,
                      Math.min(120, Math.ceil(text.length / 82) + text.split('\n').length + 2)
                    );
                    const sectionCiteNums =
                      section === 'references' ? [] : extractSectionCitationNumbers(text);
                    const sectionEquations =
                      section === 'references' ? [] : extractEquationsFromText(text);
                    const activeCiteNum =
                      activeCitePopover?.section === section ? activeCitePopover.number : null;
                    const activeCiteRecord =
                      activeCiteNum !== null
                        ? doc.citations.find((c) => c.number === activeCiteNum) ?? null
                        : null;
                    const activeCiteFallback =
                      activeCiteNum !== null ? parsedRefLines[activeCiteNum] ?? null : null;
                    const secWords = text.trim() ? text.trim().split(/\s+/).length : 0;
                    const sectionOpenComments = (doc.inlineComments || []).filter(
                      (c) => c.section === section && !c.resolved
                    );
                    const isSectionPreview = readingMode || Boolean(sectionPreviewMap[section]);
                    const useWysiwygEditor =
                      !isSectionPreview &&
                      !rawMarkdownMap[section] &&
                      (isProposalMode || hasRichMarkdownSyntax(text));
                    const isReviewMenuOpen =
                      openSectionMenu?.section === section && openSectionMenu.menu === 'review';
                    const isInsertMenuOpen =
                      openSectionMenu?.section === section && openSectionMenu.menu === 'insert';
                    const abstractLimit =
                      !isProposalMode && section === 'abstract' && !doc.sectionLabels?.abstract
                        ? styleDna
                          ? styleDna.abstractMode === 'none'
                            ? 0
                            : typeof styleDna.abstractWordLimit === 'number' &&
                                Number.isFinite(styleDna.abstractWordLimit)
                              ? styleDna.abstractWordLimit
                              : null
                          : 300
                        : null;
                    const isOverSectionLimit =
                      abstractLimit !== null && abstractLimit > 0 && secWords > abstractLimit;

                    const renderTokenList = (tokens: RichInlineToken[], interactiveCites: boolean): ReactNode[] =>
                      tokens.map((tok, tIdx) => {
                        if (tok.kind === 'text') return <Fragment key={tIdx}>{tok.value}</Fragment>;
                        if (tok.kind === 'code') {
                          return (
                            <code key={tIdx} className={styles.inlineCode}>
                              {tok.value}
                            </code>
                          );
                        }
                        if (tok.kind === 'link') {
                          return (
                            <a
                              key={tIdx}
                              href={tok.href}
                              target='_blank'
                              rel='noopener noreferrer'
                              className={styles.richLink}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {tok.label}
                            </a>
                          );
                        }
                        if (tok.kind === 'strong') {
                          return (
                            <strong key={tIdx}>
                              {tok.children ? renderTokenList(tok.children, interactiveCites) : tok.value}
                            </strong>
                          );
                        }
                        if (tok.kind === 'em') {
                          return (
                            <em key={tIdx}>
                              {tok.children ? renderTokenList(tok.children, interactiveCites) : tok.value}
                            </em>
                          );
                        }
                        if (tok.kind === 'sup') {
                          return (
                            <sup key={tIdx} className={styles.mathSup}>
                              {tok.value}
                            </sup>
                          );
                        }
                        if (tok.kind === 'sub') {
                          return (
                            <sub key={tIdx} className={styles.mathSub}>
                              {tok.value}
                            </sub>
                          );
                        }
                        if (tok.kind === 'figref') {
                          return interactiveCites ? (
                            <button
                              key={tIdx}
                              type='button'
                              className={styles.inlineFigRef}
                              title={`Jump to Figure ${tok.figureNumber}${tok.panelLetter ? tok.panelLetter : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                jumpToFigurePanel(tok.figureNumber, tok.panelLetter);
                              }}
                            >
                              {tok.raw}
                            </button>
                          ) : (
                            <strong key={tIdx}>{tok.raw}</strong>
                          );
                        }
                        return (
                          <sup key={tIdx} className={styles.inlineCiteGroup}>
                            [
                            {tok.numbers.map((num, nIdx) => {
                              const rec = doc.citations.find((c) => c.number === num);
                              const fb = parsedRefLines[num];
                              const isMissing = !rec && !fb;
                              const tip = rec
                                ? `[${num}] ${rec.authors ? `${rec.authors}. ` : ''}${rec.title}${rec.year ? ` (${rec.year})` : ''}`
                                : fb
                                  ? `[${num}] ${fb.raw}`
                                  : `[${num}] Unlinked citation`;
                              return (
                                <Fragment key={num}>
                                  {nIdx > 0 ? ', ' : ''}
                                  {interactiveCites ? (
                                    <button
                                      type='button'
                                      title={tip}
                                      aria-label={tip}
                                      aria-expanded={activeCiteNum === num}
                                      className={
                                        activeCiteNum === num
                                          ? styles.inlineCiteLinkActive
                                          : isMissing
                                            ? styles.inlineCiteLinkMissing
                                            : styles.inlineCiteLink
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveCitePopover(
                                          activeCiteNum === num ? null : { section, number: num }
                                        );
                                      }}
                                    >
                                      {num}
                                    </button>
                                  ) : (
                                    <span>{num}</span>
                                  )}
                                </Fragment>
                              );
                            })}
                            ]
                          </sup>
                        );
                      });

                    const renderInlineTokens = (rawStr: string, interactiveCites: boolean) =>
                      renderTokenList(tokenizeRichScientificText(rawStr), interactiveCites);

                    const renderAtomicClusterCard = (cluster: FigureDisplayCluster) => {
                      if (!cluster.isComposite) {
                        const fig = cluster.panels[0];
                        const figVisualTitle =
                          VISUAL_CATALOG.find((v) => v.kind === fig.kind)?.shortTitle ||
                          fig.kind.toUpperCase();
                        const ribbonOpen = inlineRibbonFigureId === fig.id;
                        const figRecs = ribbonOpen
                          ? rankVisualizationsForData({
                              rows: fig.rows,
                              currentKind: fig.kind,
                              presetId: fig.presetId,
                              prisma: fig.prisma,
                              sourceHintText: `${fig.title} ${doc.sections.results}`,
                              checklistName: doc.checklistName,
                            })
                          : [];
                        return (
                          <figure
                            key={fig.id}
                            id={`ln-fig-${cluster.figureNumber}`}
                            className={styles.embeddedFigureCard}
                          >
                            <div className={styles.embeddedFigureHead}>
                              <strong>
                                Figure {fig.number} · {figVisualTitle}
                              </strong>
                              <div className={styles.sectionActions}>
                                <button
                                  type='button'
                                  className={styles.sectionAction}
                                  onClick={() =>
                                    setInlineRibbonFigureId((prev) =>
                                      prev === fig.id ? null : fig.id
                                    )
                                  }
                                >
                                  {ribbonOpen ? 'Close visual ribbon' : 'Change visual'}
                                </button>
                                <button
                                  type='button'
                                  className={styles.sectionAction}
                                  onClick={() =>
                                    dispatch({ type: 'openFigureStudio', figureId: fig.id })
                                  }
                                >
                                  Edit in Figure Studio
                                </button>
                                <button
                                  type='button'
                                  className={styles.sectionAction}
                                  onClick={() => downloadFigureSvg(fig)}
                                >
                                  SVG
                                </button>
                                <button
                                  type='button'
                                  className={styles.sectionAction}
                                  onClick={() => {
                                    if (!isPro) {
                                      openProModal('600-DPI print PNG export');
                                      return;
                                    }
                                    downloadFigurePng(fig, 4);
                                  }}
                                >
                                  600-DPI PNG
                                </button>
                                <button
                                  type='button'
                                  className={styles.linkBtn}
                                  onClick={() => dispatch({ type: 'deleteFigure', id: fig.id })}
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                            {ribbonOpen && (
                              <div className='mb-3 rounded-lg border border-[#eeedf5] bg-[#f6f5fb] p-3'>
                                <VisualRecommendationRibbon
                                  recommendations={figRecs}
                                  activeKind={fig.kind}
                                  isPro={isPro}
                                  heading={`Switch Figure ${fig.number} visual`}
                                  compact
                                  onSelectKind={(nextKind: FigureKind) => {
                                    if (PRO_FIGURE_KINDS.includes(nextKind) && !isPro) {
                                      openProModal(`${nextKind.toUpperCase()} clinical charts`);
                                      return;
                                    }
                                    dispatch({
                                      type: 'saveFigure',
                                      figure: {
                                        ...fig,
                                        kind: nextKind,
                                        rows:
                                          nextKind === 'prisma'
                                            ? fig.rows
                                            : projectRowsAcrossChartKind(
                                                fig.rows,
                                                fig.kind,
                                                nextKind
                                              ),
                                        updatedAt: new Date().toISOString(),
                                      },
                                    });
                                  }}
                                />
                              </div>
                            )}
                            <div
                              className={styles.embeddedFigureSvg}
                              dangerouslySetInnerHTML={{ __html: renderFigureSvg(fig) }}
                            />
                            <figcaption className={styles.embeddedCaptionWrap}>
                              <input
                                type='text'
                                className={styles.inlineMetaInput}
                                value={fig.caption}
                                aria-label={`Caption for Figure ${fig.number}`}
                                onChange={(event) =>
                                  dispatch({
                                    type: 'updateFigureCaption',
                                    id: fig.id,
                                    caption: event.target.value,
                                  })
                                }
                              />
                            </figcaption>
                          </figure>
                        );
                      }

                      const isHero3 = cluster.panels.length === 3;
                      const stem = `figure-${cluster.figureNumber}`;
                      return (
                        <figure
                          key={cluster.id}
                          id={`ln-fig-${cluster.figureNumber}`}
                          className={styles.figureClusterCard}
                        >
                          <div className={styles.figureClusterHead}>
                            <div className={styles.figureClusterTitle}>
                              <strong>{cluster.groupKey}</strong>
                              <span>{cluster.title}</span>
                            </div>
                            <div className={styles.sectionActions}>
                              <button
                                type='button'
                                className={styles.sectionAction}
                                onClick={() =>
                                  downloadCompositeFigureSvg(
                                    cluster.panels,
                                    stem,
                                    `${cluster.groupKey}. ${cluster.title}`
                                  )
                                }
                              >
                                Composite SVG
                              </button>
                              <button
                                type='button'
                                className={styles.sectionAction}
                                onClick={() => {
                                  if (!isPro) {
                                    openProModal('600-DPI composite PNG export');
                                    return;
                                  }
                                  downloadCompositeFigurePng(
                                    cluster.panels,
                                    stem,
                                    `${cluster.groupKey}. ${cluster.title}`,
                                    3
                                  );
                                }}
                              >
                                600-DPI PNG
                              </button>
                            </div>
                          </div>
                          <div className={styles.figureClusterGrid}>
                            {cluster.panels.map((panel, pIdx) => {
                              const letter = (
                                panel.panelLabel || String.fromCharCode(97 + pIdx)
                              ).toLowerCase();
                              const panelDomId = `ln-fig-${cluster.figureNumber}-${letter}`;
                              const isHighlighted =
                                highlightedFigureId === panelDomId ||
                                highlightedFigureId === `ln-fig-${cluster.figureNumber}`;
                              const isHero = isHero3 && pIdx === 0;
                              const ribbonOpen = inlineRibbonFigureId === panel.id;
                              const panelRecs = ribbonOpen
                                ? rankVisualizationsForData({
                                    rows: panel.rows,
                                    currentKind: panel.kind,
                                    presetId: panel.presetId,
                                    prisma: panel.prisma,
                                    sourceHintText: `${panel.title} ${doc.sections.results}`,
                                    checklistName: doc.checklistName,
                                  })
                                : [];

                              return (
                                <div
                                  key={panel.id}
                                  id={panelDomId}
                                  className={`${isHighlighted ? styles.atomicPanelHighlighted : styles.atomicPanelCard} ${isHero ? styles.atomicPanelHero : ''}`}
                                >
                                  <div className={styles.atomicPanelHead}>
                                    <span className={styles.atomicPanelMeta}>
                                      <span className={styles.atomicPanelLetter}>{letter}</span>
                                      <span className={styles.atomicPanelName}>{panel.title}</span>
                                    </span>
                                    <span className={styles.atomicPanelActions}>
                                      <button
                                        type='button'
                                        className={styles.atomicPanelBtn}
                                        onClick={() =>
                                          setInlineRibbonFigureId((prev) =>
                                            prev === panel.id ? null : panel.id
                                          )
                                        }
                                      >
                                        {ribbonOpen ? 'Close' : 'Visual'}
                                      </button>
                                      <button
                                        type='button'
                                        className={styles.atomicPanelBtn}
                                        onClick={() =>
                                          dispatch({
                                            type: 'openFigureStudio',
                                            figureId: panel.id,
                                          })
                                        }
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type='button'
                                        className={styles.atomicPanelBtn}
                                        onClick={() => downloadFigureSvg(panel)}
                                      >
                                        SVG
                                      </button>
                                    </span>
                                  </div>
                                  {ribbonOpen && (
                                    <div className='border-b border-slate-200 bg-slate-50 p-2.5'>
                                      <VisualRecommendationRibbon
                                        recommendations={panelRecs}
                                        activeKind={panel.kind}
                                        isPro={isPro}
                                        heading={`Switch Panel ${cluster.figureNumber}${letter} visual`}
                                        compact
                                        onSelectKind={(nextKind: FigureKind) => {
                                          if (PRO_FIGURE_KINDS.includes(nextKind) && !isPro) {
                                            openProModal(`${nextKind.toUpperCase()} clinical charts`);
                                            return;
                                          }
                                          dispatch({
                                            type: 'saveFigure',
                                            figure: {
                                              ...panel,
                                              kind: nextKind,
                                              rows:
                                                nextKind === 'prisma'
                                                  ? panel.rows
                                                  : projectRowsAcrossChartKind(
                                                      panel.rows,
                                                      panel.kind,
                                                      nextKind
                                                    ),
                                              updatedAt: new Date().toISOString(),
                                            },
                                          });
                                        }}
                                      />
                                    </div>
                                  )}
                                  <div
                                    className={styles.atomicPanelSvg}
                                    dangerouslySetInnerHTML={{
                                      __html: renderFigureSvg({
                                        ...panel,
                                        widthMode: isHero ? 'double' : 'single',
                                      }),
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                          {cluster.caption && (
                            <figcaption className={styles.figureClusterCaption}>
                              {cluster.caption}
                            </figcaption>
                          )}
                        </figure>
                      );
                    };

                    const inlineAnchoredClusterIds = new Set<string>();
                    const previewBlocks = isSectionPreview
                      ? parseManuscriptBlocks(text || '[Empty section]')
                      : [];
                    const sectionAnchoredClusters = isSectionPreview
                      ? figureClusters.filter(
                          (c) => c.anchorSection === section && Boolean(c.anchorSubheading)
                        )
                      : [];

                    return (
                      <section
                        key={section}
                        id={`ln-sec-${section}`}
                        className={
                          state.activeSection === section || isReviewMenuOpen || isInsertMenuOpen
                            ? `${styles.sectionBlock} ${styles.sectionBlockActive}`
                            : styles.sectionBlock
                        }
                      >
                        <div className={styles.sectionHead}>
                          <div className='flex min-w-0 flex-wrap items-center gap-2'>
                            {editingSectionTitle === section ? (
                              <input
                                type='text'
                                autoFocus
                                className={styles.sectionTitleInput}
                                value={sectionTitleDraft}
                                aria-label={`Rename ${SECTION_LABELS[section]} section heading`}
                                onChange={(e) => setSectionTitleDraft(e.target.value)}
                                onBlur={() => handleCommitSectionTitle(section)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleCommitSectionTitle(section);
                                  } else if (e.key === 'Escape') {
                                    setEditingSectionTitle(null);
                                  }
                                }}
                              />
                            ) : (
                              <h2
                                className={styles.sectionTitleEditable}
                                title='Click to rename section heading'
                                onClick={() => {
                                  setSectionTitleDraft(getSectionLabel(doc, section));
                                  setEditingSectionTitle(section);
                                }}
                              >
                                {getSectionLabel(doc, section)}
                              </h2>
                            )}
                            {section !== 'references' && (
                              <span
                                className={`whitespace-nowrap tabular-nums text-[13px] ${
                                  isOverSectionLimit
                                    ? 'font-semibold text-amber-800'
                                    : 'text-slate-500'
                                }`}
                              >
                                {abstractLimit === 0
                                  ? `${secWords}w (no separate abstract for ${activeWriterPiece})`
                                  : abstractLimit !== null
                                    ? `${secWords} / ${abstractLimit} words${
                                        isOverSectionLimit
                                          ? ` (+${secWords - abstractLimit} over ${selectedImprint.iconMonogram} limit)`
                                          : ''
                                      }`
                                    : `${secWords} words`}
                              </span>
                            )}
                            {sectionCiteNums.length > 0 && (
                              <button
                                type='button'
                                className={
                                  expandedSectionRefs === section
                                    ? styles.sectionRefsBtnActive
                                    : styles.sectionRefsBtn
                                }
                                aria-expanded={expandedSectionRefs === section}
                                aria-label={`Inspect ${sectionCiteNums.length} cited references in ${SECTION_LABELS[section]}`}
                                onClick={() =>
                                  setExpandedSectionRefs((prev) => (prev === section ? null : section))
                                }
                              >
                                <BookOpen size={13} aria-hidden='true' />
                                <span>
                                  {sectionCiteNums.length} {sectionCiteNums.length === 1 ? 'ref' : 'refs'}
                                </span>
                                <ChevronDown size={13} aria-hidden='true' />
                              </button>
                            )}
                            {sectionOpenComments.length > 0 && (
                              <button
                                type='button'
                                className={styles.sectionNotesBtn}
                                onClick={() => handleOpenInlineCommentForSection(section, 'note')}
                                title='View or add co-author notes and suggestions'
                              >
                                <MessageSquare size={12} aria-hidden='true' />
                                <span>
                                  {sectionOpenComments.length}{' '}
                                  {sectionOpenComments.length === 1 ? 'note' : 'notes'}
                                </span>
                              </button>
                            )}
                            {isOverSectionLimit && abstractLimit && !isSectionPreview && (
                              <button
                                type='button'
                                disabled={restyleLoading !== null}
                                onClick={() => void handleTrimSectionToLimit(section, abstractLimit)}
                                className='inline-flex min-h-[30px] items-center whitespace-nowrap rounded border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-950 transition-colors duration-150 hover:bg-amber-100'
                              >
                                Trim to {abstractLimit}w
                              </button>
                            )}
                          </div>
                          <div className={styles.sectionActions}>
                            {section !== 'references' && (
                              <>
                                <div className={styles.sectionMenuWrap} data-section-menu='true'>
                                  <button
                                    type='button'
                                    className={
                                      isReviewMenuOpen ? styles.sectionActionOpen : styles.sectionAction
                                    }
                                    aria-haspopup='menu'
                                    aria-expanded={isReviewMenuOpen}
                                    aria-label={`Review and write tools for ${SECTION_LABELS[section]}`}
                                    onClick={() =>
                                      setOpenSectionMenu((prev) =>
                                        prev?.section === section && prev.menu === 'review'
                                          ? null
                                          : { section, menu: 'review' }
                                      )
                                    }
                                  >
                                    <MessageSquarePlus size={14} aria-hidden='true' />
                                    <span>Review</span>
                                    <ChevronDown size={13} aria-hidden='true' />
                                  </button>
                                  {isReviewMenuOpen && (
                                    <div className={styles.sectionDropdown} role='menu'>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          handleOpenInlineCommentForSection(section, 'note');
                                        }}
                                      >
                                        <MessageSquare size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Add co-author note</strong>
                                          <span>Comment on this section for collaborators</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          handleOpenInlineCommentForSection(section, 'suggestion');
                                        }}
                                      >
                                        <PenLine size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Suggest tracked edit</strong>
                                          <span>Propose red/green diff with Accept/Reject</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          handleOpenInlineCommentForSection(section, 'ai');
                                        }}
                                      >
                                        <Sparkles size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Comment with AI Writer</strong>
                                          <span>Get journal-styled rewrite suggestions</span>
                                        </span>
                                      </button>
                                      <div className={styles.toolsDivider} />
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          setReadingMode(false);
                                          setSectionPreviewMap((prev) => ({ ...prev, [section]: false }));
                                          handleContinue(section, (state.ghost?.variantIndex ?? -1) + 1);
                                        }}
                                      >
                                        <BookOpen size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Continue writing</strong>
                                          <span>Draft the next paragraph (Ctrl+J)</span>
                                        </span>
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className={styles.sectionMenuWrap} data-section-menu='true'>
                                  <button
                                    type='button'
                                    className={
                                      isInsertMenuOpen ? styles.sectionActionOpen : styles.sectionAction
                                    }
                                    aria-haspopup='menu'
                                    aria-expanded={isInsertMenuOpen}
                                    aria-label={`Insert citations, figures, or tables in ${SECTION_LABELS[section]}`}
                                    onClick={() =>
                                      setOpenSectionMenu((prev) =>
                                        prev?.section === section && prev.menu === 'insert'
                                          ? null
                                          : { section, menu: 'insert' }
                                      )
                                    }
                                  >
                                    <Plus size={14} aria-hidden='true' />
                                    <span>Insert</span>
                                    <ChevronDown size={13} aria-hidden='true' />
                                  </button>
                                  {isInsertMenuOpen && (
                                    <div className={styles.sectionDropdown} role='menu'>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          dispatch({ type: 'setActiveSection', section });
                                          dispatch({ type: 'openRight', tab: 'papers' });
                                          if (state.paperResults.length === 0 && state.paperQuery) {
                                            handleSearchPapers(state.paperQuery);
                                          }
                                        }}
                                      >
                                        <BookMarked size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Cite paper (@)</strong>
                                          <span>Search Crossref and PubMed citations</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          dispatch({ type: 'setActiveSection', section });
                                          setMentionModalSection(section);
                                        }}
                                      >
                                        <Link2 size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Link data, equipment, or table (@)</strong>
                                          <span>Insert traceable @DATA, @EQ, or @TBL reference</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          dispatch({ type: 'setActiveSection', section });
                                          handleAddStructuredTable('results', section);
                                        }}
                                      >
                                        <FileSpreadsheet size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Results structured table</strong>
                                          <span>Typed assay columns, units, formulas &amp; Data Entry Agent</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          dispatch({ type: 'setActiveSection', section });
                                          handleAddStructuredTable('materials', section);
                                        }}
                                      >
                                        <FileSpreadsheet size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Materials &amp; equipment table</strong>
                                          <span>Track apparatus SKUs, reagents, lot # and RRIDs</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          dispatch({ type: 'setActiveSection', section });
                                          handleAddStructuredTable('registration', section);
                                        }}
                                      >
                                        <FileSpreadsheet size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Entity registration table</strong>
                                          <span>Register animals, cell lines, plasmids, or cohorts</span>
                                        </span>
                                      </button>
                                      <button
                                        type='button'
                                        role='menuitem'
                                        className={styles.sectionMenuItem}
                                        onClick={() => {
                                          setOpenSectionMenu(null);
                                          dispatch({ type: 'setActiveSection', section });
                                          setInlineFigureSeed((prev) =>
                                            prev?.section === section && !prev.selectedText && !prev.table
                                              ? null
                                              : { section }
                                          );
                                        }}
                                      >
                                        <BarChart3 size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                        <span className={styles.sectionMenuItemText}>
                                          <strong>Insert figure</strong>
                                          <span>Build or attach a chart inline</span>
                                        </span>
                                      </button>
                                      {section === 'results' && (
                                        <>
                                          <button
                                            type='button'
                                            role='menuitem'
                                            className={styles.sectionMenuItem}
                                            onClick={() => {
                                              setOpenSectionMenu(null);
                                              dispatch({ type: 'openFigureStudio', figureId: null });
                                            }}
                                          >
                                            <SlidersHorizontal size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                            <span className={styles.sectionMenuItemText}>
                                              <strong>Figure Studio</strong>
                                              <span>Open full publication chart studio</span>
                                            </span>
                                          </button>
                                          <button
                                            type='button'
                                            role='menuitem'
                                            className={styles.sectionMenuItem}
                                            onClick={() => {
                                              setOpenSectionMenu(null);
                                              dispatch({ type: 'openTableStudio', tableId: null });
                                            }}
                                          >
                                            <Table2 size={15} className={styles.toolsMenuIcon} aria-hidden='true' />
                                            <span className={styles.sectionMenuItemText}>
                                              <strong>Table 1 Studio</strong>
                                              <span>Insert structured cohort summary table</span>
                                            </span>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {!isSectionPreview && (isProposalMode || hasRichMarkdownSyntax(text)) && (
                                  <button
                                    type='button'
                                    className={
                                      rawMarkdownMap[section]
                                        ? styles.sectionActionOpen
                                        : styles.sectionAction
                                    }
                                    aria-pressed={Boolean(rawMarkdownMap[section])}
                                    onClick={() =>
                                      setRawMarkdownMap((prev) => ({
                                        ...prev,
                                        [section]: !prev[section],
                                      }))
                                    }
                                  >
                                    <span>{rawMarkdownMap[section] ? 'Rich editor' : 'Markdown'}</span>
                                  </button>
                                )}

                                <button
                                  type='button'
                                  className={
                                    isSectionPreview ? styles.sectionActionOpen : styles.sectionAction
                                  }
                                  aria-pressed={isSectionPreview}
                                  onClick={() => {
                                    if (readingMode) {
                                      setReadingMode(false);
                                      setSectionPreviewMap((prev) => ({ ...prev, [section]: false }));
                                      dispatch({ type: 'setActiveSection', section });
                                    } else {
                                      setSectionPreviewMap((prev) => ({
                                        ...prev,
                                        [section]: !prev[section],
                                      }));
                                    }
                                  }}
                                >
                                  {isSectionPreview ? (
                                    <>
                                      <PenLine size={14} aria-hidden='true' />
                                      <span>Edit</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye size={14} aria-hidden='true' />
                                      <span>Preview</span>
                                    </>
                                  )}
                                </button>
                              </>
                            )}
                            <button
                              type='button'
                              className={isLocked ? styles.readyBtnOn : styles.readyBtn}
                              onClick={() => dispatch({ type: 'toggleSectionLock', section })}
                            >
                              {isLocked ? (
                                <>
                                  <Check size={14} aria-hidden='true' />
                                  <span>Ready</span>
                                </>
                              ) : (
                                <span>Mark ready</span>
                              )}
                            </button>
                          </div>
                        </div>

                        {expandedSectionRefs === section && sectionCiteNums.length > 0 && (
                          <div
                            className={styles.sectionRefsDrawer}
                            role='region'
                            aria-label={`Cited references in ${SECTION_LABELS[section]}`}
                          >
                            <div className={styles.sectionRefsDrawerHead}>
                              <span>
                                Cited in {SECTION_LABELS[section]} ({sectionCiteNums.length})
                              </span>
                              <button
                                type='button'
                                className={styles.closeBtn}
                                aria-label={`Close ${SECTION_LABELS[section]} references`}
                                onClick={() => setExpandedSectionRefs(null)}
                              >
                                ×
                              </button>
                            </div>
                            <ul className={styles.sectionRefsList}>
                              {sectionCiteNums.map((num) => {
                                const rec = doc.citations.find((c) => c.number === num);
                                const fb = parsedRefLines[num];
                                const shortText = shortCitationLabel(rec?.authors || '', rec?.year || '', fb?.raw);
                                const refTitle =
                                  rec?.title || fb?.raw || 'Not yet linked in References';
                                const refHref =
                                  rec?.url ||
                                  (rec?.doi ? `https://doi.org/${rec.doi}` : null) ||
                                  fb?.url ||
                                  null;
                                return (
                                  <li key={num} className={styles.sectionRefsRow}>
                                    <button
                                      type='button'
                                      className={styles.sectionRefsNumBtn}
                                      onClick={() => {
                                        setActiveCitePopover({ section, number: num });
                                        setExpandedSectionRefs(null);
                                      }}
                                    >
                                      [{num}] {shortText || `Ref ${num}`}
                                    </button>
                                    <span className={styles.sectionRefsTitle}>{refTitle}</span>
                                    <div className={styles.sectionRefsActions}>
                                      {!readingMode && (
                                        <button
                                          type='button'
                                          className={styles.sectionAction}
                                          onClick={() => {
                                            const hit = findCitationOccurrence(text, num);
                                            const area = sectionTextareaRefs.current[section];
                                            setExpandedSectionRefs(null);
                                            if (hit && area) {
                                              area.focus();
                                              area.setSelectionRange(hit.start, hit.end);
                                              setCursorCiteMatch({
                                                section,
                                                raw: text.slice(hit.start, hit.end),
                                                numbers: [num],
                                              });
                                            }
                                            setActiveCitePopover({ section, number: num });
                                          }}
                                        >
                                          Locate
                                        </button>
                                      )}
                                      {refHref && (
                                        <a
                                          href={refHref}
                                          target='_blank'
                                          rel='noopener noreferrer'
                                          className={styles.sectionAction}
                                        >
                                          DOI
                                        </a>
                                      )}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        {isSectionPreview ? (
                          <div
                            className={styles.richProseBox}
                            onClick={(event) => {
                              if (readingMode) return;
                              const target = event.target as HTMLElement | null;
                              if (target?.closest('a, button, input, select, textarea')) return;
                              const selectedStr = (window.getSelection()?.toString() || '').trim();
                              if (selectedStr.length > 0) return;
                              setSectionPreviewMap((prev) => ({ ...prev, [section]: false }));
                              dispatch({ type: 'setActiveSection', section });
                              window.requestAnimationFrame(() => {
                                sectionTextareaRefs.current[section]?.focus();
                              });
                            }}
                            onMouseUp={() => {
                              if (section === 'references' || typeof window === 'undefined') return;
                              const selectedStr = (window.getSelection()?.toString() || '').trim();
                              if (selectedStr.length >= 4) {
                                const idx = text.indexOf(selectedStr);
                                setSelection({
                                  section,
                                  start: idx >= 0 ? idx : 0,
                                  end: idx >= 0 ? idx + selectedStr.length : selectedStr.length,
                                  text: selectedStr,
                                });
                              }
                            }}
                          >
                            {(() => {
                              const nodes: ReactNode[] = [];
                              let activeHeadingText = '';

                              const flushInlineFiguresForHeading = (headingText: string, keySuffix: string) => {
                                if (!headingText || sectionAnchoredClusters.length === 0) return;
                                const lowerH = headingText.toLowerCase();
                                for (const cl of sectionAnchoredClusters) {
                                  if (inlineAnchoredClusterIds.has(cl.id)) continue;
                                  const needle = (cl.anchorSubheading || '').trim().toLowerCase();
                                  if (needle && lowerH.includes(needle)) {
                                    inlineAnchoredClusterIds.add(cl.id);
                                    nodes.push(
                                      <Fragment key={`inline-fig-${cl.id}-${keySuffix}`}>
                                        {renderAtomicClusterCard(cl)}
                                      </Fragment>
                                    );
                                  }
                                }
                              };

                              previewBlocks.forEach((block, bIdx) => {
                                if (block.kind === 'hr') {
                                  nodes.push(<hr key={bIdx} className={styles.richRule} />);
                                  return;
                                }
                                if (block.kind === 'figureCallout') {
                                  nodes.push(
                                    <figure key={bIdx} className={styles.richFigureCallout}>
                                      <figcaption className={styles.richFigureCalloutCaption}>
                                        <strong>{block.label}</strong>
                                        {block.filename ? (
                                          <code className={styles.inlineCode}>{block.filename}</code>
                                        ) : null}
                                        <span>{renderInlineTokens(block.caption, true)}</span>
                                      </figcaption>
                                    </figure>
                                  );
                                  return;
                                }
                                if (block.kind === 'heading') {
                                  flushInlineFiguresForHeading(activeHeadingText, `before-${bIdx}`);
                                  activeHeadingText = block.text;
                                  if (block.level === 2) {
                                    nodes.push(
                                      <h3 key={bIdx} className={styles.richHeading2}>
                                        {renderInlineTokens(block.text, true)}
                                      </h3>
                                    );
                                  } else if (block.level === 3) {
                                    nodes.push(
                                      <h3 key={bIdx} className={styles.richHeading3}>
                                        {renderInlineTokens(block.text, true)}
                                      </h3>
                                    );
                                  } else {
                                    nodes.push(
                                      <h4 key={bIdx} className={styles.richHeading4}>
                                        {renderInlineTokens(block.text, true)}
                                      </h4>
                                    );
                                  }
                                  return;
                                }
                                if (block.kind === 'table') {
                                  nodes.push(
                                    <div key={bIdx} className={styles.richTableWrap}>
                                      <table className={styles.richTable}>
                                        <thead>
                                          <tr>
                                            {block.headers.map((h, hIdx) => (
                                              <th key={hIdx}>{renderInlineTokens(h, true)}</th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {block.rows.map((row, rIdx) => (
                                            <tr key={rIdx}>
                                              {row.map((cell, cIdx) => (
                                                <td key={cIdx}>{renderInlineTokens(cell, true)}</td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  );
                                  return;
                                }
                                if (block.kind === 'list') {
                                  nodes.push(
                                    <ul key={bIdx} className={styles.richList}>
                                      {block.items.map((item, iIdx) => (
                                        <li key={iIdx}>{renderInlineTokens(item, true)}</li>
                                      ))}
                                    </ul>
                                  );
                                  return;
                                }
                                if (block.kind === 'orderedList') {
                                  nodes.push(
                                    <ol key={bIdx} start={block.start} className={styles.richOrderedList}>
                                      {block.items.map((item, iIdx) => (
                                        <li key={iIdx}>{renderInlineTokens(item, true)}</li>
                                      ))}
                                    </ol>
                                  );
                                  return;
                                }
                                nodes.push(
                                  <p key={bIdx} className={styles.richPara}>
                                    {renderInlineTokens(block.text, true)}
                                  </p>
                                );
                              });

                              flushInlineFiguresForHeading(activeHeadingText, 'end');
                              return nodes;
                            })()}
                          </div>
                        ) : useWysiwygEditor ? (
                          <RichSectionEditor
                            value={text}
                            placeholder={placeholderFor(section, doc.checklistName, isProposalMode)}
                            ariaLabel={`${getSectionLabel(doc, section)} content`}
                            onFocus={() => dispatch({ type: 'setActiveSection', section })}
                            onChange={(nextMarkdown) =>
                              dispatch({
                                type: 'updateSection',
                                section,
                                value: nextMarkdown,
                              })
                            }
                            onTextSelect={(selectedText) => {
                              if (section !== 'references' && selectedText.length >= 3) {
                                const idx = text.indexOf(selectedText);
                                setSelection({
                                  section,
                                  start: idx >= 0 ? idx : 0,
                                  end: idx >= 0 ? idx + selectedText.length : selectedText.length,
                                  text: selectedText,
                                });
                              } else if (selection?.section === section) {
                                setSelection(null);
                              }
                            }}
                          />
                        ) : (
                        <textarea
                          ref={(node) => {
                            sectionTextareaRefs.current[section] = node;
                          }}
                          className={styles.editorArea}
                          rows={rows}
                          value={text}
                          placeholder={placeholderFor(section, doc.checklistName, isProposalMode)}
                          aria-label={`${SECTION_LABELS[section]} content`}
                          onFocus={() => dispatch({ type: 'setActiveSection', section })}
                          onSelect={(event) => {
                            const el = event.currentTarget;
                            const start = el.selectionStart ?? 0;
                            const end = el.selectionEnd ?? start;
                            cursorMapRef.current[section] = { start, end };
                            if (section !== 'references') {
                              const hit = findCitationsAtCursor(el.value, start);
                              setCursorCiteMatch(
                                hit ? { section, raw: hit.raw, numbers: hit.numbers } : null
                              );
                            }
                            const selectedText = el.value.slice(start, end).trim();
                            if (section !== 'references' && selectedText.length >= 3) {
                              setSelection({ section, start, end, text: selectedText });
                            } else if (selection?.section === section) {
                              setSelection(null);
                            }
                          }}
                          onMouseUp={(event) => {
                            const el = event.currentTarget;
                            const start = el.selectionStart ?? 0;
                            const end = el.selectionEnd ?? start;
                            cursorMapRef.current[section] = { start, end };
                            if (section !== 'references') {
                              const hit = findCitationsAtCursor(el.value, start);
                              setCursorCiteMatch(
                                hit ? { section, raw: hit.raw, numbers: hit.numbers } : null
                              );
                            }
                            const selectedText = el.value.slice(start, end).trim();
                            if (section !== 'references' && selectedText.length >= 3) {
                              setSelection({ section, start, end, text: selectedText });
                            }
                          }}
                          onKeyUp={(event) => {
                            const el = event.currentTarget;
                            const start = el.selectionStart ?? 0;
                            const end = el.selectionEnd ?? 0;
                            cursorMapRef.current[section] = { start, end };
                            if (section !== 'references') {
                              const hit = findCitationsAtCursor(el.value, start);
                              setCursorCiteMatch(
                                hit ? { section, raw: hit.raw, numbers: hit.numbers } : null
                              );
                            }
                            const selectedText = el.value.slice(start, end).trim();
                            if (section !== 'references' && selectedText.length >= 3) {
                              setSelection({ section, start, end, text: selectedText });
                            }
                          }}
                          onChange={(event) => {
                            const val = event.target.value;
                            cursorMapRef.current[section] = {
                              start: event.currentTarget.selectionStart ?? val.length,
                              end: event.currentTarget.selectionEnd ?? val.length,
                            };
                            dispatch({ type: 'updateSection', section, value: val });
                            if (val.endsWith('/')) dispatch({ type: 'setSlashSection', section });
                            else if (state.slashSection === section)
                              dispatch({ type: 'setSlashSection', section: null });
                            if (val.endsWith('@')) dispatch({ type: 'openRight', tab: 'papers' });
                          }}
                        />
                        )}

                        {selection && selection.section === section && (
                          <div className={styles.rewriteBar} role='toolbar' aria-label='Highlight to comment or rewrite'>
                            <button
                              type='button'
                              onClick={() => handleOpenInlineCommentForSection(section, 'note')}
                              className='inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100'
                            >
                              <MessageSquare size={13} aria-hidden='true' />
                              <span>Add note</span>
                            </button>
                            <button
                              type='button'
                              onClick={() => handleOpenInlineCommentForSection(section, 'suggestion')}
                              className='inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors duration-150 hover:bg-emerald-100'
                            >
                              <PenLine size={13} aria-hidden='true' />
                              <span>Suggest edit</span>
                            </button>
                            <button
                              type='button'
                              disabled={rewriteLoading}
                              onClick={() => handleOpenInlineCommentForSection(section, 'ai')}
                              className='inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#5b34e0] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#163282]'
                            >
                              Comment with AI Writer
                            </button>
                            <button
                              type='button'
                              onClick={() => {
                                setInlineFigureSeed({
                                  section,
                                  selectedText: selection.text,
                                });
                                setSelection(null);
                              }}
                              className='inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#5b34e0] bg-[#f1effb] px-3 py-1.5 text-xs font-semibold text-[#5b34e0] transition-colors duration-150 hover:bg-[#eae4fd]'
                            >
                              Visualize selection
                            </button>
                            <button
                              type='button'
                              className={styles.sectionAction}
                              disabled={rewriteLoading}
                              onClick={() => void handleRewriteSelection('paraphrase')}
                            >
                              Paraphrase
                            </button>
                            <button
                              type='button'
                              className={styles.sectionAction}
                              disabled={rewriteLoading}
                              onClick={() => void handleRewriteSelection('shorten')}
                            >
                              Shorten
                            </button>
                            <button
                              type='button'
                              className={styles.sectionAction}
                              disabled={rewriteLoading}
                              onClick={() => void handleRewriteSelection('scientific')}
                            >
                              Scientific tone
                            </button>
                            <button
                              type='button'
                              className={styles.sectionAction}
                              disabled={rewriteLoading}
                              onClick={() => void handleRewriteSelection('cite-claim')}
                            >
                              Find citation
                            </button>
                            <button
                              type='button'
                              className={styles.sectionAction}
                              onClick={() => void handleRewriteSelection('bold')}
                            >
                              Bold
                            </button>
                            <button
                              type='button'
                              className={styles.sectionAction}
                              onClick={() => void handleRewriteSelection('italic')}
                            >
                              Italic
                            </button>
                            <button
                              type='button'
                              className={styles.linkBtn}
                              onClick={() => setSelection(null)}
                            >
                              Close
                            </button>
                          </div>
                        )}

                        {structuredTables
                          .filter((t) => t.section === section)
                          .map((tbl) => (
                            <InlineStructuredTableBlock
                              key={tbl.id}
                              table={tbl}
                              onChange={handleUpdateStructuredTable}
                              onSubmitToDataLibrary={handleSubmitStructuredTableToLibrary}
                              onPlotInFigures={handlePlotStructuredTable}
                              onDelete={handleDeleteStructuredTable}
                            />
                          ))}

                        {inlineFigureSeed && inlineFigureSeed.section === section && (
                          <InlineFigureComposer
                            doc={doc}
                            seed={inlineFigureSeed}
                            activePresetId={
                              (selectedImprint.figurePresetId || 'conductscience-journal') as JournalPresetId
                            }
                            isPro={isPro}
                            onRequirePro={openProModal}
                            onInsertFigure={(fig) => {
                              setInlineFigureSeed(null);
                              dispatch({ type: 'saveFigure', figure: fig });
                            }}
                            onOpenFullStudio={(figDraft) => {
                              setInlineFigureSeed(null);
                              setStudioSeedDraft(figDraft);
                              dispatch({ type: 'openFigureStudio', figureId: null });
                            }}
                            onClose={() => setInlineFigureSeed(null)}
                          />
                        )}

                        {activeCommentDraft && activeCommentDraft.section === section && (
                          <InlineCommentComposer
                            draft={activeCommentDraft}
                            journalTitle={selectedImprint.title}
                            authorLabel={currentCollaboratorLabel}
                            loading={commentLoading}
                            onSubmit={(commentText) => void handleSubmitNewInlineComment(commentText)}
                            onSubmitNote={handleSubmitHumanNote}
                            onSubmitSuggestion={handleSubmitHumanSuggestion}
                            onCancel={() => setActiveCommentDraft(null)}
                          />
                        )}

                        <InlineCommentThreadList
                          comments={(doc.inlineComments || []).filter((c) => c.section === section)}
                          replyLoadingId={commentReplyLoadingId}
                          onReply={(cid, replyText) => void handleReplyInlineComment(cid, replyText)}
                          onReplyHuman={handleReplyHumanComment}
                          onApplyProposal={handleApplyCommentProposal}
                          onRejectProposal={handleRejectCommentProposal}
                          onResolve={handleResolveInlineComment}
                        />

                        {!readingMode &&
                          cursorCiteMatch &&
                          cursorCiteMatch.section === section &&
                          cursorCiteMatch.numbers.length > 0 && (
                            <div
                              className={styles.cursorCiteBar}
                              role='region'
                              aria-label={`Citations at cursor ${cursorCiteMatch.raw}`}
                            >
                              <span className={styles.smartCitationLabel}>
                                Citation {cursorCiteMatch.raw}:
                              </span>
                              {cursorCiteMatch.numbers.map((num) => {
                                const rec = doc.citations.find((c) => c.number === num);
                                const fb = parsedRefLines[num];
                                const shortText = shortCitationLabel(
                                  rec?.authors || '',
                                  rec?.year || '',
                                  fb?.raw
                                );
                                const isOpen = activeCiteNum === num;
                                return (
                                  <button
                                    key={num}
                                    type='button'
                                    className={isOpen ? styles.smartCiteBtnActive : styles.smartCiteBtn}
                                    onClick={() =>
                                      setActiveCitePopover(isOpen ? null : { section, number: num })
                                    }
                                    aria-expanded={isOpen}
                                  >
                                    [{num}]{shortText ? ` ${shortText}` : ''}
                                  </button>
                                );
                              })}
                              <button
                                type='button'
                                className={styles.linkBtn}
                                onClick={() => setCursorCiteMatch(null)}
                              >
                                Dismiss
                              </button>
                            </div>
                          )}

                        {activeCiteNum !== null && (
                          <div className={styles.smartCitePopover} role='region' aria-label={`Citation ${activeCiteNum} details`}>
                            <div className={styles.smartCitePopoverHead}>
                              <div>
                                <div className={styles.smartCiteTitle}>
                                  [{activeCiteNum}]{' '}
                                  {activeCiteRecord?.title ||
                                    activeCiteFallback?.raw ||
                                    'Reference not yet linked in bibliography'}
                                </div>
                                {activeCiteRecord && (
                                  <div className={styles.smartCiteMeta}>
                                    {[activeCiteRecord.authors, activeCiteRecord.venue, activeCiteRecord.year]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </div>
                              <button
                                type='button'
                                className={styles.closeBtn}
                                onClick={() => setActiveCitePopover(null)}
                                aria-label='Close citation details'
                              >
                                ×
                              </button>
                            </div>
                            <div className={styles.smartCiteActions}>
                              {(activeCiteRecord?.url ||
                                (activeCiteRecord?.doi ? `https://doi.org/${activeCiteRecord.doi}` : null) ||
                                activeCiteFallback?.url) && (
                                <a
                                  href={
                                    activeCiteRecord?.url ||
                                    (activeCiteRecord?.doi ? `https://doi.org/${activeCiteRecord.doi}` : '') ||
                                    activeCiteFallback?.url ||
                                    '#'
                                  }
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className={styles.smartCiteLink}
                                >
                                  {activeCiteRecord?.url ||
                                    (activeCiteRecord?.doi ? `https://doi.org/${activeCiteRecord.doi}` : '') ||
                                    activeCiteFallback?.url}
                                </a>
                              )}
                              <button
                                type='button'
                                className={styles.sectionAction}
                                onClick={() => {
                                  setActiveCitePopover(null);
                                  jumpToSection('references');
                                }}
                              >
                                Jump to References
                              </button>
                              <button
                                type='button'
                                className={styles.sectionAction}
                                onClick={() => {
                                  setActiveCitePopover(null);
                                  dispatch({ type: 'setView', view: 'library' });
                                }}
                              >
                                Open in Library
                              </button>
                            </div>
                          </div>
                        )}

                        {sectionEquations.length > 0 && (
                          <div className={styles.equationStrip} aria-label={`Formatted equations in ${SECTION_LABELS[section]}`}>
                            <div className={styles.equationStripHead}>
                              Typeset equations ({sectionEquations.length})
                            </div>
                            <div className={styles.equationList}>
                              {sectionEquations.map((eq) => (
                                <div key={eq.id} className={styles.equationRow}>
                                  <span className={styles.equationFormula}>
                                    {tokenizeMathExpression(eq.displayText).map((tok, tIdx) =>
                                      tok.kind === 'sub' ? (
                                        <sub key={tIdx}>{tok.value}</sub>
                                      ) : tok.kind === 'sup' ? (
                                        <sup key={tIdx}>{tok.value}</sup>
                                      ) : (
                                        <span key={tIdx}>{tok.value}</span>
                                      )
                                    )}
                                  </span>
                                  <span className={styles.equationNum}>({eq.label})</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {showSlash && (
                          <div className={styles.slashMenu} role='menu' aria-label='Insert command'>
                            <button
                              type='button'
                              role='menuitem'
                              className={styles.slashItem}
                              onClick={() => {
                                dispatch({
                                  type: 'updateSection',
                                  section,
                                  value: text.replace(/\/$/, ''),
                                });
                                handleContinue(section, 0);
                              }}
                            >
                              <strong>/continue</strong>
                              <span>Generate next paragraph with AI</span>
                            </button>
                            <button
                              type='button'
                              role='menuitem'
                              className={styles.slashItem}
                              onClick={() => {
                                dispatch({
                                  type: 'updateSection',
                                  section,
                                  value: text.replace(/\/$/, ''),
                                });
                                dispatch({ type: 'setSlashSection', section: null });
                                dispatch({ type: 'openRight', tab: 'papers' });
                                if (state.paperResults.length === 0 && state.paperQuery) {
                                  handleSearchPapers(state.paperQuery);
                                }
                              }}
                            >
                              <strong>/cite</strong>
                              <span>Search ConductScience Library &amp; insert AMA citation</span>
                            </button>
                            <button
                              type='button'
                              role='menuitem'
                              className={styles.slashItem}
                              onClick={() => {
                                dispatch({
                                  type: 'updateSection',
                                  section,
                                  value: text.replace(/\/$/, ''),
                                });
                                dispatch({ type: 'setSlashSection', section: null });
                                setInlineFigureSeed({ section });
                              }}
                            >
                              <strong>/figure</strong>
                              <span>Insert inline figure box with ranked live visuals</span>
                            </button>
                            <button
                              type='button'
                              role='menuitem'
                              className={styles.slashItem}
                              onClick={() => {
                                dispatch({
                                  type: 'updateSection',
                                  section,
                                  value: text.replace(/\/$/, ''),
                                });
                                dispatch({ type: 'setSlashSection', section: null });
                                dispatch({ type: 'openRight', tab: 'checklist' });
                              }}
                            >
                              <strong>/checklist</strong>
                              <span>Review {doc.checklistName} items</span>
                            </button>
                          </div>
                        )}

                        {showGhost && state.ghost && (
                          <div className={styles.ghostBox} role='region' aria-label='AI writing suggestion'>
                            {state.ghost.loading ? (
                              <p className={styles.ghostText}>Generating continuation...</p>
                            ) : (
                              <>
                                <p className={styles.ghostText}>{state.ghost.text}</p>
                                <div className={styles.ghostBar}>
                                  <button
                                    type='button'
                                    className={`${styles.btnIndigo} ${styles.btnSm}`}
                                    onClick={() => dispatch({ type: 'acceptGhost' })}
                                  >
                                    Accept (Tab)
                                  </button>
                                  <button
                                    type='button'
                                    className={`${styles.btnOutline} ${styles.btnSm}`}
                                    onClick={() =>
                                      handleContinue(section, (state.ghost?.variantIndex ?? 0) + 1)
                                    }
                                  >
                                    Try again
                                  </button>
                                  <button
                                    type='button'
                                    className={styles.linkBtn}
                                    onClick={() => dispatch({ type: 'dismissGhost' })}
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {section === 'results' && (
                          <div className={styles.embeddedFiguresWrap}>
                            {doc.sourceUrl && (
                              <div className={styles.emptyFigureStrip}>
                                <span className={styles.mutedLine}>
                                  Linked source analysis: {doc.track}
                                </span>
                                <a
                                  href={doc.sourceUrl}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className={styles.btnOutline}
                                >
                                  Open interactive session
                                </a>
                              </div>
                            )}
                            <EntryFiles files={doc.attachments ?? []} />
                            {attachedFigures.length > 0 && (
                              <div className={styles.embeddedFigureList}>
                                {attachedFigures.map((fig, idx) => (
                                  <figure key={fig.id} className={styles.embeddedFigureCard}>
                                    <div className={styles.embeddedFigureHead}>
                                      <strong>
                                        Figure {idx + 1} · {fig.label}
                                      </strong>
                                      <div className={styles.sectionActions}>
                                        <a
                                          href={fig.imageUrl}
                                          target='_blank'
                                          rel='noopener noreferrer'
                                          className={styles.sectionAction}
                                        >
                                          Full size
                                        </a>
                                        <button
                                          type='button'
                                          className={styles.linkBtn}
                                          onClick={() =>
                                            dispatch({ type: 'deleteAttachedFigure', id: fig.id })
                                          }
                                        >
                                          Remove
                                        </button>
                                      </div>
                                    </div>
                                    <div className={styles.embeddedFigureSvg}>
                                      <img
                                        src={fig.imageUrl}
                                        alt={fig.caption}
                                        className={styles.attachedFigureImg}
                                      />
                                    </div>
                                    <figcaption className={styles.embeddedCaptionWrap}>
                                      <input
                                        type='text'
                                        className={styles.inlineMetaInput}
                                        value={fig.caption}
                                        aria-label={`Caption for imported Figure ${idx + 1}`}
                                        onChange={(event) =>
                                          dispatch({
                                            type: 'updateAttachedFigureCaption',
                                            id: fig.id,
                                            caption: event.target.value,
                                          })
                                        }
                                      />
                                    </figcaption>
                                  </figure>
                                ))}
                              </div>
                            )}
                            {doc.tables && doc.tables.length > 0 && (
                              <div className={styles.embeddedFigureList} style={{ marginBottom: '0.85rem' }}>
                                {doc.tables.map((tbl) => (
                                  <div key={tbl.id} className={styles.embeddedFigureCard}>
                                    <div className={styles.embeddedFigureHead}>
                                      <strong>{tbl.title}</strong>
                                      <div className={styles.sectionActions}>
                                        <button
                                          type='button'
                                          className={styles.sectionAction}
                                          onClick={() =>
                                            setInlineFigureSeed({ section: 'results', table: tbl })
                                          }
                                        >
                                          Visualize table
                                        </button>
                                        <button
                                          type='button'
                                          className={styles.sectionAction}
                                          onClick={() =>
                                            dispatch({ type: 'openTableStudio', tableId: tbl.id })
                                          }
                                        >
                                          Edit Table
                                        </button>
                                        <button
                                          type='button'
                                          className={styles.sectionAction}
                                          onClick={() => downloadTableCsv(tbl)}
                                        >
                                          CSV
                                        </button>
                                        <button
                                          type='button'
                                          className={styles.linkBtn}
                                          onClick={() => dispatch({ type: 'deleteTable', id: tbl.id })}
                                        >
                                          Remove
                                        </button>
                                      </div>
                                    </div>
                                    <div className={styles.dataTableWrap}>
                                      <table className={styles.dataTable}>
                                        <thead>
                                          <tr>
                                            {tbl.columns.map((c, idx) => (
                                              <th key={idx}>{c}</th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {tbl.rows.map((r, rIdx) => (
                                            <tr key={rIdx}>
                                              {tbl.columns.map((_, cIdx) => (
                                                <td key={cIdx}>{r[cIdx] ?? ''}</td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                    {tbl.footnote && (
                                      <p className={styles.mutedLine}>{tbl.footnote}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {doc.figures.length === 0 ? (
                              <div className={styles.emptyFigureStrip}>
                                <span className={styles.mutedLine}>
                                  Insert a figure box right here to describe what you want or pick from pre-visualized charts autofitted to your manuscript data.
                                </span>
                                <div className={styles.sectionActions}>
                                  <button
                                    type='button'
                                    className={styles.btnIndigo}
                                    onClick={() => setInlineFigureSeed({ section: 'results' })}
                                  >
                                    Insert figure box
                                  </button>
                                  <button
                                    type='button'
                                    className={styles.btnOutline}
                                    onClick={() =>
                                      dispatch({ type: 'openFigureStudio', figureId: null })
                                    }
                                  >
                                    Create Figure 1
                                  </button>
                                  <button
                                    type='button'
                                    className={styles.btnOutline}
                                    onClick={() =>
                                      dispatch({ type: 'openTableStudio', tableId: null })
                                    }
                                  >
                                    Create Table 1
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className={styles.embeddedFigureList}>
                                {figureClusters
                                  .filter((cl) => !inlineAnchoredClusterIds.has(cl.id))
                                  .map((cl) => renderAtomicClusterCard(cl))}
                                <div className='flex flex-wrap gap-2'>
                                  <button
                                    type='button'
                                    className={styles.btnIndigo}
                                    onClick={() => setInlineFigureSeed({ section: 'results' })}
                                  >
                                    + Insert Figure {doc.figures.length + 1} box
                                  </button>
                                  <button
                                    type='button'
                                    className={styles.btnOutline}
                                    onClick={() =>
                                      dispatch({ type: 'openFigureStudio', figureId: null })
                                    }
                                  >
                                    Open Figure Studio
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {section === 'results' && doc.source === 'datathon' && (
                          <div className={styles.ghostBox}>
                            <p className={styles.subTitle}>Datathon Data Analysis</p>
                            <div className={styles.inlineInput}>
                              <input
                                type='text'
                                className={styles.input}
                                value={state.datathonPrompt}
                                onChange={(event) =>
                                  dispatch({ type: 'setDatathonPrompt', value: event.target.value })
                                }
                                aria-label='Datathon analysis question'
                              />
                              <button
                                type='button'
                                className={styles.btnIndigo}
                                onClick={() => dispatch({ type: 'pinDatathonResult' })}
                              >
                                Pin Figure 1
                              </button>
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>

              </article>
            )}
          </main>

          {/* Docked Jenni.ai Bottom Writing Pill (never overlaps manuscript text) */}
          {state.view === 'editor' && (
            <div className={styles.floatingDock}>
              <div className={styles.floatingBar} role='toolbar' aria-label='Writing tools'>
                <button
                  type='button'
                  className={styles.floatPrimary}
                  onClick={() =>
                    handleContinue(state.activeSection, (state.ghost?.variantIndex ?? -1) + 1)
                  }
                >
                  <span>Continue writing</span>
                  <kbd className={styles.kbdLight}>Ctrl J</kbd>
                </button>
                <button
                  type='button'
                  className={styles.floatBtn}
                  onClick={() => {
                    dispatch({ type: 'openRight', tab: 'papers' });
                    if (state.paperResults.length === 0 && state.paperQuery) {
                      handleSearchPapers(state.paperQuery);
                    }
                  }}
                >
                  @ Cite
                </button>
                <button
                  type='button'
                  className={styles.floatBtn}
                  onClick={() => {
                    const targetSec =
                      state.activeSection === 'references' ? 'results' : state.activeSection;
                    setInlineFigureSeed({ section: targetSec });
                    window.setTimeout(() => {
                      document
                        .getElementById(`ln-sec-${targetSec}`)
                        ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                    }, 40);
                  }}
                >
                  + Figure
                </button>
                <button
                  type='button'
                  className={styles.floatBtn}
                  onClick={() =>
                    dispatch({
                      type: 'setSlashSection',
                      section: state.slashSection ? null : state.activeSection,
                    })
                  }
                >
                  / Commands
                </button>
                <span className={styles.wordMeter}>
                  {totalWords} / {targetWords} words
                </span>
              </div>
            </div>
          )}
          </div>

          {/* Right Slide-Over Panel: AI Chat / Find Papers / Checklist */}
          {state.rightPanelOpen && (
            <aside
              className={styles.rightPanel}
              style={{ '--ln-right-w': `${rightPanelWidth}px` } as React.CSSProperties}
              aria-label='Research assistant, citations, and checklist'
            >
              <div
                role='separator'
                aria-orientation='vertical'
                aria-label='Drag to resize right studio panel'
                onMouseDown={handleStartRightPanelResize}
                className={styles.rightResizeHandle}
              />
              <div className={styles.rightTabs} role='tablist'>
                <button
                  type='button'
                  role='tab'
                  aria-selected={state.rightTab === 'ai'}
                  className={state.rightTab === 'ai' ? styles.rtabActive : styles.rtab}
                  onClick={() => dispatch({ type: 'openRight', tab: 'ai' })}
                >
                  AI Chat
                </button>
                <button
                  type='button'
                  role='tab'
                  aria-selected={state.rightTab === 'papers'}
                  className={state.rightTab === 'papers' ? styles.rtabActive : styles.rtab}
                  onClick={() => dispatch({ type: 'openRight', tab: 'papers' })}
                >
                  Find papers
                </button>
                <button
                  type='button'
                  role='tab'
                  aria-selected={state.rightTab === 'checklist'}
                  className={state.rightTab === 'checklist' ? styles.rtabActive : styles.rtab}
                  onClick={() => dispatch({ type: 'openRight', tab: 'checklist' })}
                >
                  Checklist
                </button>
                <button
                  type='button'
                  className={styles.closeBtn}
                  onClick={() => dispatch({ type: 'closeRight' })}
                  aria-label='Close right panel'
                >
                  ×
                </button>
              </div>

              {state.rightTab === 'ai' && (
                <div className={styles.rightBody}>
                  {/* 3-Role Epistemic Studio Switcher: Statistician -> Data Viz -> Writer */}
                  <div
                    role='tablist'
                    aria-label='Epistemic studio roles'
                    className='mb-2 grid grid-cols-3 gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 text-[13px]'
                  >
                    <button
                      type='button'
                      role='tab'
                      aria-selected={studioRole === 'statistician'}
                      onClick={() => setStudioRole('statistician')}
                      className={`min-h-[34px] rounded px-2 py-1 font-medium transition-colors duration-150 ${
                        studioRole === 'statistician'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Statistician
                    </button>
                    <button
                      type='button'
                      role='tab'
                      aria-selected={studioRole === 'dataviz'}
                      onClick={() => setStudioRole('dataviz')}
                      className={`min-h-[34px] rounded px-2 py-1 font-medium transition-colors duration-150 ${
                        studioRole === 'dataviz'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Data Viz
                    </button>
                    <button
                      type='button'
                      role='tab'
                      aria-selected={studioRole === 'writer'}
                      onClick={() => setStudioRole('writer')}
                      className={`min-h-[34px] rounded px-2 py-1 font-medium transition-colors duration-150 ${
                        studioRole === 'writer'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Writer
                    </button>
                  </div>

                  {studioRole === 'statistician' && (
                    <StatisticianWorkbench
                      sections={doc.sections}
                      checklistName={doc.checklistName}
                      ledger={doc.factLedger ?? null}
                      onUpdateLedger={(ledger: StatisticalFactLedgerState) => {
                        dispatch({ type: 'patchDocMeta', patch: { factLedger: ledger } });
                      }}
                      onCompileFigureFromTuples={(rows: FigureDataRow[], title: string) => {
                        const nextFig: NotebookFigure = {
                          ...extractFigureFromText({
                            title: doc.title,
                            abstractText: doc.sections.abstract,
                            resultsText: doc.sections.results,
                            checklistName: doc.checklistName,
                            preferredKind: 'forest',
                            figureNumber: (doc.figures?.length ?? 0) + 1,
                          }),
                          title,
                          rows,
                          presetId: (selectedImprint.figurePresetId || 'conductscience-journal') as JournalPresetId,
                        };
                        dispatch({ type: 'saveFigure', figure: nextFig });
                        dispatch({ type: 'openFigureStudio', figureId: nextFig.id });
                      }}
                    />
                  )}

                  {studioRole === 'dataviz' && (
                    <div className='space-y-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800'>
                      <div>
                        <h3 className='text-sm font-semibold text-slate-900'>Figures &amp; Summary Tables</h3>
                        <p className='mt-0.5 text-slate-600'>
                          Sized to <strong>{selectedImprint.title}</strong> column widths. Build data charts, survival curves, forest plots, PRISMA diagrams, schematics, and Table 1 from your dataset or results.
                        </p>
                      </div>
                      <div className='flex flex-col gap-1.5'>
                        <button
                          type='button'
                          onClick={() => dispatch({ type: 'openFigureStudio', figureId: null })}
                          className='inline-flex min-h-[38px] items-center justify-center rounded-md bg-[#5b34e0] px-3 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#163282]'
                        >
                          Open Figure Studio ({doc.figures.length} saved)
                        </button>
                        <button
                          type='button'
                          onClick={() => dispatch({ type: 'openTableStudio', tableId: null })}
                          className='inline-flex min-h-[36px] items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50'
                        >
                          Open Table 1 &amp; Summary Table Studio ({doc.tables.length} saved)
                        </button>
                      </div>
                    </div>
                  )}

                  {studioRole === 'writer' && (
                    <>
                      <WriterStorePicker
                        selectedJournal={selectedImprint}
                        pieceType={activeWriterPiece}
                        preferredEngine={(doc.preferredWriterEngine || 'auto') as WriterEnginePreference}
                        styleDna={styleDna}
                        authorExemplars={doc.authorExemplars || ''}
                        isResearcherPlus={isResearcherPlus}
                        aiLoading={restyleLoading !== null}
                        activeSectionLabel={getSectionLabel(doc, state.activeSection)}
                        commitCount={docCommits.length}
                        writerDestination={(doc.writerDestination || 'journal') as WriterDestinationMode}
                        personalizedBrief={doc.personalizedBrief || null}
                        activeVoiceProfile={doc.activeVoiceProfile || null}
                        zeroEgressOnly={Boolean(doc.zeroEgressOnly)}
                        critiqueResult={critiqueResult}
                        critiqueLoading={critiqueLoading}
                        conjectureSealedSummary={(() => {
                          const latestSeal = [...docCommits]
                            .reverse()
                            .find((c) => Boolean(c.cryptoSeal))?.cryptoSeal;
                          return latestSeal
                            ? `CryptoSeal #${latestSeal.seal.seq} (${shortFingerprint(latestSeal.sealHash)})`
                            : null;
                        })()}
                        lockedEquipment={equipmentItems}
                        onLockAndInsertApparatus={handleLockAndInsertApparatus}
                        onLockConjecturePreregistration={() => {
                          const sealed = docCommits
                            .filter(
                              (c): c is ManuscriptCommit & { cryptoSeal: CryptoSealEnvelope } =>
                                Boolean(c.cryptoSeal)
                            )
                            .sort((a, b) => a.cryptoSeal.seal.seq - b.cryptoSeal.seal.seq);
                          const previous =
                            sealed.length > 0 ? sealed[sealed.length - 1].cryptoSeal : null;
                          void createChainedSeal({
                            previous,
                            entryId: doc.id,
                            title: doc.title,
                            sections: doc.sections,
                            signer: {
                              account: null,
                              name: (doc.authors || seed.authors || 'Research Author').slice(0, 80),
                            },
                            kind: 'sign',
                            reason: `Conjecture preregistration lock (${doc.personalizedBrief?.name || 'Conjecture RFP'})`,
                          })
                            .then((sealEnvelope) => {
                              handleSignSealRevision({
                                message: `Conjecture preregistration lock (${shortFingerprint(sealEnvelope.sealHash)})`,
                                kind: 'sign',
                                sealEnvelope,
                              });
                            })
                            .catch((err) => {
                              dispatch({
                                type: 'setBanner',
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : 'Could not create CryptoSeal preregistration in this browser.',
                              });
                            });
                        }}
                        onCompileConjectureOutcome={() => {
                          const latestSeal = [...docCommits]
                            .reverse()
                            .find((c) => Boolean(c.cryptoSeal))?.cryptoSeal;
                          const sealNote = latestSeal
                            ? `Preregistration CryptoSeal #${latestSeal.seal.seq}, hash ${shortFingerprint(latestSeal.sealHash)}, timestamp ${latestSeal.seal.signedAt}.`
                            : 'No CryptoSeal preregistration attached yet.';
                          setRestyleLoading('results');
                          void callAiRich(
                            'results',
                            `Compile a null-safe Registered Outcome Report mapping every preregistered atomic sub-question to Supported, Refuted, or Inconclusive with exact numbers from attached tables and StatisticalFactLedger. ${sealNote}`,
                            0,
                            { mode: 'conjecture-outcome' }
                          )
                            .then((res) => {
                              if (res?.text) {
                                setPendingDiff({
                                  section: 'results',
                                  actionLabel: 'Compiled Null-Safe Conjecture Outcome Report',
                                  originalText: doc.sections.results || '',
                                  proposedText: res.text,
                                  engineLabel: res.engineLabel,
                                  verification:
                                    res.verification ??
                                    verifyClientDiffFallback(
                                      doc.sections.results || res.text,
                                      res.text
                                    ),
                                });
                                jumpToSection('results');
                              }
                            })
                            .finally(() => setRestyleLoading(null));
                        }}
                        onToggleZeroEgress={(enabled) => {
                          dispatch({ type: 'patchDocMeta', patch: { zeroEgressOnly: enabled } });
                          dispatch({
                            type: 'setBanner',
                            text: enabled
                              ? 'Enabled private writer mode (ConductScience host only; no third-party AI providers).'
                              : 'Disabled private writer mode (standard model routing active).',
                          });
                        }}
                        onChangeDestination={(dest) => {
                          dispatch({
                            type: 'patchDocMeta',
                            patch: {
                              writerDestination: dest,
                              ...(dest === 'journal' ? { documentMode: 'manuscript' } : {}),
                            },
                          });
                        }}
                        onApplyPersonalizedBrief={handleApplyPersonalizedBrief}
                        onRunRubricCritique={(brief) => {
                          setCritiqueLoading(true);
                          void callAiRich(
                            state.activeSection,
                            `Score this draft against every criterion in ${brief.name} and propose concrete lifts.`,
                            0,
                            { mode: 'evaluator-critique', personalizedBrief: brief }
                          )
                            .then((res) => {
                              if (res?.evaluatorCritique) {
                                setCritiqueResult(res.evaluatorCritique);
                              }
                            })
                            .finally(() => setCritiqueLoading(false));
                        }}
                        onApplyCritiqueLift={(targetSec, actionPrompt, liftTitle) => {
                          jumpToSection(targetSec);
                          void runReviewableSectionTransform(targetSec, 'restyle', liftTitle, actionPrompt);
                        }}
                        onSelectVoiceProfile={handleSelectVoiceProfile}
                        onInsertSpokenDraft={handleInsertSpokenDraft}
                        onOpenVersionHistory={() => setVersionHistoryOpen(true)}
                        onOpenSurgery={() => {
                          setSurgeryOpen(true);
                          void runOneClickSurgery();
                        }}
                        onSelectEngine={(eng) => {
                          dispatch({
                            type: 'patchDocMeta',
                            patch: { preferredWriterEngine: eng },
                          });
                        }}
                        onSelectJournal={handleSelectJournalImprint}
                        onSelectPieceType={(pt) => {
                          dispatch({ type: 'setWriterProfile', pieceType: pt });
                          if (
                            pt === 'brief-report' ||
                            pt === 'original-research' ||
                            pt === 'study-protocol'
                          ) {
                            dispatch({ type: 'setFormat', format: pt });
                          }
                        }}
                        onChangeAuthorExemplars={(val) => {
                          dispatch({ type: 'patchDocMeta', patch: { authorExemplars: val } });
                        }}
                        onApplyStyleDnaOrder={
                          styleDna
                            ? () => {
                                dispatch({
                                  type: 'patchDocMeta',
                                  patch: { sectionOrder: styleDna.sectionOrder },
                                });
                                dispatch({
                                  type: 'setBanner',
                                  text: `Applied ${selectedImprint.title} section ordering (${styleDna.sectionOrder.join(' -> ')}).`,
                                });
                              }
                            : undefined
                        }
                        onRestyleSection={() => void handleRestyleSection(state.activeSection)}
                        onEqualizeEsl={() =>
                          void runReviewableSectionTransform(
                            state.activeSection,
                            'equalize-esl',
                            'ESL Register Equalize'
                          )
                        }
                        onJournalPivot={() =>
                          void runReviewableSectionTransform(
                            state.activeSection,
                            'journal-pivot',
                            `${selectedImprint.iconMonogram} Journal Pivot`
                          )
                        }
                        onOpenUpgrade={() =>
                          openUpgradeModal(
                            `${selectedImprint.title} (36,649-Journal Writer Store)`,
                            'researcher_plus'
                          )
                        }
                      />

                      <ReviewableDiffCard
                        pendingDiff={pendingDiff}
                        canUndoSection={(sectionUndoStack[state.activeSection]?.length ?? 0) > 0}
                        activeSectionLabel={SECTION_LABELS[state.activeSection]}
                        onAcceptDiff={handleAcceptPendingDiff}
                        onDismissDiff={() => setPendingDiff(null)}
                        onUndoLastChange={() => handleUndoSectionChange(state.activeSection)}
                        onOpenStatistician={() => setStudioRole('statistician')}
                        onOpenVersionHistory={() => setVersionHistoryOpen(true)}
                      />
                    </>
                  )}

                  <div className={styles.quickChips}>
                    <button
                      type='button'
                      className={styles.chipBtn}
                      onClick={() => {
                        setStoryAnglesOpen(true);
                        if (storyAngles.length === 0 && !storyAnglesLoading) {
                          void handleGenerateStoryAngles('');
                        }
                      }}
                    >
                      ConductStory
                    </button>
                    <button
                      type='button'
                      className={styles.chipBtn}
                      aria-label='Find typos & line edits'
                      onClick={() =>
                        handleSendChat(
                          'Find any typos, punctuation errors, broken endings, or formatting inconsistencies and suggest individual edits.',
                          'copyedit'
                        )
                      }
                    >
                      Line edits
                    </button>
                    <button
                      type='button'
                      className={styles.chipBtn}
                      onClick={() =>
                        handleSendChat(`Draft a clear ${doc.checklistName} ${SECTION_LABELS[state.activeSection]} paragraph for this manuscript.`)
                      }
                    >
                      Draft {SECTION_LABELS[state.activeSection]}
                    </button>
                  </div>

                  <div className={styles.chatThread}>
                    {state.chatMessages.map((msg) => {
                      const hasEdits = Array.isArray(msg.edits);
                      const dismissedSet = new Set(msg.dismissedEditIds || []);
                      const appliedSet = new Set(msg.appliedEditIds || []);
                      const visibleEdits = (msg.edits || []).filter((e) => !dismissedSet.has(e.id));
                      const remainingCount = visibleEdits.filter((e) => !appliedSet.has(e.id)).length;

                      return (
                        <div
                          key={msg.id}
                          className={msg.role === 'user' ? styles.chatUser : styles.chatAssistant}
                        >
                          <div>{msg.content}</div>
                          {hasEdits && visibleEdits.length > 0 && (
                            <>
                              <div className={styles.editHeaderRow}>
                                <span className={styles.mutedLine}>
                                  {remainingCount} pending · {appliedSet.size} applied
                                </span>
                                {remainingCount > 1 && (
                                  <button
                                    type='button'
                                    className={styles.sectionAction}
                                    onClick={() =>
                                      dispatch({ type: 'applyAllSuggestedEdits', messageId: msg.id })
                                    }
                                  >
                                    Apply all ({remainingCount})
                                  </button>
                                )}
                              </div>
                              <div className={styles.editList}>
                                {visibleEdits.map((edit) => {
                                  const isApplied = appliedSet.has(edit.id);
                                  const secLabel =
                                    SECTION_LABELS[edit.section as SectionKey] || edit.section;
                                  return (
                                    <article
                                      key={edit.id}
                                      className={isApplied ? styles.editCardApplied : styles.editCard}
                                    >
                                      <div className={styles.editCardHead}>
                                        <span className={styles.editBadge}>{edit.category}</span>
                                        <span>{secLabel}</span>
                                      </div>
                                      <div className={styles.editDiff}>
                                        <del className={styles.editDel}>{edit.original}</del>
                                        <span aria-hidden='true'>-&gt;</span>
                                        <ins className={styles.editIns}>{edit.replacement}</ins>
                                      </div>
                                      <p className={styles.mutedLine}>{edit.reason}</p>
                                      <div className={styles.editCardActions}>
                                        {isApplied ? (
                                          <span className={styles.verdictSupported}>✓ Applied</span>
                                        ) : (
                                          <>
                                            <button
                                              type='button'
                                              className={styles.sectionAction}
                                              onClick={() =>
                                                dispatch({
                                                  type: 'applySuggestedEdit',
                                                  messageId: msg.id,
                                                  edit,
                                                })
                                              }
                                            >
                                              Apply change
                                            </button>
                                            <button
                                              type='button'
                                              className={styles.linkBtn}
                                              onClick={() =>
                                                dispatch({
                                                  type: 'dismissSuggestedEdit',
                                                  messageId: msg.id,
                                                  editId: edit.id,
                                                })
                                              }
                                            >
                                              Dismiss
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            </>
                          )}
                          {msg.role === 'assistant' && msg.id !== 'welcome-1' && !hasEdits && (
                            <div style={{ marginTop: '0.45rem' }}>
                              <button
                                type='button'
                                className={styles.linkBtn}
                                onClick={() =>
                                  dispatch({
                                    type: 'appendSection',
                                    section: msg.targetSection || state.activeSection,
                                    text: msg.content,
                                  })
                                }
                              >
                                Insert into {SECTION_LABELS[msg.targetSection || state.activeSection]}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {state.chatLoading && (
                      <div className={styles.chatAssistant}>Reviewing your manuscript...</div>
                    )}
                  </div>

                  <form
                    className={styles.chatForm}
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!state.chatInput.trim() || state.chatLoading) return;
                      handleSendChat(state.chatInput.trim());
                    }}
                  >
                    <input
                      type='text'
                      className={styles.input}
                      value={state.chatInput}
                      onChange={(event) =>
                        dispatch({ type: 'setChatInput', value: event.target.value })
                      }
                      placeholder='Ask about your paper or draft a paragraph'
                      aria-label='Ask ConductScience Lab Notebook assistant'
                    />
                    <button type='submit' className={styles.btnIndigo} disabled={state.chatLoading}>
                      Ask
                    </button>
                  </form>
                </div>
              )}

              {state.rightTab === 'papers' && (
                <div className={styles.rightBody}>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      handleSearchPapers(state.paperQuery);
                    }}
                  >
                    <div className={styles.inlineInput}>
                      <input
                        type='search'
                        className={styles.input}
                        value={state.paperQuery}
                        onChange={(event) =>
                          dispatch({ type: 'setPaperQuery', value: event.target.value })
                        }
                        placeholder='Search ConductScience Library & PubMed'
                        aria-label='Search papers and trials'
                      />
                      <button type='submit' className={styles.btnIndigo} disabled={state.paperLoading}>
                        {state.paperLoading ? 'Searching' : 'Search'}
                      </button>
                    </div>
                  </form>

                  <form
                    className={styles.inlineInput}
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (state.doiInput.trim()) handleLookupDoi(state.doiInput.trim());
                    }}
                  >
                    <input
                      type='text'
                      className={styles.input}
                      value={state.doiInput}
                      onChange={(event) =>
                        dispatch({ type: 'setDoiInput', value: event.target.value })
                      }
                      placeholder='Paste a DOI (10.1056/NEJMoa2032183)'
                      aria-label='Look up DOI'
                    />
                    <button type='submit' className={styles.btnOutline} disabled={state.doiLoading}>
                      {state.doiLoading ? 'Checking' : 'Add DOI'}
                    </button>
                  </form>

                  {state.paperProvider && (
                    <p className={styles.mutedLine}>
                      {state.paperProvider === 'conductscience'
                        ? 'Live results from ConductScience Library'
                        : 'Live results from Crossref'}
                    </p>
                  )}
                  {state.paperError && <p className={styles.mutedLine}>{state.paperError}</p>}

                  {doc.citations.length > 0 && (
                    <div className="mb-3 space-y-2 border-b border-slate-200 pb-2.5">
                      <div className="text-[13px] font-semibold text-slate-800">
                        Manuscript citations ({doc.citations.length})
                      </div>
                      {doc.citations.slice(0, 8).map((cit) => {
                        const lookupKey = (cit.doi || cit.pmid || '').trim().toLowerCase();
                        return (
                          <div key={cit.id} className="border-t border-slate-100 pt-2 text-[13px]">
                            <div className="font-medium text-slate-900">
                              [{cit.number}] {cit.title}
                            </div>
                            <div className="text-[13px] text-slate-600">
                              {cit.venue} · {cit.year}
                              {cit.doi ? ` · doi:${cit.doi}` : cit.pmid ? ` · PMID ${cit.pmid}` : ''}
                            </div>
                            {(cit.doi || cit.pmid) && (
                              <CiteGraphBadgeStrip
                                doi={cit.doi}
                                pmid={cit.pmid}
                                prefetching={citeGraphBatchLoading}
                                packet={lookupKey ? citeGraphPackets[lookupKey] ?? null : null}
                                onFetchedPacket={(k, pkt) =>
                                  setCiteGraphPackets((prev) => ({ ...prev, [k]: pkt }))
                                }
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div>
                    {state.paperResults.map((item) => {
                      const lookupKey = (item.doi || item.pmid || '').trim().toLowerCase();
                      return (
                      <article key={item.id} className={styles.paperItem}>
                        <div className={styles.paperKind}>
                          {item.kind} · {item.year}
                        </div>
                        <h4 className={styles.paperTitle}>{item.title}</h4>
                        <p className={styles.mutedLine}>{item.summary}</p>
                        {(item.doi || item.pmid) && (
                          <CiteGraphBadgeStrip
                            doi={item.doi}
                            pmid={item.pmid}
                            prefetching={citeGraphBatchLoading}
                            packet={lookupKey ? citeGraphPackets[lookupKey] ?? null : null}
                            onFetchedPacket={(k, pkt) =>
                              setCiteGraphPackets((prev) => ({ ...prev, [k]: pkt }))
                            }
                          />
                        )}
                        <div className={styles.paperActions}>
                          <button
                            type='button'
                            className={`${styles.btnIndigo} ${styles.btnSm}`}
                            onClick={() => insertCitationAtCursor(item)}
                          >
                            Cite in{' '}
                            {SECTION_LABELS[state.activeSection === 'references' ? 'introduction' : state.activeSection]}
                          </button>
                          {item.url && (
                            <a
                              href={item.url}
                              target='_blank'
                              rel='noopener noreferrer'
                              className={styles.linkBtn}
                            >
                              View
                            </a>
                          )}
                        </div>
                      </article>
                    );
                    })}
                  </div>
                </div>
              )}

              {state.rightTab === 'checklist' && (
                <div className={styles.rightBody}>
                  <div className={styles.panelSection}>
                    <h4 className={styles.subTitle}>Paper sections ({readyCount}/6 ready)</h4>
                    {activeSectionOrder.map((section, idx) => (
                      <div key={section} className={styles.chainRow}>
                        <button
                          type='button'
                          className={styles.chainJump}
                          onClick={() => jumpToSection(section)}
                        >
                          <span
                            className={doc.sectionLocks[section] ? styles.stepDotDone : styles.stepDot}
                          >
                            {doc.sectionLocks[section] ? '✓' : idx + 1}
                          </span>
                          <span>{SECTION_LABELS[section]}</span>
                        </button>
                        <button
                          type='button'
                          className={styles.linkBtn}
                          onClick={() => dispatch({ type: 'toggleSectionLock', section })}
                        >
                          {doc.sectionLocks[section] ? 'Ready' : 'Mark ready'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className={styles.panelSection}>
                    <h4 className={styles.subTitle}>
                      {doc.checklistName} checklist (
                      {doc.checklistItems.filter((c) => c.checked).length}/{doc.checklistItems.length})
                    </h4>
                    <ul className={styles.checklist}>
                      {doc.checklistItems.map((item) => (
                        <li key={item.id}>
                          <label className={styles.checkLabel}>
                            <input
                              type='checkbox'
                              checked={item.checked}
                              onChange={() => dispatch({ type: 'toggleChecklist', id: item.id })}
                            />
                            <span className={item.checked ? styles.checkedText : ''}>
                              {item.text}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className={styles.panelSection}>
                    <h4 className={styles.subTitle}>Export &amp; submit</h4>
                    <div className={styles.exportStack}>
                      <button
                        type='button'
                        className={styles.btnOutline}
                        onClick={() => dispatch({ type: 'setReviewModal', open: true })}
                      >
                        Run Pre-Submit Check
                      </button>
                      <button type='button' className={styles.btnOutline} onClick={handleExportWord}>
                        Download Word (.docx){!isPro ? ' · Pro' : ''}
                      </button>
                      <button type='button' className={styles.btnOutline} onClick={handleExportBundleZip}>
                        Journal Bundle (.zip){!isPro ? ' · Pro' : ''}
                      </button>
                      <button type='button' className={styles.btnOutline} onClick={handleExportMd}>
                        Download Markdown (.md)
                      </button>
                      <Link
                        href={submissionHref}
                        className={styles.btnIndigo}
                        onClick={handlePrepareSubmissionHandoff}
                      >
                        {doc.source === 'datathon'
                          ? 'Submit to Datathon'
                          : doc.journalSlug === 'conductscience-journal'
                            ? 'Open pre-filled ConductScience Journal submission'
                            : 'Open pre-filled JAMSA submission'}
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
      )}

      {/* Unified Command & 36,649-Journal Quick Palette (Ctrl K) */}
      <CommandPaletteModal
        open={state.showSearchModal}
        sectionOrder={activeSectionOrder}
        focusMode={focusMode}
        readingMode={readingMode}
        onClose={() => dispatch({ type: 'setSearchModal', open: false })}
        onJumpSection={(sec) => jumpToSection(sec)}
        onSelectJournal={handleSelectJournalImprint}
        onTriggerImportFile={() => labItemInputRef.current?.click()}
        onOpenVersionHistory={() => setVersionHistoryOpen(true)}
        onSaveCheckpoint={() => handleSaveCheckpoint('Saved checkpoint')}
        onToggleFocusMode={() => {
          const next = !focusMode;
          setFocusMode(next);
          if (next) {
            if (!state.sidebarCollapsed) dispatch({ type: 'toggleSidebar' });
            if (state.rightPanelOpen) dispatch({ type: 'closeRight' });
          } else {
            if (state.sidebarCollapsed) dispatch({ type: 'toggleSidebar' });
            dispatch({ type: 'openRight', tab: 'ai' });
          }
        }}
        onToggleReadingMode={() => setReadingMode((v) => !v)}
        onOpenFigureStudio={() => dispatch({ type: 'openFigureStudio', figureId: null })}
        onOpenTableStudio={() => dispatch({ type: 'openTableStudio', tableId: null })}
        onOpenLibrarySearch={() => dispatch({ type: 'openRight', tab: 'papers' })}
      />

      {/* Formatted Visual Manuscript Proof Modal */}
      {state.showPreviewModal && (
        <div
          className={styles.modalBackdrop}
          role='dialog'
          aria-modal='true'
          aria-labelledby='ln-preview-title'
        >
          <div className={styles.modal} style={{ maxWidth: '820px' }}>
            <div className={styles.modalHead}>
              <h2 id='ln-preview-title' className={styles.sectionTitle}>Formatted manuscript proof</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type='button'
                  className={styles.chipBtn}
                  onClick={handleToggleAudioProof}
                  aria-label={audioProofSpeaking ? 'Stop audio proof' : 'Listen to audio proof'}
                >
                  {audioProofSpeaking ? 'Stop Listen' : 'Listen (Audio Proof)'}
                </button>
                <button
                  type='button'
                  className={styles.closeBtn}
                  onClick={() => {
                    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                    setAudioProofSpeaking(false);
                    dispatch({ type: 'setPreviewModal', open: false });
                  }}
                  aria-label='Close preview'
                >
                  ×
                </button>
              </div>
            </div>
            <div className={styles.modalBody}>
              <article className={styles.proofSheet}>
                <h1 className={styles.proofTitle}>{doc.title}</h1>
                <p className={styles.mutedLine}>
                  {[doc.authors, doc.school, doc.track, doc.checklistName, doc.doi]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {activeSectionOrder.map((key) => (
                  <section key={key} className={styles.proofSection}>
                    <h2 className={styles.sectionTitle}>{getSectionLabel(doc, key)}</h2>
                    <div className={styles.proofProse}>
                      {parseManuscriptBlocks(doc.sections[key] || '[Pending]').map((block, i) => {
                        const renderProofTokenList = (tokens: RichInlineToken[]): ReactNode[] =>
                          tokens.map((tok, tIdx) => {
                            if (tok.kind === 'text') return <Fragment key={tIdx}>{tok.value}</Fragment>;
                            if (tok.kind === 'code') {
                              return (
                                <code key={tIdx} className={styles.inlineCode}>
                                  {tok.value}
                                </code>
                              );
                            }
                            if (tok.kind === 'link') {
                              return (
                                <a
                                  key={tIdx}
                                  href={tok.href}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className={styles.richLink}
                                >
                                  {tok.label}
                                </a>
                              );
                            }
                            if (tok.kind === 'strong') {
                              return (
                                <strong key={tIdx}>
                                  {tok.children ? renderProofTokenList(tok.children) : tok.value}
                                </strong>
                              );
                            }
                            if (tok.kind === 'em') {
                              return (
                                <em key={tIdx}>
                                  {tok.children ? renderProofTokenList(tok.children) : tok.value}
                                </em>
                              );
                            }
                            if (tok.kind === 'sup') {
                              return (
                                <sup key={tIdx} className={styles.mathSup}>
                                  {tok.value}
                                </sup>
                              );
                            }
                            if (tok.kind === 'sub') {
                              return (
                                <sub key={tIdx} className={styles.mathSub}>
                                  {tok.value}
                                </sub>
                              );
                            }
                            if (tok.kind === 'figref') {
                              return <strong key={tIdx}>{tok.raw}</strong>;
                            }
                            return (
                              <sup key={tIdx} className={styles.mathSup}>
                                [{tok.numbers.join(', ')}]
                              </sup>
                            );
                          });
                        const renderProofInline = (rawStr: string) =>
                          renderProofTokenList(tokenizeRichScientificText(rawStr));
                        if (block.kind === 'hr') {
                          return <hr key={i} className={styles.richRule} />;
                        }
                        if (block.kind === 'figureCallout') {
                          return (
                            <figure key={i} className={styles.richFigureCallout}>
                              <figcaption className={styles.richFigureCalloutCaption}>
                                <strong>{block.label}</strong>
                                {block.filename ? (
                                  <code className={styles.inlineCode}>{block.filename}</code>
                                ) : null}
                                <span>{renderProofInline(block.caption)}</span>
                              </figcaption>
                            </figure>
                          );
                        }
                        if (block.kind === 'heading') {
                          return (
                            <h3 key={i} className={styles.richHeading3}>
                              {renderProofInline(block.text)}
                            </h3>
                          );
                        }
                        if (block.kind === 'table') {
                          return (
                            <div key={i} className={styles.richTableWrap}>
                              <table className={styles.richTable}>
                                <thead>
                                  <tr>
                                    {block.headers.map((h, hIdx) => (
                                      <th key={hIdx}>{renderProofInline(h)}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.rows.map((row, rIdx) => (
                                    <tr key={rIdx}>
                                      {row.map((cell, cIdx) => (
                                        <td key={cIdx}>{renderProofInline(cell)}</td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        }
                        if (block.kind === 'list') {
                          return (
                            <ul key={i} className={styles.richList}>
                              {block.items.map((item, iIdx) => (
                                <li key={iIdx}>{renderProofInline(item)}</li>
                              ))}
                            </ul>
                          );
                        }
                        if (block.kind === 'orderedList') {
                          return (
                            <ol key={i} start={block.start} className={styles.richOrderedList}>
                              {block.items.map((item, iIdx) => (
                                <li key={iIdx}>{renderProofInline(item)}</li>
                              ))}
                            </ol>
                          );
                        }
                        return <p key={i}>{renderProofInline(block.text)}</p>;
                      })}
                    </div>
                    {key !== 'references' && extractEquationsFromText(doc.sections[key] || '').length > 0 && (
                      <div className={styles.equationStrip}>
                        <div className={styles.equationList}>
                          {extractEquationsFromText(doc.sections[key] || '').map((eq) => (
                            <div key={eq.id} className={styles.equationRow}>
                              <span className={styles.equationFormula}>
                                {tokenizeMathExpression(eq.displayText).map((tok, tIdx) =>
                                  tok.kind === 'sub' ? (
                                    <sub key={tIdx}>{tok.value}</sub>
                                  ) : tok.kind === 'sup' ? (
                                    <sup key={tIdx}>{tok.value}</sup>
                                  ) : (
                                    <span key={tIdx}>{tok.value}</span>
                                  )
                                )}
                              </span>
                              <span className={styles.equationNum}>({eq.label})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {key === 'results' &&
                      (doc.tables || []).map((tbl) => (
                        <div key={tbl.id} className={styles.proofBlock}>
                          <strong>{tbl.title}</strong>
                          <div className={styles.dataTableWrap} style={{ marginTop: '0.4rem' }}>
                            <table className={styles.dataTable}>
                              <thead>
                                <tr>
                                  {tbl.columns.map((c, idx) => (
                                    <th key={idx}>{c}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tbl.rows.map((r, rIdx) => (
                                  <tr key={rIdx}>
                                    {tbl.columns.map((_, cIdx) => (
                                      <td key={cIdx}>{r[cIdx] ?? ''}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    {key === 'results' &&
                      figureClusters.map((cluster) => (
                        <figure key={cluster.id} className={styles.proofBlock}>
                          <div
                            className={styles.embeddedFigureSvg}
                            dangerouslySetInnerHTML={{
                              __html: cluster.isComposite
                                ? renderCompositeFigureSvg(
                                    cluster.panels,
                                    `${cluster.groupKey}. ${cluster.title}`
                                  )
                                : renderFigureSvg(cluster.panels[0]),
                            }}
                          />
                          <figcaption className={styles.mutedLine}>{cluster.caption}</figcaption>
                        </figure>
                      ))}
                  </section>
                ))}
              </article>
            </div>
            <div className={styles.modalFoot}>
              <button type='button' className={styles.btnOutline} onClick={handleExportWord}>
                Download Word (.docx)
              </button>
              <button type='button' className={styles.btnOutline} onClick={handleExportBundleZip}>
                Download Bundle (.zip)
              </button>
              {isConductScienceHostedTarget ? (
                <Link
                  href={dynamicTargetSubmissionHref}
                  className={styles.btnIndigo}
                  onClick={handlePrepareSubmissionHandoff}
                >
                  {primarySubmissionCtaLabel}
                </Link>
              ) : (
                <button
                  type='button'
                  className={styles.btnIndigo}
                  onClick={() => {
                    dispatch({ type: 'setPreviewModal', open: false });
                    handleExportBundleZip();
                  }}
                >
                  {primarySubmissionCtaLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pre-Submission Gate & Peer-Review Simulator Modal */}
      {state.showReviewModal && (
        <div
          className={styles.modalBackdrop}
          role='dialog'
          aria-modal='true'
          aria-labelledby='ln-review-title'
        >
          <div className={styles.modal} style={{ maxWidth: '680px' }}>
            <div className={styles.modalHead}>
              <h2 id='ln-review-title' className={styles.sectionTitle}>
                Pre-Submission Check &amp; Peer-Review Simulator
              </h2>
              <button
                type='button'
                className={styles.closeBtn}
                onClick={() => dispatch({ type: 'setReviewModal', open: false })}
                aria-label='Close pre-submission check'
              >
                ×
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.figureGateGrid}>
                {structuralChecks.map((item) => (
                  <div key={item.id} className={styles.figureGateItem}>
                    <span className={item.passed ? styles.gatePass : styles.gateWarn}>
                      {item.passed ? '✓' : '!'}
                    </span>
                    <div>
                      <div className={styles.gateLabel}>{item.label}</div>
                      <div className={styles.mutedLine}>{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: '1.25rem' }}>
                <div className={styles.dataTableHead}>
                  <h3 className={styles.subTitle}>AI Peer-Review Simulator {!isPro ? '(Pro)' : ''}</h3>
                  <button
                    type='button'
                    className={styles.btnIndigo}
                    disabled={state.reviewLoading}
                    onClick={() => void handleRunPeerReview()}
                  >
                    {state.reviewLoading ? 'Reviewing manuscript...' : 'Run AI Peer Review'}
                  </button>
                </div>
                {state.reviewText && (
                  <div className={styles.ghostBox} style={{ marginTop: '0.75rem' }}>
                    <pre className={styles.previewPre}>{state.reviewText}</pre>
                  </div>
                )}
              </div>
            </div>
            <div className={styles.modalFoot}>
              <button
                type='button'
                className={styles.btnOutline}
                onClick={() => dispatch({ type: 'setReviewModal', open: false })}
              >
                Close
              </button>
              {isConductScienceHostedTarget ? (
                <Link
                  href={dynamicTargetSubmissionHref}
                  className={styles.btnIndigo}
                  onClick={handlePrepareSubmissionHandoff}
                >
                  {primarySubmissionCtaLabel}
                </Link>
              ) : (
                <button
                  type='button'
                  className={styles.btnIndigo}
                  onClick={() => {
                    dispatch({ type: 'setReviewModal', open: false });
                    dispatch({ type: 'setView', view: 'submit' });
                  }}
                >
                  {primarySubmissionCtaLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collaborative Workspace: Invite Co-Authors & Share Permissions Modal */}
      <CollaborateModal
        open={collaborateOpen}
        onClose={() => setCollaborateOpen(false)}
        documentId={doc.id}
        documentTitle={doc.title}
        shareToken={doc.shareToken}
        isSignedIn={seed.isSignedIn}
        manuscriptAuthors={authorEntries}
        onSaveAuthorEmails={(updates) => {
          if (!updates.length) return;
          const byBase = new Map(
            updates.map((u) => [u.name.split(',')[0].trim().toLowerCase(), u.email.trim().toLowerCase()])
          );
          let changed = false;
          const nextEntries = authorEntries.map((entry) => {
            const key = entry.name.split(',')[0].trim().toLowerCase();
            const matched = byBase.get(key);
            if (matched && (entry.email || '').trim().toLowerCase() !== matched) {
              changed = true;
              return { ...entry, email: matched };
            }
            return entry;
          });
          if (changed) {
            dispatch({ type: 'setAuthorEntries', entries: nextEntries });
          }
        }}
        onBanner={(text) => dispatch({ type: 'setBanner', text })}
        onCollaboratorCountChange={setCollaboratorCount}
      />

      {/* What's the Story? Narrative Angle & Full-Paper Rewrite Studio */}
      <StoryAnglesModal
        open={storyAnglesOpen}
        manuscriptTitle={doc.title}
        currentJournalTitle={selectedImprint.title}
        loadingAngles={storyAnglesLoading}
        anglesSummary={storyAnglesSummary}
        angles={storyAngles}
        engineLabel={storyAnglesEngineLabel}
        rewriteProgress={storyRewriteProgress}
        onClose={() => setStoryAnglesOpen(false)}
        onGenerateAngles={(focus) => void handleGenerateStoryAngles(focus)}
        onRewriteFullPaper={(angle, instruction) =>
          void handleRewriteFullPaperFromStory(angle, instruction)
        }
      />

      {/* One-Click Submission Surgery Modal */}
      <SubmissionSurgeryModal
        open={surgeryOpen}
        loading={surgeryLoading}
        error={surgeryError}
        targetLabel={
          (doc.writerDestination || 'journal') === 'personalized' && doc.personalizedBrief?.name
            ? doc.personalizedBrief.name
            : `${selectedImprint.title} (${activeWriterPiece})`
        }
        result={surgeryResult}
        canUndoLastSurgery={surgeryUndoSnapshot !== null}
        onClose={() => setSurgeryOpen(false)}
        onRunSurgery={() => void runOneClickSurgery()}
        onAcceptHunks={handleAcceptSurgeryHunks}
        onUndoLastSurgery={handleUndoLastSurgery}
      />

      {/* GitHub-Style Version History & Commit Diff Modal */}
      <VersionHistoryModal
        open={versionHistoryOpen}
        currentTitle={doc.title}
        currentSections={doc.sections}
        sectionOrder={activeSectionOrder}
        sectionLabels={doc.sectionLabels}
        commits={docCommits}
        documentId={doc.id}
        signerName={doc.authors || seed.authors || 'Research Author'}
        onClose={() => setVersionHistoryOpen(false)}
        onSaveCheckpoint={handleSaveCheckpoint}
        onSignSealRevision={handleSignSealRevision}
        onRestoreVersion={handleRestoreVersion}
        onRestoreSection={handleRestoreSection}
      />

      {/* Stripe Lab Notebook Pro / Researcher Plus Modal */}
      {upgradeModalState !== null && (
        <UpgradeProModal
          billing={billing}
          triggeredFeature={upgradeModalState.feature}
          requiredTier={upgradeModalState.requiredTier}
          returnPath={
            typeof window !== 'undefined'
              ? `${window.location.pathname}${window.location.search}`
              : '/notebook'
          }
          onClose={() => setUpgradeModalState(null)}
        />
      )}
      {/* Unified @-Mention Link Picker for Data Library, Equipment, and Structured Tables */}
      {mentionModalSection !== null && (
        <MentionLinkModal
          section={mentionModalSection}
          dataLibraryItems={dataLibraryItems}
          equipmentItems={equipmentItems}
          structuredTables={structuredTables}
          onSelect={(candidate) =>
            handleInsertMention(
              mentionModalSection,
              candidate.code,
              candidate.label,
              candidate.kind,
              candidate.url
            )
          }
          onOpenDataLibrary={() => dispatch({ type: 'setView', view: 'data-library' })}
          onOpenStore={() => dispatch({ type: 'setView', view: 'store' })}
          onClose={() => setMentionModalSection(null)}
        />
      )}
    </div>
  );
}
