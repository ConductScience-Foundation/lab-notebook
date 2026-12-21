'use client';

import React, { useMemo, useState } from 'react';
import styles from './elnWorkspace.module.css';
import {
  ENTITY_TYPE_LABELS,
  REGISTRY_ENTITY_FORMAT,
  formatSlotCoord,
  generateUlid,
  getEntityLineageGraph,
  nextEntityCode,
  placeEntityInCryoboxSlot,
  type BenchEntry,
  type RegistryEntity,
  type RegistryEntityType,
  type StorageBox,
} from '@/lib/labNotebook/elnDomain';
import { renderCryovialLabelSheetSvg } from '@/lib/labNotebook/qrSvg';

interface ElnInventoryWorkspaceProps {
  entities: ReadonlyArray<RegistryEntity>;
  boxes: ReadonlyArray<StorageBox>;
  entries: ReadonlyArray<BenchEntry>;
  activeBoxFilter: string | null;
  onUpdateEntities: (next: RegistryEntity[]) => void;
  onUpdateBox: (box: StorageBox) => void;
  onOpenEntry: (entryId: string) => void;
  onToggleMobileRail: () => void;
}

const FILTER_TYPES: ReadonlyArray<'all' | RegistryEntityType> = [
  'all',
  'sample',
  'plasmid',
  'cell_line',
  'animal',
  'antibody',
  'chemical',
  'equipment',
];

