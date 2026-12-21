'use client';

import { useMemo, useState } from 'react';
import { Database, FileSpreadsheet, Link2, Wrench } from 'lucide-react';
import styles from './elnCore.module.css';
import type {
  DataLibraryItem,
  LabEquipmentItem,
  LinkedMentionItem,
  StructuredTableBlock,
} from './structuredTableEngine';
import type { SectionKey } from './labNotebookData';

interface MentionCandidate {
  id: string;
  code: string;
  label: string;
  subtitle: string;
  kind: LinkedMentionItem['kind'];
  url?: string;
}

interface MentionLinkModalProps {
  section: SectionKey;
  dataLibraryItems: DataLibraryItem[];
  equipmentItems: LabEquipmentItem[];
  structuredTables: StructuredTableBlock[];
  onSelect: (candidate: {
    code: string;
    label: string;
    kind: LinkedMentionItem['kind'];
    url?: string;
  }) => void;
  onOpenDataLibrary: () => void;
  onOpenStore: () => void;
  onClose: () => void;
}

export function MentionLinkModal({
  section,
  dataLibraryItems,
  equipmentItems,
  structuredTables,
  onSelect,
  onOpenDataLibrary,
  onOpenStore,
  onClose,
}: MentionLinkModalProps) {
  const [query, setQuery] = useState('');

  const candidates = useMemo<MentionCandidate[]>(() => {
    const list: MentionCandidate[] = [];
    for (const d of dataLibraryItems) {
      list.push({
        id: d.id,
        code: d.code,
        label: d.title,
        subtitle: `Data Library · ${d.sourceDatabase}`,
        kind: 'data',
        url: d.url,
      });
    }
    for (const eq of equipmentItems) {
      list.push({
        id: eq.id,
        code: eq.code,
        label: eq.name,
        subtitle: `Equipment · ${eq.sku}`,
        kind: 'equipment',
        url: eq.storeUrl,
      });
    }
    for (const tbl of structuredTables) {
      list.push({
        id: tbl.id,
        code: tbl.code,
        label: tbl.title,
        subtitle: `Structured table · ${tbl.rows.length} rows`,
        kind: 'table',
      });
    }
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q)
    );
  }, [dataLibraryItems, equipmentItems, structuredTables, query]);

  return (
    <div
      className={styles.modalBackdrop}
      role='dialog'
      aria-modal='true'
      aria-label='Link Data Library record, Equipment, or Table'
    >
      <div className={styles.modalSheet} style={{ maxWidth: 580 }}>
        <div className={styles.modalHead}>
          <h2 className={styles.modalTitle}>Insert @ reference in {section}</h2>
          <button type='button' className={styles.ghostBtn} onClick={onClose}>
            Close
          </button>
        </div>

        <div className={styles.toolbarRow}>
          <input
            type='search'
            className={styles.searchInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Search @DATA, @EQ hardware, or @TBL structured tables'
            aria-label='Search linked references'
            autoFocus
          />
        </div>

        {candidates.length === 0 ? (
          <div className={styles.emptyState}>
            <p style={{ margin: '0 0 12px' }}>
              No matching datasets, equipment, or structured tables yet. Add items from the Data Library or Store to link them inline.
            </p>
            <div className={styles.structuredToolbar} style={{ justifyContent: 'center' }}>
              <button
                type='button'
                className={styles.secondaryBtn}
                onClick={() => {
                  onClose();
                  onOpenDataLibrary();
                }}
              >
                Open Data Library
              </button>
              <button
                type='button'
                className={styles.secondaryBtn}
                onClick={() => {
                  onClose();
                  onOpenStore();
                }}
              >
                Open Store
              </button>
            </div>
          </div>
        ) : (
          <ul className={styles.editorialList}>
            {candidates.map((item) => (
              <li key={item.id} className={styles.editorialRow}>
                <div className={styles.rowMain}>
                  <div className={styles.rowTitleLine}>
                    <span className={styles.rowTitle}>@{item.code}</span>
                    <span className={styles.rowMeta}>{item.label}</span>
                  </div>
                  <p className={styles.rowDesc}>{item.subtitle}</p>
                </div>
                <button
                  type='button'
                  className={styles.primaryBtn}
                  onClick={() => {
                    onSelect({
                      code: item.code,
                      label: item.label,
                      kind: item.kind,
                      url: item.url,
                    });
                    onClose();
                  }}
                >
                  Insert
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

interface LinkedItemsStripProps {
  mentions: LinkedMentionItem[];
  dataCount: number;
  equipmentCount: number;
  structuredTableCount: number;
  onOpenDataLibrary: () => void;
  onOpenStore: () => void;
  onJumpToSection: (section: SectionKey) => void;
}

export function LinkedItemsStrip({
  mentions,
  dataCount,
  equipmentCount,
  structuredTableCount,
  onOpenDataLibrary,
  onOpenStore,
  onJumpToSection,
}: LinkedItemsStripProps) {
  if (mentions.length === 0 && dataCount === 0 && equipmentCount === 0 && structuredTableCount === 0) {
    return null;
  }

  return (
    <div className={styles.linkedStrip} role='region' aria-label='Linked notebook items'>
      <span className={styles.linkedLabel}>Linked items</span>
      <button type='button' className={styles.linkedItemBtn} onClick={onOpenDataLibrary}>
        <Database size={13} aria-hidden='true' />
        <span>Data Library ({dataCount})</span>
      </button>
      <button type='button' className={styles.linkedItemBtn} onClick={onOpenStore}>
        <Wrench size={13} aria-hidden='true' />
        <span>Equipment ({equipmentCount})</span>
      </button>
      {structuredTableCount > 0 && (
        <span className={styles.rowMeta}>
          <FileSpreadsheet size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} aria-hidden='true' />
          {structuredTableCount} structured {structuredTableCount === 1 ? 'table' : 'tables'}
        </span>
      )}
      {mentions.slice(0, 5).map((m) => (
        <button
          key={m.id}
          type='button'
          className={styles.linkedItemBtn}
          onClick={() => onJumpToSection(m.section)}
        >
          <Link2 size={13} aria-hidden='true' />
          <span>@{m.code}</span>
        </button>
      ))}
    </div>
  );
}
