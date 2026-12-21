import * as XLSX from 'xlsx';
import { DEFAULT_MONTH_LABELS, ForecastRow, MonthLabels } from '../types';

export interface ColumnMapping {
  plantCol: number; // -1 means none / default
  partCol: number;
  monthCols: [number, number, number, number, number];
}

export interface ParsedSheetData {
  sheetName: string;
  rawRows: unknown[][];
  headerRowIndex: number;
  headers: string[];
  suggestedMapping: ColumnMapping;
}

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const MONTH_HEADER_REGEX =
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|яну|фев|мар|апр|май|юни|юли|авг|сеп|окт|ное|дек)\b|20\d{2}[-/.](0?[1-9]|1[0-2])|(0?[1-9]|1[0-2])[-/.]20\d{2}|^m[1-5]$/i;

const PART_HEADER_REGEX =
  /part|material|sku|item|product|article|code|номер|материал|артикул|код|част/i;

const PLANT_HEADER_REGEX =
  /plant|site|factory|warehouse|customer|client|location|завод|клиент|обект/i;

const TOTAL_ROW_REGEX = /^(total|grand\s*total|subtotal|sum|общо|всичко|сума)$/i;

/**
 * Formats an Excel header cell into a readable string, converting Excel serial dates
 * (e.g. 46235 -> AUG-2026) or Date instances automatically.
 */
export function formatHeaderCell(cell: unknown, colIndex: number): string {
  if (cell === null || cell === undefined || cell === '') {
    return `Col ${colIndex + 1}`;
  }

  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    const m = MONTH_ABBR[cell.getUTCMonth()];
    const y = cell.getUTCFullYear();
    return `${m}-${y}`;
  }

  // Excel serial date numbers roughly between 2015 (42005) and 2040 (51138)
  if (typeof cell === 'number' && cell > 40000 && cell < 55000) {
    const parsed = XLSX.SSF.parse_date_code(cell);
    if (parsed && parsed.y >= 2000 && parsed.m >= 1 && parsed.m <= 12) {
      return `${MONTH_ABBR[parsed.m - 1]}-${parsed.y}`;
    }
  }

  return String(cell).trim();
}

/**
 * Robustly parses numeric values from Excel cells or formatted strings
 * (handles spaces, commas, currency/unit text, etc.).
 */
export function parseNumericCell(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val) : 0;
  }
  if (val === null || val === undefined) return 0;
  const str = String(val).trim();
  if (!str || str === '-' || str === '—') return 0;

  // Remove spaces and non-breaking spaces
  let cleaned = str.replace(/[\s\u00A0]/g, '');

  // If both comma and dot exist, decide which is decimal separator
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // European format: 1.234,56 -> 1234.56
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,234.56 -> 1234.56
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    // If last part has 3 digits (e.g. 27,072), treat comma as thousands separator
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    // Multiple dots like 1.234.567 -> thousands separator
    if (parts.length > 2) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

/**
 * Scans the first 15 rows to locate the most likely table header row.
 */
export function detectHeaderRowIndex(rows: unknown[][]): number {
  let bestIdx = 0;
  let bestScore = -1;
  const maxScan = Math.min(rows.length, 15);

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    let nonEmpty = 0;
    let score = 0;

    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (cell === null || cell === undefined || String(cell).trim() === '') continue;
      nonEmpty++;

      const text = formatHeaderCell(cell, c);
      if (PART_HEADER_REGEX.test(text)) score += 6;
      if (PLANT_HEADER_REGEX.test(text)) score += 3;
      if (MONTH_HEADER_REGEX.test(text)) score += 4;
    }

    if (nonEmpty >= 4) score += 2;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestScore > 0 ? bestIdx : 0;
}

/**
 * Infers Plant, Part Number, and 5 Month column indices from headers + sample rows.
 */
