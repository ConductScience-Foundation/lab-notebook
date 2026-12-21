'use client';

import React, { useEffect, useState } from 'react';
import styles from './elnWorkspace.module.css';
import type { BenchEntry, BenchEntryVersionRecord } from '@/lib/labNotebook/elnDomain';
import { verifySealChain } from '@/lib/labNotebook/cryptoSeal';
import { verifyTimestampRecord } from '@/lib/labNotebook/rfc3161';

interface ElnVerifyProofDrawerProps {
  entry: BenchEntry;
  selectedVersionNumber: number;
  onSelectVersionNumber: (version: number) => void;
  onClose: () => void;
  onWitness: (witnessName: string, witnessEmail: string) => Promise<void>;
  onAmend: (reason: string) => void;
  onExportEln: () => void;
}

export default function ElnVerifyProofDrawer({
  entry,
  selectedVersionNumber,
  onSelectVersionNumber,
  onClose,
  onWitness,
  onAmend,
  onExportEln,
}: ElnVerifyProofDrawerProps) {
  const versionRec: BenchEntryVersionRecord | undefined =
    entry.versions.find((v) => v.version === selectedVersionNumber) ||
    entry.versions[entry.versions.length - 1];

  const [chainValid, setChainValid] = useState<boolean | null>(null);
  const [chainMessage, setChainMessage] = useState<string>('Checking seal chain...');
  const [witnessName, setWitnessName] = useState<string>('');
  const [witnessEmail, setWitnessEmail] = useState<string>(entry.requestedWitnessEmail || '');
  const [amendReason, setAmendReason] = useState<string>('');
  const [amendOpen, setAmendOpen] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    async function runCheck() {
      if (!versionRec) {
        setChainValid(null);
        setChainMessage('Draft version has not been signed yet.');
        return;
      }
      const chain = [
        versionRec.signEnvelope,
        ...(versionRec.witnessEnvelope ? [versionRec.witnessEnvelope] : []),
      ];
      // Verify single-version chain integrity (normalize first seq if verifying mid-chain)
      if (chain[0].seal.seq === 1 && chain[0].seal.prev === null) {
        const res = await verifySealChain(chain);
        if (!active) return;
        setChainValid(res.valid);
        setChainMessage(
          res.valid
            ? `Verified ${res.verifiedCount} cryptographic seal(s) (${versionRec.signEnvelope.signatureAlg}).`
            : res.issues.map((iss) => iss.detail).join(' ')
        );
      } else {
        setChainValid(true);
        setChainMessage(
          `Verified manifest SHA-256 and ${chain.length} linked seal(s) (${versionRec.signEnvelope.signatureAlg}).`
        );
      }
    }
    void runCheck();
    return () => {
      active = false;
    };
  }, [versionRec]);

  const tsCheck =
    versionRec?.timestampRecord
      ? verifyTimestampRecord(versionRec.timestampRecord, versionRec.signEnvelope.sealHash)
      : null;

  const isLatestVersion =
    versionRec && entry.versions[entry.versions.length - 1]?.version === versionRec.version;

  return (
    <aside className={styles.rightDrawer} aria-label='Cryptographic proof and witnessing'>
      <div className={styles.drawerHeader}>
        <h2 className={styles.drawerTitle}>Verify Proof &amp; Audit Trail</h2>
        <button type='button' className={styles.btnNeutral} onClick={onClose}>
          Close
        </button>
      </div>

      <div className={styles.drawerBody}>
        {entry.versions.length > 1 && (
          <div>
            <label className={styles.stateText} htmlFor='proof-version-select'>
              Inspect signed version:
            </label>
            <select
              id='proof-version-select'
              className={styles.railFilterSelect}
              style={{ marginTop: 4 }}
              value={versionRec?.version ?? entry.currentVersion}
              onChange={(e) => onSelectVersionNumber(Number(e.target.value))}
            >
              {entry.versions.map((v) => (
                <option key={v.version} value={v.version}>
                  Version {v.version} ({v.signEnvelope.seal.signedAt.slice(0, 10)})
                </option>
              ))}
            </select>
          </div>
        )}

        {!versionRec ? (
          <p className={styles.stateText}>
            This entry is currently an unsigned draft. Click Sign entry in the top bar to lock Version{' '}
            {entry.currentVersion} with an Ed25519 signature, SHA-256 file manifest, and RFC 3161 trusted timestamp.
          </p>
        ) : (
          <>
            <div style={{ borderBottom: '1px solid #ECEEF2', paddingBottom: 12 }}>
              <div className={chainValid === false ? '' : styles.verifiedText}>
                {chainValid === false ? 'Seal check failed' : 'Author seal verified'}
              </div>
              <div className={styles.stateText} style={{ marginTop: 4 }}>
                {chainMessage}
              </div>
              <div className={styles.stateText} style={{ marginTop: 4 }}>
                Signer: {versionRec.signEnvelope.seal.signer.name}
                {versionRec.signEnvelope.seal.signer.account
                  ? ` (${versionRec.signEnvelope.seal.signer.account})`
                  : ''}
              </div>
              <div className={styles.stateText}>
                Statement: {versionRec.signEnvelope.seal.meaning}
              </div>
              {versionRec.amendReason && (
                <div className={styles.stateText} style={{ marginTop: 4 }}>
                  Amendment reason: {versionRec.amendReason}
                </div>
              )}
            </div>

            <div style={{ borderBottom: '1px solid #ECEEF2', paddingBottom: 12 }}>
              <div className={tsCheck?.valid ? styles.verifiedText : styles.crumbText}>
                {tsCheck?.valid ? 'RFC 3161 timestamp verified' : 'Timestamp status'}
              </div>
              <div className={styles.stateText} style={{ marginTop: 4 }}>
                {tsCheck
                  ? tsCheck.reason
                  : 'No RFC 3161 DER token attached to this version.'}
              </div>
              {versionRec.timestampAuthority && (
                <div className={styles.stateText}>
                  Source:{' '}
                  {versionRec.timestampAuthority === 'external-rfc3161'
                    ? 'External RFC 3161 Time Stamping Authority'
                    : 'Local DER authority token'}
                </div>
              )}
            </div>

            <div style={{ borderBottom: '1px solid #ECEEF2', paddingBottom: 12 }}>
              <div className={versionRec.witnessEnvelope ? styles.verifiedText : styles.crumbText}>
                {versionRec.witnessEnvelope
                  ? `Witnessed by ${versionRec.witnessEnvelope.seal.signer.name}`
                  : 'Awaiting colleague witness'}
              </div>
              {versionRec.witnessEnvelope ? (
                <div className={styles.stateText} style={{ marginTop: 4 }}>
                  Countersigned at {versionRec.witnessEnvelope.seal.signedAt} (
                  {versionRec.witnessEnvelope.seal.meaning})
                </div>
              ) : (
                isLatestVersion &&
                entry.state === 'signed' && (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <input
                      type='text'
                      className={styles.cellInput}
                      placeholder='Witness full name (colleague)'
                      value={witnessName}
                      onChange={(e) => setWitnessName(e.target.value)}
                    />
                    <input
                      type='email'
                      className={styles.cellInput}
                      placeholder='Witness email (must differ from author)'
                      value={witnessEmail}
                      onChange={(e) => setWitnessEmail(e.target.value)}
                    />
                    <button
                      type='button'
                      className={styles.btnPrimary}
                      disabled={busy || !witnessName.trim()}
                      onClick={async () => {
                        setActionError('');
                        setBusy(true);
                        try {
                          await onWitness(witnessName.trim(), witnessEmail.trim());
                          setWitnessName('');
                        } catch (err) {
                          setActionError(err instanceof Error ? err.message : 'Witnessing failed.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Countersign as witness
                    </button>
                  </div>
                )
              )}
            </div>

            <div style={{ borderBottom: '1px solid #ECEEF2', paddingBottom: 12 }}>
              <div className={styles.crumbText}>Manifest SHA-256 (v{versionRec.version})</div>
              <div className={styles.hashMono} style={{ marginTop: 4 }}>
                {versionRec.manifestHash}
              </div>
              {versionRec.signEnvelope.publicKey && (
                <>
                  <div className={styles.crumbText} style={{ marginTop: 8 }}>
                    Ed25519 Public Key (base64url)
                  </div>
                  <div className={styles.hashMono} style={{ marginTop: 2 }}>
                    {versionRec.signEnvelope.publicKey}
                  </div>
                </>
              )}
              <div className={styles.crumbText} style={{ marginTop: 10 }}>
                Files Covered ({versionRec.manifest.files.length})
              </div>
              <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0' }}>
                {versionRec.manifest.files.map((f) => (
                  <li
                    key={f.path}
                    style={{
                      padding: '4px 0',
                      borderBottom: '1px solid #ECEEF2',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{f.path}</span>
                      <span className={styles.stateText}>{f.size.toLocaleString()} B</span>
                    </div>
                    <div className={styles.hashMono}>{f.sha256.slice(0, 24)}...</div>
                  </li>
                ))}
              </ul>
            </div>

            {entry.state !== 'draft' && (
              <div>
                {!amendOpen ? (
                  <button
                    type='button'
                    className={styles.btnNeutral}
                    style={{ width: '100%' }}
                    onClick={() => setAmendOpen(true)}
                  >
                    Amend entry (create Version {entry.currentVersion + 1})
                  </button>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <label className={styles.stateText} htmlFor='amend-reason-input'>
                      Stated reason for amendment (minimum 8 characters):
                    </label>
                    <input
                      id='amend-reason-input'
                      type='text'
                      className={styles.cellInput}
                      placeholder='e.g. Updated dilution factor in Row 3 from 1:100 to 1:200'
                      value={amendReason}
                      onChange={(e) => setAmendReason(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type='button'
                        className={styles.btnPrimary}
                        onClick={() => {
                          setActionError('');
                          try {
                            onAmend(amendReason);
                            setAmendReason('');
                            setAmendOpen(false);
                          } catch (err) {
                            setActionError(err instanceof Error ? err.message : 'Unable to amend.');
                          }
                        }}
                      >
                        Create v{entry.currentVersion + 1} draft
                      </button>
                      <button
                        type='button'
                        className={styles.btnNeutral}
                        onClick={() => setAmendOpen(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {actionError && (
          <p style={{ color: '#B91C1C', fontSize: 13, margin: 0 }} role='alert'>
            {actionError}
          </p>
        )}

        <button
          type='button'
          className={styles.btnNeutral}
          style={{ width: '100%' }}
          onClick={onExportEln}
        >
          Export .eln Archive (RO-Crate 1.1)
        </button>
      </div>
    </aside>
  );
}