export default function ElnInventoryWorkspace({
  entities,
  boxes,
  entries,
  activeBoxFilter,
  onUpdateEntities,
  onUpdateBox,
  onOpenEntry,
  onToggleMobileRail,
}: ElnInventoryWorkspaceProps) {
  const [search, setSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | RegistryEntityType>('all');
  const [selectedCode, setSelectedCode] = useState<string | null>(entities[0]?.code ?? null);
  const [drawerTab, setDrawerTab] = useState<'box' | 'lineage' | 'labels'>('box');
  const [activeBoxCode, setActiveBoxCode] = useState<string>(boxes[0]?.code ?? 'BOX-F1-A1');
  const [registerOpen, setRegisterOpen] = useState<boolean>(false);
  const [newType, setNewType] = useState<RegistryEntityType>('sample');
  const [newName, setNewName] = useState<string>('');
  const [newSupplier, setNewSupplier] = useState<string>('');
  const [newLot, setNewLot] = useState<string>('');
  const [newParent, setNewParent] = useState<string>('');
  const [newQty, setNewQty] = useState<string>('100');
  const [newUnit, setNewUnit] = useState<string>('uL');
  const [slotNotice, setSlotNotice] = useState<string>('');

  const filteredEntities = useMemo(() => {
    return entities.filter((e) => {
      if (activeBoxFilter && e.boxCode !== activeBoxFilter) return false;
      if (typeFilter !== 'all' && e.entityType !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${e.code} ${e.name} ${e.lotNumber || ''} ${e.rrid || ''} ${e.casNumber || ''} ${e.catalogSku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entities, activeBoxFilter, typeFilter, search]);

  const selectedEntity = useMemo(
    () => entities.find((e) => e.code === selectedCode) ?? null,
    [entities, selectedCode]
  );

  const selectedBox = useMemo(() => {
    const targetCode = activeBoxFilter || selectedEntity?.boxCode || activeBoxCode;
    return boxes.find((b) => b.code === targetCode) ?? boxes[0] ?? null;
  }, [boxes, activeBoxFilter, selectedEntity, activeBoxCode]);

  const lineage = useMemo(
    () =>
      selectedEntity
        ? getEntityLineageGraph({
            code: selectedEntity.code,
            entities,
            entries,
          })
        : null,
    [selectedEntity, entities, entries]
  );

  const labelSheetSvg = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://conductscience.org';
    const items = (selectedEntity ? [selectedEntity] : filteredEntities.slice(0, 6)).map((e) => ({
      code: e.code,
      name: e.name,
      locationText: e.boxCode && e.slotLabel ? `${e.boxCode} · ${e.slotLabel}` : 'Bench',
      lotOrDate: e.lotNumber || e.updatedAt.slice(0, 10),
      targetUrl: `${origin}/notebook/inventory/${encodeURIComponent(e.code)}`,
    }));
    return items.length > 0 ? renderCryovialLabelSheetSvg(items) : '';
  }, [selectedEntity, filteredEntities]);

  const downloadLabelSvg = () => {
    if (!labelSheetSvg) return;
    const blob = new Blob([labelSheetSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cryovial-labels-${selectedEntity?.code || 'sheet'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.elnMainWrap}>
      <div className={styles.elnCenterCol}>
        <header className={styles.elnTopbar}>
          <div className={styles.elnTopbarLeft}>
            <button
              type='button'
              className={`${styles.btnNeutral} ${styles.mobileRailToggle}`}
              onClick={onToggleMobileRail}
            >
              Files
            </button>
            <span className={styles.crumbText}>
              Lab Inventory &amp; Cryobox Registry ({filteredEntities.length})
            </span>
          </div>
          <div className={styles.elnTopbarRight}>
            <button
              type='button'
              className={styles.btnNeutral}
              onClick={() => {
                setDrawerTab('labels');
                if (!selectedCode && entities[0]) setSelectedCode(entities[0].code);
              }}
            >
              QR Labels
            </button>
            <button
              type='button'
              className={styles.btnPrimary}
              onClick={() => setRegisterOpen((v) => !v)}
            >
              + Register item
            </button>
          </div>
        </header>

        <div className={styles.sheetContainer}>
          {registerOpen && (
            <section
              style={{
                marginBottom: 22,
                paddingBottom: 18,
                borderBottom: '1px solid #ECEEF2',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 10,
              }}
              aria-label='Register new inventory item'
            >
              <select
                className={styles.cellInput}
                value={newType}
                onChange={(e) => setNewType(e.target.value as RegistryEntityType)}
              >
                {Object.entries(ENTITY_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type='text'
                className={styles.cellInput}
                placeholder='Item name (required)'
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <input
                type='text'
                className={styles.cellInput}
                placeholder='Supplier / source'
                value={newSupplier}
                onChange={(e) => setNewSupplier(e.target.value)}
              />
              <input
                type='text'
                className={styles.cellInput}
                placeholder='Lot # or RRID'
                value={newLot}
                onChange={(e) => setNewLot(e.target.value)}
              />
              <input
                type='text'
                className={styles.cellInput}
                placeholder='Parent @CODE (optional)'
                value={newParent}
                onChange={(e) => setNewParent(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type='number'
                  className={styles.cellInput}
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                />
                <input
                  type='text'
                  className={styles.cellInput}
                  style={{ width: 68 }}
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type='button'
                  className={styles.btnPrimary}
                  disabled={!newName.trim()}
                  onClick={() => {
                    const code = nextEntityCode(newType, entities);
                    const now = new Date().toISOString();
                    const created: RegistryEntity = {
                      format: REGISTRY_ENTITY_FORMAT,
                      id: generateUlid(),
                      code,
                      entityType: newType,
                      name: newName.trim(),
                      supplier: newSupplier.trim() || undefined,
                      lotNumber: newLot.trim() || undefined,
                      quantityValue: parseFloat(newQty) || 1,
                      quantityUnit: newUnit.trim() || 'uL',
                      parentCodes: newParent.trim()
                        ? [newParent.trim().replace(/^@/, '').toUpperCase()]
                        : [],
                      stockHistory: [],
                      createdAt: now,
                      updatedAt: now,
                    };
                    onUpdateEntities([...entities, created]);
                    setSelectedCode(code);
                    setNewName('');
                    setNewLot('');
                    setNewParent('');
                    setRegisterOpen(false);
                  }}
                >
                  Save {nextEntityCode(newType, entities)}
                </button>
              </div>
            </section>
          )}

          <div className={styles.filterBar}>
            <input
              type='search'
              className={styles.searchInput}
              placeholder='Search code (PLAS-0001), name, lot, RRID, or CAS...'
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className={styles.segmentedTabs} role='tablist' aria-label='Filter inventory type'>
              {FILTER_TYPES.map((ft) => (
                <button
                  key={ft}
                  type='button'
                  role='tab'
                  aria-selected={typeFilter === ft}
                  className={`${styles.segTab} ${typeFilter === ft ? styles.segTabActive : ''}`}
                  onClick={() => setTypeFilter(ft)}
                >
                  {ft === 'all' ? 'All' : ENTITY_TYPE_LABELS[ft]}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.tableScroll}>
            <table className={styles.hairlineTable}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Supplier / Lot / RRID</th>
                  <th>Stock</th>
                  <th>Cryobox Location</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntities.map((item) => {
                  const isSel = item.code === selectedCode;
                  return (
                    <tr
                      key={item.code}
                      style={{ background: isSel ? '#EEF2FF' : undefined, cursor: 'pointer' }}
                      onClick={() => setSelectedCode(item.code)}
                    >
                      <td>
                        <strong>{item.code}</strong>
                      </td>
                      <td>{item.name}</td>
                      <td>{ENTITY_TYPE_LABELS[item.entityType]}</td>
                      <td>
                        {[item.supplier, item.lotNumber ? `Lot ${item.lotNumber}` : '', item.rrid]
                          .filter(Boolean)
                          .join(' · ') || '-'}
                      </td>
                      <td>
                        {item.quantityValue} {item.quantityUnit}
                      </td>
                      <td>
                        {item.boxCode && item.slotLabel ? (
                          <span className={styles.verifiedText}>
                            {item.boxCode} · {item.slotLabel}
                          </span>
                        ) : (
                          <span className={styles.stateText}>Unassigned</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right Cryobox, Lineage & QR Label Drawer */}
      {(selectedEntity || selectedBox) && (
        <aside className={styles.rightDrawer} aria-label='Cryobox and sample lineage inspector'>
          <div className={styles.drawerHeader}>
            <h2 className={styles.drawerTitle}>
              {selectedEntity ? `${selectedEntity.code} · ${selectedEntity.name.slice(0, 22)}` : selectedBox?.title}
            </h2>
            <button
              type='button'
              className={styles.btnNeutral}
              onClick={() => setSelectedCode(null)}
            >
              Close
            </button>
          </div>

          <div className={styles.drawerBody}>
            <div className={styles.segmentedTabs} role='tablist'>
              <button
                type='button'
                role='tab'
                aria-selected={drawerTab === 'box'}
                className={`${styles.segTab} ${drawerTab === 'box' ? styles.segTabActive : ''}`}
                onClick={() => setDrawerTab('box')}
              >
                Box Grid
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={drawerTab === 'lineage'}
                className={`${styles.segTab} ${drawerTab === 'lineage' ? styles.segTabActive : ''}`}
                onClick={() => setDrawerTab('lineage')}
              >
                Lineage
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={drawerTab === 'labels'}
                className={`${styles.segTab} ${drawerTab === 'labels' ? styles.segTabActive : ''}`}
                onClick={() => setDrawerTab('labels')}
              >
                QR Labels
              </button>
            </div>

            {drawerTab === 'box' && selectedBox && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <select
                    className={styles.railFilterSelect}
                    value={selectedBox.code}
                    onChange={(e) => setActiveBoxCode(e.target.value)}
                  >
                    {boxes.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.freezerName} · {b.code} ({b.slots.length}/{b.rows * b.cols})
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.stateText} style={{ marginBottom: 8 }}>
                  {selectedBox.facility} · {selectedBox.shelfRack} ({selectedBox.temperatureC} C). Click an empty well to place{' '}
                  {selectedEntity?.code || 'item'}.
                </div>

                <div
                  className={styles.cryoGrid}
                  style={{ gridTemplateColumns: `repeat(${selectedBox.cols}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: selectedBox.rows }).map((_, rIdx) =>
                    Array.from({ length: selectedBox.cols }).map((__, cIdx) => {
                      const coord = formatSlotCoord(rIdx, cIdx);
                      const occ = selectedBox.slots.find(
                        (s) => s.rowIdx === rIdx && s.colIdx === cIdx
                      );
                      const isCurrentEntity =
                        occ && selectedEntity && occ.entityCode === selectedEntity.code;

                      return (
                        <button
                          key={coord}
                          type='button'
                          title={occ ? `${coord}: ${occ.tubeLabel}` : `${coord}: Empty`}
                          className={[
                            styles.cryoWell,
                            occ ? styles.cryoWellOccupied : '',
                            isCurrentEntity ? styles.cryoWellSelected : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() => {
                            setSlotNotice('');
                            if (occ) {
                              setSelectedCode(occ.entityCode);
                              return;
                            }
                            if (!selectedEntity) return;
                            try {
                              const placed = placeEntityInCryoboxSlot({
                                box: selectedBox,
                                entity: selectedEntity,
                                rowIdx: rIdx,
                                colIdx: cIdx,
                                placedBy: 'Researcher',
                              });
                              onUpdateBox(placed.box);
                              onUpdateEntities(
                                entities.map((e) =>
                                  e.code === placed.entity.code ? placed.entity : e
                                )
                              );
                              setSlotNotice(`Placed ${placed.entity.code} into ${placed.box.code} ${coord}.`);
                            } catch (err) {
                              setSlotNotice(err instanceof Error ? err.message : 'Slot occupied.');
                            }
                          }}
                        >
                          {coord}
                        </button>
                      );
                    })
                  )}
                </div>
                {slotNotice && (
                  <p className={styles.stateText} style={{ marginTop: 8 }}>
                    {slotNotice}
                  </p>
                )}
              </div>
            )}

            {drawerTab === 'lineage' && selectedEntity && lineage && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div className={styles.crumbText}>Upstream Parents ({lineage.parents.length})</div>
                  {lineage.parents.length === 0 ? (
                    <div className={styles.stateText}>Root stock / primary source.</div>
                  ) : (
                    lineage.parents.map((p) => (
                      <button
                        key={p.code}
                        type='button'
                        className={styles.mentionBtn}
                        style={{ marginTop: 6, marginRight: 6 }}
                        onClick={() => setSelectedCode(p.code)}
                      >
                        {p.code} · {p.name}
                      </button>
                    ))
                  )}
                </div>

                <div>
                  <div className={styles.crumbText}>
                    Downstream Derivatives ({lineage.children.length})
                  </div>
                  {lineage.children.length === 0 ? (
                    <div className={styles.stateText}>No child aliquots or preps registered yet.</div>
                  ) : (
                    lineage.children.map((ch) => (
                      <button
                        key={ch.code}
                        type='button'
                        className={styles.mentionBtn}
                        style={{ marginTop: 6, marginRight: 6 }}
                        onClick={() => setSelectedCode(ch.code)}
                      >
                        {ch.code} · {ch.name}
                      </button>
                    ))
                  )}
                </div>

                <div>
                  <div className={styles.crumbText}>
                    Referenced in Experiment Entries ({lineage.referencedEntries.length})
                  </div>
                  {lineage.referencedEntries.length === 0 ? (
                    <div className={styles.stateText}>
                      Mention @{selectedEntity.code} in an entry to link provenance automatically.
                    </div>
                  ) : (
                    lineage.referencedEntries.map((ent) => (
                      <button
                        key={ent.id}
                        type='button'
                        className={styles.mentionBtn}
                        style={{ marginTop: 6, display: 'block', width: '100%', textAlign: 'left' }}
                        onClick={() => onOpenEntry(ent.id)}
                      >
                        {ent.workDate} · {ent.title} ({ent.state})
                      </button>
                    ))
                  )}
                </div>

                {selectedEntity.stockHistory.length > 0 && (
                  <div>
                    <div className={styles.crumbText}>Audited Stock Deductions</div>
                    {selectedEntity.stockHistory.map((ev, idx) => (
                      <div key={idx} className={styles.stateText} style={{ marginTop: 4 }}>
                        -{ev.delta} {ev.unit} in {ev.entryTitle} (v{ev.version}) · {ev.remaining} {ev.unit} left
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'labels' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className={styles.stateText}>
                  Physical-millimeter cryovial label preview (12.7 mm cap QR dot + 25.4 x 12.7 mm tube wrap). Scanning opens{' '}
                  <code>/notebook/inventory/{selectedEntity?.code || 'CODE'}</code>.
                </div>
                {labelSheetSvg && (
                  <div
                    style={{ background: '#FFFFFF', border: '1px solid #ECEEF2', borderRadius: 8, padding: 8 }}
                    dangerouslySetInnerHTML={{ __html: labelSheetSvg }}
                  />
                )}
                <button type='button' className={styles.btnPrimary} onClick={downloadLabelSvg}>
                  Download printable SVG label sheet
                </button>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
