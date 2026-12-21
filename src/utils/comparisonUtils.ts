import * as XLSX from 'xlsx';
import { ForecastRow, ForecastSnapshot, MonthKey } from '../types';

const MONTH_KEYS: MonthKey[] = ['aug', 'sep', 'oct', 'nov', 'dec'];

export interface AlignedMonthPair {
  label: string;
  baseKey: MonthKey | null;
  currentKey: MonthKey | null;
  isOverlapping: boolean;
}

export interface MonthlyComparisonPoint {
  label: string;
  baseTotal: number;
  currentTotal: number;
  delta: number;
  percentChange: number | null;
  isOverlapping: boolean;
}

export type MaterialComparisonStatus =
  | 'added'
  | 'removed'
  | 'increased'
  | 'decreased'
  | 'unchanged';

export interface MaterialComparisonRow {
  partNumber: string;
  plantName: string;
  status: MaterialComparisonStatus;
  baseTotal: number;
  currentTotal: number;
  delta: number;
  percentChange: number | null;
  monthlyDetails: {
    label: string;
    baseVal: number;
    currentVal: number;
    delta: number;
    isOverlapping: boolean;
  }[];
}

export interface ForecastComparisonSummary {
  baseSnapshot: ForecastSnapshot;
  currentSnapshot: ForecastSnapshot;
  alignedMonths: AlignedMonthPair[];
  overlappingCount: number;
  usedOverlappingOnly: boolean;
  monthlyPoints: MonthlyComparisonPoint[];
  materials: MaterialComparisonRow[];
  totals: {
    baseTotal: number;
    currentTotal: number;
    delta: number;
    percentChange: number | null;
    addedCount: number;
    addedVolume: number;
    removedCount: number;
    removedVolume: number;
    increasedCount: number;
    decreasedCount: number;
    unchangedCount: number;
  };
}

function normalizeMonthLabel(label: string): string {
  return label.trim().toUpperCase().replace(/[\s/_]+/g, '-');
}

/**
 * Aligns month columns between two 5-month forecast snapshots.
 * - If month labels overlap (exact or rolling forecast shift), matches by normalized month label.
 * - If labels have zero overlap (e.g. completely different periods/naming), aligns slot-by-slot (M1..M5).
 */
export function alignSnapshotMonths(
  base: ForecastSnapshot,
  current: ForecastSnapshot
): { pairs: AlignedMonthPair[]; overlappingCount: number } {
  const baseNorm = base.monthLabels.map(normalizeMonthLabel);
  const currNorm = current.monthLabels.map(normalizeMonthLabel);

  const overlapSet = new Set(baseNorm.filter(m => currNorm.includes(m)));

  if (overlapSet.size === 0) {
    // No matching month names: align position-by-position
    const pairs: AlignedMonthPair[] = MONTH_KEYS.map((key, idx) => ({
      label:
        base.monthLabels[idx] === current.monthLabels[idx]
          ? current.monthLabels[idx]
          : `${base.monthLabels[idx]} vs ${current.monthLabels[idx]}`,
      baseKey: key,
      currentKey: key,
      isOverlapping: true,
    }));
    return { pairs, overlappingCount: 5 };
  }

  const pairs: AlignedMonthPair[] = [];
  const seen = new Set<string>();

  // Preserve base order first
  base.monthLabels.forEach((rawLabel, bIdx) => {
    const norm = baseNorm[bIdx];
    seen.add(norm);
    const cIdx = currNorm.indexOf(norm);
    pairs.push({
      label: cIdx >= 0 ? current.monthLabels[cIdx] : rawLabel,
      baseKey: MONTH_KEYS[bIdx],
      currentKey: cIdx >= 0 ? MONTH_KEYS[cIdx] : null,
      isOverlapping: cIdx >= 0,
    });
  });

  // Append any new months only in current
  current.monthLabels.forEach((rawLabel, cIdx) => {
    const norm = currNorm[cIdx];
    if (!seen.has(norm)) {
      seen.add(norm);
      pairs.push({
        label: rawLabel,
        baseKey: null,
        currentKey: MONTH_KEYS[cIdx],
        isOverlapping: false,
      });
    }
  });

  return { pairs, overlappingCount: overlapSet.size };
}

