/**
 * ConductScience Clinical Table 1 & Outcomes Table Engine.
 * Supports starter Baseline Characteristics (Table 1) and Outcomes (Table 2)
 * templates, automatic CSV/XLSX descriptive summary generation (mean +/- SD,
 * median [IQR], n (%)), CSV export, and OOXML/Markdown rendering.
 */

export interface NotebookTable {
  id: string;
  number: number;
  title: string;
  caption: string;
  columns: string[];
  rows: string[][];
  footnote: string;
  updatedAt: string;
}

export function createStarterTable1(manuscriptTitle: string, tableNumber = 1): NotebookTable {
  const shortTitle = manuscriptTitle.length > 60 ? `${manuscriptTitle.slice(0, 57)}...` : manuscriptTitle;
  return {
    id: `tbl-${Date.now()}-${tableNumber}`,
    number: tableNumber,
    title: `Table ${tableNumber}. Baseline Characteristics of Included Studies / Participants`,
    caption: `Baseline demographic and clinical characteristics for "${shortTitle}". Values reported as mean (SD) or n (%).`,
    columns: ['Characteristic', 'Intervention Arm', 'Comparator Arm', 'P value'],
    rows: [
      ['Participants, n', '2,384', '2,362', '—'],
      ['Age, mean (SD), y', '48.6 (11.4)', '48.9 (11.2)', '0.42'],
      ['Female sex, n (%)', '1,482 (62.2%)', '1,458 (61.7%)', '0.74'],
      ['Baseline BMI, mean (SD), kg/m²', '37.8 (6.2)', '37.6 (6.0)', '0.31'],
      ['Type 2 diabetes, n (%)', '596 (25.0%)', '591 (25.0%)', '0.98'],
      ['Baseline HbA1c, mean (SD), %', '6.4 (1.1)', '6.4 (1.0)', '0.89'],
    ],
    footnote: 'Abbreviations: BMI, body-mass index; HbA1c, glycated hemoglobin; SD, standard deviation.',
    updatedAt: new Date().toISOString(),
  };
}

export function createOutcomesTable(manuscriptTitle: string, tableNumber = 2): NotebookTable {
  const shortTitle = manuscriptTitle.length > 60 ? `${manuscriptTitle.slice(0, 57)}...` : manuscriptTitle;
  return {
    id: `tbl-${Date.now()}-${tableNumber}`,
    number: tableNumber,
    title: `Table ${tableNumber}. Summary of Primary and Secondary Outcomes`,
    caption: `Pooled efficacy and safety outcomes for "${shortTitle}".`,
    columns: ['Outcome', 'Effect Estimate (95% CI)', 'Heterogeneity (I²)', 'Certainty (GRADE)'],
    rows: [
      ['Weight loss (% points)', '-6.89 (-8.70 to -5.06)', '33%', 'Moderate'],
      ['Absolute body weight (kg)', '-7.16 (-9.15 to -5.17)', '28%', 'Moderate'],
      ['Body-mass index (kg/m²)', '-2.41 (-2.83 to -1.99)', '19%', 'High'],
      ['Waist circumference (cm)', '-4.07 (-5.10 to -3.04)', '24%', 'High'],
      ['Achieving >=20% weight loss (RR)', '2.10 (1.78 to 2.47)', '12%', 'High'],
    ],
    footnote: 'Abbreviations: CI, confidence interval; GRADE, Grading of Recommendations Assessment, Development and Evaluation; RR, risk ratio.',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Computes Table 1 descriptive statistics automatically from raw tabular rows
 * (such as an uploaded CSV or Excel cohort sheet): numeric columns get
 * mean (SD) and median [IQR]; categorical columns get top-level n (%).
 */
export function summarizeMatrixToTable1(
  headers: string[],
  dataRows: string[][],
  manuscriptTitle: string,
  tableNumber = 1
): NotebookTable {
  const cleanHeaders = headers.map((h, i) => (h || `Variable ${i + 1}`).trim());
  const totalN = dataRows.length;
  const summaryRows: string[][] = [['Total records, n', String(totalN), '100%']];

  for (let colIdx = 0; colIdx < Math.min(cleanHeaders.length, 14); colIdx += 1) {
    const colName = cleanHeaders[colIdx];
    const values = dataRows.map((r) => (r[colIdx] ?? '').trim()).filter((v) => v !== '');
    if (values.length === 0) continue;

    const nums = values.map((v) => Number(v.replace(/,/g, ''))).filter((n) => Number.isFinite(n));
    if (nums.length >= values.length * 0.75 && nums.length >= 2) {
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, nums.length - 1);
      const sd = Math.sqrt(variance);
      const sorted = [...nums].sort((a, b) => a - b);
      const q1 = sorted[Math.floor(sorted.length * 0.25)];
      const med = sorted[Math.floor(sorted.length * 0.5)];
      const q3 = sorted[Math.floor(sorted.length * 0.75)];
      summaryRows.push([
        `${colName}, mean (SD)`,
        `${mean.toFixed(2)} (${sd.toFixed(2)})`,
        `Median ${med.toFixed(2)} [${q1.toFixed(2)}, ${q3.toFixed(2)}]`,
      ]);
    } else {
      const freq = new Map<string, number>();
      for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
      const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
      if (top) {
        const pct = ((top[1] / values.length) * 100).toFixed(1);
        summaryRows.push([
          `${colName} (${top[0]}), n (%)`,
          `${top[1]} (${pct}%)`,
          `${freq.size} categories (n=${values.length})`,
        ]);
      }
    }
  }

  return {
    id: `tbl-${Date.now()}-${tableNumber}`,
    number: tableNumber,
    title: `Table ${tableNumber}. Automated Cohort Summary (${totalN} rows)`,
    caption: `Descriptive baseline summary generated from uploaded cohort data for "${manuscriptTitle}".`,
    columns: ['Variable', 'Summary Statistic', 'Distribution / Notes'],
    rows: summaryRows,
    footnote: 'Generated automatically from uploaded dataset in ConductScience Lab Notebook Table Studio.',
    updatedAt: new Date().toISOString(),
  };
}

export function tableToCsv(table: NotebookTable): string {
  const esc = (cell: string) =>
    /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  return [
    table.columns.map(esc).join(','),
    ...table.rows.map((r) => r.map(esc).join(',')),
  ].join('\n');
}

export function tableToMarkdown(table: NotebookTable): string {
  const header = `| ${table.columns.join(' | ')} |`;
  const sep = `| ${table.columns.map(() => '---').join(' | ')} |`;
  const body = table.rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, '/')).join(' | ')} |`).join('\n');
  return [
    `### ${table.title}`,
    table.caption,
    '',
    header,
    sep,
    body,
    table.footnote ? `\n*${table.footnote}*` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function downloadTableCsv(table: NotebookTable): void {
  const blob = new Blob([tableToCsv(table)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `table-${table.number}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
