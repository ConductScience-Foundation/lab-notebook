'use client';

import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Cpu, Plus } from 'lucide-react';
import {
  STORE_HARDWARE_CATALOG,
  type LabEquipmentItem,
} from './structuredTableEngine';

export interface ApparatusFactPacketPickerProps {
  lockedEquipment: LabEquipmentItem[];
  highlightForProtocol?: boolean;
  onLockAndInsertApparatus: (item: LabEquipmentItem, verbatimSpecLine: string) => void;
}

export default function ApparatusFactPacketPicker({
  lockedEquipment,
  highlightForProtocol = false,
  onLockAndInsertApparatus,
}: ApparatusFactPacketPickerProps) {
  const [open, setOpen] = useState(highlightForProtocol);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');

  const lockedSkus = useMemo(
    () => new Set(lockedEquipment.map((e) => e.sku)),
    [lockedEquipment]
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = STORE_HARDWARE_CATALOG.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.specs.toLowerCase().includes(q) ||
        item.compatibleSoftware.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 6);
  }, [query]);

  return (
    <div className="border-t border-slate-200 pt-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[40px] w-full items-center justify-between gap-2 text-left text-[13px] font-medium text-slate-800 transition-colors duration-150 hover:text-slate-950"
      >
        <span className="inline-flex items-center gap-1.5">
          <Cpu className="h-4 w-4 text-[#1E42A8]" />
          <span>
            Equipment &amp; materials specs ({lockedEquipment.length} pinned)
          </span>
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-slate-600">
            One-way read-only specs from ConductScience hardware. Locking a packet binds dimensions, SKUs, and software verbatim in Methods &amp; IACUC protocols.
          </p>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search maze, operant chamber, stereotaxic, ConductVision..."
            aria-label="Search ConductScience equipment and materials specs"
            className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
          />

          {toast && (
            <p className="text-xs font-medium text-emerald-700" role="status">
              {toast}
            </p>
          )}

          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {matches.map((item) => {
              const isLocked = lockedSkus.has(item.sku);
              const eqCode = `EQ-${item.sku.replace(/^CS-/, '')}`;
              const verbatimSpecLine = `${item.name} (ConductScience, SKU ${item.sku}; ${item.specs}; dimensions ${item.dimensionsMm}; acquisition/tracking software: ${item.compatibleSoftware}).`;
              return (
                <div key={item.sku} className="flex items-start justify-between gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600">
                      {item.sku} · {item.dimensionsMm} · {item.compatibleSoftware}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const eqItem: LabEquipmentItem = {
                        id: `eq-${item.sku.toLowerCase()}`,
                        code: eqCode,
                        sku: item.sku,
                        name: item.name,
                        category: item.category,
                        specs: `${item.specs} (${item.dimensionsMm}; ${item.compatibleSoftware})`,
                        storeUrl: item.storeUrl,
                        geometryFeedSlug: item.geometryFeedSlug,
                        addedAt: new Date().toISOString(),
                      };
                      onLockAndInsertApparatus(eqItem, verbatimSpecLine);
                      setToast(`Locked ${item.sku} & inserted verbatim spec.`);
                      setTimeout(() => setToast(''), 2600);
                    }}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded border px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                      isLocked
                        ? 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                        : 'border-[#1E42A8] bg-white text-[#1E42A8] hover:bg-blue-50'
                    }`}
                  >
                    {isLocked ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Insert again</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Lock &amp; Insert</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