export function detectColumnMapping(headers: string[], dataRows: unknown[][]): ColumnMapping {
  const colCount = headers.length;

  let plantCol = headers.findIndex(h => PLANT_HEADER_REGEX.test(h) && !PART_HEADER_REGEX.test(h));
  let partCol = headers.findIndex(h => PART_HEADER_REGEX.test(h));

  // If a column says "Customer Part Number", prioritize it as partCol rather than plantCol
  const explicitPartCol = headers.findIndex(h => /part|material|sku|артикул|материал/i.test(h));
  if (explicitPartCol !== -1) {
    partCol = explicitPartCol;
    if (plantCol === partCol) {
      plantCol = headers.findIndex((h, idx) => idx !== partCol && PLANT_HEADER_REGEX.test(h));
    }
  }

  // Detect columns matching month header patterns
  const monthMatches: number[] = [];
  headers.forEach((h, idx) => {
    if (idx === partCol || idx === plantCol) return;
    if (MONTH_HEADER_REGEX.test(h)) {
      monthMatches.push(idx);
    }
  });

  // Fallback: detect numeric columns from sample data rows
  const sampleRows = dataRows.slice(0, 20);
  const numericScore = headers.map((_, colIdx) => {
    let nums = 0;
    let nonEmpty = 0;
    for (const r of sampleRows) {
      const v = r?.[colIdx];
      if (v === null || v === undefined || String(v).trim() === '') continue;
      nonEmpty++;
      if (typeof v === 'number' || /^[-+]?[\d\s,.]+$/.test(String(v).trim())) {
        nums++;
      }
    }
    return nonEmpty > 0 ? nums / nonEmpty : 0;
  });

  // Fallback for partCol if not found by header name
  if (partCol === -1) {
    // Pick the first non-plant text-like column
    const textCol = headers.findIndex((_, idx) => idx !== plantCol && numericScore[idx] < 0.7);
    partCol = textCol !== -1 ? textCol : Math.min(plantCol === 0 ? 1 : 0, Math.max(0, colCount - 1));
  }

  let selectedMonths: number[] = monthMatches.slice(0, 5);
  if (selectedMonths.length < 5) {
    const remainingNumeric = headers
      .map((_, idx) => idx)
      .filter(
        idx =>
          idx !== partCol &&
          idx !== plantCol &&
          !selectedMonths.includes(idx) &&
          !/total|общо|сума|pattern|status/i.test(headers[idx]) &&
          numericScore[idx] >= 0.5
      );
    selectedMonths = [...selectedMonths, ...remainingNumeric].slice(0, 5);
  }

  // Final fallback if file has fewer than 5 detected columns
  while (selectedMonths.length < 5) {
    const nextIdx = headers.findIndex(
      (_, idx) => idx !== partCol && idx !== plantCol && !selectedMonths.includes(idx)
    );
    selectedMonths.push(nextIdx !== -1 ? nextIdx : -1);
  }

  return {
    plantCol,
    partCol,
    monthCols: [
      selectedMonths[0] ?? -1,
      selectedMonths[1] ?? -1,
      selectedMonths[2] ?? -1,
      selectedMonths[3] ?? -1,
      selectedMonths[4] ?? -1,
    ],
  };
}

export function extractSheetData(
  workbook: XLSX.WorkBook,
  sheetName: string,
  customHeaderRowIndex?: number
): ParsedSheetData {
  const worksheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  // Determine maximum column width across rows
  const maxCols = rawRows.reduce((max, r) => Math.max(max, Array.isArray(r) ? r.length : 0), 0);

  const headerRowIndex =
    customHeaderRowIndex !== undefined
      ? Math.max(0, Math.min(customHeaderRowIndex, Math.max(0, rawRows.length - 1)))
      : detectHeaderRowIndex(rawRows);

  const headerRow = rawRows[headerRowIndex] || [];
  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    headers.push(formatHeaderCell(headerRow[c], c));
  }

  const dataRows = rawRows.slice(headerRowIndex + 1);
  const suggestedMapping = detectColumnMapping(headers, dataRows);

  return {
    sheetName,
    rawRows,
    headerRowIndex,
    headers,
    suggestedMapping,
  };
}

