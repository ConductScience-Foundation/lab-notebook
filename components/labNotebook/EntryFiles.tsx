'use client';

import React from 'react';
import type { BenchBlobAttachment } from '@/lib/labNotebook/elnDomain';
import { formatByteSize } from '@/lib/labNotebook/formatByteSize';
import styles from './labNotebook.module.css';

/** The files that came with an entry, each one as it arrived. */
export default function EntryFiles({ files }: { files: readonly BenchBlobAttachment[] }) {
  if (files.length === 0) return null;
  return (
    <section aria-label='Files kept with this entry' className={styles.embeddedFigureCard}>
      <div className={styles.embeddedFigureHead}>
        <strong>Files ({files.length})</strong>
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {files.map((file) => (
          <li key={file.id} className={styles.embeddedFigureHead} style={{ minHeight: 44 }}>
            <span style={{ overflowWrap: 'anywhere' }}>
              {file.name} <span className={styles.mutedLine}>{formatByteSize(file.byteSize)}</span>
            </span>
            <a
              href={file.inlineData?.startsWith('data:') ? file.inlineData : `/api/lab-notebook/blobs/${file.sha256}`}
              download={file.name}
              aria-label={`Download ${file.name}`}
              className={styles.btnOutline}
            >
              Download
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