function aggregateRowsByPart(rows: ForecastRow[]): Map<string, ForecastRow> {
  const map = new Map<string, ForecastRow>();
  rows.forEach(row => {
    const key = row.partNumber.trim().toUpperCase();
    if (!key) return;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        ...row,
        partNumber: key,
        aug: Number(row.aug) || 0,
        sep: Number(row.sep) || 0,
        oct: Number(row.oct) || 0,
        nov: Number(row.nov) || 0,
        dec: Number(row.dec) || 0,
      });
    } else {
      existing.aug += Number(row.aug) || 0;
      existing.sep += Number(row.sep) || 0;
      existing.oct += Number(row.oct) || 0;
      existing.nov += Number(row.nov) || 0;
      existing.dec += Number(row.dec) || 0;
    }
  });
  return map;
}

export function compareForecastSnapshots(
  baseSnapshot: ForecastSnapshot,
  currentSnapshot: ForecastSnapshot,
  overlappingOnly = false
): ForecastComparisonSummary {
  const { pairs: allPairs, overlappingCount } = alignSnapshotMonths(baseSnapshot, currentSnapshot);
  const canFilterOverlap = overlappingCount > 0 && overlappingCount < allPairs.length;
  const usedOverlappingOnly = overlappingOnly && canFilterOverlap;
  const activePairs = usedOverlappingOnly ? allPairs.filter(p => p.isOverlapping) : allPairs;

  const baseMap = aggregateRowsByPart(baseSnapshot.rows);
  const currMap = aggregateRowsByPart(currentSnapshot.rows);
  const allParts = Array.from(new Set([...baseMap.keys(), ...currMap.keys()]));

  // Monthly totals
  const monthlyPoints: MonthlyComparisonPoint[] = activePairs.map(pair => {
    let baseTotal = 0;
    let currentTotal = 0;

    if (pair.baseKey) {
      baseMap.forEach(r => {
        baseTotal += Number(r[pair.baseKey!]) || 0;
      });
    }
    if (pair.currentKey) {
      currMap.forEach(r => {
        currentTotal += Number(r[pair.currentKey!]) || 0;
      });
    }

    const delta = currentTotal - baseTotal;
    const percentChange = baseTotal > 0 ? Math.round((delta / baseTotal) * 1000) / 10 : null;

    return {
      label: pair.label,
      baseTotal,
      currentTotal,
      delta,
      percentChange,
      isOverlapping: pair.isOverlapping,
    };
  });

  // Per-material comparison
  const materials: MaterialComparisonRow[] = [];
  let addedCount = 0;
  let addedVolume = 0;
  let removedCount = 0;
  let removedVolume = 0;
  let increasedCount = 0;
  let decreasedCount = 0;
  let unchangedCount = 0;

  allParts.forEach(partNumber => {
    const baseRow = baseMap.get(partNumber);
    const currRow = currMap.get(partNumber);

    let baseTotal = 0;
    let currentTotal = 0;

    const monthlyDetails = activePairs.map(pair => {
      const baseVal = baseRow && pair.baseKey ? Number(baseRow[pair.baseKey]) || 0 : 0;
      const currentVal = currRow && pair.currentKey ? Number(currRow[pair.currentKey]) || 0 : 0;
      baseTotal += baseVal;
      currentTotal += currentVal;
      return {
        label: pair.label,
        baseVal,
        currentVal,
        delta: currentVal - baseVal,
        isOverlapping: pair.isOverlapping,
      };
    });

    const delta = currentTotal - baseTotal;
    const percentChange = baseTotal > 0 ? Math.round((delta / baseTotal) * 1000) / 10 : null;

    let status: MaterialComparisonStatus;
    if (!baseRow && currRow) {
      status = 'added';
      addedCount++;
      addedVolume += currentTotal;
    } else if (baseRow && !currRow) {
      status = 'removed';
      removedCount++;
      removedVolume += baseTotal;
    } else if (delta > 0) {
      status = 'increased';
      increasedCount++;
    } else if (delta < 0) {
      status = 'decreased';
      decreasedCount++;
    } else {
      status = 'unchanged';
      unchangedCount++;
    }

    materials.push({
      partNumber,
      plantName: currRow?.plantName || baseRow?.plantName || 'Default Plant',
      status,
      baseTotal,
      currentTotal,
      delta,
      percentChange,
      monthlyDetails,
    });
  });

  // Sort materials by absolute delta descending
  materials.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const grandBaseTotal = monthlyPoints.reduce((s, m) => s + m.baseTotal, 0);
  const grandCurrTotal = monthlyPoints.reduce((s, m) => s + m.currentTotal, 0);
  const grandDelta = grandCurrTotal - grandBaseTotal;
  const grandPct = grandBaseTotal > 0 ? Math.round((grandDelta / grandBaseTotal) * 1000) / 10 : null;

  return {
    baseSnapshot,
    currentSnapshot,
    alignedMonths: activePairs,
    overlappingCount,
    usedOverlappingOnly,
    monthlyPoints,
    materials,
    totals: {
      baseTotal: grandBaseTotal,
      currentTotal: grandCurrTotal,
      delta: grandDelta,
      percentChange: grandPct,
      addedCount,
      addedVolume,
      removedCount,
      removedVolume,
      increasedCount,
      decreasedCount,
      unchangedCount,
    },
  };
}

