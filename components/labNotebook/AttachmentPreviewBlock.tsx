'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from './elnWorkspace.module.css';
import type { BenchBlobAttachment } from '@/lib/labNotebook/elnDomain';
import {
  decodeTiffToRgba,
  parsePlateCsv,
  renderPlateHeatmapSvg,
} from '@/lib/labNotebook/blobPreviewEngine';

interface AttachmentPreviewBlockProps {
  attachments: ReadonlyArray<BenchBlobAttachment>;
  blobBytesCache: ReadonlyMap<string, Uint8Array>;
  readOnly: boolean;
  onRemoveAttachment?: (id: string) => void;
}

function TiffCanvasPreview({ bytes, name }: { bytes: Uint8Array; name: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [highPct, setHighPct] = useState<number>(0.995);
  const [metaText, setMetaText] = useState<string>('');

  useEffect(() => {
    try {
      const decoded = decodeTiffToRgba(bytes, 0.01, highPct);
      setMetaText(
        `${decoded.width}x${decoded.height} px · ${decoded.bitsPerSample}-bit TIFF (raw intensity ${decoded.minRaw} to ${decoded.maxRaw})`
      );
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = decoded.width;
      canvas.height = decoded.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imgData = new ImageData(new Uint8ClampedArray(decoded.rgba), decoded.width, decoded.height);
      ctx.putImageData(imgData, 0, 0);
    } catch (err) {
      setMetaText(err instanceof Error ? err.message : 'Unable to decode TIFF preview.');
    }
  }, [bytes, highPct]);

  return (
    <div style={{ marginTop: 8 }}>
      <div className={styles.filterBar}>
        <span className={styles.stateText}>{metaText}</span>
        <label className={styles.stateText}>
          Display window:{' '}
          <input
            type='range'
            min={0.5}
            max={1.0}
            step={0.005}
            value={highPct}
            onChange={(e) => setHighPct(Number(e.target.value))}
          />
        </label>
      </div>
      <canvas
        ref={canvasRef}
        aria-label={`TIFF microscopy preview ${name}`}
        style={{ maxWidth: '100%', maxHeight: 340, border: '1px solid #ECEEF2', borderRadius: 6 }}
      />
    </div>
  );
}

export default function AttachmentPreviewBlock({
  attachments,
  blobBytesCache,
  readOnly,
  onRemoveAttachment,
}: AttachmentPreviewBlockProps) {
  const plateSvgs = useMemo(() => {
    const map = new Map<string, string>();
    const decoder = new TextDecoder('utf-8');
    for (const att of attachments) {
      if (att.previewKind === 'plate') {
        const bytes = blobBytesCache.get(att.sha256.toLowerCase());
        const text = bytes ? decoder.decode(bytes) : att.inlineData || '';
        if (text) {
          try {
            map.set(att.id, renderPlateHeatmapSvg(parsePlateCsv(text), att.name));
          } catch {
            // Skip
          }
        }
      }
    }
    return map;
  }, [attachments, blobBytesCache]);

  if (attachments.length === 0) return null;

  return (
    <section className={styles.docBlock} aria-label='Attached raw files'>
      <div className={styles.blockHeader}>
        <h2 className={styles.blockH2}>Raw Files &amp; Instrument Attachments ({attachments.length})</h2>
      </div>
      <div className={styles.tableScroll}>
        <table className={styles.hairlineTable}>
          <thead>
            <tr>
              <th>File</th>
              <th>Type</th>
              <th>Size</th>
              <th>Content SHA-256</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {attachments.map((att) => (
              <tr key={att.id}>
                <td>{att.name}</td>
                <td>{att.previewKind}</td>
                <td>{(att.byteSize / 1024).toFixed(1)} KB</td>
                <td className={styles.hashMono}>{att.sha256.slice(0, 16)}...</td>
                <td>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <a
                      href={att.inlineData?.startsWith('data:') ? att.inlineData : `/api/notebook/blobs/${att.sha256}`}
                      download={att.name}
                      className={styles.stateTextSigned}
                    >
                      Download
                    </a>
                    {!readOnly && onRemoveAttachment && (
                      <button
                        type='button'
                        className={styles.mentionBtn}
                        onClick={() => onRemoveAttachment(att.id)}
                      >
                        Unlink
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {attachments.map((att) => {
        const rawBytes = blobBytesCache.get(att.sha256.toLowerCase());
        if (att.previewKind === 'tiff' && rawBytes) {
          return <TiffCanvasPreview key={att.id} bytes={rawBytes} name={att.name} />;
        }
        if (att.previewKind === 'plate' && plateSvgs.has(att.id)) {
          return (
            <div
              key={att.id}
              style={{ marginTop: 12, maxWidth: 540 }}
              dangerouslySetInnerHTML={{ __html: plateSvgs.get(att.id)! }}
            />
          );
        }
        if (att.previewKind === 'image' && att.inlineData?.startsWith('data:image/')) {
          return (
            <div key={att.id} style={{ marginTop: 12 }}>
              <img
                src={att.inlineData}
                alt={att.name}
                style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 6, border: '1px solid #ECEEF2' }}
              />
            </div>
          );
        }
        return null;
      })}
    </section>
  );
}
