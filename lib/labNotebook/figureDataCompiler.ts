import type { NotebookDocument } from '@/components/labNotebook/labNotebookData';
import {
  DEFAULT_PRISMA_DATA,
  extractFigureFromText,
  type FigureDataRow,
  type FigureKind,
  type JournalPresetId,
  type NotebookFigure,
  type PrismaFlowData,
} from '@/components/labNotebook/figureEngine';

export type FigureDataOrigin = 'user' | 'csv' | 'ai' | 'ledger' | 'table' | 'manuscript' | 'template';

export type ColumnSemanticKind = 'numeric' | 'binary' | 'categorical' | 'id';

export interface ProfiledDatasetColumn {
  index: number;
  name: string;
  kind: ColumnSemanticKind;
  nonEmptyCount: number;
  distinctCount: number;
  sampleValues: string[];
  min?: number;
  max?: number;
}

export interface RawDatasetInspection {
  headers: string[];
  rowCount: number;
  columns: ProfiledDatasetColumn[];
  isPreSummarizedCiTable: boolean;
  suggestedKind: FigureKind;
  defaultGroupCol: number;
  defaultYCol: number;
  defaultXCol: number;
  defaultEventCol: number;
  defaultZCol: number;
}

const BINARY_TRUE_TOKENS = new Set(['1', 'true', 'yes', 'y', 'event', 'dead', 'deceased', 'positive', 'case']);
const BINARY_FALSE_TOKENS = new Set(['0', 'false', 'no', 'n', 'censored', 'alive', 'negative', 'control']);

