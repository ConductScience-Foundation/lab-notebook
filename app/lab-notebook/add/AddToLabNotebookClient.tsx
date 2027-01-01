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
  keepFiles,
  persistPendingNotebookHandoff,
  senderName,
  type AddAnswer,
  type CheckedAdd,
  type KeptFiles,
} from '@/lib/labNotebook/addProtocol';
import { storeNotebookFile } from '@/lib/labNotebook/blobStore';
import { shortFingerprint } from '@/lib/labNotebook/cryptoSeal';

/** Opens in its own tab, so the files waiting here are not lost on the way to signing in. */
const SIGN_IN_URL = '/api/auth/conductscience/start?next=%2Fnotebook';

type ReceiverState =
  | { phase: 'standalone' }
  | { phase: 'waiting' }
  | { phase: 'review'; add: CheckedAdd }
  | {
      phase: 'saved';
      add: CheckedAdd;
      entryUrl: string;
      syncedToCloud: boolean;
      /** Why the entry is only in this browser, when it is. */
      note: string | null;
      notKept: KeptFiles['notKept'];
    }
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
  /** Null until we know. */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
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

      receivedRef.current = true;
      if (senderName(event.origin) === null) {
        // Say so. An app that hears nothing keeps its person waiting until it gives up.
        const reason = 'The Lab Notebook does not take results from this address yet. Download the files and add them there.';
        postAnswer(event.source, event.origin, { type: 'lab-notebook:error', protocol: ADD_PROTOCOL, reason });
        setState({ phase: 'refused', reason });
        return;
      }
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

  // Signing in happens in another tab, so look again each time the person comes back to this window.
  const reviewing = state.phase === 'review';
  useEffect(() => {
    if (!reviewing || signedIn === true) return;
    let live = true;
    const look = () => {
      fetch('/api/lab-notebook/billing', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { signedIn?: unknown } | null) => {
          if (live && typeof data?.signedIn === 'boolean') setSignedIn(data.signedIn);
        })
        .catch(() => {
          // Not knowing is fine: saving tries the account first.
        });
    };
    look();
    window.addEventListener('focus', look);
    return () => {
      live = false;
      window.removeEventListener('focus', look);
    };
  }, [reviewing, signedIn]);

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
      const kept = await keepFiles(checkedWithTitle.files, signedIn !== false, storeNotebookFile);
      const { doc, entryUrl } = buildNotebookDocumentFromCheckedAdd(checkedWithTitle, {
        notebookOrigin,
        kept,
      });

      let savedDoc = doc;
      let savedEntryUrl = entryUrl;
      let syncedToCloud = false;
      let note: string | null = null;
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
        } else if (res.status === 401) {
          note = 'You are not signed in, so it is only in this browser.';
        } else {
          const problem = (await res.json().catch(() => null)) as { error?: unknown } | null;
          note = `It is only in this browser. ${typeof problem?.error === 'string' ? problem.error : 'Your account could not be reached.'}`;
        }
      } catch {
        note = 'It is only in this browser, because your account could not be reached.';
      }

      const inBrowser = persistPendingNotebookHandoff({
        document: savedDoc,
        sender: checkedWithTitle.sender,
        banner: `Imported "${savedDoc.title}" from ${checkedWithTitle.sender} (${checkedWithTitle.files.length} file${checkedWithTitle.files.length === 1 ? '' : 's'}).`,
        createdAt: new Date().toISOString(),
      });
      if (!syncedToCloud && !inBrowser) {
        throw new Error('This browser has no room left for the entry. Sign in to keep it in your account, then send it again.');
      }

      const target = sourceRef.current?.target ?? (typeof window !== 'undefined' ? window.opener : null);
      postAnswer(target, checkedWithTitle.origin, {
        type: 'lab-notebook:added',
        protocol: ADD_PROTOCOL,
        entryUrl: savedEntryUrl,
      });

      setState({ phase: 'saved', add: checkedWithTitle, entryUrl: savedEntryUrl, syncedToCloud, note, notKept: kept.notKept });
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
    <main className="min-h-screen bg-[#FFFFFF] text-[#191247]">
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <header className="border-b border-[#E3E2EC] pb-6">
          <h1 className="text-2xl font-bold tracking-tight text-[#191247] sm:text-3xl">
            Add to your Lab Notebook
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#484563]">
            Check what came in, then add it as a new entry.
          </p>
        </header>

        {state.phase === 'waiting' && (
          <section className="py-10" aria-live="polite">
            <p className="text-base font-medium text-[#191247]">
              Waiting for the results
            </p>
            <p className="mt-2 text-sm text-[#484563]">
              Keep this window open. The app you came from is sending them now.
            </p>
          </section>
        )}

        {state.phase === 'standalone' && (
          <section className="divide-y divide-[#E3E2EC] py-8">
            <div className="pb-6">
              <h2 className="text-lg font-semibold text-[#191247]">
                Nothing was sent to this window
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#484563]">
                It opens when you press Save to Lab Notebook in one of our apps or calculators. You can also open your notebook, or bring in tracking data from a CSV file.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-6">
              <Link
                href="/notebook"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#5B34E0] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825BD]"
              >
                <span>Open Lab Notebook</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/notebook/migrate"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#827FA0] bg-white px-5 py-2.5 text-sm font-semibold text-[#191247] transition-colors duration-150 hover:bg-[#F6F5FB]"
              >
                <span>Import behavioral CSV data</span>
              </Link>
            </div>
          </section>
        )}

        {state.phase === 'review' && (
          <section className="divide-y divide-[#E3E2EC] py-6">
            <div className="pb-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0A6B4A]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  From {state.add.sender}: {state.add.files.length} file
                  {state.add.files.length === 1 ? '' : 's'}, complete and unchanged
                </span>
              </div>

              <div className="mt-4">
                <label htmlFor="add-entry-title" className="block text-sm font-semibold text-[#191247]">
                  Entry title
                </label>
                <input
                  id="add-entry-title"
                  type="text"
                  maxLength={200}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-[#827FA0] bg-white px-3.5 py-2 text-sm text-[#191247] focus:border-[#5B34E0] focus:outline-none"
                />
              </div>

              <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-medium text-[#56546F]">Record type</dt>
                  <dd className="mt-0.5 font-medium text-[#191247]">{state.add.item.kind}</dd>
                </div>
                <div>
                  <dt className="font-medium text-[#56546F]">Recorded</dt>
                  <dd className="mt-0.5 tabular-nums text-[#191247]">
                    {new Date(state.add.item.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-medium text-[#56546F]">Source address</dt>
                  <dd className="mt-0.5 break-all text-[#484563]">{state.add.item.sourceUrl}</dd>
                </div>
                {state.add.item.summary && (
                  <div className="sm:col-span-2">
                    <dt className="font-medium text-[#56546F]">Summary</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-[#484563]">{state.add.item.summary}</dd>
                  </div>
                )}
                {state.add.item.methods && (
                  <div className="sm:col-span-2">
                    <dt className="font-medium text-[#56546F]">Methods</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-[#484563]">{state.add.item.methods}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="py-6">
              <h2 className="text-base font-semibold text-[#191247]">
                Files
              </h2>
              <ul className="mt-3 divide-y divide-[#E3E2EC] border-t border-b border-[#E3E2EC]">
                {state.add.files.map((file) => (
                  <li
                    key={file.name}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#5B34E0]" aria-hidden="true" />
                      <div>
                        <div className="font-medium text-[#191247]">{file.name}</div>
                        <div className="text-xs text-[#56546F]">
                          {file.type} · {formatByteSize(file.size)}
                        </div>
                      </div>
                    </div>
                    <span className="tabular-nums text-xs font-medium text-[#0A6B4A]">
                      SHA-256 {shortFingerprint(file.sha256)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {signedIn === false && (
              <div className="flex flex-wrap items-center justify-between gap-3 py-5" role="status">
                <p className="max-w-md text-sm leading-relaxed text-[#484563]">
                  You are not signed in. Sign in to keep this in your account. Otherwise it stays in this browser only,
                  and large files are left out.
                </p>
                <a
                  href={SIGN_IN_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center rounded-md border border-[#827FA0] bg-white px-4 py-2.5 text-sm font-semibold text-[#191247] transition-colors duration-150 hover:bg-[#F6F5FB]"
                >
                  Sign in
                </a>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-6">
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#827FA0] bg-white px-4 py-2.5 text-sm font-semibold text-[#484563] transition-colors duration-150 hover:bg-[#F6F5FB]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmImport}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#5B34E0] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825BD] disabled:opacity-60"
              >
                <span>{saving ? 'Saving' : 'Add to Lab Notebook'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {state.phase === 'saved' && (
          <section className="divide-y divide-[#E3E2EC] py-8">
            <div className="pb-6">
              <div className="flex items-center gap-2 text-base font-semibold text-[#0A6B4A]">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Saved to your Lab Notebook</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#484563]">
                &ldquo;{state.add.item.title}&rdquo;{' '}
                {state.syncedToCloud ? 'is in your ConductScience account.' : 'is saved.'} {state.note}
              </p>
              {state.notKept.length > 0 && (
                <div className="mt-4 text-sm text-[#484563]" role="alert">
                  <p className="font-semibold text-[#191247]">Not kept with the entry</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {state.notKept.map((file) => (
                      <li key={file.name}>
                        {file.name}. {file.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-3 pt-6">
              <a
                href={state.entryUrl}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#5B34E0] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825BD]"
              >
                <span>Open entry in Lab Notebook</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => window.close()}
                className="inline-flex min-h-[44px] items-center rounded-md border border-[#827FA0] bg-white px-4 py-2.5 text-sm font-semibold text-[#484563] transition-colors duration-150 hover:bg-[#F6F5FB]"
              >
                Close window
              </button>
            </div>
          </section>
        )}

        {state.phase === 'refused' && (
          <section className="divide-y divide-[#E3E2EC] py-8" role="alert">
            <div className="pb-6">
              <div className="flex items-center gap-2 text-base font-semibold text-red-800">
                <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>This could not be added</span>
              </div>
              <p className="mt-2 text-sm text-[#484563]">{state.reason}</p>
            </div>
            <div className="flex flex-wrap gap-3 pt-6">
              <Link
                href="/notebook"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#5B34E0] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#4825BD]"
              >
                <span>Open Lab Notebook</span>
              </Link>
              <button
                type="button"
                onClick={() => window.close()}
                className="inline-flex min-h-[44px] items-center rounded-md border border-[#827FA0] bg-white px-4 py-2.5 text-sm font-semibold text-[#484563] transition-colors duration-150 hover:bg-[#F6F5FB]"
              >
                Close window
              </button>
            </div>
          </section>
        )}

        {state.phase === 'cancelled' && (
          <section className="py-8">
            <h2 className="text-base font-semibold text-[#191247]">Import cancelled</h2>
            <p className="mt-2 text-sm text-[#484563]">
              No files were saved. You may close this window or open Lab Notebook Studio directly.
            </p>
            <div className="mt-5">
              <Link
                href="/notebook"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#827FA0] bg-white px-4 py-2.5 text-sm font-semibold text-[#191247] transition-colors duration-150 hover:bg-[#F6F5FB]"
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
