'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, FileText, ShieldCheck, AlertCircle, X } from 'lucide-react';
import {
  ADD_PROTOCOL,
  OPEN_ENTRY,
  READY,
  buildNotebookDocumentFromCheckedAdd,
  checkAdd,
  formatByteSize,
  isAddMessage,
  persistPendingNotebookHandoff,
  senderName,
  type AddAnswer,
  type CheckedAdd,
} from '@/lib/labNotebook/addProtocol';
import { shortFingerprint } from '@/lib/labNotebook/cryptoSeal';

type ReceiverState =
  | { phase: 'standalone' }
  | { phase: 'waiting' }
  | { phase: 'review'; add: CheckedAdd }
  | { phase: 'saved'; add: CheckedAdd; entryUrl: string; syncedToCloud: boolean }
  | { phase: 'refused'; reason: string }
  | { phase: 'cancelled' };

function postAnswer(target: MessageEventSource | Window | null, origin: string, answer: AddAnswer) {
  if (!target || typeof (target as Window).postMessage !== 'function') return;
  try {
    (target as Window).postMessage(answer, origin);
  } catch {
    // Ignore closed opener windows.
  }
}

export default function AddToLabNotebookClient() {
  const [state, setState] = useState<ReceiverState>({ phase: 'waiting' });
  const [saving, setSaving] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const receivedRef = useRef(false);
  const sourceRef = useRef<{ target: MessageEventSource | null; origin: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const opener = window.opener as Window | null;
    if (!opener || opener === window) {
      setState({ phase: 'standalone' });
      return;
    }

    const pingOpener = () => {
      if (receivedRef.current) return;
      try {
        opener.postMessage(READY, '*');
      } catch {
        // Opener may not accept messages yet or may have closed.
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (receivedRef.current) return;
      if (event.source !== opener) return;
      if (!isAddMessage(event.data)) return;

      const trustedSender = senderName(event.origin);
      if (trustedSender === null) return;

      receivedRef.current = true;
      sourceRef.current = { target: event.source, origin: event.origin };

      void checkAdd(event.data, event.origin).then((result) => {
        if ('refused' in result) {
          postAnswer(event.source, event.origin, {
            type: 'lab-notebook:error',
            protocol: ADD_PROTOCOL,
            reason: result.refused,
          });
          setState({ phase: 'refused', reason: result.refused });
          return;
        }
        setCustomTitle(result.add.item.title);
        setState({ phase: 'review', add: result.add });
      });
    };

    window.addEventListener('message', handleMessage);
    pingOpener();
    const interval = window.setInterval(pingOpener, 1000);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.clearInterval(interval);
    };
  }, []);

  const handleConfirmImport = async () => {
    if (state.phase !== 'review' || saving) return;
    setSaving(true);
    try {
      const checkedWithTitle: CheckedAdd = {
        ...state.add,
        item: {
          ...state.add.item,
          title: customTitle.trim() || state.add.item.title,
        },
      };
      const notebookOrigin =
        typeof window !== 'undefined' ? window.location.origin : 'https://conductscience.org';
      const { doc, entryUrl } = buildNotebookDocumentFromCheckedAdd(checkedWithTitle, {
        notebookOrigin,
      });

      let savedDoc = doc;
      let savedEntryUrl = entryUrl;
      let syncedToCloud = false;
      try {
        const res = await fetch('/api/lab-notebook/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ document: doc }),
          signal:
            typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(8_000)
              : undefined,
        });
        if (res.ok) {
          const json = (await res.json()) as {
            document?: { id?: string; shareToken?: string; versionRev?: number };
          };
          const remote = json.document;
          if (remote) {
            const nextId = typeof remote.id === 'string' && remote.id ? remote.id : doc.id;
            savedDoc = {
              ...doc,
              id: nextId,
              ...(remote.shareToken ? { shareToken: remote.shareToken } : {}),
              ...(typeof remote.versionRev === 'number' ? { versionRev: remote.versionRev } : {}),
            };
            if (nextId !== doc.id) {
              const baseOrigin = notebookOrigin.replace(/\/+$/, '');
              savedEntryUrl = `${baseOrigin}/notebook?${OPEN_ENTRY}=${encodeURIComponent(nextId)}&doc=${encodeURIComponent(nextId)}`;
            }
            syncedToCloud = true;
          }
        }
      } catch {
        // Signed-out or offline sessions fall back cleanly to local Lab Notebook storage below.
      }

      persistPendingNotebookHandoff({
        document: savedDoc,
        sender: checkedWithTitle.sender,
        banner: `Imported "${savedDoc.title}" from ${checkedWithTitle.sender} (${checkedWithTitle.files.length} SHA-256 verified file${checkedWithTitle.files.length === 1 ? '' : 's'}).`,
        createdAt: new Date().toISOString(),
      });

      const target = sourceRef.current?.target ?? (typeof window !== 'undefined' ? window.opener : null);
      postAnswer(target, checkedWithTitle.origin, {
        type: 'lab-notebook:added',
        protocol: ADD_PROTOCOL,
        entryUrl: savedEntryUrl,
      });

      setState({ phase: 'saved', add: checkedWithTitle, entryUrl: savedEntryUrl, syncedToCloud });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unable to save entry into Lab Notebook.';
      const target = sourceRef.current?.target ?? (typeof window !== 'undefined' ? window.opener : null);
      postAnswer(target, state.add.origin, {
        type: 'lab-notebook:error',
        protocol: ADD_PROTOCOL,
        reason,
      });
      setState({ phase: 'refused', reason });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (state.phase === 'review') {
      const target = sourceRef.current?.target ?? (typeof window !== 'undefined' ? window.opener : null);
      postAnswer(target, state.add.origin, {
        type: 'lab-notebook:error',
        protocol: ADD_PROTOCOL,
        reason: 'Cancelled by user.',
      });
    }
    setState({ phase: 'cancelled' });
    if (typeof window !== 'undefined' && window.opener) {
      try {
        window.close();
      } catch {
        // Browser may keep window open; state shows cancelled view.
      }
    }
  };

  return (
    <main className="min-h-screen bg-[#FAFBFC] text-slate-900">
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <header className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Add to ConductScience Lab Notebook
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Verify incoming files by SHA-256 digest and save them as a draft entry in Lab Notebook Studio.
          </p>
        </header>

        {state.phase === 'waiting' && (
          <section className="py-10" aria-live="polite">
            <p className="text-base font-medium text-slate-900">
              Waiting for data from the sending ConductScience application...
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Keep this window open for a moment while the sending app transfers the item metadata and file digests.
            </p>
          </section>
        )}

        {state.phase === 'standalone' && (
          <section className="divide-y divide-slate-200 py-8">
            <div className="pb-6">
              <h2 className="text-lg font-semibold text-slate-950">
                No active cross-app transfer detected
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                This window opens automatically when you click Add to Lab Notebook inside a ConductScience calculator, ConductVision, ConductSignal, Conductor OS, or ConductCommons. To start a new manuscript directly or import legacy tracking CSV files, use the links below.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-6">
              <Link
                href="/notebook"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1E42A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
              >
                <span>Open Lab Notebook Studio</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/notebook/migrate"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:bg-slate-100"
              >
                <span>Import behavioral CSV data</span>
              </Link>
            </div>
          </section>
        )}

        {state.phase === 'review' && (
          <section className="divide-y divide-slate-200 py-6">
            <div className="pb-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Verified transfer from {state.add.sender} ({state.add.files.length} file
                  {state.add.files.length === 1 ? '' : 's'})
                </span>
              </div>

              <div className="mt-4">
                <label htmlFor="add-entry-title" className="block text-sm font-semibold text-slate-900">
                  Entry title
                </label>
                <input
                  id="add-entry-title"
                  type="text"
                  maxLength={200}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 focus:border-[#1E42A8] focus:outline-none"
                />
              </div>

              <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-medium text-slate-500">Record type</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{state.add.item.kind}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Recorded</dt>
                  <dd className="mt-0.5 tabular-nums text-slate-900">{state.add.item.createdAt}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-medium text-slate-500">Source address</dt>
                  <dd className="mt-0.5 break-all text-slate-800">{state.add.item.sourceUrl}</dd>
                </div>
                {state.add.item.summary && (
                  <div className="sm:col-span-2">
                    <dt className="font-medium text-slate-500">Summary</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-slate-800">{state.add.item.summary}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="py-6">
              <h2 className="text-base font-semibold text-slate-950">
                SHA-256 verified files
              </h2>
              <ul className="mt-3 divide-y divide-slate-200 border-t border-b border-slate-200">
                {state.add.files.map((file) => (
                  <li
                    key={file.name}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#1E42A8]" aria-hidden="true" />
                      <div>
                        <div className="font-medium text-slate-950">{file.name}</div>
                        <div className="text-xs text-slate-500">
                          {file.type} · {formatByteSize(file.size)}
                        </div>
                      </div>
                    </div>
                    <span className="tabular-nums text-xs font-medium text-emerald-800">
                      SHA-256 {shortFingerprint(file.sha256)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-6">
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmImport}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1E42A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282] disabled:opacity-60"
              >
                <span>{saving ? 'Saving to Lab Notebook...' : 'Add to Lab Notebook'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {state.phase === 'saved' && (
          <section className="divide-y divide-slate-200 py-8">
            <div className="pb-6">
              <div className="flex items-center gap-2 text-base font-semibold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Saved to Lab Notebook Studio</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                &ldquo;{state.add.item.title}&rdquo; and its {state.add.files.length} verified attachment
                {state.add.files.length === 1 ? '' : 's'} are ready in your workspace
                {state.syncedToCloud ? ' and synced to your ConductScience account.' : '.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-6">
              <a
                href={state.entryUrl}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1E42A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
              >
                <span>Open entry in Lab Notebook</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => window.close()}
                className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
              >
                Close window
              </button>
            </div>
          </section>
        )}

        {state.phase === 'refused' && (
          <section className="divide-y divide-slate-200 py-8" role="alert">
            <div className="pb-6">
              <div className="flex items-center gap-2 text-base font-semibold text-red-800">
                <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Transfer could not be accepted</span>
              </div>
              <p className="mt-2 text-sm text-slate-700">{state.reason}</p>
            </div>
            <div className="flex flex-wrap gap-3 pt-6">
              <Link
                href="/notebook"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#1E42A8] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
              >
                <span>Open Lab Notebook Studio</span>
              </Link>
              <button
                type="button"
                onClick={() => window.close()}
                className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
              >
                Close window
              </button>
            </div>
          </section>
        )}

        {state.phase === 'cancelled' && (
          <section className="py-8">
            <h2 className="text-base font-semibold text-slate-900">Import cancelled</h2>
            <p className="mt-2 text-sm text-slate-600">
              No files were saved. You may close this window or open Lab Notebook Studio directly.
            </p>
            <div className="mt-5">
              <Link
                href="/notebook"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:bg-slate-100"
              >
                <span>Go to Lab Notebook</span>
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
