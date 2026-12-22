'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Database, ExternalLink, FileSpreadsheet, Link2, Pin, Plus, Search, Upload } from 'lucide-react';
import styles from './elnCore.module.css';
import { parseSpreadsheetFileToMatrix } from './figureEngine';
import {
  CONDUCTSCIENCE_LIBRARIES,
  buildStructuredTableFromMatrix,
  type DataLibraryItem,
  type DataLibraryShelf,
  type StructuredTableBlock,
} from './structuredTableEngine';
import {
  LIBRARY_RAW_API_DATABASES,
  buildLibraryCurlCommand,
  findLibraryApiEndpoint,
  pullLibraryDatabaseTable,
  type PulledLibraryTable,
} from '@/lib/labNotebook/libraryApiConnector';
import type { SectionKey } from './labNotebookData';

interface DataLibraryPanelProps {
  items: DataLibraryItem[];
  structuredTables: StructuredTableBlock[];
  activeSection: SectionKey;
  onAddDataItem: (item: DataLibraryItem) => void;
  onMountAsTable: (table: StructuredTableBlock) => void;
  onInsertMention: (code: string, label: string, url?: string) => void;
  onBackToEditor: () => void;
}

interface PublicDataRecord {
  slug?: string;
  title?: string;
  summary?: string;
  doi?: string;
  creators?: Array<{ name?: string }>;
  publishedAt?: string;
}

interface LiveSearchHit {
  id: string;
  title: string;
  database: string;
  summary: string;
  href: string;
}

const FALLBACK_CS_DATA_RECORDS: PublicDataRecord[] = [
  {
    slug: 'diagnostic-information',
    title: 'Diagnostic Information Benchmark Release',
    summary: 'Verified clinical diagnostic reasoning release with immutable archive and RO-Crate metadata.',
    doi: '10.55157/csd.di.2026.001',
    publishedAt: '2026-09-14',
  },
];

