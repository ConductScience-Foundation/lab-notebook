'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Link2, Mail, UserPlus, Users } from 'lucide-react';
import type { AuthorEntry } from './editorHelpers';
import styles from './labNotebook.module.css';

export type CollaboratorRole = 'coauthor' | 'commenter' | 'viewer';
export type ShareLinkAccessRole = 'private' | CollaboratorRole;

export interface CollaboratorItem {
  id: string;
  email: string;
  name: string;
  role: CollaboratorRole;
  inviteToken: string;
  status: 'invited' | 'active';
}

export interface AuthorEmailSuggestion {
  name: string;
  email: string;
  affiliation?: string;
  source: 'manuscript' | 'collaborator' | 'directory' | 'none';
  isOwner: boolean;
  blockedDomain: boolean;
}

interface BatchAuthorDraft {
  key: string;
  fullName: string;
  displayName: string;
  email: string;
  source: AuthorEmailSuggestion['source'];
  isOwner: boolean;
  blockedDomain: boolean;
  selected: boolean;
}

interface CollaborateModalProps {
  open: boolean;
  onClose: () => void;
  documentId: string;
  documentTitle: string;
  shareToken?: string;
  isSignedIn: boolean;
  manuscriptAuthors: AuthorEntry[];
  onSaveAuthorEmails?: (updates: Array<{ name: string; email: string }>) => void;
  onBanner: (text: string) => void;
  onCollaboratorCountChange?: (count: number) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BLOCKED_DOMAINS = [
  'harvard.edu',
  'mgb.org',
  'massgeneralbrigham.org',
  'partners.org',
  'massgeneral.org',
  'mgh.org',
  'bwh.org',
  'brighamandwomens.org',
];

function isClientBlockedDomain(email: string): boolean {
  const clean = email.trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at < 0) return false;
  const domain = clean.slice(at + 1);
  return BLOCKED_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

function normalizeNameKey(raw: string): string {
  const base = String(raw || '').split(',')[0] || '';
  const tokens = base
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (tokens.length >= 3) {
    return [tokens[0], ...tokens.slice(1, -1).filter((t) => t.length > 1), tokens[tokens.length - 1]].join(' ');
  }
  return tokens.join(' ');
}

function getInitials(name: string, email: string): string {
  const src = (name || email || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function CollaborateModal({
  open,
  onClose,
  documentId,
  documentTitle,
  shareToken: propShareToken,
  isSignedIn,
  manuscriptAuthors,
  onSaveAuthorEmails,
  onBanner,
  onCollaboratorCountChange,
}: CollaborateModalProps) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [testSubmitting, setTestSubmitting] = useState(false);
  const [showTestPanel, setShowTestPanel] = useState(false);
  const [showSingleForm, setShowSingleForm] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [errorText, setErrorText] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<CollaboratorRole>('coauthor');
  const [shareRole, setShareRole] = useState<ShareLinkAccessRole>('viewer');
  const [shareToken, setShareToken] = useState(propShareToken || '');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [collaborators, setCollaborators] = useState<CollaboratorItem[]>([]);
  const [serverSuggestions, setServerSuggestions] = useState<AuthorEmailSuggestion[]>([]);
  const [authorDrafts, setAuthorDrafts] = useState<BatchAuthorDraft[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (propShareToken) setShareToken(propShareToken);
  }, [propShareToken]);

  useEffect(() => {
    if (!open || !isSignedIn || !documentId) return;
    let active = true;
    setLoading(true);
    setErrorText('');
    setStatusNote('');
    void fetch(`/api/lab-notebook/documents/${encodeURIComponent(documentId)}/collaborators`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          shareToken?: string;
          shareRole?: ShareLinkAccessRole;
          ownerEmail?: string;
          collaborators?: CollaboratorItem[];
          authorSuggestions?: AuthorEmailSuggestion[];
        };
      })
      .then((data) => {
        if (!active || !data) return;
        if (data.shareToken) setShareToken(data.shareToken);
        if (data.shareRole) setShareRole(data.shareRole);
        if (data.ownerEmail) setOwnerEmail(data.ownerEmail.toLowerCase());
        const list = Array.isArray(data.collaborators) ? data.collaborators : [];
        const suggestions = Array.isArray(data.authorSuggestions) ? data.authorSuggestions : [];
        setCollaborators(list);
        setServerSuggestions(suggestions);
        onCollaboratorCountChange?.(list.length);
        // Backfill any server-resolved emails into local document state so stale localStorage stays current.
        const resolvedUpdates = suggestions
          .filter((s) => s.name && s.email)
          .map((s) => ({ name: s.name, email: s.email }));
        if (resolvedUpdates.length > 0) {
          onSaveAuthorEmails?.(resolvedUpdates);
        }
      })
      .catch(() => {
        if (active) setErrorText('Save the manuscript to your account before managing co-authors.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, isSignedIn, documentId, onCollaboratorCountChange]);

  // Build merged, autofilled co-author list from manuscript authorEntries + backend lookup suggestions.
  useEffect(() => {
    if (!open) return;
    const suggestionByKey = new Map<string, AuthorEmailSuggestion>();
    for (const sug of serverSuggestions) {
      const k = normalizeNameKey(sug.name);
      if (k) suggestionByKey.set(k, sug);
    }
    const invitedEmails = new Set(collaborators.map((c) => c.email.trim().toLowerCase()));
    const invitedNames = new Set(collaborators.map((c) => normalizeNameKey(c.name)).filter(Boolean));

    const sourceList: Array<{ name: string; email?: string }> =
      manuscriptAuthors.length > 0
        ? manuscriptAuthors.map((a) => ({ name: a.name, email: a.email }))
        : serverSuggestions.map((s) => ({ name: s.name, email: s.email }));

    const nextDrafts: BatchAuthorDraft[] = [];
    const seenKeys = new Set<string>();
    sourceList.forEach((entry, idx) => {
      const fullName = String(entry.name || '').trim();
      if (!fullName) return;
      const displayName = fullName.split(',')[0].trim() || fullName;
      const key = normalizeNameKey(fullName) || `author-${idx}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);

      const sug = suggestionByKey.get(key);
      const localEmail = String(entry.email || '').trim().toLowerCase();
      const resolvedEmail = localEmail || (sug?.email || '').trim().toLowerCase();
      const resolvedSource: AuthorEmailSuggestion['source'] = localEmail
        ? 'manuscript'
        : sug?.source || 'none';
      const isOwner = Boolean(
        sug?.isOwner || (ownerEmail && resolvedEmail && resolvedEmail === ownerEmail)
      );
      const blockedDomain = Boolean(
        resolvedEmail && (sug?.blockedDomain || isClientBlockedDomain(resolvedEmail))
      );
      const alreadyInvited = Boolean(
        (resolvedEmail && invitedEmails.has(resolvedEmail)) || invitedNames.has(key)
      );

      nextDrafts.push({
        key,
        fullName,
        displayName,
        email: resolvedEmail,
        source: resolvedSource,
        isOwner,
        blockedDomain,
        selected: !isOwner && !alreadyInvited && EMAIL_RE.test(resolvedEmail) && !blockedDomain,
      });
    });

    setAuthorDrafts(nextDrafts);
  }, [open, manuscriptAuthors, serverSuggestions, collaborators, ownerEmail]);

  const invitedEmailSet = useMemo(
    () => new Set(collaborators.map((c) => c.email.trim().toLowerCase())),
    [collaborators]
  );

  const invitedNameSet = useMemo(
    () => new Set(collaborators.map((c) => normalizeNameKey(c.name)).filter(Boolean)),
    [collaborators]
  );

  const readyToBulkInvite = useMemo(
    () =>
      authorDrafts.filter(
        (d) =>
          !d.isOwner &&
          d.selected &&
          EMAIL_RE.test(d.email.trim().toLowerCase()) &&
          !isClientBlockedDomain(d.email)
      ),
    [authorDrafts]
  );

  const nonOwnerDrafts = useMemo(() => authorDrafts.filter((d) => !d.isOwner), [authorDrafts]);

  if (!open) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://conductscience.org';
  const baseShareUrl = shareToken ? `${origin}/lab-notebook?share=${encodeURIComponent(shareToken)}` : '';

  const copyText = (text: string, tag: string, notice: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(tag);
    setStatusNote(notice);
    onBanner(notice);
    window.setTimeout(() => setCopiedId((prev) => (prev === tag ? null : prev)), 2200);
  };

  const fillSingleFormFromAuthor = (draft: BatchAuthorDraft) => {
    setName(draft.displayName);
    setEmail(draft.email);
    setShowSingleForm(true);
    setErrorText('');
  };

  const updateDraftEmail = (key: string, nextEmail: string) => {
    const clean = nextEmail.trim().toLowerCase();
    const valid = EMAIL_RE.test(clean);
    const blocked = isClientBlockedDomain(clean);
    setAuthorDrafts((prev) =>
      prev.map((d) =>
        d.key === key
          ? {
              ...d,
              email: nextEmail,
              blockedDomain: blocked,
              selected: valid && !blocked ? true : d.selected && valid,
            }
          : d
      )
    );
  };

  const toggleDraftSelected = (key: string) => {
    setAuthorDrafts((prev) =>
      prev.map((d) => (d.key === key ? { ...d, selected: !d.selected } : d))
    );
  };

  const selectAllValidCoauthors = (selectAll: boolean) => {
    setAuthorDrafts((prev) =>
      prev.map((d) => {
        if (d.isOwner) return d;
        const clean = d.email.trim().toLowerCase();
        const canInvite = EMAIL_RE.test(clean) && !isClientBlockedDomain(clean);
        return { ...d, selected: selectAll && canInvite };
      })
    );
  };

  const handleBulkInvite = async () => {
    if (readyToBulkInvite.length === 0) {
      setErrorText('Select at least one co-author with a valid email address.');
      return;
    }
    setBulkSubmitting(true);
    setErrorText('');
    setStatusNote('');
    try {
      const invites = readyToBulkInvite.map((d) => ({
        name: d.displayName,
        email: d.email.trim().toLowerCase(),
        role,
      }));
      const res = await fetch(`/api/lab-notebook/documents/${encodeURIComponent(documentId)}/collaborators/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invites, role }),
      });
      const json = (await res.json()) as {
        error?: string;
        collaborators?: CollaboratorItem[];
        invitedCount?: number;
        sentCount?: number;
        blockedCount?: number;
      };
      if (!res.ok) {
        setErrorText(json.error || 'Could not send bulk invitations.');
        return;
      }
      if (Array.isArray(json.collaborators)) {
        setCollaborators(json.collaborators);
        onCollaboratorCountChange?.(json.collaborators.length);
      }
      onSaveAuthorEmails?.(invites.map((i) => ({ name: i.name, email: i.email })));
      const invitedCount = json.invitedCount ?? invites.length;
      const sentCount = json.sentCount ?? 0;
      const blockedNote =
        (json.blockedCount ?? 0) > 0
          ? ` (${json.blockedCount} skipped by institutional domain guard)`
          : '';
      const msg =
        sentCount > 0
          ? `Invited ${invitedCount} co-author${invitedCount === 1 ? '' : 's'} and emailed ${sentCount} account setup invitation${sentCount === 1 ? '' : 's'}${blockedNote}.`
          : `Added ${invitedCount} co-author${invitedCount === 1 ? '' : 's'} to the workspace. Share their personal links below${blockedNote}.`;
      setStatusNote(msg);
      onBanner(msg);
    } catch {
      setErrorText('Network error while sending bulk invitations.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTo = testEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanTo)) {
      setErrorText('Enter a valid email address for the test preview.');
      return;
    }
    const sampleAuthor = nonOwnerDrafts[0];
    setTestSubmitting(true);
    setErrorText('');
    setStatusNote('');
    try {
      const res = await fetch(
        `/api/lab-notebook/documents/${encodeURIComponent(documentId)}/collaborators/test-email`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toEmail: cleanTo,
            sampleName: sampleAuthor?.displayName || 'Co-author',
            sampleEmail: sampleAuthor?.email || cleanTo,
            role,
          }),
        }
      );
      const json = (await res.json()) as {
        error?: string;
        emailSent?: boolean;
        blockedDomain?: boolean;
        sampleName?: string;
      };
      if (!res.ok) {
        setErrorText(json.error || 'Could not send test email.');
        return;
      }
      if (json.blockedDomain) {
        setErrorText(`${cleanTo} is on a blocked institutional domain and cannot receive Publishing emails.`);
        return;
      }
      if (!json.emailSent) {
        setErrorText('Email delivery service did not confirm sending. Check server SMTP settings.');
        return;
      }
      const msg = `Sent test co-author invitation email (previewed for ${json.sampleName || 'co-author'}) to ${cleanTo}. No real co-authors were emailed.`;
      setStatusNote(msg);
      onBanner(msg);
    } catch {
      setErrorText('Network error while sending test email.');
    } finally {
      setTestSubmitting(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      setErrorText('Enter a valid co-author email address.');
      return;
    }
    setSubmitting(true);
    setErrorText('');
    setStatusNote('');
    try {
      const res = await fetch(`/api/lab-notebook/documents/${encodeURIComponent(documentId)}/collaborators`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, name: name.trim(), role }),
      });
      const json = (await res.json()) as {
        error?: string;
        collaborator?: CollaboratorItem;
        inviteUrl?: string;
        emailSent?: boolean;
        blockedDomain?: boolean;
      };
      if (!res.ok || !json.collaborator) {
        setErrorText(json.error || 'Could not invite co-author. Ensure the manuscript is cloud-synced.');
        return;
      }
      const next = [
        ...collaborators.filter((c) => c.email !== json.collaborator!.email),
        json.collaborator,
      ];
      setCollaborators(next);
      onCollaboratorCountChange?.(next.length);
      if (name.trim()) {
        onSaveAuthorEmails?.([{ name: name.trim(), email: cleanEmail }]);
      }
      setEmail('');
      setName('');
      const msg = json.emailSent
        ? `Invitation email (with account setup link) sent to ${cleanEmail} and personal invite link copied.`
        : json.blockedDomain
          ? `Added ${cleanEmail} as collaborator, but institutional domain guard blocked automatic email. Copy their personal link below.`
          : `Invited ${cleanEmail}. Copy and send their personal invite link below.`;
      if (json.inviteUrl) {
        void navigator.clipboard?.writeText(json.inviteUrl);
      }
      setStatusNote(msg);
      onBanner(msg);
    } catch {
      setErrorText('Network error while sending invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (collabId: string, nextRole: CollaboratorRole) => {
    setErrorText('');
    try {
      const res = await fetch(
        `/api/lab-notebook/documents/${encodeURIComponent(documentId)}/collaborators/${encodeURIComponent(collabId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: nextRole }),
        }
      );
      if (!res.ok) return;
      setCollaborators((prev) => prev.map((c) => (c.id === collabId ? { ...c, role: nextRole } : c)));
      setStatusNote('Updated co-author permissions.');
    } catch {
      setErrorText('Could not update role.');
    }
  };

  const handleRemove = async (collabId: string) => {
    setErrorText('');
    try {
      const res = await fetch(
        `/api/lab-notebook/documents/${encodeURIComponent(documentId)}/collaborators/${encodeURIComponent(collabId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) return;
      const next = collaborators.filter((c) => c.id !== collabId);
      setCollaborators(next);
      onCollaboratorCountChange?.(next.length);
      setStatusNote('Removed collaborator access.');
    } catch {
      setErrorText('Could not remove collaborator.');
    }
  };

  const handleShareRoleChange = async (nextRole: ShareLinkAccessRole) => {
    setShareRole(nextRole);
    setErrorText('');
    try {
      await fetch(`/api/lab-notebook/documents/${encodeURIComponent(documentId)}/share-role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareRole: nextRole }),
      });
      setStatusNote(
        nextRole === 'private'
          ? 'Workspace is now private. Only the owner and invited collaborators signed into ConductScience can open it.'
          : 'Updated workspace link permission.'
      );
    } catch {
      setErrorText('Could not update link access.');
    }
  };

  return (
    <div
      className={styles.modalBackdrop}
      role='dialog'
      aria-modal='true'
      aria-labelledby='ln-collab-title'
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal} style={{ maxWidth: '660px' }}>
        <div className={styles.modalHead}>
          <div className={styles.collabHeadText}>
            <h2 id='ln-collab-title' className={styles.collabTitle}>
              Invite co-authors and share workspace
            </h2>
            <p className={styles.collabSub}>{documentTitle}</p>
          </div>
          <button
            type='button'
            className={styles.closeBtn}
            aria-label='Close share dialog'
            onClick={onClose}
          >
            x
          </button>
        </div>

        <div className={styles.collabBody}>
          {!isSignedIn ? (
            <p className={styles.collabEmpty}>
              Sign in to sync this manuscript to your ConductScience account and invite co-authors by email.
            </p>
          ) : (
            <>
              {authorDrafts.length > 0 && (
                <div className={styles.collabBatchBox}>
                  <div className={styles.collabBatchHead}>
                    <div>
                      <span className={styles.collabSectionHead}>
                        Manuscript authors ({authorDrafts.length})
                      </span>
                      <p className={styles.collabBatchSub}>
                        Emails autofill from manuscript metadata and prior contacts. Invited authors receive a direct link to create an account with complimentary Researcher Plus access and open this draft.
                      </p>
                    </div>
                    <div className={styles.collabBatchQuickLinks}>
                      <button
                        type='button'
                        className={styles.collabTextBtn}
                        onClick={() => selectAllValidCoauthors(true)}
                      >
                        Select all
                      </button>
                      <button
                        type='button'
                        className={styles.collabTextBtn}
                        onClick={() => selectAllValidCoauthors(false)}
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className={styles.collabBatchList}>
                    {authorDrafts.map((draft) => {
                      const cleanEmail = draft.email.trim().toLowerCase();
                      const alreadyCollab =
                        (cleanEmail && invitedEmailSet.has(cleanEmail)) || invitedNameSet.has(draft.key);
                      const blocked = Boolean(cleanEmail && isClientBlockedDomain(cleanEmail));
                      const canSelect = !draft.isOwner && EMAIL_RE.test(cleanEmail) && !blocked;

                      return (
                        <div key={draft.key} className={styles.collabBatchRow}>
                          <label className={styles.collabBatchCheckLabel}>
                            <input
                              type='checkbox'
                              className={styles.collabCheckbox}
                              checked={draft.selected}
                              disabled={!canSelect}
                              onChange={() => toggleDraftSelected(draft.key)}
                              aria-label={`Select ${draft.displayName} for invitation`}
                            />
                            <button
                              type='button'
                              className={styles.collabAuthorNameBtn}
                              title='Fill into single invite form below'
                              onClick={() => fillSingleFormFromAuthor(draft)}
                            >
                              {draft.displayName}
                            </button>
                          </label>

                          {draft.isOwner ? (
                            <span className={styles.collabStatusMuted}>
                              {draft.email || 'Workspace owner'} (Owner)
                            </span>
                          ) : (
                            <div className={styles.collabBatchEmailWrap}>
                              <input
                                type='email'
                                value={draft.email}
                                onChange={(e) => updateDraftEmail(draft.key, e.target.value)}
                                placeholder='Enter co-author email'
                                aria-label={`Email for ${draft.displayName}`}
                                className={styles.collabBatchEmailInput}
                              />
                              {blocked && (
                                <span className={styles.collabStatusWarn}>
                                  Use non-MGB/Harvard email
                                </span>
                              )}
                              {!blocked && alreadyCollab && (
                                <span className={styles.collabStatusOk}>Invited</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className={styles.collabBatchActions}>
                    <select
                      aria-label='Role for invited co-authors'
                      value={role}
                      onChange={(e) => setRole(e.target.value as CollaboratorRole)}
                      className={styles.collabSelect}
                    >
                      <option value='coauthor'>Co-author (can edit)</option>
                      <option value='commenter'>Commenter (inline notes)</option>
                      <option value='viewer'>Viewer (read only)</option>
                    </select>
                    <button
                      type='button'
                      className={styles.collabGhostBtnTall}
                      onClick={() => setShowTestPanel((prev) => !prev)}
                    >
                      <Mail size={15} aria-hidden='true' />
                      <span>{showTestPanel ? 'Hide test' : 'Test email'}</span>
                    </button>
                    <button
                      type='button'
                      className={styles.collabSubmitBtn}
                      disabled={bulkSubmitting || readyToBulkInvite.length === 0}
                      onClick={() => void handleBulkInvite()}
                    >
                      <Users size={15} aria-hidden='true' />
                      <span>
                        {bulkSubmitting
                          ? 'Inviting...'
                          : `Invite all authors (${readyToBulkInvite.length})`}
                      </span>
                    </button>
                  </div>

                  {showTestPanel && (
                    <form className={styles.collabTestBox} onSubmit={handleSendTestEmail}>
                      <input
                        type='email'
                        required
                        value={testEmail}
                        onChange={(e) => setTestEmail(e.target.value)}
                        placeholder='Send preview email to (e.g. shuhan.he1@gmail.com)'
                        aria-label='Test invitation email recipient'
                        className={styles.collabInput}
                      />
                      <button
                        type='submit'
                        className={styles.collabCopyBtn}
                        disabled={testSubmitting}
                      >
                        {testSubmitting ? 'Sending...' : 'Send test email'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {authorDrafts.length > 0 && !showSingleForm ? (
                <div className={styles.collabSingleToggleRow}>
                  <button
                    type='button'
                    className={styles.collabSubToggle}
                    onClick={() => setShowSingleForm(true)}
                  >
                    <UserPlus size={15} aria-hidden='true' />
                    <span>Invite another person by email</span>
                  </button>
                </div>
              ) : (
                <form className={styles.collabForm} onSubmit={handleInvite}>
                  <div className={styles.collabSingleHead}>
                    <span className={styles.collabSuggestLabel}>Invite an individual collaborator:</span>
                    {authorDrafts.length > 0 && (
                      <button
                        type='button'
                        className={styles.collabTextBtn}
                        onClick={() => setShowSingleForm(false)}
                      >
                        Hide
                      </button>
                    )}
                  </div>
                  <div className={styles.collabInputs}>
                    <input
                      type='email'
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder='Co-author email (e.g. cory.rohlfsen@unmc.edu)'
                      aria-label='Co-author email'
                      className={styles.collabInput}
                    />
                    <input
                      type='text'
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder='Name (optional)'
                      aria-label='Co-author name'
                      className={styles.collabInputShort}
                    />
                  </div>
                  <div className={styles.collabFormActions}>
                    <select
                      aria-label='Collaborator role'
                      value={role}
                      onChange={(e) => setRole(e.target.value as CollaboratorRole)}
                      className={styles.collabSelect}
                    >
                      <option value='coauthor'>Co-author (can edit)</option>
                      <option value='commenter'>Commenter (inline notes)</option>
                      <option value='viewer'>Viewer (read only)</option>
                    </select>
                    <button type='submit' className={styles.collabSubmitBtn} disabled={submitting}>
                      {submitting ? 'Inviting...' : 'Send invite'}
                    </button>
                  </div>
                </form>
              )}

              {errorText && <p className={styles.collabError}>{errorText}</p>}
              {statusNote && !errorText && <p className={styles.collabNotice}>{statusNote}</p>}

              <div className={styles.collabRoster}>
                <div className={styles.collabSectionHead}>
                  <span>Collaborators ({collaborators.length})</span>
                </div>
                {loading ? (
                  <p className={styles.collabEmpty}>Loading collaborators...</p>
                ) : collaborators.length === 0 ? (
                  <p className={styles.collabEmpty}>
                    No co-authors invited yet. Use Invite all authors above or add an email to send account setup and co-editing links.
                  </p>
                ) : (
                  <ul className={styles.collabList}>
                    {collaborators.map((c) => {
                      const nextPath = shareToken
                        ? `/lab-notebook?share=${encodeURIComponent(shareToken)}&invite=${encodeURIComponent(c.inviteToken)}`
                        : '';
                      const personalUrl = nextPath ? `${origin}${nextPath}` : baseShareUrl;
                      const signupUrl = nextPath
                        ? `${origin}/auth/register?next=${encodeURIComponent(nextPath)}`
                        : '';
                      return (
                        <li key={c.id} className={styles.collabRow}>
                          <div className={styles.collabPerson}>
                            <span className={styles.collabAvatar} aria-hidden='true'>
                              {getInitials(c.name, c.email)}
                            </span>
                            <div className={styles.collabMeta}>
                              <span className={styles.collabName}>{c.name || c.email}</span>
                              <span className={styles.collabEmail}>
                                {c.email} ({c.status === 'active' ? 'joined' : 'invited'})
                              </span>
                            </div>
                          </div>
                          <div className={styles.collabRowControls}>
                            <select
                              aria-label={`Role for ${c.email}`}
                              value={c.role}
                              onChange={(e) => void handleRoleChange(c.id, e.target.value as CollaboratorRole)}
                              className={styles.collabRoleSelect}
                            >
                              <option value='coauthor'>Co-author</option>
                              <option value='commenter'>Commenter</option>
                              <option value='viewer'>Viewer</option>
                            </select>
                            {signupUrl && (
                              <button
                                type='button'
                                className={styles.collabGhostBtn}
                                onClick={() =>
                                  copyText(
                                    signupUrl,
                                    `signup-${c.id}`,
                                    `Copied account signup + invite link for ${c.name || c.email}.`
                                  )
                                }
                              >
                                {copiedId === `signup-${c.id}` ? 'Copied' : 'Signup link'}
                              </button>
                            )}
                            {personalUrl && (
                              <button
                                type='button'
                                className={styles.collabGhostBtn}
                                onClick={() =>
                                  copyText(personalUrl, c.id, `Copied personal invite link for ${c.name || c.email}.`)
                                }
                              >
                                {copiedId === c.id ? 'Copied' : 'Copy link'}
                              </button>
                            )}
                            <button
                              type='button'
                              className={styles.collabRemoveBtn}
                              aria-label={`Remove ${c.email}`}
                              onClick={() => void handleRemove(c.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className={styles.collabLinkBox}>
                <div className={styles.collabLinkMeta}>
                  <span className={styles.collabName}>General workspace link</span>
                  <select
                    aria-label='General workspace link access'
                    value={shareRole}
                    onChange={(e) => void handleShareRoleChange(e.target.value as ShareLinkAccessRole)}
                    className={styles.collabRoleSelect}
                  >
                    <option value='private'>Private (invited accounts only)</option>
                    <option value='viewer'>Anyone with link can view</option>
                    <option value='commenter'>Anyone with link can comment</option>
                    <option value='coauthor'>Anyone with link can edit</option>
                  </select>
                  {shareRole === 'private' && (
                    <span className={styles.collabEmail}>
                      Sign-in required. Uninvited accounts cannot open this link.
                    </span>
                  )}
                </div>
                <button
                  type='button'
                  className={styles.collabCopyBtn}
                  disabled={!baseShareUrl}
                  onClick={() => copyText(baseShareUrl, 'general', `Copied workspace link: ${baseShareUrl}`)}
                >
                  <Link2 size={15} aria-hidden='true' />
                  <span>{copiedId === 'general' ? 'Link copied' : 'Copy share link'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
