'use client';

import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import styles from './elnWorkspace.module.css';
import {
  ENTITY_TYPE_LABELS,
  buildDefaultRegistryEntities,
  buildDefaultStorageBoxes,
  formatSlotCoord,
  placeEntityInCryoboxSlot,
  type BenchEntry,
  type ProtocolTemplate,
  type RegistryEntity,
  type StorageBox,
} from '@/lib/labNotebook/elnDomain';

const ELN_STORAGE_KEY = 'cs.notebook.eln.v1';

interface StoredElnState {
  entries?: BenchEntry[];
  protocols?: ProtocolTemplate[];
  entities?: RegistryEntity[];
  boxes?: StorageBox[];
}

export interface InventoryQrLookupViewProps {
  code: string;
}

export default function InventoryQrLookupView({ code }: InventoryQrLookupViewProps) {
  const normalizedCode = code.trim().toUpperCase();
  const [entities, setEntities] = useState<RegistryEntity[]>(() => buildDefaultRegistryEntities());
  const [boxes, setBoxes] = useState<StorageBox[]>(() => buildDefaultStorageBoxes());
  const [aliquotAmount, setAliquotAmount] = useState<string>('5');
  const [aliquotActor, setAliquotActor] = useState<string>('Freezer QR Scan');
  const [targetBoxCode, setTargetBoxCode] = useState<string>('BOX-F1-A1');
  const [targetSlotCoord, setTargetSlotCoord] = useState<string>('0,2');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    let localLoaded: StoredElnState | null = null;
    try {
      const raw = window.localStorage.getItem(ELN_STORAGE_KEY);
      if (raw) {
        localLoaded = JSON.parse(raw) as StoredElnState;
        if (Array.isArray(localLoaded.entities) && localLoaded.entities.length > 0) {
          setEntities(localLoaded.entities);
        }
        if (Array.isArray(localLoaded.boxes) && localLoaded.boxes.length > 0) {
          setBoxes(localLoaded.boxes);
          setTargetBoxCode(localLoaded.boxes[0].code);
        }
      }
    } catch {
      // Ignore restricted browser storage
    }

    let cancelled = false;
    void Promise.all([
      fetch('/api/notebook/registry/entities').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/notebook/registry/boxes').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([entData, boxData]) => {
      if (cancelled) return;
      if (entData && Array.isArray(entData.entities) && entData.entities.length > 0) {
        setEntities((prev) => {
          const byCode = new Map(prev.map((e) => [e.code.toUpperCase(), e]));
          for (const remote of entData.entities as RegistryEntity[]) {
            byCode.set(remote.code.toUpperCase(), remote);
          }
          return Array.from(byCode.values());
        });
      }
      if (boxData && Array.isArray(boxData.boxes) && boxData.boxes.length > 0) {
        setBoxes((prev) => {
          const byCode = new Map(prev.map((b) => [b.code.toUpperCase(), b]));
          for (const remote of boxData.boxes as StorageBox[]) {
            byCode.set(remote.code.toUpperCase(), remote);
          }
          return Array.from(byCode.values());
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const persistInventoryState = (nextEntities: RegistryEntity[], nextBoxes: StorageBox[]) => {
    setEntities(nextEntities);
    setBoxes(nextBoxes);
    try {
      const existingRaw = window.localStorage.getItem(ELN_STORAGE_KEY);
      const parsed: StoredElnState = existingRaw ? (JSON.parse(existingRaw) as StoredElnState) : {};
      window.localStorage.setItem(
        ELN_STORAGE_KEY,
        JSON.stringify({
          ...parsed,
          entities: nextEntities,
          boxes: nextBoxes,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const entity = useMemo(
    () => entities.find((e) => e.code.toUpperCase() === normalizedCode) ?? null,
    [entities, normalizedCode]
  );

  const currentBox = useMemo(
    () => (entity?.boxCode ? boxes.find((b) => b.code === entity.boxCode) ?? null : null),
    [boxes, entity]
  );

  const destinationBox = useMemo(
    () => boxes.find((b) => b.code === targetBoxCode) ?? boxes[0] ?? null,
    [boxes, targetBoxCode]
  );

  const openSlotOptions = useMemo(() => {
    if (!destinationBox) return [];
    const occupied = new Set(
      destinationBox.slots
        .filter((s) => s.entityCode.toUpperCase() !== normalizedCode)
        .map((s) => `${s.rowIdx},${s.colIdx}`)
    );
    const opts: Array<{ key: string; label: string }> = [];
    for (let r = 0; r < destinationBox.rows; r += 1) {
      for (let c = 0; c < destinationBox.cols; c += 1) {
        const key = `${r},${c}`;
        if (!occupied.has(key)) {
          opts.push({ key, label: formatSlotCoord(r, c) });
        }
      }
    }
    return opts;
  }, [destinationBox, normalizedCode]);

  useEffect(() => {
    if (openSlotOptions.length > 0 && !openSlotOptions.some((o) => o.key === targetSlotCoord)) {
      setTargetSlotCoord(openSlotOptions[0].key);
    }
  }, [openSlotOptions, targetSlotCoord]);

  const handleLogAliquot = () => {
    if (!entity) return;
    const delta = parseFloat(aliquotAmount);
    if (!Number.isFinite(delta) || delta <= 0) {
      setNotice('Enter a positive aliquot quantity.');
      return;
    }
    const now = new Date().toISOString();
    const remaining = Math.max(0, Number((entity.quantityValue - delta).toFixed(4)));
    const updatedEntity: RegistryEntity = {
      ...entity,
      quantityValue: remaining,
      stockHistory: [
        {
          entryId: 'QR-SCAN',
          entryTitle: aliquotActor.trim() || 'Freezer QR Scan',
          version: 1,
          delta,
          remaining,
          unit: entity.quantityUnit,
          recordedAt: now,
        },
        ...entity.stockHistory,
      ],
      updatedAt: now,
    };
    const nextEntities = entities.map((e) => (e.code === entity.code ? updatedEntity : e));
    persistInventoryState(nextEntities, boxes);
    void fetch('/api/notebook/registry/entities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: updatedEntity }),
    }).catch(() => null);
    setNotice(`Logged ${delta} ${entity.quantityUnit} deduction. Remaining: ${remaining} ${entity.quantityUnit}.`);
  };

  const handleMoveSlot = () => {
    if (!entity || !destinationBox) return;
    const [rStr, cStr] = targetSlotCoord.split(',');
    const rowIdx = parseInt(rStr, 10);
    const colIdx = parseInt(cStr, 10);
    if (!Number.isFinite(rowIdx) || !Number.isFinite(colIdx)) return;

    try {
      const cleanedPrevBoxes = boxes.map((b) =>
        b.code === destinationBox.code
          ? b
          : {
              ...b,
              slots: b.slots.filter((s) => s.entityCode !== entity.code),
            }
      );
      const { box: updatedDestBox, entity: movedEntity } = placeEntityInCryoboxSlot({
        box: destinationBox,
        entity,
        rowIdx,
        colIdx,
        placedBy: aliquotActor.trim() || 'Freezer QR Scan',
      });
      const nextBoxes = cleanedPrevBoxes.map((b) =>
        b.code === updatedDestBox.code ? updatedDestBox : b
      );
      const nextEntities = entities.map((e) => (e.code === movedEntity.code ? movedEntity : e));
      persistInventoryState(nextEntities, nextBoxes);
      void fetch('/api/notebook/registry/boxes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ box: updatedDestBox }),
      }).catch(() => null);
      void fetch('/api/notebook/registry/entities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: movedEntity }),
      }).catch(() => null);
      setNotice(`Moved ${movedEntity.code} to ${updatedDestBox.code} slot ${movedEntity.slotLabel}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to move tube to selected slot.');
    }
  };

  return (
    <main style={{ minHeight: '100vh', background: '#FFFFFF', color: '#111827' }}>
      <header className={styles.elnTopbar}>
        <div className={styles.elnTopbarLeft}>
          <Link href='/notebook?mode=inventory' className={styles.btnNeutral} style={{ minHeight: 44, textDecoration: 'none' }}>
            &larr; Notebook Inventory
          </Link>
          <span className={styles.crumbText}>{normalizedCode}</span>
        </div>
        <div className={styles.elnTopbarRight}>
          <Link href='/notebook?mode=entries' className={styles.btnNeutral} style={{ minHeight: 44, textDecoration: 'none' }}>
            Open Entries
          </Link>
        </div>
      </header>

      <div className={styles.sheetContainer} style={{ maxWidth: 640 }}>
        {!entity ? (
          <div>
            <h1 className={styles.entryH1Static}>Item {normalizedCode} not found</h1>
            <p className={styles.proseReadonly} style={{ marginTop: 12 }}>
              This cryovial or sample code is not registered in the active workspace yet. Open the Notebook Inventory workspace to register {normalizedCode} or import an .eln archive.
            </p>
            <div style={{ marginTop: 18 }}>
              <Link href='/notebook?mode=inventory' className={styles.btnPrimary} style={{ minHeight: 44, textDecoration: 'none' }}>
                Register in Inventory
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className={styles.entryH1Static}>{entity.name}</h1>
            <div className={styles.metaSubline}>
              <span>{entity.code}</span>
              <span>&middot;</span>
              <span>{ENTITY_TYPE_LABELS[entity.entityType]}</span>
              <span>&middot;</span>
              <span className={styles.verifiedText}>
                {entity.quantityValue} {entity.quantityUnit} remaining
              </span>
            </div>

            {notice && (
              <div className={styles.proofLedgerBar} role='status'>
                <span className={styles.proofSignedLabel}>{notice}</span>
              </div>
            )}

            <section className={styles.docBlock} aria-labelledby='qr-loc-heading'>
              <h2 id='qr-loc-heading' className={styles.blockH2}>
                Freezer Location &amp; Identifiers
              </h2>
              <div className={styles.tableScroll} style={{ marginTop: 10 }}>
                <table className={styles.hairlineTable}>
                  <tbody>
                    <tr>
                      <th>Storage Box</th>
                      <td>
                        {currentBox
                          ? `${currentBox.freezerName} · ${currentBox.shelfRack} · ${currentBox.code}`
                          : entity.boxCode || 'Unassigned bench stock'}
                      </td>
                    </tr>
                    <tr>
                      <th>Well / Slot</th>
                      <td>{entity.slotLabel || 'Unassigned'}</td>
                    </tr>
                    {entity.supplier && (
                      <tr>
                        <th>Supplier / Catalog</th>
                        <td>
                          {entity.supplier}
                          {entity.catalogSku ? ` · ${entity.catalogSku}` : ''}
                        </td>
                      </tr>
                    )}
                    {entity.lotNumber && (
                      <tr>
                        <th>Lot Number</th>
                        <td>{entity.lotNumber}</td>
                      </tr>
                    )}
                    {entity.rrid && (
                      <tr>
                        <th>RRID</th>
                        <td>{entity.rrid}</td>
                      </tr>
                    )}
                    {entity.expiresOn && (
                      <tr>
                        <th>Expiration</th>
                        <td>{entity.expiresOn}</td>
                      </tr>
                    )}
                    {entity.parentCodes.length > 0 && (
                      <tr>
                        <th>Lineage Parents</th>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {entity.parentCodes.map((pCode) => (
                              <Link
                                key={pCode}
                                href={`/notebook/inventory/${encodeURIComponent(pCode)}`}
                                className={styles.mentionBtn}
                                style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
                              >
                                {pCode}
                              </Link>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={styles.docBlock} aria-labelledby='qr-aliquot-heading'>
              <h2 id='qr-aliquot-heading' className={styles.blockH2}>
                Log Aliquot Deduction
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  <span>Quantity used ({entity.quantityUnit})</span>
                  <input
                    type='number'
                    step='any'
                    min='0.01'
                    className={styles.deviationInput}
                    style={{ minHeight: 44 }}
                    value={aliquotAmount}
                    onChange={(e) => setAliquotAmount(e.target.value)}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  <span>Recorded by / Run note</span>
                  <input
                    type='text'
                    className={styles.deviationInput}
                    style={{ minHeight: 44 }}
                    value={aliquotActor}
                    onChange={(e) => setAliquotActor(e.target.value)}
                  />
                </label>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type='button'
                  className={styles.btnPrimary}
                  style={{ minHeight: 44, width: '100%' }}
                  onClick={handleLogAliquot}
                >
                  Deduct {aliquotAmount || '0'} {entity.quantityUnit} from {entity.code}
                </button>
              </div>
            </section>

            <section className={styles.docBlock} aria-labelledby='qr-move-heading'>
              <h2 id='qr-move-heading' className={styles.blockH2}>
                Move Cryobox Slot
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  <span>Destination cryobox</span>
                  <select
                    className={styles.railFilterSelect}
                    style={{ minHeight: 44 }}
                    value={targetBoxCode}
                    onChange={(e) => setTargetBoxCode(e.target.value)}
                  >
                    {boxes.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} ({b.freezerName})
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  <span>Available well</span>
                  <select
                    className={styles.railFilterSelect}
                    style={{ minHeight: 44 }}
                    value={targetSlotCoord}
                    onChange={(e) => setTargetSlotCoord(e.target.value)}
                  >
                    {openSlotOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        Slot {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type='button'
                  className={styles.btnNeutral}
                  style={{ minHeight: 44, width: '100%' }}
                  onClick={handleMoveSlot}
                >
                  Move tube to selected slot
                </button>
              </div>
            </section>

            {entity.stockHistory.length > 0 && (
              <section className={styles.docBlock} aria-labelledby='qr-history-heading'>
                <h2 id='qr-history-heading' className={styles.blockH2}>
                  Stock Movement Log ({entity.stockHistory.length})
                </h2>
                <div className={styles.tableScroll} style={{ marginTop: 10 }}>
                  <table className={styles.hairlineTable}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Run / Source</th>
                        <th>Used</th>
                        <th>Remaining</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entity.stockHistory.map((ev, idx) => (
                        <tr key={`${ev.recordedAt}-${idx}`}>
                          <td>{ev.recordedAt.slice(0, 16).replace('T', ' ')}</td>
                          <td>{ev.entryTitle}</td>
                          <td>
                            -{ev.delta} {ev.unit}
                          </td>
                          <td>
                            {ev.remaining} {ev.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
