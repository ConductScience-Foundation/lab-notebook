'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Eye, FileUp, GitBranch, Maximize2, Search, X } from 'lucide-react';
import WriterImprintIcon from './WriterImprintIcon';
import {
  SECTION_LABELS,
  type SectionKey,
} from './labNotebookData';
import type { SelectedJournalImprint } from './WriterStorePicker';
import type { WriterStoreJournalEntry } from './writerCatalog';

export interface CommandPaletteActionItem {
  id: string;
  title: string;
  subtitle: string;
  shortcut?: string;
  onRun: () => void;
}

export interface CommandPaletteModalProps {
  open: boolean;
  sectionOrder: SectionKey[];
  focusMode: boolean;
  readingMode: boolean;
  onClose: () => void;
  onJumpSection: (section: SectionKey) => void;
  onSelectJournal: (journal: SelectedJournalImprint) => void;
  onTriggerImportFile: () => void;
  onOpenVersionHistory: () => void;
  onSaveCheckpoint: () => void;
  onToggleFocusMode: () => void;
  onToggleReadingMode: () => void;
  onOpenFigureStudio: () => void;
  onOpenTableStudio: () => void;
  onOpenLibrarySearch: () => void;
}

export default function CommandPaletteModal({
  open,
  sectionOrder,
  focusMode,
  readingMode,
  onClose,
  onJumpSection,
  onSelectJournal,
  onTriggerImportFile,
  onOpenVersionHistory,
  onSaveCheckpoint,
  onToggleFocusMode,
  onToggleReadingMode,
  onOpenFigureStudio,
  onOpenTableStudio,
  onOpenLibrarySearch,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [journalHits, setJournalHits] = useState<WriterStoreJournalEntry[]>([]);
  const [searchingJournals, setSearchingJournals] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setJournalHits([]);
      return;
    }
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [open]);

  const searchCatalog = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setJournalHits([]);
      return;
    }
    setSearchingJournals(true);
    try {
      const params = new URLSearchParams({ q: q.trim(), limit: '10' });
      const res = await fetch(`/api/lab-notebook/writers/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.journals)) {
          setJournalHits(data.journals);
        }
      }
    } catch {
      // Ignore offline glitches
    } finally {
      setSearchingJournals(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      void searchCatalog(query);
    }, 150);
    return () => clearTimeout(t);
  }, [open, query, searchCatalog]);

  const commands: CommandPaletteActionItem[] = useMemo(() => {
    const items: CommandPaletteActionItem[] = [
      {
        id: 'cmd-import',
        title: 'Import Word (.docx), Markdown (.md), LaTeX (.tex), or Dataset (.csv)',
        subtitle: 'Split existing manuscript draft into sections or build Table 1 + Figure',
        onRun: () => {
          onClose();
          onTriggerImportFile();
        },
      },
      {
        id: 'cmd-commit',
        title: 'Save version checkpoint commit',
        subtitle: 'Record current manuscript snapshot in GitHub-style Version History',
        shortcut: 'Ctrl+S',
        onRun: () => {
          onClose();
          onSaveCheckpoint();
        },
      },
      {
        id: 'cmd-history',
        title: 'Open Manuscript Version History & GitHub Diffs',
        subtitle: 'Compare commits in Unified or Split side-by-side view and restore sections',
        shortcut: 'Ctrl+Shift+H',
        onRun: () => {
          onClose();
          onOpenVersionHistory();
        },
      },
      {
        id: 'cmd-read-toggle',
        title: readingMode ? 'Switch to Write (editable sections)' : 'Switch to Read (in-place typeset view)',
        subtitle: 'Toggle in-place typeset prose, formatted equations, figures, and citations',
        onRun: () => {
          onClose();
          onToggleReadingMode();
        },
      },
      {
        id: 'cmd-focus',
        title: focusMode ? 'Exit Focus Mode (show sidebars)' : 'Enter Focus Mode (distraction-free writing)',
        subtitle: 'Expand manuscript canvas and hide sidebars',
        onRun: () => {
          onClose();
          onToggleFocusMode();
        },
      },
      {
        id: 'cmd-figures',
        title: 'Open ConductViz Publication Figure Studio',
        subtitle: 'Forest, Raincloud, Kaplan-Meier, PRISMA 2020, ROC, DCA, 3D Simplex',
        onRun: () => {
          onClose();
          onOpenFigureStudio();
        },
      },
      {
        id: 'cmd-tables',
        title: 'Open Table 1 & Summary Table Studio',
        subtitle: 'Cohort baseline demographics and outcomes tables',
        onRun: () => {
          onClose();
          onOpenTableStudio();
        },
      },
      {
        id: 'cmd-papers',
        title: 'Find papers in ConductScience Library',
        subtitle: 'Search PubMed, clinical trials, and Crossref DOIs',
        onRun: () => {
          onClose();
          onOpenLibrarySearch();
        },
      },
      ...sectionOrder.map((sec) => ({
        id: `sec-${sec}`,
        title: `Jump to ${SECTION_LABELS[sec]}`,
        subtitle: 'Navigate manuscript section',
        onRun: () => {
          onClose();
          onJumpSection(sec);
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) || it.subtitle.toLowerCase().includes(q)
    );
  }, [
    focusMode,
    onClose,
    onJumpSection,
    onOpenFigureStudio,
    onOpenLibrarySearch,
    onOpenTableStudio,
    onOpenVersionHistory,
    onSaveCheckpoint,
    onToggleFocusMode,
    onToggleReadingMode,
    onTriggerImportFile,
    query,
    readingMode,
    sectionOrder,
  ]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ln-cmd-palette-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-[10vh]"
    >
      <div className="flex max-h-[78vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-5 w-5 shrink-0 text-[#1E42A8]" />
          <input
            ref={inputRef}
            id="ln-cmd-palette-title"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'Enter') {
                if (commands.length > 0) {
                  e.preventDefault();
                  commands[0].onRun();
                } else if (journalHits.length > 0) {
                  e.preventDefault();
                  const j = journalHits[0];
                  onSelectJournal({
                    id: j.id,
                    nlmId: j.nlmId,
                    title: j.title,
                    issn: j.issn,
                    publisher: j.publisher,
                    policyId: j.policyId,
                    cslStyleTitle: j.cslStyleTitle,
                    writerFamily: j.writerFamily,
                    figurePresetId: j.figurePresetId,
                    paletteKey: j.paletteKey,
                    iconMonogram: j.iconMonogram,
                  });
                  onClose();
                }
              }
            }}
            placeholder="Type a command, section, or any of 36,649 journals (e.g. JAMA, npj Digital Medicine, Import, History)..."
            aria-label="Quick search commands, sections, and 36,649 journals"
            className="min-h-[44px] flex-1 border-0 bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {journalHits.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-[#1E42A8]" />
                  <span>Switch Target Journal Writer</span>
                </span>
                {searchingJournals && <span>Searching...</span>}
              </div>
              {journalHits.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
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
                    onClose();
                  }}
                  className="flex min-h-[52px] w-full items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition-colors duration-150 hover:border-[#1E42A8] hover:bg-blue-50/50"
                >
                  <WriterImprintIcon
                    title={item.title}
                    paletteKey={item.paletteKey}
                    monogram={item.iconMonogram}
                    size={36}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                    <div className="truncate text-xs text-slate-600">
                      {item.publisher}
                      {item.issn ? ` · ISSN ${item.issn}` : ''}
                      {` · ${item.specialty}`}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {commands.length > 0 && (
            <div className="space-y-1">
              <div className="px-1 text-xs font-semibold text-slate-600">
                Commands &amp; Sections
              </div>
              {commands.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={cmd.onRun}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2 text-left transition-colors duration-150 hover:border-slate-200 hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      {cmd.id === 'cmd-import' && <FileUp className="h-4 w-4 text-[#1E42A8]" />}
                      {cmd.id === 'cmd-history' && <GitBranch className="h-4 w-4 text-[#1E42A8]" />}
                      {cmd.id === 'cmd-focus' && <Maximize2 className="h-4 w-4 text-[#1E42A8]" />}
                      {cmd.id === 'cmd-read-toggle' && <Eye className="h-4 w-4 text-[#1E42A8]" />}
                      <span>{cmd.title}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">{cmd.subtitle}</div>
                  </div>
                  {cmd.shortcut && (
                    <kbd className="shrink-0 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {cmd.shortcut}
                    </kbd>
                  )}
                </button>
              ))}
            </div>
          )}

          {commands.length === 0 && journalHits.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-600">
              {searchingJournals
                ? 'Searching 36,649 journals...'
                : 'No matching command or journal found.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
