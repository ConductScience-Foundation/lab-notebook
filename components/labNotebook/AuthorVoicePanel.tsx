'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, FileUp, Mic, MicOff, Search, Square, Trash2, UserCheck, Volume2 } from 'lucide-react';
import {
  cleanSpokenTranscript,
  computeAuthorVoiceFingerprint,
  loadLocalWriterVoices,
  saveLocalWriterVoices,
  type AuthorVoiceProfile,
} from '@/lib/labNotebook/personalizeAndVoiceEngine';

export interface AuthorVoicePanelProps {
  activeVoice: AuthorVoiceProfile | null;
  onSelectVoice: (voice: AuthorVoiceProfile | null) => void;
  onInsertSpokenDraft?: (cleanedText: string) => void;
}

type VoiceSourceTab = 'writing' | 'orcid' | 'speech';

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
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

export default function AuthorVoicePanel({
  activeVoice,
  onSelectVoice,
  onInsertSpokenDraft,
}: AuthorVoicePanelProps) {
  const [voices, setVoices] = useState<AuthorVoiceProfile[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [sourceTab, setSourceTab] = useState<VoiceSourceTab>('writing');
  const [voiceName, setVoiceName] = useState('My Scientific Voice');
  const [writingSample, setWritingSample] = useState('');
  const [orcidQuery, setOrcidQuery] = useState('');
  const [fetchingOrcid, setFetchingOrcid] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [cadenceDial, setCadenceDial] = useState<AuthorVoiceProfile['cadenceDial']>('terse');
  const [registerDial, setRegisterDial] = useState<AuthorVoiceProfile['registerDial']>('balanced');
  const [arcDial, setArcDial] = useState<AuthorVoiceProfile['arcDial']>('lead-finding');
  const [statusNote, setStatusNote] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const local = loadLocalWriterVoices();
    setVoices(local);
    fetch('/api/lab-notebook/writer-voices', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { voices?: Array<{ profile?: AuthorVoiceProfile }> } | null) => {
        if (!data || !Array.isArray(data.voices)) return;
        const remote = data.voices
          .map((v) => v.profile)
          .filter((p): p is AuthorVoiceProfile => Boolean(p && p.name));
        if (remote.length > 0) {
          const byId = new Map<string, AuthorVoiceProfile>();
          for (const item of [...remote, ...local]) byId.set(item.id, item);
          setVoices([...byId.values()].slice(0, 20));
        }
      })
      .catch(() => {});
  }, []);

  const handleUploadWritingFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setErrorNote('');
    setStatusNote(`Reading ${file.name}...`);
    try {
      const lower = file.name.toLowerCase();
      let text = '';
      if (lower.endsWith('.pdf')) {
        const res = await fetch('/api/lab-notebook/import-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, dataBase64: arrayBufferToBase64(await file.arrayBuffer()) }),
        });
        if (!res.ok) throw new Error('Could not extract text from PDF.');
        const data = (await res.json()) as { text?: string };
        text = String(data.text || '').trim();
      } else if (lower.endsWith('.docx')) {
        const { readZipEntries, extractEntryBytes } = await import('@/lib/labNotebook/parseLabItemZip');
        const entries = readZipEntries(new Uint8Array(await file.arrayBuffer()));
        const wordDoc = entries.get('word/document.xml');
        if (!wordDoc) throw new Error(`Invalid .docx file: ${file.name}`);
        const docXml = new TextDecoder('utf-8').decode(await extractEntryBytes(wordDoc));
        text = docXml
          .replace(/<w:p\b[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      } else {
        text = (await file.text()).trim();
      }
      if (!text) throw new Error('No text found in file.');
      setWritingSample((prev) => (prev.trim() ? `${prev.trim()}\n\n${text.slice(0, 8000)}` : text.slice(0, 8000)));
      setStatusNote(`Added writing sample from ${file.name} ($0 local fingerprint).`);
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Could not read sample file.');
      setStatusNote('');
    }
  };

  const handleFetchOrcid = async () => {
    if (!orcidQuery.trim()) return;
    setFetchingOrcid(true);
    setErrorNote('');
    setStatusNote('');
    try {
      const res = await fetch('/api/lab-notebook/voice/fetch-author-samples', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: orcidQuery.trim() }),
      });
      const data = (await res.json()) as {
        samples?: Array<{ title: string; year: string; excerpt: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Author lookup failed.');
      const samples = data.samples || [];
      if (samples.length === 0) {
        setErrorNote('No pre-2023 open-access abstracts found for that ORCID or name.');
      } else {
        const joined = samples.map((s) => s.excerpt).join('\n\n');
        setWritingSample(joined);
        setStatusNote(`Loaded ${samples.length} pre-2023 published human abstract(s) from Europe PMC ($0).`);
        setSourceTab('writing');
      }
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Author lookup failed.');
    } finally {
      setFetchingOrcid(false);
    }
  };

  const handleToggleDictation = () => {
    setErrorNote('');
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setErrorNote('Live browser dictation is unavailable here. Upload a short audio clip (.mp3/.m4a/.wav) or paste your spoken explanation below.');
      return;
    }
    const rec = new Rec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    let finalChunk = spokenText ? `${spokenText.trim()} ` : '';
    rec.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        const seg = ev.results[i][0]?.transcript || '';
        if (ev.results[i].isFinal) {
          finalChunk += `${seg} `;
        } else {
          interim += seg;
        }
      }
      setSpokenText(`${finalChunk}${interim}`.trim());
    };
    rec.onerror = () => {
      setRecording(false);
      setErrorNote('Microphone access blocked or interrupted. You can still upload an audio file or paste notes.');
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    setStatusNote('Listening... explain your study or argument out loud for 30 to 60 seconds.');
    rec.start();
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setTranscribing(true);
    setErrorNote('');
    setStatusNote(`Transcribing ${file.name}...`);
    try {
      const b64 = arrayBufferToBase64(await file.arrayBuffer());
      const res = await fetch('/api/lab-notebook/voice/transcribe-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: b64, mimeType: file.type || 'audio/webm' }),
      });
      const data = (await res.json()) as { cleanedText?: string; via?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not transcribe audio clip.');
      setSpokenText(String(data.cleanedText || ''));
      setStatusNote(`Transcribed & cleaned fillers (${data.via || 'local'}).`);
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : 'Audio transcription failed.');
      setStatusNote('');
    } finally {
      setTranscribing(false);
    }
  };

  const handleBuildAndSaveVoice = async () => {
    const samples = writingSample.trim() ? [writingSample.trim()] : [];
    const hasSpoken = spokenText.trim().length >= 20;
    if (samples.length === 0 && !hasSpoken) {
      setErrorNote('Add a writing sample, ORCID import, or 30-second spoken explanation first.');
      return;
    }
    const profile = computeAuthorVoiceFingerprint(samples, {
      name: voiceName.trim() || 'My Scientific Voice',
      sourceKind:
        samples.length > 0 && hasSpoken
          ? 'hybrid'
          : hasSpoken
            ? 'speech'
            : sourceTab === 'orcid'
              ? 'orcid'
              : 'writing',
      cadenceDial,
      registerDial,
      arcDial,
      spokenTranscript: hasSpoken ? spokenText : undefined,
    });
    const nextVoices = [profile, ...voices.filter((v) => v.id !== profile.id)].slice(0, 20);
    setVoices(nextVoices);
    saveLocalWriterVoices(nextVoices);
    onSelectVoice(profile);
    setBuilderOpen(false);
    setStatusNote(`Activated "${profile.name}" (${profile.avgSentenceWords}w avg, ±${profile.sentenceLengthStdDev}w burstiness).`);
    try {
      await fetch('/api/lab-notebook/writer-voices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: profile.id,
          name: profile.name,
          sourceKind: profile.sourceKind,
          profile,
        }),
      });
    } catch {
      // Local voice already saved
    }
  };

  const handleDeleteVoice = async (id: string) => {
    const next = voices.filter((v) => v.id !== id);
    setVoices(next);
    saveLocalWriterVoices(next);
    if (activeVoice?.id === id) onSelectVoice(null);
    try {
      await fetch(`/api/lab-notebook/writer-voices/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // Ignore offline error
    }
  };

  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-900">
          <UserCheck className="h-4 w-4 text-[#1E42A8]" />
          <span>My Voice</span>
        </div>
        <button
          type="button"
          onClick={() => setBuilderOpen((v) => !v)}
          className="inline-flex min-h-[34px] items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-50"
        >
          {builderOpen ? 'Close' : '+ Clone My Voice'}
        </button>
      </div>

      {/* Saved Voice Selector */}
      <div className="flex items-center gap-1.5">
        <select
          aria-label="Select personal writing voice"
          value={activeVoice?.id || ''}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) {
              onSelectVoice(null);
              return;
            }
            const found = voices.find((v) => v.id === val) || null;
            onSelectVoice(found);
          }}
          className="min-h-[42px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-[#1E42A8] focus:outline-none"
        >
          <option value="">Target House Style (Default)</option>
          {voices.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.avgSentenceWords}w avg · ±{v.sentenceLengthStdDev}w)
            </option>
          ))}
        </select>
        {activeVoice && (
          <button
            type="button"
            aria-label="Delete selected voice"
            onClick={() => void handleDeleteVoice(activeVoice.id)}
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-red-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {activeVoice && !builderOpen && (
        <div className="rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs text-slate-700">
          <div className="flex items-center justify-between gap-2 font-medium text-slate-900">
            <span>{activeVoice.name}</span>
            <span className="tabular-nums text-slate-600">
              {activeVoice.avgSentenceWords}w avg · ±{activeVoice.sentenceLengthStdDev}w ·{' '}
              {Math.round(activeVoice.activeVoiceRatio * 100)}% active
            </span>
          </div>
          <p className="mt-1 text-slate-600">
            {activeVoice.cadenceDial} cadence · {activeVoice.registerDial} · {activeVoice.firstPersonMode} person
            {activeVoice.spokenFramingNotes ? ' · includes spoken framing cues' : ''}
          </p>
        </div>
      )}

      {/* Clone My Voice Builder */}
      {builderOpen && (
        <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50/60 p-2.5">
          <div>
            <label htmlFor="voice-profile-name" className="block text-xs font-medium text-slate-700">
              Voice profile name
            </label>
            <input
              id="voice-profile-name"
              type="text"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              placeholder="e.g., Shuhan Direct Clinical, Asad Narrative"
              className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-[#1E42A8] focus:outline-none"
            />
          </div>

          {/* 3-way Segmented Input Source Switch */}
          <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-300 bg-white p-0.5 text-xs">
            {(
              [
                ['writing', 'Papers / Text'],
                ['orcid', 'ORCID / Name'],
                ['speech', 'Speak (60s)'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSourceTab(id)}
                className={`min-h-[34px] rounded px-2 py-1 font-medium transition-colors duration-150 ${
                  sourceTab === id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {sourceTab === 'writing' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">Paste 200+ words or drop past paper ($0)</span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Upload</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx,.md,.txt"
                  onChange={handleUploadWritingFile}
                  className="hidden"
                />
              </div>
              <textarea
                rows={4}
                value={writingSample}
                onChange={(e) => setWritingSample(e.target.value)}
                placeholder="Paste 1 to 3 paragraphs from your own published papers, grants, or essays..."
                className="w-full rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-800 focus:border-[#1E42A8] focus:outline-none"
              />
            </div>
          )}

          {sourceTab === 'orcid' && (
            <div className="space-y-1.5">
              <span className="block text-xs text-slate-600">
                Pull your pre-2023 human published abstracts from Europe PMC ($0)
              </span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={orcidQuery}
                  onChange={(e) => setOrcidQuery(e.target.value)}
                  placeholder="0000-0002-1234-5678 or Author Name"
                  className="min-h-[40px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E42A8] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={fetchingOrcid || !orcidQuery.trim()}
                  onClick={() => void handleFetchOrcid()}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>{fetchingOrcid ? '...' : 'Fetch'}</span>
                </button>
              </div>
            </div>
          )}

          {sourceTab === 'speech' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-600">
                Explain your paper out loud for 30 to 60s. Strips um/uh fillers while keeping your natural framing, analogies, and vocabulary.
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleDictation}
                  className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    recording
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{recording ? 'Stop Recording' : 'Start Live Dictation ($0)'}</span>
                </button>
                <button
                  type="button"
                  disabled={transcribing}
                  onClick={() => audioFileRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{transcribing ? '...' : 'Audio'}</span>
                </button>
                <input
                  ref={audioFileRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.webm"
                  onChange={handleUploadAudio}
                  className="hidden"
                />
              </div>
              <textarea
                rows={3}
                value={spokenText}
                onChange={(e) => setSpokenText(e.target.value)}
                placeholder="Spoken transcript appears here (or paste voice memo text)..."
                className="w-full rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-800 focus:border-[#1E42A8] focus:outline-none"
              />
              {spokenText.trim().length >= 20 && onInsertSpokenDraft && (
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = cleanSpokenTranscript(spokenText);
                    if (cleaned.cleanedText) onInsertSpokenDraft(cleaned.cleanedText);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#1E42A8] hover:bg-slate-100"
                >
                  <MicOff className="h-3.5 w-3.5" />
                  <span>Insert Cleaned Spoken Draft into Active Section</span>
                </button>
              )}
            </div>
          )}

          {/* 3 Compact $0 Style Dials */}
          <div className="grid grid-cols-3 gap-1.5">
            <select
              aria-label="Cadence dial"
              value={cadenceDial}
              onChange={(e) => setCadenceDial(e.target.value as AuthorVoiceProfile['cadenceDial'])}
              className="min-h-[38px] rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800"
            >
              <option value="terse">Terse (14-16w)</option>
              <option value="balanced">Balanced (17-20w)</option>
              <option value="measured">Measured (21-24w)</option>
            </select>
            <select
              aria-label="Register dial"
              value={registerDial}
              onChange={(e) => setRegisterDial(e.target.value as AuthorVoiceProfile['registerDial'])}
              className="min-h-[38px] rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800"
            >
              <option value="plain-clinical">Plain clinical</option>
              <option value="balanced">Balanced journal</option>
              <option value="formal-academic">Formal academic</option>
            </select>
            <select
              aria-label="Structure arc dial"
              value={arcDial}
              onChange={(e) => setArcDial(e.target.value as AuthorVoiceProfile['arcDial'])}
              className="min-h-[38px] rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800"
            >
              <option value="lead-finding">Lead w/ finding</option>
              <option value="balanced">Balanced</option>
              <option value="narrative-arc">Narrative arc</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleBuildAndSaveVoice()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-slate-800"
          >
            <Check className="h-4 w-4" />
            <span>Save &amp; Activate Voice ($0 Fingerprint)</span>
          </button>
        </div>
      )}

      {statusNote && <p className="text-xs text-emerald-700">{statusNote}</p>}
      {errorNote && <p className="text-xs text-red-700">{errorNote}</p>}
    </div>
  );
}