export function buildForecastRowsFromSheet(
  sheetData: ParsedSheetData,
  mapping: ColumnMapping
): { rows: ForecastRow[]; monthLabels: MonthLabels } {
  const dataRows = sheetData.rawRows.slice(sheetData.headerRowIndex + 1);
  const results: ForecastRow[] = [];
  const stamp = Date.now();

  dataRows.forEach((row, idx) => {
    if (!Array.isArray(row) || row.length === 0) return;

    const rawPart = mapping.partCol >= 0 ? row[mapping.partCol] : '';
    const partNumber = String(rawPart ?? '').trim();
    if (!partNumber || TOTAL_ROW_REGEX.test(partNumber)) return;

    const rawPlant = mapping.plantCol >= 0 ? row[mapping.plantCol] : '';
    const plantName = String(rawPlant ?? '').trim() || 'Default Plant';

    if (TOTAL_ROW_REGEX.test(plantName)) return;

    const [c1, c2, c3, c4, c5] = mapping.monthCols;
    results.push({
      id: `excel-${stamp}-${idx}`,
      plantName,
      partNumber: partNumber.toUpperCase(),
      aug: c1 >= 0 ? parseNumericCell(row[c1]) : 0,
      sep: c2 >= 0 ? parseNumericCell(row[c2]) : 0,
      oct: c3 >= 0 ? parseNumericCell(row[c3]) : 0,
      nov: c4 >= 0 ? parseNumericCell(row[c4]) : 0,
      dec: c5 >= 0 ? parseNumericCell(row[c5]) : 0,
    });
  });

  const monthLabels: MonthLabels = [
    mapping.monthCols[0] >= 0 ? sheetData.headers[mapping.monthCols[0]] || DEFAULT_MONTH_LABELS[0] : DEFAULT_MONTH_LABELS[0],
    mapping.monthCols[1] >= 0 ? sheetData.headers[mapping.monthCols[1]] || DEFAULT_MONTH_LABELS[1] : DEFAULT_MONTH_LABELS[1],
    mapping.monthCols[2] >= 0 ? sheetData.headers[mapping.monthCols[2]] || DEFAULT_MONTH_LABELS[2] : DEFAULT_MONTH_LABELS[2],
    mapping.monthCols[3] >= 0 ? sheetData.headers[mapping.monthCols[3]] || DEFAULT_MONTH_LABELS[3] : DEFAULT_MONTH_LABELS[3],
    mapping.monthCols[4] >= 0 ? sheetData.headers[mapping.monthCols[4]] || DEFAULT_MONTH_LABELS[4] : DEFAULT_MONTH_LABELS[4],
  ];

  return { rows: results, monthLabels };
}

export function downloadExcelTemplate(monthLabels: MonthLabels = DEFAULT_MONTH_LABELS) {
  const sampleRows = [
    {
      'Plant Name': 'Naples 1100',
      'Customer Part Number': 'S1A52484',
      [monthLabels[0]]: 27072,
      [monthLabels[1]]: 36864,
      [monthLabels[2]]: 23040,
      [monthLabels[3]]: 38016,
      [monthLabels[4]]: 41472,
    },
    {
      'Plant Name': 'Naples 1100',
      'Customer Part Number': '995372',
      [monthLabels[0]]: 150000,
      [monthLabels[1]]: 175000,
      [monthLabels[2]]: 210000,
      [monthLabels[3]]: 185000,
      [monthLabels[4]]: 160000,
    },
    {
      'Plant Name': 'Plant Sofia',
      'Customer Part Number': 'QGH56636',
      [monthLabels[0]]: 700,
      [monthLabels[1]]: 2100,
      [monthLabels[2]]: 700,
      [monthLabels[3]]: 2800,
      [monthLabels[4]]: 2100,
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 26 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Forecast Template');
  XLSX.writeFile(wb, 'waterflow_forecast_template.xlsx');
}
