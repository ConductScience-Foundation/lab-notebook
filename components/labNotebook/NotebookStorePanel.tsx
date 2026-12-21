'use client';

import { useMemo, useState } from 'react';
import { Check, Cpu, Database, ExternalLink, Package, Plus, Wrench } from 'lucide-react';
import styles from './elnCore.module.css';
import {
  STORE_DATASET_PACKS,
  STORE_HARDWARE_CATALOG,
  STORE_SOFTWARE_MODULES,
  buildStructuredTableFromMatrix,
  type DataLibraryItem,
  type LabEquipmentItem,
  type StructuredTableBlock,
} from './structuredTableEngine';
import type { SectionKey } from './labNotebookData';

type StoreShelf = 'hardware' | 'software' | 'datasets';

interface NotebookStorePanelProps {
  equipment: LabEquipmentItem[];
  activeSection: SectionKey;
  tableCount: number;
  isMobileAppWebView?: boolean;
  onAddEquipment: (item: LabEquipmentItem) => void;
  onMountDatasetPack: (dataItem: DataLibraryItem, table: StructuredTableBlock) => void;
  onInsertMention: (code: string, label: string, url?: string) => void;
  onBackToEditor: () => void;
}

export function NotebookStorePanel({
  equipment,
  activeSection,
  tableCount,
  isMobileAppWebView = false,
  onAddEquipment,
  onMountDatasetPack,
  onInsertMention,
  onBackToEditor,
}: NotebookStorePanelProps) {
  const [shelf, setShelf] = useState<StoreShelf>('hardware');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [notice, setNotice] = useState('');

  const registeredSkus = useMemo(
    () => new Set(equipment.map((e) => e.sku)),
    [equipment]
  );

  const hardwareCategories = useMemo(
    () => ['All', ...Array.from(new Set(STORE_HARDWARE_CATALOG.map((item) => item.category)))],
    []
  );

  const filteredHardware = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STORE_HARDWARE_CATALOG.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.specs.toLowerCase().includes(q) ||
        item.compatibleSoftware.toLowerCase().includes(q)
      );
    });
  }, [query, categoryFilter]);

  const filteredSoftware = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STORE_SOFTWARE_MODULES.filter(
      (mod) =>
        !q ||
        mod.name.toLowerCase().includes(q) ||
        mod.summary.toLowerCase().includes(q) ||
        mod.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <section className={styles.panelWrap} aria-label='ConductScience Ecosystem Store'>
      <div className={styles.panelHeader}>
        <div>
          <h1 className={styles.panelTitle}>Store &amp; Lab Ecosystem</h1>
          <p className={styles.panelSubtitle}>
            Equip your experiment directly from ConductScience. Register physical apparatus into your Lab Equipment Registry, connect software instruments, or mount benchmark datasets into your notebook.
          </p>
        </div>
        <button type='button' className={styles.secondaryBtn} onClick={onBackToEditor}>
          Back to notebook
        </button>
      </div>

      <div className={styles.segmentedBar} role='tablist' aria-label='Store shelves'>
        <button
          type='button'
          role='tab'
          aria-selected={shelf === 'hardware'}
          className={shelf === 'hardware' ? styles.segmentedTabActive : styles.segmentedTab}
          onClick={() => setShelf('hardware')}
        >
          Hardware &amp; Apparatus ({STORE_HARDWARE_CATALOG.length})
        </button>
        <button
          type='button'
          role='tab'
          aria-selected={shelf === 'software'}
          className={shelf === 'software' ? styles.segmentedTabActive : styles.segmentedTab}
          onClick={() => setShelf('software')}
        >
          Software &amp; Compute ({STORE_SOFTWARE_MODULES.length})
        </button>
        <button
          type='button'
          role='tab'
          aria-selected={shelf === 'datasets'}
          className={shelf === 'datasets' ? styles.segmentedTabActive : styles.segmentedTab}
          onClick={() => setShelf('datasets')}
        >
          Datasets &amp; Packs ({STORE_DATASET_PACKS.length})
        </button>
      </div>

      {notice && (
        <p className={styles.statusNotice} role='status'>
          {notice}
        </p>
      )}

      {shelf === 'hardware' && (
        <div>
          <div className={styles.toolbarRow}>
            <input
              type='search'
              className={styles.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search mazes, operant chambers, stereotaxic frames, microscopy, PCR, or SKU'
              aria-label='Search ConductScience hardware catalog'
            />
            <select
              className={styles.selectInput}
              value={categoryFilter}
              aria-label='Filter hardware category'
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              {hardwareCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {!isMobileAppWebView && (
              <a
                className={styles.secondaryBtn}
                href='https://conductscience.com/lab'
                target='_blank'
                rel='noopener noreferrer'
              >
                <ExternalLink size={14} aria-hidden='true' />
                <span>Full catalog on conductscience.com</span>
              </a>
            )}
          </div>

          <ul className={styles.editorialList}>
            {filteredHardware.map((item) => {
              const isAdded = registeredSkus.has(item.sku);
              const eqCode = `EQ-${item.sku.replace(/^CS-/, '')}`;
              return (
                <li key={item.sku} className={styles.editorialRow}>
                  <div className={styles.rowMain}>
                    <div className={styles.rowTitleLine}>
                      <h2 className={styles.rowTitle}>{item.name}</h2>
                      <span className={styles.rowMeta}>
                        {item.sku} · {item.category}
                      </span>
                    </div>
                    <p className={styles.rowDesc}>
                      {item.specs}. Dimensions: {item.dimensionsMm}. Works with {item.compatibleSoftware}.
                    </p>
                  </div>
                  <div className={styles.rowActions}>
                    <button
                      type='button'
                      className={isAdded ? styles.secondaryBtn : styles.primaryBtn}
                      onClick={() => {
                        if (!isAdded) {
                          onAddEquipment({
                            id: `eq-${item.sku.toLowerCase()}`,
                            code: eqCode,
                            sku: item.sku,
                            name: item.name,
                            category: item.category,
                            specs: `${item.specs} (${item.dimensionsMm})`,
                            storeUrl: item.storeUrl,
                            geometryFeedSlug: item.geometryFeedSlug,
                            addedAt: new Date().toISOString(),
                          });
                        }
                        onInsertMention(eqCode, item.name, item.storeUrl);
                        setNotice(
                          isAdded
                            ? `Inserted [@${eqCode}] into ${activeSection}.`
                            : `Registered ${item.name} in Lab Equipment as @${eqCode} and linked it in ${activeSection}.`
                        );
                      }}
                    >
                      {isAdded ? <Check size={14} aria-hidden='true' /> : <Wrench size={14} aria-hidden='true' />}
                      <span>{isAdded ? `Link @${eqCode}` : 'Add to Lab Equipment'}</span>
                    </button>
                    {!isMobileAppWebView && (
                      <a
                        className={styles.ghostBtn}
                        href={item.storeUrl}
                        target='_blank'
                        rel='noopener noreferrer'
                      >
                        <ExternalLink size={14} aria-hidden='true' />
                        <span>Quote / specs</span>
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {shelf === 'software' && (
        <div>
          <div className={styles.toolbarRow}>
            <input
              type='search'
              className={styles.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search ConductVision, Conductor OS, Sequences, Pipelines, Colony'
              aria-label='Search software modules'
            />
          </div>

          <ul className={styles.editorialList}>
            {filteredSoftware.map((mod) => {
              const toolCode = `TOOL-${mod.id.toUpperCase().slice(0, 8)}`;
              return (
                <li key={mod.id} className={styles.editorialRow}>
                  <div className={styles.rowMain}>
                    <div className={styles.rowTitleLine}>
                      <h2 className={styles.rowTitle}>{mod.name}</h2>
                      <span className={styles.rowMeta}>
                        {mod.category} · {mod.ingestChannel}
                      </span>
                    </div>
                    <p className={styles.rowDesc}>{mod.summary}</p>
                  </div>
                  <div className={styles.rowActions}>
                    <button
                      type='button'
                      className={styles.secondaryBtn}
                      onClick={() => {
                        onInsertMention(toolCode, mod.name, mod.launchUrl);
                        setNotice(`Linked ${mod.name} ([@${toolCode}]) in ${activeSection}.`);
                      }}
                    >
                      <Cpu size={14} aria-hidden='true' />
                      <span>Cite in Methods</span>
                    </button>
                    <a
                      className={styles.ghostBtn}
                      href={mod.launchUrl}
                      target={mod.launchUrl.startsWith('http') ? '_blank' : undefined}
                      rel={mod.launchUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                    >
                      <ExternalLink size={14} aria-hidden='true' />
                      <span>{mod.connectedByDefault ? 'Open' : 'Connect'}</span>
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {shelf === 'datasets' && (
        <div>
          <ul className={styles.editorialList}>
            {STORE_DATASET_PACKS.map((pack, idx) => (
              <li key={pack.id} className={styles.editorialRow}>
                <div className={styles.rowMain}>
                  <div className={styles.rowTitleLine}>
                    <h2 className={styles.rowTitle}>{pack.name}</h2>
                    <span className={styles.rowMeta}>
                      {pack.domain} · {pack.recordCount} · {pack.accessLabel}
                    </span>
                  </div>
                  <p className={styles.rowDesc}>{pack.summary}</p>
                </div>
                <div className={styles.rowActions}>
                  <button
                    type='button'
                    className={styles.primaryBtn}
                    onClick={() => {
                      const code = `PACK-${String(idx + 1).padStart(2, '0')}`;
                      const dataItem: DataLibraryItem = {
                        id: `dl-${pack.id}`,
                        code,
                        shelf: 'my-data',
                        title: pack.name,
                        subtitle: `${pack.domain} · ${pack.recordCount}`,
                        sourceDatabase: 'ConductScience Store Pack',
                        url: pack.targetUrl,
                        rowCount: pack.sampleRows.length,
                        columnCount: pack.sampleHeaders.length,
                        headers: pack.sampleHeaders,
                        sampleRows: pack.sampleRows,
                        addedAt: new Date().toISOString(),
                        pinned: true,
                      };
                      const table = buildStructuredTableFromMatrix(
                        pack.name,
                        pack.sampleHeaders,
                        pack.sampleRows,
                        activeSection,
                        tableCount + 1,
                        'results',
                        code
                      );
                      onMountDatasetPack(dataItem, table);
                    }}
                  >
                    <Plus size={14} aria-hidden='true' />
                    <span>Mount in Notebook</span>
                  </button>
                  <a className={styles.ghostBtn} href={pack.targetUrl}>
                    <Database size={14} aria-hidden='true' />
                    <span>Source</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {equipment.length > 0 && (
        <>
          <h2 className={styles.sectionSubhead}>
            <Package size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} aria-hidden='true' />
            Registered Lab Equipment ({equipment.length})
          </h2>
          <ul className={styles.editorialList}>
            {equipment.map((eq) => (
              <li key={eq.id} className={styles.editorialRow}>
                <div className={styles.rowMain}>
                  <div className={styles.rowTitleLine}>
                    <h3 className={styles.rowTitle}>@{eq.code} · {eq.name}</h3>
                    <span className={styles.rowMeta}>{eq.sku} · {eq.category}</span>
                  </div>
                  <p className={styles.rowDesc}>{eq.specs}</p>
                </div>
                <div className={styles.rowActions}>
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => {
                      onInsertMention(eq.code, eq.name, eq.storeUrl);
                      setNotice(`Inserted [@${eq.code}] into ${activeSection}.`);
                    }}
                  >
                    Insert @ link
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