export function DataLibraryPanel({
  items,
  structuredTables,
  activeSection,
  onAddDataItem,
  onMountAsTable,
  onInsertMention,
  onBackToEditor,
}: DataLibraryPanelProps) {
  const [shelf, setShelf] = useState<DataLibraryShelf>('my-data');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [csRecords, setCsRecords] = useState<PublicDataRecord[]>([]);
  const [csLoading, setCsLoading] = useState(false);
  const [sgQuery, setSgQuery] = useState('');
  const [sgHits, setSgHits] = useState<LiveSearchHit[]>([]);
  const [sgSearching, setSgSearching] = useState(false);
  const [apiDbId, setApiDbId] = useState<string>('cell-lines');
  const [apiQuery, setApiQuery] = useState<string>('MCF-7');
  const [apiLimit, setApiLimit] = useState<number>(25);
  const [apiPulling, setApiPulling] = useState<boolean>(false);
  const [pulledTable, setPulledTable] = useState<PulledLibraryTable | null>(null);
  const [copiedCurl, setCopiedCurl] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (shelf !== 'cs-data' || csRecords.length > 0) return;
    let active = true;
    setCsLoading(true);
    fetch('/api/data/records')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { data?: PublicDataRecord[] } | null) => {
        if (!active) return;
        const rows = Array.isArray(payload?.data) && payload.data.length > 0
          ? payload.data
          : FALLBACK_CS_DATA_RECORDS;
        setCsRecords(rows);
      })
      .catch(() => {
        if (active) setCsRecords(FALLBACK_CS_DATA_RECORDS);
      })
      .finally(() => {
        if (active) setCsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shelf, csRecords.length]);

  const handleUploadDataset = async (file: File) => {
    try {
      const { headers, rows } = await parseSpreadsheetFileToMatrix(file);
      if (headers.length === 0 || rows.length === 0) {
        setNotice(`No tabular rows found in ${file.name}.`);
        return;
      }
      const nextNum = items.length + 1;
      const item: DataLibraryItem = {
        id: `dl-upload-${Date.now()}`,
        code: `DATA-${String(nextNum).padStart(2, '0')}`,
        shelf: 'my-data',
        title: file.name,
        subtitle: `Uploaded spreadsheet · ${rows.length} rows x ${headers.length} columns`,
        sourceDatabase: 'Local Lab Upload',
        rowCount: rows.length,
        columnCount: headers.length,
        headers,
        sampleRows: rows.slice(0, 80),
        addedAt: new Date().toISOString(),
        pinned: true,
      };
      onAddDataItem(item);
      setNotice(`Added ${file.name} (${rows.length} rows) to your Notebook Data Library as ${item.code}.`);
    } catch {
      setNotice(`Could not parse ${file.name}. Upload a .csv, .tsv, or .xlsx dataset.`);
    }
  };

  const handleSearchLibraries = async () => {
    const q = sgQuery.trim();
    if (!q) return;
    setSgSearching(true);
    setNotice('');
    try {
      const res = await fetch(`/api/search/v1?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Search unavailable');
      const payload = await res.json();
      const rawResults: LiveSearchHit[] = [];
      const data = payload?.data;
      if (data && typeof data === 'object') {
        const groups = Array.isArray(data.groups)
          ? data.groups
          : Array.isArray(data.results)
            ? [{ database: 'ConductScience Libraries', items: data.results }]
            : [];
        for (const group of groups) {
          const dbName = String(group.title || group.label || group.database || group.id || 'ConductScience Libraries');
          const entries = Array.isArray(group.items) ? group.items : Array.isArray(group.rows) ? group.rows : [];
          for (const entry of entries.slice(0, 6)) {
            rawResults.push({
              id: String(entry.id || entry.slug || `${dbName}-${rawResults.length}`),
              title: String(entry.title || entry.name || entry.label || 'Untitled record'),
              database: dbName,
              summary: String(entry.summary || entry.subtitle || entry.description || ''),
              href: String(entry.href || entry.url || `/search?q=${encodeURIComponent(q)}`),
            });
          }
        }
      }
      setSgHits(rawResults);
      if (rawResults.length === 0) {
        setNotice(`No instant matches returned for "${q}". Open full ConductScience Libraries search or pick a library below.`);
      }
    } catch {
      setSgHits([]);
      setNotice(`Live ConductScience Libraries search API is offline in local preview. Browse all 18 libraries below or open /search?q=${encodeURIComponent(q)}.`);
    } finally {
      setSgSearching(false);
    }
  };

  const handlePullRawLibraryTable = async (overrideDbId?: string, overrideQuery?: string) => {
    const dbToUse = overrideDbId ?? apiDbId;
    const ep = findLibraryApiEndpoint(dbToUse);
    const qToUse = overrideQuery !== undefined ? overrideQuery : apiQuery;
    if (overrideDbId) setApiDbId(overrideDbId);
    if (overrideQuery !== undefined) setApiQuery(overrideQuery);
    setApiPulling(true);
    setNotice('');
    try {
      const result = await pullLibraryDatabaseTable(dbToUse, qToUse, apiLimit);
      setPulledTable(result);
      setNotice(
        `Pulled ${result.rows.length} raw row(s) x ${result.headers.length} column(s) from ${ep?.name || dbToUse} (${result.apiUrl}).`
      );
    } finally {
      setApiPulling(false);
    }
  };

  const handleSavePulledTableToDataLibrary = (mountImmediately: boolean) => {
    if (!pulledTable || pulledTable.headers.length === 0 || pulledTable.rows.length === 0) return;
    const nextNum = items.length + 1;
    const code = `DATA-${String(nextNum).padStart(2, '0')}`;
    const qLabel = apiQuery.trim() ? ` (${apiQuery.trim()})` : '';
    const title = `${pulledTable.databaseName}${qLabel}`;
    const item: DataLibraryItem = {
      id: `dl-api-${pulledTable.databaseId}-${Date.now()}`,
      code,
      shelf: 'my-data',
      title,
      subtitle: `${pulledTable.rows.length} rows x ${pulledTable.headers.length} columns pulled from ${pulledTable.apiUrl}`,
      sourceDatabase: `ConductScience Library API (${pulledTable.databaseId})`,
      url: pulledTable.apiUrl,
      rowCount: pulledTable.rows.length,
      columnCount: pulledTable.headers.length,
      headers: pulledTable.headers,
      sampleRows: pulledTable.rows,
      addedAt: pulledTable.fetchedAt,
      pinned: true,
    };
    onAddDataItem(item);
    if (mountImmediately) {
      const tbl = buildStructuredTableFromMatrix(
        title,
        pulledTable.headers,
        pulledTable.rows,
        activeSection,
        structuredTables.length + 1,
        'results',
        code
      );
      onMountAsTable(tbl);
      setNotice(`Saved ${code} and mounted "${title}" as an editable table in ${activeSection}.`);
    } else {
      setNotice(`Saved "${title}" (${pulledTable.rows.length} rows) to My Lab Data as ${code}.`);
    }
  };

  const myDataItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.sourceDatabase.toLowerCase().includes(q)
    );
  }, [items, query]);

  const filteredCsRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return csRecords.filter(
      (rec) =>
        !q ||
        (rec.title || '').toLowerCase().includes(q) ||
        (rec.doi || '').toLowerCase().includes(q) ||
        (rec.summary || '').toLowerCase().includes(q)
    );
  }, [csRecords, query]);

  const filteredDatabases = useMemo(() => {
    const q = sgQuery.trim().toLowerCase();
    return CONDUCTSCIENCE_LIBRARIES.filter(
      (db) =>
        !q ||
        db.name.toLowerCase().includes(q) ||
        db.summary.toLowerCase().includes(q)
    );
  }, [sgQuery]);

  return (
    <section className={styles.panelWrap} aria-label='Notebook Data Library'>
      <div className={styles.panelHeader}>
        <div>
          <h1 className={styles.panelTitle}>Data Library</h1>
          <p className={styles.panelSubtitle}>
            Keep lab spreadsheets, ConductScience Data DOI records, and all 18 ConductScience Libraries inside your notebook so tables, figures, and citations stay linked to source data.
          </p>
        </div>
        <button type='button' className={styles.secondaryBtn} onClick={onBackToEditor}>
          Back to notebook
        </button>
      </div>

      <div className={styles.segmentedBar} role='tablist' aria-label='Data Library shelves'>
        <button
          type='button'
          role='tab'
          aria-selected={shelf === 'my-data'}
          className={shelf === 'my-data' ? styles.segmentedTabActive : styles.segmentedTab}
          onClick={() => setShelf('my-data')}
        >
          My Lab Data ({items.length})
        </button>
        <button
          type='button'
          role='tab'
          aria-selected={shelf === 'cs-data'}
          className={shelf === 'cs-data' ? styles.segmentedTabActive : styles.segmentedTab}
          onClick={() => setShelf('cs-data')}
        >
          ConductScience Data (DOIs)
        </button>
        <button
          type='button'
          role='tab'
          aria-selected={shelf === 'cs-libraries'}
          className={shelf === 'cs-libraries' ? styles.segmentedTabActive : styles.segmentedTab}
          onClick={() => setShelf('cs-libraries')}
        >
          ConductScience Libraries (18)
        </button>
      </div>

      {notice && (
        <p className={styles.statusNotice} role='status'>
          {notice}
        </p>
      )}

      {shelf === 'my-data' && (
        <div>
          <div className={styles.toolbarRow}>
            <input
              type='search'
              className={styles.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Filter lab datasets, submitted tables, or DOI pins'
              aria-label='Filter lab datasets'
            />
            <input
              ref={fileInputRef}
              type='file'
              accept='.csv,.tsv,.xlsx,.xls'
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadDataset(f);
                e.target.value = '';
              }}
            />
            <button
              type='button'
              className={styles.primaryBtn}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden='true' />
              <span>Upload CSV / Excel</span>
            </button>
            <a className={styles.secondaryBtn} href='/data'>
              <ExternalLink size={14} aria-hidden='true' />
              <span>Deposit for DOI</span>
            </a>
          </div>

          {myDataItems.length === 0 ? (
            <div className={styles.emptyState}>
              <p style={{ margin: '0 0 10px' }}>
                No datasets pinned yet. Upload a CSV or Excel sheet, submit a structured table from your notebook, or pin a record from ConductScience Data and ConductScience Libraries.
              </p>
            </div>
          ) : (
            <ul className={styles.editorialList}>
              {myDataItems.map((item) => (
                <li key={item.id} className={styles.editorialRow}>
                  <div className={styles.rowMain}>
                    <div className={styles.rowTitleLine}>
                      <h2 className={styles.rowTitle}>{item.title}</h2>
                      <span className={styles.rowMeta}>
                        {item.code} · {item.sourceDatabase}
                        {item.doi ? ` · doi:${item.doi}` : ''}
                      </span>
                    </div>
                    <p className={styles.rowDesc}>{item.subtitle}</p>
                  </div>
                  <div className={styles.rowActions}>
                    {item.headers && item.sampleRows && item.sampleRows.length > 0 && (
                      <button
                        type='button'
                        className={styles.secondaryBtn}
                        onClick={() => {
                          const tbl = buildStructuredTableFromMatrix(
                            item.title.replace(/\.(csv|tsv|xlsx|xls)$/i, ''),
                            item.headers!,
                            item.sampleRows!,
                            activeSection,
                            structuredTables.length + 1,
                            'results',
                            item.code
                          );
                          onMountAsTable(tbl);
                        }}
                      >
                        <FileSpreadsheet size={14} aria-hidden='true' />
                        <span>Mount as table</span>
                      </button>
                    )}
                    <button
                      type='button'
                      className={styles.ghostBtn}
                      onClick={() => {
                        onInsertMention(item.code, item.title, item.url);
                        setNotice(`Inserted [@${item.code}] into ${activeSection}.`);
                      }}
                    >
                      <Link2 size={14} aria-hidden='true' />
                      <span>Insert @ link</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {shelf === 'cs-data' && (
        <div>
          <div className={styles.toolbarRow}>
            <input
              type='search'
              className={styles.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search deposited ConductScience Data records or DOIs'
              aria-label='Search ConductScience Data records'
            />
            <a className={styles.secondaryBtn} href='/data'>
              <ExternalLink size={14} aria-hidden='true' />
              <span>Open ConductScience Data</span>
            </a>
          </div>

          {csLoading ? (
            <div className={styles.emptyState}>Loading public ConductScience Data records...</div>
          ) : (
            <ul className={styles.editorialList}>
              {filteredCsRecords.map((rec, idx) => {
                const title = rec.title || rec.slug || `Dataset ${idx + 1}`;
                const recordUrl = rec.slug ? `/data/records/${rec.slug}` : '/data';
                const code = `DOI-${String(idx + 1).padStart(2, '0')}`;
                return (
                  <li key={rec.slug || idx} className={styles.editorialRow}>
                    <div className={styles.rowMain}>
                      <div className={styles.rowTitleLine}>
                        <h2 className={styles.rowTitle}>{title}</h2>
                        <span className={styles.rowMeta}>
                          {rec.doi ? `doi:${rec.doi}` : 'ConductScience Data'}
                          {rec.publishedAt ? ` · ${rec.publishedAt.slice(0, 10)}` : ''}
                        </span>
                      </div>
                      {rec.summary && <p className={styles.rowDesc}>{rec.summary}</p>}
                    </div>
                    <div className={styles.rowActions}>
                      <button
                        type='button'
                        className={styles.secondaryBtn}
                        onClick={() => {
                          onAddDataItem({
                            id: `dl-cs-${rec.slug || idx}`,
                            code,
                            shelf: 'cs-data',
                            title,
                            subtitle: rec.summary || 'Deposited ConductScience Data record',
                            sourceDatabase: 'ConductScience Data',
                            doi: rec.doi,
                            url: recordUrl,
                            addedAt: new Date().toISOString(),
                            pinned: true,
                          });
                          setNotice(`Pinned "${title}" to My Lab Data as ${code}.`);
                        }}
                      >
                        <Pin size={14} aria-hidden='true' />
                        <span>Pin to notebook</span>
                      </button>
                      <button
                        type='button'
                        className={styles.ghostBtn}
                        onClick={() => {
                          onInsertMention(code, title, recordUrl);
                          setNotice(`Linked [@${code}] in ${activeSection}.`);
                        }}
                      >
                        <Link2 size={14} aria-hidden='true' />
                        <span>Cite / link</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {shelf === 'cs-libraries' && (
        <div>
          <div
            style={{
              border: '1px solid #d7dce5',
              borderRadius: 12,
              background: '#f8fafc',
              padding: 16,
              marginBottom: 20,
            }}
          >
            <h2 className={styles.sectionSubhead} style={{ marginTop: 0 }}>
              Pull raw data table via ConductScience Library API
            </h2>
            <p className={styles.rowDesc} style={{ marginBottom: 12 }}>
              Query any niche ConductScience Library REST endpoint directly and import raw tabular rows into your notebook for transformation, statistical modeling, or ConductViz plotting.
            </p>
            <form
              className={styles.toolbarRow}
              onSubmit={(e) => {
                e.preventDefault();
                void handlePullRawLibraryTable();
              }}
            >
              <select
                aria-label='Select ConductScience Library API database'
                className={styles.searchInput}
                style={{ maxWidth: 240 }}
                value={apiDbId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setApiDbId(nextId);
                  const ep = findLibraryApiEndpoint(nextId);
                  if (ep) setApiQuery(ep.defaultQuery);
                }}
              >
                {LIBRARY_RAW_API_DATABASES.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.name}
                  </option>
                ))}
              </select>
              <input
                type='search'
                className={styles.searchInput}
                value={apiQuery}
                onChange={(e) => setApiQuery(e.target.value)}
                placeholder={findLibraryApiEndpoint(apiDbId)?.placeholder || 'Filter query (q=...)'}
                aria-label='Library API query filter'
              />
              <select
                aria-label='Row limit'
                className={styles.searchInput}
                style={{ maxWidth: 118 }}
                value={apiLimit}
                onChange={(e) => setApiLimit(Number(e.target.value) || 25)}
              >
                <option value={10}>10 rows</option>
                <option value={25}>25 rows</option>
                <option value={50}>50 rows</option>
                <option value={100}>100 rows</option>
              </select>
              <button type='submit' className={styles.primaryBtn} disabled={apiPulling}>
                <Database size={14} aria-hidden='true' />
                <span>{apiPulling ? 'Pulling API...' : 'Pull API rows'}</span>
              </button>
            </form>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginTop: 8,
                fontSize: 12,
                color: '#334155',
              }}
            >
              <code style={{ overflowWrap: 'anywhere' }}>
                {buildLibraryCurlCommand(apiDbId, apiQuery, apiLimit)}
              </code>
              <button
                type='button'
                className={styles.ghostBtn}
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(buildLibraryCurlCommand(apiDbId, apiQuery, apiLimit))
                    .then(() => {
                      setCopiedCurl(true);
                      window.setTimeout(() => setCopiedCurl(false), 2000);
                    })
                    .catch(() => {});
                }}
              >
                <span>{copiedCurl ? 'Copied cURL' : 'Copy cURL'}</span>
              </button>
            </div>

            {pulledTable && pulledTable.headers.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div
                  style={{
                    overflowX: 'auto',
                    borderTop: '1px solid #cbd5e1',
                    borderBottom: '1px solid #cbd5e1',
                    background: '#ffffff',
                  }}
                >
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: 13,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <thead>
                      <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                        {pulledTable.headers.map((h) => (
                          <th key={h} style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pulledTable.rows.slice(0, 8).map((row, rIdx) => (
                        <tr key={rIdx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              style={{ padding: '7px 10px', color: '#1e293b', maxWidth: 260, overflowWrap: 'anywhere' }}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={styles.rowActions} style={{ marginTop: 12 }}>
                  <button
                    type='button'
                    className={styles.primaryBtn}
                    onClick={() => handleSavePulledTableToDataLibrary(true)}
                  >
                    <FileSpreadsheet size={14} aria-hidden='true' />
                    <span>Import &amp; mount as table in {activeSection}</span>
                  </button>
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => handleSavePulledTableToDataLibrary(false)}
                  >
                    <Plus size={14} aria-hidden='true' />
                    <span>Save to My Lab Data ({pulledTable.rows.length} rows)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            className={styles.toolbarRow}
            onSubmit={(e) => {
              e.preventDefault();
              void handleSearchLibraries();
            }}
          >
            <input
              type='search'
              className={styles.searchInput}
              value={sgQuery}
              onChange={(e) => setSgQuery(e.target.value)}
              placeholder='Search genes (PCSK9), trials (NCT...), drugs, cell lines, or filter 18 libraries'
              aria-label='Search ConductScience Libraries'
            />
            <button type='submit' className={styles.primaryBtn} disabled={sgSearching}>
              <Search size={14} aria-hidden='true' />
              <span>{sgSearching ? 'Searching...' : 'Search Libraries'}</span>
            </button>
          </form>

          {sgHits.length > 0 && (
            <>
              <h2 className={styles.sectionSubhead}>Live ConductScience Libraries matches ({sgHits.length})</h2>
              <ul className={styles.editorialList}>
                {sgHits.map((hit, idx) => {
                  const code = `LIB-${String(idx + 1).padStart(2, '0')}`;
                  return (
                    <li key={hit.id} className={styles.editorialRow}>
                      <div className={styles.rowMain}>
                        <div className={styles.rowTitleLine}>
                          <h3 className={styles.rowTitle}>{hit.title}</h3>
                          <span className={styles.rowMeta}>{hit.database}</span>
                        </div>
                        {hit.summary && <p className={styles.rowDesc}>{hit.summary}</p>}
                      </div>
                      <div className={styles.rowActions}>
                        <button
                          type='button'
                          className={styles.secondaryBtn}
                          onClick={() => {
                            onAddDataItem({
                              id: `dl-lib-${hit.id}`,
                              code,
                              shelf: 'cs-libraries',
                              title: hit.title,
                              subtitle: hit.summary || `Record from ${hit.database}`,
                              sourceDatabase: hit.database,
                              url: hit.href,
                              addedAt: new Date().toISOString(),
                              pinned: true,
                            });
                            setNotice(`Pinned "${hit.title}" to your Data Library.`);
                          }}
                        >
                          <Plus size={14} aria-hidden='true' />
                          <span>Pin</span>
                        </button>
                        <button
                          type='button'
                          className={styles.ghostBtn}
                          onClick={() => {
                            onInsertMention(code, hit.title, hit.href);
                            setNotice(`Inserted [@${code}] into ${activeSection}.`);
                          }}
                        >
                          <Link2 size={14} aria-hidden='true' />
                          <span>Link @</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <h2 className={styles.sectionSubhead}>
            <Database size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} aria-hidden='true' />
            All 18 ConductScience Libraries
          </h2>
          <ul className={styles.editorialList}>
            {filteredDatabases.map((db) => (
              <li key={db.id} className={styles.editorialRow}>
                <div className={styles.rowMain}>
                  <div className={styles.rowTitleLine}>
                    <h3 className={styles.rowTitle}>{db.name}</h3>
                    <span className={styles.rowMeta}>{db.href}</span>
                  </div>
                  <p className={styles.rowDesc}>{db.summary}</p>
                </div>
                <div className={styles.rowActions}>
                  {findLibraryApiEndpoint(db.id) && (
                    <button
                      type='button'
                      className={styles.secondaryBtn}
                      onClick={() => {
                        const ep = findLibraryApiEndpoint(db.id)!;
                        void handlePullRawLibraryTable(ep.id, ep.defaultQuery);
                      }}
                    >
                      <FileSpreadsheet size={14} aria-hidden='true' />
                      <span>Pull API table</span>
                    </button>
                  )}
                  <button
                    type='button'
                    className={styles.secondaryBtn}
                    onClick={() => {
                      const code = `LIB-${db.id.toUpperCase().slice(0, 6)}`;
                      onAddDataItem({
                        id: `dl-lib-${db.id}`,
                        code,
                        shelf: 'cs-libraries',
                        title: `ConductScience ${db.name}`,
                        subtitle: db.summary,
                        sourceDatabase: db.name,
                        url: db.href,
                        addedAt: new Date().toISOString(),
                        pinned: true,
                      });
                      setNotice(`Pinned ${db.name} to My Lab Data.`);
                    }}
                  >
                    <Pin size={14} aria-hidden='true' />
                    <span>Pin library</span>
                  </button>
                  <a
                    className={styles.ghostBtn}
                    href={db.href}
                    target={db.href.startsWith('http') ? '_blank' : undefined}
                    rel={db.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  >
                    <ExternalLink size={14} aria-hidden='true' />
                    <span>Open</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