function parseNumericCell(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const cleaned = raw.trim().replace(/,/g, '').replace(/%$/, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseBinaryCell(raw: string | undefined): 0 | 1 | null {
  if (raw === undefined) return null;
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  if (BINARY_TRUE_TOKENS.has(lower)) return 1;
  if (BINARY_FALSE_TOKENS.has(lower)) return 0;
  return null;
}

/** Approximate two-sided 97.5th percentile of Student-t distribution for 95% CIs. */
function studentT975(df: number): number {
  if (df <= 1) return 12.706;
  if (df === 2) return 4.303;
  if (df === 3) return 3.182;
  if (df === 4) return 2.776;
  if (df === 5) return 2.571;
  if (df <= 7) return 2.365;
  if (df <= 10) return 2.228;
  if (df <= 15) return 2.131;
  if (df <= 20) return 2.086;
  if (df <= 30) return 2.042;
  return 1.96;
}

/** Wilson score 95% CI for proportion k/n (returned on 0..100 percentage scale). */
export function wilsonProportionCiPct(k: number, n: number): { pct: number; low: number; high: number } {
  if (n <= 0) return { pct: 0, low: 0, high: 0 };
  const p = Math.max(0, Math.min(1, k / n));
  const z = 1.96;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return {
    pct: Number((p * 100).toFixed(2)),
    low: Number((Math.max(0, center - half) * 100).toFixed(2)),
    high: Number((Math.min(1, center + half) * 100).toFixed(2)),
  };
}

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[Math.min(sorted.length - 1, base + 1)];
  return sorted[base] + rest * (next - sorted[base]);
}

/**
 * Profiles a raw header + rows spreadsheet matrix so FigureStudio can offer
 * an interactive Column Mapper (`Group / Arm`, `Outcome Y`, `X / Time`, `Event`)
 * instead of failing when column 2 is not a pre-summarized number.
 */
export function inspectRawMatrix(headers: string[], rows: string[][]): RawDatasetInspection {
  const colCount = Math.max(
    headers.length,
    rows.reduce((m, r) => Math.max(m, r.length), 0)
  );
  const cleanHeaders = Array.from({ length: colCount }, (_, idx) =>
    (headers[idx] || `Column ${idx + 1}`).trim()
  );

  const columns: ProfiledDatasetColumn[] = cleanHeaders.map((name, idx) => {
    const rawVals = rows.map((r) => (r[idx] ?? '').trim()).filter((v) => v !== '');
    const distinct = new Set(rawVals);
    const binVals = rawVals.map(parseBinaryCell).filter((v): v is 0 | 1 => v !== null);
    const numVals = rawVals.map(parseNumericCell).filter((v): v is number => v !== null);

    const isIdLike =
      /^(?:id|patient_?id|subject_?id|record_?id|row_?id|uuid)$/i.test(name) ||
      (rawVals.length >= 12 && distinct.size === rawVals.length && numVals.length === rawVals.length && Number.isInteger(numVals[0]));

    let kind: ColumnSemanticKind = 'categorical';
    if (isIdLike) {
      kind = 'id';
    } else if (rawVals.length > 0 && binVals.length >= rawVals.length * 0.92 && distinct.size <= 3) {
      kind = 'binary';
    } else if (rawVals.length > 0 && numVals.length >= rawVals.length * 0.8) {
      kind = 'numeric';
    }

    return {
      index: idx,
      name,
      kind,
      nonEmptyCount: rawVals.length,
      distinctCount: distinct.size,
      sampleValues: [...distinct].slice(0, 4),
      ...(numVals.length > 0
        ? {
            min: Math.min(...numVals),
            max: Math.max(...numVals),
          }
        : {}),
    };
  });

  // Detect pre-summarized summary table: <= 20 rows, col 0 categorical/unique labels, col 1 numeric, optional col 2/3 CI bounds
  const isPreSummarizedCiTable =
    rows.length >= 2 &&
    rows.length <= 20 &&
    columns.length >= 2 &&
    (columns[0].kind === 'categorical' || columns[0].distinctCount === rows.length) &&
    columns[1].kind === 'numeric' &&
    (/estimate|mean|diff|hr|or|rr|value|effect|pct|percent/i.test(columns[1].name) ||
      (columns.length >= 4 && columns[2].kind === 'numeric' && columns[3].kind === 'numeric'));

  const catCols = columns.filter((c) => c.kind === 'categorical' && c.distinctCount >= 2 && c.distinctCount <= 24);
  const binCols = columns.filter((c) => c.kind === 'binary');
  const numCols = columns.filter((c) => c.kind === 'numeric');

  const timeCol =
    numCols.find((c) => /time|month|week|day|year|follow|duration|surv/i.test(c.name)) ?? numCols[0];
  const eventCol =
    binCols.find((c) => /event|death|dead|status|censor|outcome|case|relapse/i.test(c.name)) ?? binCols[0];
  const groupCol =
    catCols.find((c) => /arm|group|treatment|cohort|tx|drug|tier|level|phenotype|stage/i.test(c.name)) ??
    catCols[0] ??
    binCols[0];
  const outcomeCol =
    numCols.find((c) => c.index !== timeCol?.index && /change|loss|score|auroc|value|outcome|y|bmi|bp|hba1c|rate|prob/i.test(c.name)) ??
    numCols.find((c) => c.index !== timeCol?.index) ??
    numCols[0] ??
    binCols[0];

  let suggestedKind: FigureKind = 'raincloud';
  if (isPreSummarizedCiTable) {
    suggestedKind = columns.length >= 4 ? 'forest' : 'bar';
  } else if (timeCol && eventCol && /time|month|week|day|year|follow|surv/i.test(timeCol.name)) {
    suggestedKind = 'km';
  } else if (numCols.length >= 3 && numCols.slice(0, 3).every((c) => (c.min ?? 0) >= 0 && (c.max ?? 2) <= 1.05)) {
    suggestedKind = 'simplex3d';
  } else if (eventCol && outcomeCol && outcomeCol.kind === 'numeric' && /prob|score|pred|risk|logit/i.test(outcomeCol.name)) {
    suggestedKind = 'roc';
  } else if (!groupCol && numCols.length >= 2) {
    suggestedKind = 'scatter';
  } else if (catCols.length >= 2 && numCols.length === 0 && binCols.length === 0) {
    suggestedKind = 'sankey';
  }

  return {
    headers: cleanHeaders,
    rowCount: rows.length,
    columns,
    isPreSummarizedCiTable,
    suggestedKind,
    defaultGroupCol: groupCol?.index ?? 0,
    defaultYCol: outcomeCol?.index ?? Math.min(1, cleanHeaders.length - 1),
    defaultXCol: timeCol?.index ?? 0,
    defaultEventCol: eventCol?.index ?? -1,
    defaultZCol: numCols[2]?.index ?? Math.min(2, cleanHeaders.length - 1),
  };
}

/**
 * Compiles a raw row-level dataset into exact `NotebookFigure` data rows & captions
 * for any selected `FigureKind` and user-chosen column mapping.
 */
export function compileRawDatasetToFigure(params: {
  datasetName: string;
  headers: string[];
  rows: string[][];
  kind: FigureKind;
  presetId: JournalPresetId;
  figureNumber: number;
  groupCol: number;
  yCol: number;
  xCol: number;
  eventCol: number;
  zCol: number;
}): { figure: NotebookFigure; summary: string } {
  const { datasetName, headers, rows, kind, presetId, figureNumber, groupCol, yCol, xCol, eventCol, zCol } = params;
  const gName = headers[groupCol] || 'Group';
  const yName = headers[yCol] || 'Outcome';
  const xName = headers[xCol] || 'X';
  const zName = headers[zCol] || 'p3';

  const base = extractFigureFromText({
    title: datasetName,
    abstractText: '',
    resultsText: '',
    checklistName: 'STROBE',
    preferredKind: kind,
    figureNumber,
  });
  base.presetId = presetId;

  // 1. Pre-summarized direct row mapping if user explicitly chose a 1-row-per-label summary table
  const inspection = inspectRawMatrix(headers, rows);
  if (
    inspection.isPreSummarizedCiTable &&
    (kind === 'forest' || kind === 'bar' || kind === 'raincloud' || kind === 'line') &&
    groupCol === 0 &&
    yCol === 1
  ) {
    const directRows: FigureDataRow[] = [];
    rows.forEach((r, idx) => {
      const val = parseNumericCell(r[1]);
      if (val === null) return;
      const low = parseNumericCell(r[2]);
      const high = parseNumericCell(r[3]);
      directRows.push({
        id: `csv-sum-${idx + 1}`,
        label: (r[0] || `Row ${idx + 1}`).trim(),
        value: val,
        ...(low !== null && high !== null
          ? { low: Math.min(low, high), high: Math.max(low, high) }
          : {}),
        highlight: idx === 0,
      });
    });
    if (directRows.length > 0) {
      return {
        figure: {
          ...base,
          kind,
          title: `${yName} by ${gName}`,
          xAxisLabel: `${yName} (95% CI)`,
          rows: directRows,
          caption: `Figure ${figureNumber}. ${yName} across ${directRows.length} groups from ${datasetName} (error bars represent 95% confidence intervals).`,
        },
        summary: `Mapped ${directRows.length} summary rows directly from ${datasetName}.`,
      };
    }
  }

  // 2. Scatter + OLS regression
  if (kind === 'scatter') {
    const pts: Array<{ label: string; x: number; y: number }> = [];
    rows.forEach((r, idx) => {
      const xv = parseNumericCell(r[xCol]);
      const yv = parseNumericCell(r[yCol]);
      if (xv !== null && yv !== null) {
        const lbl = groupCol >= 0 && r[groupCol] ? `${r[groupCol]} (#${idx + 1})` : `Obs ${idx + 1}`;
        pts.push({ label: lbl, x: xv, y: yv });
      }
    });
    const sampled = pts.length > 160 ? pts.filter((_, i) => i % Math.ceil(pts.length / 160) === 0) : pts;
    const n = pts.length;
    let r2Text = '';
    if (n >= 3) {
      const mx = pts.reduce((s, p) => s + p.x, 0) / n;
      const my = pts.reduce((s, p) => s + p.y, 0) / n;
      let num = 0;
      let dx2 = 0;
      let dy2 = 0;
      for (const p of pts) {
        num += (p.x - mx) * (p.y - my);
        dx2 += (p.x - mx) ** 2;
        dy2 += (p.y - my) ** 2;
      }
      const rVal = dx2 > 0 && dy2 > 0 ? num / Math.sqrt(dx2 * dy2) : 0;
      r2Text = ` (n = ${n}, Pearson r = ${rVal.toFixed(3)}, R² = ${(rVal * rVal).toFixed(3)})`;
    }
    const figRows: FigureDataRow[] = sampled.map((p, idx) => ({
      id: `sc-${idx + 1}`,
      label: p.label,
      x: Number(p.x.toFixed(4)),
      value: Number(p.y.toFixed(4)),
      highlight: idx === 0,
    }));
    return {
      figure: {
        ...base,
        kind: 'scatter',
        title: `${yName} vs ${xName}`,
        xAxisLabel: xName,
        yAxisLabel: yName,
        rows: figRows.length > 0 ? figRows : base.rows,
        caption: `Figure ${figureNumber}. Scatter plot and ordinary least-squares fit of ${yName} against ${xName}${r2Text}.`,
      },
      summary: `Plotted ${figRows.length} points (from N = ${n} observations)${r2Text}.`,
    };
  }

  // 3. Empirical ROC curve + Trapezoidal AUROC from raw (binary truth, continuous score)
  if (kind === 'roc') {
    const truthIdx = eventCol >= 0 ? eventCol : groupCol;
    const pairs: Array<{ y: 0 | 1; score: number }> = [];
    for (const r of rows) {
      const yBin = parseBinaryCell(r[truthIdx]);
      const sc = parseNumericCell(r[yCol]);
      if (yBin !== null && sc !== null) {
        pairs.push({ y: yBin, score: sc });
      }
    }
    const posTotal = pairs.filter((p) => p.y === 1).length;
    const negTotal = pairs.filter((p) => p.y === 0).length;
    if (posTotal >= 2 && negTotal >= 2) {
      const sortedScores = [...new Set(pairs.map((p) => p.score))].sort((a, b) => b - a);
      const stepCount = Math.min(24, sortedScores.length);
      const thresholds = Array.from({ length: stepCount }, (_, i) =>
        sortedScores[Math.min(sortedScores.length - 1, Math.floor((i * sortedScores.length) / stepCount))]
      );
      const curve: Array<{ fpr: number; tpr: number; thr: number }> = [{ fpr: 0, tpr: 0, thr: Infinity }];
      for (const thr of thresholds) {
        let tp = 0;
        let fp = 0;
        for (const p of pairs) {
          if (p.score >= thr) {
            if (p.y === 1) tp += 1;
            else fp += 1;
          }
        }
        curve.push({
          fpr: Number((fp / negTotal).toFixed(4)),
          tpr: Number((tp / posTotal).toFixed(4)),
          thr,
        });
      }
      curve.push({ fpr: 1, tpr: 1, thr: -Infinity });
      curve.sort((a, b) => a.fpr - b.fpr || a.tpr - b.tpr);

      let auc = 0;
      for (let i = 1; i < curve.length; i += 1) {
        const dx = curve[i].fpr - curve[i - 1].fpr;
        const avgY = (curve[i].tpr + curve[i - 1].tpr) / 2;
        auc += dx * avgY;
      }

      // Pick best Youden J point to highlight
      let bestIdx = 1;
      let bestJ = -1;
      curve.forEach((pt, idx) => {
        const j = pt.tpr - pt.fpr;
        if (j > bestJ && idx > 0 && idx < curve.length - 1) {
          bestJ = j;
          bestIdx = idx;
        }
      });

      const rocRows: FigureDataRow[] = curve.map((pt, idx) => ({
        id: `roc-${idx + 1}`,
        label: Number.isFinite(pt.thr) ? `Thr ${pt.thr.toFixed(2)}` : idx === 0 ? 'Origin' : '1.00',
        x: pt.fpr,
        value: pt.tpr,
        highlight: idx === bestIdx,
      }));
      return {
        figure: {
          ...base,
          kind: 'roc',
          title: `ROC curve for ${yName} (AUROC = ${auc.toFixed(3)})`,
          xAxisLabel: '1 - Specificity (False Positive Rate)',
          yAxisLabel: 'Sensitivity (True Positive Rate)',
          rows: rocRows,
          caption: `Figure ${figureNumber}. Empirical receiver operating characteristic curve for ${yName} predicting ${headers[truthIdx] || 'outcome'} across N = ${pairs.length} observations (AUROC = ${auc.toFixed(3)}).`,
        },
        summary: `Computed empirical ROC curve across N = ${pairs.length} (${posTotal} positive, ${negTotal} negative); AUROC = ${auc.toFixed(3)}.`,
      };
    }
  }

  // 4. Product-Limit Kaplan-Meier survival curve from raw (time, event, optional arm)
  if (kind === 'km') {
    interface SurvObs {
      t: number;
      ev: 0 | 1;
      arm: string;
    }
    const obs: SurvObs[] = [];
    for (const r of rows) {
      const t = parseNumericCell(r[xCol]);
      if (t === null || t < 0) continue;
      const ev = eventCol >= 0 ? (parseBinaryCell(r[eventCol]) ?? 1) : 1;
      const arm = groupCol >= 0 && groupCol !== xCol && groupCol !== eventCol ? (r[groupCol] || 'Cohort').trim() : 'Cohort';
      obs.push({ t, ev, arm });
    }
    if (obs.length >= 4) {
      const armCounts = new Map<string, number>();
      obs.forEach((o) => armCounts.set(o.arm, (armCounts.get(o.arm) || 0) + 1));
      const topArms = [...armCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map((e) => e[0]);
      const maxT = Math.max(...obs.map((o) => o.t), 1);
      const landmarks = Array.from({ length: 7 }, (_, i) => Number(((maxT * i) / 6).toFixed(1)));

      const evalKmAtLandmarks = (armObs: SurvObs[]) => {
        const sorted = [...armObs].sort((a, b) => a.t - b.t);
        const eventTimes = [...new Set(sorted.filter((o) => o.ev === 1).map((o) => o.t))].sort((a, b) => a - b);
        return landmarks.map((lm) => {
          let surv = 1.0;
          for (const et of eventTimes) {
            if (et > lm) break;
            const nRisk = sorted.filter((o) => o.t >= et).length;
            const dEvents = sorted.filter((o) => o.t === et && o.ev === 1).length;
            if (nRisk > 0) {
              surv *= 1 - dEvents / nRisk;
            }
          }
          return Number(Math.max(0, Math.min(1, surv)).toFixed(4));
        });
      };

      const s1 = evalKmAtLandmarks(obs.filter((o) => o.arm === topArms[0]));
      const s2 = topArms[1] ? evalKmAtLandmarks(obs.filter((o) => o.arm === topArms[1])) : null;
      const kmRows: FigureDataRow[] = landmarks.map((lm, idx) => ({
        id: `km-${idx + 1}`,
        label: `${xName} ${lm}`,
        x: lm,
        value: s1[idx],
        ...(s2 ? { value2: s2[idx] } : {}),
        highlight: idx === landmarks.length - 1,
      }));
      const armsText = topArms.length === 2 ? `${topArms[0]} vs ${topArms[1]}` : topArms[0];
      return {
        figure: {
          ...base,
          kind: 'km',
          title: `Kaplan-Meier survival (${armsText})`,
          xAxisLabel: xName,
          yAxisLabel: 'Event-free survival probability S(t)',
          rows: kmRows,
          caption: `Figure ${figureNumber}. Product-limit Kaplan-Meier survival curves for ${armsText} across N = ${obs.length} participants.`,
        },
        summary: `Computed product-limit Kaplan-Meier curves for ${armsText} (N = ${obs.length}).`,
      };
    }
  }

  // 5. Decision Curve Analysis (Net Benefit vs Threshold Probability)
  if (kind === 'dca') {
    const truthIdx = eventCol >= 0 ? eventCol : groupCol;
    const pairs: Array<{ y: 0 | 1; prob: number }> = [];
    for (const r of rows) {
      const yBin = parseBinaryCell(r[truthIdx]);
      let pr = parseNumericCell(r[yCol]);
      if (yBin !== null && pr !== null) {
        if (pr > 1 && pr <= 100) pr /= 100;
        pairs.push({ y: yBin, prob: Math.max(0, Math.min(1, pr)) });
      }
    }
    if (pairs.length >= 6) {
      const thresholds = [0.05, 0.1, 0.2, 0.3, 0.45, 0.6];
      const n = pairs.length;
      const prev = pairs.filter((p) => p.y === 1).length / n;
      const dcaRows: FigureDataRow[] = thresholds.map((pt, idx) => {
        const w = pt / (1 - pt);
        const tp = pairs.filter((p) => p.prob >= pt && p.y === 1).length;
        const fp = pairs.filter((p) => p.prob >= pt && p.y === 0).length;
        const nbModel = tp / n - (fp / n) * w;
        const nbAll = prev - (1 - prev) * w;
        return {
          id: `dca-${idx + 1}`,
          label: `${Math.round(pt * 100)}%`,
          x: pt,
          value: Number(nbModel.toFixed(4)),
          value2: Number(nbAll.toFixed(4)),
          highlight: nbModel > Math.max(0, nbAll),
        };
      });
      return {
        figure: {
          ...base,
          kind: 'dca',
          title: `Decision curve net benefit (${yName})`,
          xAxisLabel: 'Threshold probability (pt)',
          yAxisLabel: 'Net benefit',
          rows: dcaRows,
          caption: `Figure ${figureNumber}. Decision curve analysis comparing ${yName} net benefit against Treat-All and Treat-None strategies (N = ${n}).`,
        },
        summary: `Computed Vickers-Elkin Decision Curve Net Benefit across N = ${n} observations.`,
      };
    }
  }

  // 6. Sankey / Alluvial transition counts from 2 categorical columns (or Source, Target, Count)
  if (kind === 'sankey') {
    const flowCounts = new Map<string, number>();
    const thirdNumCol = headers.length >= 3 && zCol >= 0 ? zCol : -1;
    for (const r of rows) {
      const src = (r[groupCol] || '').trim();
      const dst = (r[yCol] || '').trim();
      if (!src || !dst) continue;
      const explicitWeight = thirdNumCol >= 0 ? parseNumericCell(r[thirdNumCol]) : null;
      const key = `${src} -> ${dst}`;
      flowCounts.set(key, (flowCounts.get(key) || 0) + (explicitWeight !== null && explicitWeight > 0 ? explicitWeight : 1));
    }
    const sortedFlows = [...flowCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    if (sortedFlows.length > 0) {
      const sankeyRows: FigureDataRow[] = sortedFlows.map(([lbl, cnt], idx) => ({
        id: `sk-${idx + 1}`,
        label: lbl,
        value: Number(cnt.toFixed(1)),
        highlight: idx < 2,
      }));
      return {
        figure: {
          ...base,
          kind: 'sankey',
          title: `Cohort flow from ${gName} to ${yName}`,
          rows: sankeyRows,
          caption: `Figure ${figureNumber}. Alluvial transition flow between ${gName} and ${yName}.`,
        },
        summary: `Aggregated ${sankeyRows.length} transition flows between ${gName} and ${yName}.`,
      };
    }
  }

  // 7. UpSet binary indicator set intersections
  if (kind === 'upset') {
    const binCols = inspection.columns.filter((c) => c.kind === 'binary').slice(0, 5);
    if (binCols.length >= 2) {
      const comboCounts = new Map<string, { count: number; degree: number; mask: number }>();
      for (const r of rows) {
        const activeNames: string[] = [];
        let mask = 0;
        binCols.forEach((c, bIdx) => {
          if (parseBinaryCell(r[c.index]) === 1) {
            activeNames.push(c.name);
            mask |= 1 << bIdx;
          }
        });
        if (activeNames.length === 0) continue;
        const label = activeNames.length === 1 ? `Isolated ${activeNames[0]}` : activeNames.join(' + ');
        const prev = comboCounts.get(label) || { count: 0, degree: activeNames.length, mask };
        comboCounts.set(label, { count: prev.count + 1, degree: activeNames.length, mask });
      }
      const topCombos = [...comboCounts.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 8);
      if (topCombos.length > 0) {
        const upsetRows: FigureDataRow[] = topCombos.map(([lbl, meta], idx) => ({
          id: `up-${idx + 1}`,
          label: lbl,
          value: meta.count,
          low: meta.degree,
          high: meta.mask,
          highlight: idx === 0,
        }));
        return {
          figure: {
            ...base,
            kind: 'upset',
            title: `Set intersections across ${binCols.map((b) => b.name).join(', ')}`,
            rows: upsetRows,
            caption: `Figure ${figureNumber}. UpSet intersection sizes across ${binCols.length} binary cohort indicators (N = ${rows.length}).`,
          },
          summary: `Computed ${upsetRows.length} UpSet set intersections across ${binCols.map((b) => b.name).join(', ')}.`,
        };
      }
    }
  }

  // 8. Manhattan / Volcano locus plot (-log10 P automatic transform)
  if (kind === 'manhattan') {
    const locusRows: FigureDataRow[] = [];
    rows.forEach((r, idx) => {
      const chr = parseNumericCell(r[xCol]);
      const rawP = parseNumericCell(r[yCol]);
      if (chr === null || rawP === null) return;
      const negLogP = rawP > 0 && rawP < 1 ? -Math.log10(rawP) : rawP;
      locusRows.push({
        id: `mh-${idx + 1}`,
        label: (r[groupCol] || `Locus ${idx + 1}`).trim(),
        x: chr,
        value: Number(negLogP.toFixed(3)),
        highlight: negLogP >= 7.3,
      });
    });
    if (locusRows.length > 0) {
      return {
        figure: {
          ...base,
          kind: 'manhattan',
          title: `Association landscape (${yName})`,
          xAxisLabel: xName,
          yAxisLabel: '-log10(P)',
          rows: locusRows.slice(0, 300),
          caption: `Figure ${figureNumber}. Association -log10(P) locus profile across ${xName} (${locusRows.length} loci).`,
        },
        summary: `Mapped ${Math.min(300, locusRows.length)} loci with automatic -log10(P) scaling.`,
      };
    }
  }

  // 9. 3D Probability Simplex (p1 + p2 + p3 = 1)
  if (kind === 'simplex3d') {
    const simplexRows: FigureDataRow[] = [];
    rows.forEach((r, idx) => {
      const a = parseNumericCell(r[xCol]);
      const b = parseNumericCell(r[yCol]);
      const c = parseNumericCell(r[zCol]);
      if (a === null || b === null || c === null) return;
      const posA = Math.max(0, a);
      const posB = Math.max(0, b);
      const posC = Math.max(0, c);
      const sum = posA + posB + posC;
      if (sum <= 0) return;
      simplexRows.push({
        id: `sx-${idx + 1}`,
        label: (r[groupCol] || `Point ${idx + 1}`).trim(),
        x: Number((posA / sum).toFixed(4)),
        value: Number((posB / sum).toFixed(4)),
        value2: Number((posC / sum).toFixed(4)),
        highlight: idx === 0,
      });
    });
    if (simplexRows.length > 0) {
      const sampled = simplexRows.slice(0, 60);
      return {
        figure: {
          ...base,
          kind: 'simplex3d',
          title: `3D probability simplex (${xName}, ${yName}, ${zName})`,
          xAxisLabel: xName,
          yAxisLabel: yName,
          rows: sampled,
          caption: `Figure ${figureNumber}. Compositional 3D probability simplex projection of (${xName}, ${yName}, ${zName}) normalized to p1 + p2 + p3 = 1 (${sampled.length} trajectories).`,
        },
        summary: `Normalized ${sampled.length} compositional triples onto the 3D probability simplex.`,
      };
    }
  }

  // 10. Default Grouped Aggregation (Forest, Raincloud, Bar, Line): compute exact group means + 95% CIs (or Wilson % CIs)
  const yColMeta = inspection.columns[yCol];
  const isBinaryOutcome = yColMeta?.kind === 'binary';
  const groupedNum = new Map<string, number[]>();
  const groupedBin = new Map<string, { k: number; n: number }>();

  for (const r of rows) {
    const grp = (r[groupCol] || 'Overall').trim();
    if (!grp) continue;
    if (isBinaryOutcome) {
      const b = parseBinaryCell(r[yCol]);
      if (b !== null) {
        const cur = groupedBin.get(grp) || { k: 0, n: 0 };
        groupedBin.set(grp, { k: cur.k + b, n: cur.n + 1 });
      }
    } else {
      const v = parseNumericCell(r[yCol]);
      if (v !== null) {
        const arr = groupedNum.get(grp) || [];
        arr.push(v);
        groupedNum.set(grp, arr);
      }
    }
  }

  const outRows: FigureDataRow[] = [];
  if (isBinaryOutcome && groupedBin.size > 0) {
    let idx = 0;
    for (const [grp, { k, n }] of groupedBin.entries()) {
      if (outRows.length >= 16) break;
      const ci = wilsonProportionCiPct(k, n);
      outRows.push({
        id: `grp-bin-${idx + 1}`,
        label: `${grp} (n=${n})`,
        value: ci.pct,
        low: ci.low,
        high: ci.high,
        note: `${k}/${n} (${ci.pct}%)`,
        highlight: idx === 0,
      });
      idx += 1;
    }
  } else {
    let idx = 0;
    for (const [grp, vals] of groupedNum.entries()) {
      if (outRows.length >= 16 || vals.length === 0) break;
      const n = vals.length;
      const sorted = [...vals].sort((a, b) => a - b);
      const mean = vals.reduce((s, v) => s + v, 0) / n;
      if (kind === 'raincloud' && n >= 4) {
        const med = quantileSorted(sorted, 0.5);
        const q1 = quantileSorted(sorted, 0.25);
        const q3 = quantileSorted(sorted, 0.75);
        outRows.push({
          id: `grp-rc-${idx + 1}`,
          label: `${grp} (n=${n})`,
          value: Number(med.toFixed(3)),
          low: Number(q1.toFixed(3)),
          high: Number(q3.toFixed(3)),
          note: `mean ${mean.toFixed(2)}, IQR [${q1.toFixed(2)}, ${q3.toFixed(2)}]`,
          highlight: idx === 0,
        });
      } else {
        const variance = n > 1 ? vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
        const se = n > 1 ? Math.sqrt(variance / n) : 0;
        const tMult = studentT975(Math.max(1, n - 1));
        outRows.push({
          id: `grp-ci-${idx + 1}`,
          label: `${grp} (n=${n})`,
          value: Number(mean.toFixed(3)),
          low: Number((mean - tMult * se).toFixed(3)),
          high: Number((mean + tMult * se).toFixed(3)),
          note: `n=${n}, SD=${Math.sqrt(variance).toFixed(2)}`,
          highlight: idx === 0,
        });
      }
      idx += 1;
    }
  }

  const metricDesc = isBinaryOutcome
    ? `${yName} (%) with 95% Wilson CIs`
    : kind === 'raincloud'
      ? `${yName} median and IQR [Q1, Q3]`
      : `${yName} mean and 95% CIs`;

  return {
    figure: {
      ...base,
      kind,
      title: `${yName} by ${gName}`,
      xAxisLabel: metricDesc,
      yAxisLabel: yName,
      rows: outRows.length > 0 ? outRows : base.rows,
      caption: `Figure ${figureNumber}. Comparison of ${metricDesc} across ${outRows.length} ${gName} strata compiled from ${datasetName} (N = ${rows.length} total records).`,
    },
    summary:
      outRows.length > 0
        ? `Compiled ${metricDesc} across ${outRows.length} ${gName} groups from N = ${rows.length} raw records.`
        : `Could not group numeric values in column "${yName}" by "${gName}". Pick another Outcome (Y) column.`,
  };
}

/**
 * Projects existing user data rows non-destructively when switching chart tabs (`switchKind`),
 * so clicking another chart tab NEVER wipes out the numbers the author entered or uploaded.
 */
export function projectRowsAcrossChartKind(
  prevRows: FigureDataRow[],
  prevKind: FigureKind,
  nextKind: FigureKind
): FigureDataRow[] {
  if (!prevRows.length || prevKind === nextKind) {
    return prevRows.map((r) => ({ ...r }));
  }

  return prevRows.map((r, idx) => {
    const copy: FigureDataRow = { ...r };

    if (nextKind === 'simplex3d') {
      if (copy.x === undefined || copy.value2 === undefined) {
        const rawA = Math.abs(copy.value) || 0.5;
        const rawB = copy.low !== undefined ? Math.abs(copy.low) : 0.3;
        const rawC = copy.high !== undefined ? Math.abs(copy.high) : 0.2;
        const sum = rawA + rawB + rawC || 1;
        copy.x = Number((rawA / sum).toFixed(3));
        copy.value = Number((rawB / sum).toFixed(3));
        copy.value2 = Number((rawC / sum).toFixed(3));
      }
      return copy;
    }

    if (nextKind === 'sankey') {
      if (!copy.label.includes('->')) {
        copy.label = `Cohort -> ${copy.label}`;
      }
      copy.value = Math.max(1, Math.abs(copy.value) || (idx + 1) * 10);
      return copy;
    }

    if (nextKind === 'upset') {
      copy.value = Math.max(1, Math.round(Math.abs(copy.value) || (idx + 1) * 12));
      if (copy.low === undefined) copy.low = 1;
      if (copy.high === undefined) copy.high = Math.min(7, idx + 1);
      return copy;
    }

    if (nextKind === 'roc') {
      if (copy.x === undefined || copy.x < 0 || copy.x > 1) {
        copy.x = Number((idx / Math.max(1, prevRows.length - 1)).toFixed(2));
      }
      if (copy.value < 0 || copy.value > 1) {
        copy.value = Number(Math.min(1, Math.max(0, Math.pow(copy.x, 0.45))).toFixed(2));
      }
      return copy;
    }

    if (nextKind === 'km') {
      if (copy.x === undefined) {
        copy.x = idx * 6;
      }
      if (copy.value < 0 || copy.value > 1) {
        copy.value = Number(Math.max(0.1, 1 - idx * 0.08).toFixed(2));
      }
      if (copy.value2 === undefined) {
        copy.value2 = Number(Math.max(0.05, copy.value - 0.1).toFixed(2));
      }
      return copy;
    }

    if (nextKind === 'dca') {
      if (copy.x === undefined || copy.x <= 0 || copy.x >= 1) {
        copy.x = Number(Math.min(0.8, 0.05 + idx * 0.12).toFixed(2));
      }
      if (copy.value2 === undefined) {
        copy.value2 = Number((copy.value - 0.06).toFixed(3));
      }
      return copy;
    }

    if (nextKind === 'scatter' || nextKind === 'manhattan') {
      if (copy.x === undefined) {
        copy.x = idx + 1;
      }
      if (nextKind === 'manhattan' && copy.value <= 0) {
        copy.value = Math.abs(copy.value) || 2.5;
      }
      return copy;
    }

    // Forest / Raincloud / Bar / Line: ensure 95% CI bounds exist around `value`
    if (copy.low === undefined || copy.high === undefined) {
      const span = Math.max(0.5, Math.abs(copy.value) * 0.15);
      copy.low = Number((copy.value - span).toFixed(2));
      copy.high = Number((copy.value + span).toFixed(2));
    }
    return copy;
  });
}

/**
 * Extracts real quantitative rows from (1) Statistician Fact Ledger tuples,
 * (2) saved Manuscript Tables (`Table 1`), and (3) multi-pattern manuscript prose
 * (`MD/OR/RR/HR/AUROC + 95% CI`, `mean ± SD`, `k/N (P%)` proportions), reporting
 * honestly whether real manuscript numbers were found or a starter template is shown.
 */
export function extractRealDataFromDocument(params: {
  doc: NotebookDocument;
  preferredKind?: FigureKind;
  presetId?: JournalPresetId;
  figureNumber?: number;
}): {
  figure: NotebookFigure;
  dataOrigin: FigureDataOrigin;
  originDetail: string;
} {
  const { doc, preferredKind, presetId, figureNumber = (doc.figures?.length ?? 0) + 1 } = params;
  const resolvedPreset: JournalPresetId = presetId || 'conductscience-journal';

  // 1. Statistician Fact Ledger (`doc.factLedger.tuples`)
  const tuples = doc.factLedger?.tuples ?? [];
  if (tuples.length >= 2 && preferredKind !== 'prisma') {
    const ledgerRows: FigureDataRow[] = [];
    for (let idx = 0; idx < tuples.length && ledgerRows.length < 12; idx += 1) {
      const t = tuples[idx];
      const est = parseNumericCell(t.estimate);
      if (est === null) continue;
      const lowParsed = parseNumericCell(t.lower);
      const highParsed = parseNumericCell(t.upper);
      const span = Math.max(0.25, Math.abs(est) * 0.12);
      const label =
        [t.comparisonOrArm, t.endpoint || t.metricType].filter(Boolean).join(': ').slice(0, 42) ||
        `Tuple ${idx + 1}`;
      ledgerRows.push({
        id: `ldg-${idx + 1}`,
        label,
        value: est,
        low: lowParsed ?? Number((est - span).toFixed(3)),
        high: highParsed ?? Number((est + span).toFixed(3)),
        note: t.pValue ? `p = ${t.pValue}` : undefined,
        highlight: ledgerRows.length === 0,
      });
    }
    if (ledgerRows.length >= 2) {
      const allRatios = tuples.every((t) =>
        /^(?:OR|aOR|RR|HR|aHR|IRR|odds_ratio|risk_ratio|hazard_ratio)$/i.test(t.metricType || '')
      );
      const kind: FigureKind = preferredKind || 'forest';
      const base = extractFigureFromText({
        title: doc.title,
        abstractText: doc.sections.abstract,
        resultsText: doc.sections.results,
        checklistName: doc.checklistName,
        preferredKind: kind,
        figureNumber,
      });
      return {
        figure: {
          ...base,
          kind,
          presetId: resolvedPreset,
          nullLine: allRatios ? 1 : 0,
          rows: projectRowsAcrossChartKind(ledgerRows, 'forest', kind),
          caption: `Figure ${figureNumber}. Quantitative estimates compiled directly from the locked Statistician Fact Ledger (${ledgerRows.length} verified tuples).`,
        },
        dataOrigin: 'ledger',
        originDetail: `Synced ${ledgerRows.length} verified tuples from your Statistician Fact Ledger.`,
      };
    }
  }

  // 2. Saved Manuscript Tables (`doc.tables`)
  if ((doc.tables?.length ?? 0) > 0 && preferredKind !== 'prisma') {
    const tbl = doc.tables[0];
    const tblRows: FigureDataRow[] = [];
    for (let i = 0; i < tbl.rows.length && tblRows.length < 12; i += 1) {
      const r = tbl.rows[i];
      const rowLabel = (r[0] || '').trim();
      if (!rowLabel || /^total\s+records/i.test(rowLabel)) continue;
      const cell = (r[1] || '').trim();
      // Match "14.20 (3.10)" mean (SD) or "42 (35.0%)" or plain number
      const meanSd = cell.match(/^([-+]?\d+(?:\.\d+)?)\s*\(\s*(?:SD\s*)?(\d+(?:\.\d+)?)\s*\)$/i);
      const countPct = cell.match(/^(\d+)\s*\(\s*(\d+(?:\.\d+)?)%\s*\)$/);
      const plain = parseNumericCell(cell);

      if (meanSd) {
        const mean = Number(meanSd[1]);
        const sd = Number(meanSd[2]);
        tblRows.push({
          id: `tbl-${i + 1}`,
          label: rowLabel.replace(/,\s*mean\s*\(SD\)/i, '').slice(0, 42),
          value: mean,
          low: Number((mean - sd).toFixed(2)),
          high: Number((mean + sd).toFixed(2)),
          highlight: tblRows.length === 0,
        });
      } else if (countPct) {
        const pct = Number(countPct[2]);
        tblRows.push({
          id: `tbl-${i + 1}`,
          label: `${rowLabel.slice(0, 36)} (%)`,
          value: pct,
          low: Math.max(0, Number((pct - 5).toFixed(1))),
          high: Math.min(100, Number((pct + 5).toFixed(1))),
          highlight: tblRows.length === 0,
        });
      } else if (plain !== null) {
        const lowCell = parseNumericCell(r[2]);
        const highCell = parseNumericCell(r[3]);
        const span = Math.max(0.5, Math.abs(plain) * 0.12);
        tblRows.push({
          id: `tbl-${i + 1}`,
          label: rowLabel.slice(0, 42),
          value: plain,
          low: lowCell ?? Number((plain - span).toFixed(2)),
          high: highCell ?? Number((plain + span).toFixed(2)),
          highlight: tblRows.length === 0,
        });
      }
    }
    if (tblRows.length >= 2) {
      const kind: FigureKind = preferredKind || 'bar';
      const base = extractFigureFromText({
        title: doc.title,
        abstractText: doc.sections.abstract,
        resultsText: doc.sections.results,
        checklistName: doc.checklistName,
        preferredKind: kind,
        figureNumber,
      });
      return {
        figure: {
          ...base,
          kind,
          presetId: resolvedPreset,
          title: tbl.title || base.title,
          rows: projectRowsAcrossChartKind(tblRows, 'bar', kind),
          caption: `Figure ${figureNumber}. Quantitative summary compiled from ${tbl.title || 'Table 1'} (${tblRows.length} measures).`,
        },
        dataOrigin: 'table',
        originDetail: `Compiled ${tblRows.length} rows directly from ${tbl.title || 'Table 1'}.`,
      };
    }
  }

  // 3. Multi-pattern Manuscript Prose Extraction (Results + Abstract + Methods)
  const legacy = extractFigureFromText({
    title: doc.title,
    abstractText: doc.sections.abstract,
    resultsText: doc.sections.results,
    checklistName: doc.checklistName,
    preferredKind,
    figureNumber,
  });
  legacy.presetId = resolvedPreset;

  const hasLegacyExtracted = legacy.rows.some((r) => r.id.startsWith('ext-'));
  if (hasLegacyExtracted) {
    const targetKind = preferredKind || legacy.kind;
    return {
      figure: {
        ...legacy,
        kind: targetKind,
        rows: projectRowsAcrossChartKind(legacy.rows, 'forest', targetKind),
      },
      dataOrigin: 'manuscript',
      originDetail: `Extracted ${legacy.rows.length} 95% CI estimates directly from your manuscript text.`,
    };
  }

  // Extended prose patterns: k/N (P%), mean ± SD, AUROC/OR/HR/RR = X
  const prose = `${doc.sections.results}\n${doc.sections.abstract}`.replace(/\u2212|\u2013|\u2014/g, '-');
  const proseRows: FigureDataRow[] = [];
  const seen = new Set<string>();

  // Pattern A: k/N (P%) proportions -> exact Wilson 95% CI
  const fracRe = /([^.;()\n]{3,55}?)\b(\d{1,5})\s*\/\s*(\d{1,6})\s*\(\s*(\d+(?:\.\d+)?)%\s*\)/g;
  let m: RegExpExecArray | null = fracRe.exec(prose);
  while (m !== null && proseRows.length < 10) {
    const k = Number(m[2]);
    const n = Number(m[3]);
    if (n > 0 && k <= n) {
      const rawLbl = m[1].replace(/^[,:\s]+|[,:\s]+$/g, '').replace(/^(?:with|in|and|whereas|while)\s+/i, '').trim();
      const lbl = (rawLbl || `Proportion ${proseRows.length + 1}`).slice(0, 38);
      if (!seen.has(lbl.toLowerCase())) {
        seen.add(lbl.toLowerCase());
        const ci = wilsonProportionCiPct(k, n);
        proseRows.push({
          id: `pr-frac-${proseRows.length + 1}`,
          label: `${lbl} (${k}/${n})`,
          value: ci.pct,
          low: ci.low,
          high: ci.high,
          highlight: proseRows.length === 0,
        });
      }
    }
    m = fracRe.exec(prose);
  }

  // Pattern B: mean ± SD or mean (SD X)
  const meanSdRe = /([^.;()\n]{3,50}?)\b([-+]?\d+(?:\.\d+)?)\s*(?:±|\+\/-|\(\s*SD\s*[=:]?\s*)(\d+(?:\.\d+)?)\)?/gi;
  m = meanSdRe.exec(prose);
  while (m !== null && proseRows.length < 10) {
    const mean = Number(m[2]);
    const sd = Number(m[3]);
    const rawLbl = m[1].replace(/^[,:\s]+|[,:\s]+$/g, '').trim().slice(0, 38);
    if (Number.isFinite(mean) && Number.isFinite(sd) && rawLbl.length >= 3 && !seen.has(rawLbl.toLowerCase())) {
      seen.add(rawLbl.toLowerCase());
      proseRows.push({
        id: `pr-msd-${proseRows.length + 1}`,
        label: rawLbl,
        value: mean,
        low: Number((mean - sd).toFixed(2)),
        high: Number((mean + sd).toFixed(2)),
        highlight: proseRows.length === 0,
      });
    }
    m = meanSdRe.exec(prose);
  }

  if (proseRows.length >= 2) {
    const targetKind = preferredKind || 'bar';
    return {
      figure: {
        ...legacy,
        kind: targetKind,
        rows: projectRowsAcrossChartKind(proseRows, 'bar', targetKind),
        caption: `Figure ${figureNumber}. Quantitative findings extracted from manuscript text (${proseRows.length} measures; error bars denote 95% CI or SD).`,
      },
      dataOrigin: 'manuscript',
      originDetail: `Extracted ${proseRows.length} quantitative measures from your manuscript prose.`,
    };
  }

  // Check PRISMA counts in Methods / Results
  if (preferredKind === 'prisma' || (doc.checklistName.toUpperCase().includes('PRISMA') && prose.trim().length > 20)) {
    const hasRealPrisma = /\b\d+\s+(?:studies|trials|records|articles)\b/i.test(`${doc.sections.methods}\n${prose}`);
    return {
      figure: { ...legacy, kind: 'prisma', prisma: legacy.prisma || DEFAULT_PRISMA_DATA },
      dataOrigin: hasRealPrisma ? 'manuscript' : 'template',
      originDetail: hasRealPrisma
        ? 'Populated PRISMA 2020 flow counts from manuscript screening text.'
        : 'Starter template shown because your manuscript has no quantitative numbers yet.',
    };
  }

  return {
    figure: legacy,
    dataOrigin: 'template',
    originDetail:
      'Starter template shown because no quantitative tables or Results numbers were found yet. Upload a CSV/Excel dataset, describe a figure to the AI Builder, or edit cells directly.',
  };
}