export function exportComparisonToExcel(comparison: ForecastComparisonSummary) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Monthly Summary
  const monthlyRows = comparison.monthlyPoints.map(m => ({
    Month: m.label,
    [`Baseline (${comparison.baseSnapshot.name})`]: m.baseTotal,
    [`Current (${comparison.currentSnapshot.name})`]: m.currentTotal,
    'Variance (Delta)': m.delta,
    'Variance (%)': m.percentChange !== null ? `${m.percentChange}%` : 'N/A',
  }));
  monthlyRows.push({
    Month: 'TOTAL',
    [`Baseline (${comparison.baseSnapshot.name})`]: comparison.totals.baseTotal,
    [`Current (${comparison.currentSnapshot.name})`]: comparison.totals.currentTotal,
    'Variance (Delta)': comparison.totals.delta,
    'Variance (%)':
      comparison.totals.percentChange !== null ? `${comparison.totals.percentChange}%` : 'N/A',
  });

  const wsMonthly = XLSX.utils.json_to_sheet(monthlyRows);
  wsMonthly['!cols'] = [{ wch: 18 }, { wch: 24 }, { wch: 24 }, { wch: 18 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsMonthly, 'Monthly Variance');

  // Sheet 2: Material-level Variance
  const materialRows = comparison.materials.map(m => {
    const row: Record<string, string | number> = {
      'Plant Name': m.plantName,
      'Part Number': m.partNumber,
      Status: m.status.toUpperCase(),
      'Baseline Total': m.baseTotal,
      'Current Total': m.currentTotal,
      'Variance (Delta)': m.delta,
      'Variance (%)': m.percentChange !== null ? `${m.percentChange}%` : 'N/A',
    };
    m.monthlyDetails.forEach(d => {
      row[`Δ ${d.label}`] = d.delta;
    });
    return row;
  });

  const wsMaterials = XLSX.utils.json_to_sheet(materialRows);
  wsMaterials['!cols'] = [
    { wch: 16 },
    { wch: 24 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    ...comparison.alignedMonths.map(() => ({ wch: 14 })),
  ];
  XLSX.utils.book_append_sheet(wb, wsMaterials, 'Material Comparison');

  XLSX.writeFile(wb, `forecast_comparison_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
