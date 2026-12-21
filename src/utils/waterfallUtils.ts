import { DEFAULT_MONTH_LABELS, ForecastRow, MonthKey, MonthLabels, VarianceDriver, WaterfallItem } from '../types';

export function getShortMonthLabel(label: string): string {
  const cleaned = label.trim();
  const dashPart = cleaned.split(/[-/\s]/)[0];
  return dashPart.length >= 2 && dashPart.length <= 6 ? dashPart.toUpperCase() : cleaned.slice(0, 6).toUpperCase();
}

export function calculateMonthlyTotals(data: ForecastRow[]) {
  const totals = {
    aug: 0,
    sep: 0,
    oct: 0,
    nov: 0,
    dec: 0,
  };

  data.forEach(row => {
    totals.aug += Number(row.aug) || 0;
    totals.sep += Number(row.sep) || 0;
    totals.oct += Number(row.oct) || 0;
    totals.nov += Number(row.nov) || 0;
    totals.dec += Number(row.dec) || 0;
  });

  const grandTotal = totals.aug + totals.sep + totals.oct + totals.nov + totals.dec;
  const avgMonthly = Math.round(grandTotal / 5);

  return { totals, grandTotal, avgMonthly };
}

export function calculateOverallWaterfall(
  data: ForecastRow[],
  monthLabels: MonthLabels = DEFAULT_MONTH_LABELS
): WaterfallItem[] {
  const { totals } = calculateMonthlyTotals(data);
  const [m1, m2, m3, m4, m5] = monthLabels;
  const [s1, s2, s3, s4, s5] = monthLabels.map(getShortMonthLabel);

  const steps: WaterfallItem[] = [];

  // Month 1 Starting Total
  steps.push({
    name: m1,
    displayLabel: `${m1} (Base)`,
    base: 0,
    value: totals.aug,
    change: totals.aug,
    isTotal: true,
    type: 'total',
    formattedChange: formatNumber(totals.aug),
  });

  // M1 -> M2 Delta
  const deltaSep = totals.sep - totals.aug;
  steps.push({
    name: `Δ ${s1} ➔ ${s2}`,
    displayLabel: `${m1} ➔ ${m2} Variance`,
    base: deltaSep >= 0 ? totals.aug : totals.sep,
    value: Math.abs(deltaSep),
    change: deltaSep,
    isTotal: false,
    type: deltaSep >= 0 ? 'positive' : 'negative',
    formattedChange: (deltaSep >= 0 ? '+' : '') + formatNumber(deltaSep),
  });

  // M2 Subtotal / Milestone
  steps.push({
    name: m2,
    displayLabel: `${m2} Total`,
    base: 0,
    value: totals.sep,
    change: totals.sep,
    isTotal: true,
    type: 'total',
    formattedChange: formatNumber(totals.sep),
  });

  // M2 -> M3 Delta
  const deltaOct = totals.oct - totals.sep;
  steps.push({
    name: `Δ ${s2} ➔ ${s3}`,
    displayLabel: `${m2} ➔ ${m3} Variance`,
    base: deltaOct >= 0 ? totals.sep : totals.oct,
    value: Math.abs(deltaOct),
    change: deltaOct,
    isTotal: false,
    type: deltaOct >= 0 ? 'positive' : 'negative',
    formattedChange: (deltaOct >= 0 ? '+' : '') + formatNumber(deltaOct),
  });

  // M3 Subtotal
  steps.push({
    name: m3,
    displayLabel: `${m3} Total`,
    base: 0,
    value: totals.oct,
    change: totals.oct,
    isTotal: true,
    type: 'total',
    formattedChange: formatNumber(totals.oct),
  });

  // M3 -> M4 Delta
  const deltaNov = totals.nov - totals.oct;
  steps.push({
    name: `Δ ${s3} ➔ ${s4}`,
    displayLabel: `${m3} ➔ ${m4} Variance`,
    base: deltaNov >= 0 ? totals.oct : totals.nov,
    value: Math.abs(deltaNov),
    change: deltaNov,
    isTotal: false,
    type: deltaNov >= 0 ? 'positive' : 'negative',
    formattedChange: (deltaNov >= 0 ? '+' : '') + formatNumber(deltaNov),
  });

  // M4 Subtotal
  steps.push({
    name: m4,
    displayLabel: `${m4} Total`,
    base: 0,
    value: totals.nov,
    change: totals.nov,
    isTotal: true,
    type: 'total',
    formattedChange: formatNumber(totals.nov),
  });

  // M4 -> M5 Delta
  const deltaDec = totals.dec - totals.nov;
  steps.push({
    name: `Δ ${s4} ➔ ${s5}`,
    displayLabel: `${m4} ➔ ${m5} Variance`,
    base: deltaDec >= 0 ? totals.nov : totals.dec,
    value: Math.abs(deltaDec),
    change: deltaDec,
    isTotal: false,
    type: deltaDec >= 0 ? 'positive' : 'negative',
    formattedChange: (deltaDec >= 0 ? '+' : '') + formatNumber(deltaDec),
  });

  // M5 Ending Total
  steps.push({
    name: m5,
    displayLabel: `${m5} Ending`,
    base: 0,
    value: totals.dec,
    change: totals.dec,
    isTotal: true,
    type: 'total',
    formattedChange: formatNumber(totals.dec),
  });

  return steps;
}

export function calculateSinglePartWaterfall(
  row: ForecastRow,
  monthLabels: MonthLabels = DEFAULT_MONTH_LABELS
): WaterfallItem[] {
  const [s1, s2, s3, s4, s5] = monthLabels.map(getShortMonthLabel);
  const aug = Number(row.aug) || 0;
  const sep = Number(row.sep) || 0;
  const oct = Number(row.oct) || 0;
  const nov = Number(row.nov) || 0;
  const dec = Number(row.dec) || 0;

  const dSep = sep - aug;
  const dOct = oct - sep;
  const dNov = nov - oct;
  const dDec = dec - nov;

  return [
    {
      name: s1,
      displayLabel: `${monthLabels[0]} Base`,
      base: 0,
      value: aug,
      change: aug,
      isTotal: true,
      type: 'total',
      formattedChange: formatNumber(aug),
    },
    {
      name: `Δ ${s1}-${s2}`,
      displayLabel: `${s1}-${s2} Variance`,
      base: dSep >= 0 ? aug : sep,
      value: Math.abs(dSep),
      change: dSep,
      isTotal: false,
      type: dSep >= 0 ? 'positive' : 'negative',
      formattedChange: (dSep >= 0 ? '+' : '') + formatNumber(dSep),
    },
    {
      name: `Δ ${s2}-${s3}`,
      displayLabel: `${s2}-${s3} Variance`,
      base: dOct >= 0 ? sep : oct,
      value: Math.abs(dOct),
      change: dOct,
      isTotal: false,
      type: dOct >= 0 ? 'positive' : 'negative',
      formattedChange: (dOct >= 0 ? '+' : '') + formatNumber(dOct),
    },
    {
      name: `Δ ${s3}-${s4}`,
      displayLabel: `${s3}-${s4} Variance`,
      base: dNov >= 0 ? oct : nov,
      value: Math.abs(dNov),
      change: dNov,
      isTotal: false,
      type: dNov >= 0 ? 'positive' : 'negative',
      formattedChange: (dNov >= 0 ? '+' : '') + formatNumber(dNov),
    },
    {
      name: `Δ ${s4}-${s5}`,
      displayLabel: `${s4}-${s5} Variance`,
      base: dDec >= 0 ? nov : dec,
      value: Math.abs(dDec),
      change: dDec,
      isTotal: false,
      type: dDec >= 0 ? 'positive' : 'negative',
      formattedChange: (dDec >= 0 ? '+' : '') + formatNumber(dDec),
    },
    {
      name: s5,
      displayLabel: `${monthLabels[4]} Final`,
      base: 0,
      value: dec,
      change: dec,
      isTotal: true,
      type: 'total',
      formattedChange: formatNumber(dec),
    },
  ];
}

export function calculateMoMVarianceDrivers(
  data: ForecastRow[],
  fromMonth: MonthKey,
  toMonth: MonthKey
): { positiveDrivers: VarianceDriver[]; negativeDrivers: VarianceDriver[]; totalStepDelta: number } {
  let totalStepDelta = 0;
  const list: VarianceDriver[] = [];

  data.forEach(row => {
    const fromVal = Number(row[fromMonth]) || 0;
    const toVal = Number(row[toMonth]) || 0;
    const delta = toVal - fromVal;
    totalStepDelta += delta;

    if (delta !== 0) {
      const pct = fromVal > 0 ? (delta / fromVal) * 100 : (toVal > 0 ? 100 : 0);
      list.push({
        partNumber: row.partNumber,
        fromValue: fromVal,
        toValue: toVal,
        delta,
        percentageChange: Math.round(pct),
      });
    }
  });

  const positiveDrivers = list
    .filter(d => d.delta > 0)
    .sort((a, b) => b.delta - a.delta);

  const negativeDrivers = list
    .filter(d => d.delta < 0)
    .sort((a, b) => a.delta - b.delta);

  return { positiveDrivers, negativeDrivers, totalStepDelta };
}

export function getMaterialPattern(row: ForecastRow): { label: string; badgeColor: string; description: string } {
  const vals = [row.aug, row.sep, row.oct, row.nov, row.dec].map(v => Number(v) || 0);
  const sum = vals.reduce((a, b) => a + b, 0);

  if (sum === 0) {
    return {
      label: 'Zero Forecast',
      badgeColor: 'bg-slate-100 text-slate-600 border-slate-200',
      description: 'No planned quantities across all 5 months.',
    };
  }

  if (row.aug === 0 && (row.sep > 0 || row.oct > 0)) {
    return {
      label: 'Phase-In',
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      description: 'Starts after August 2026.',
    };
  }

  if (row.dec === 0 && row.nov === 0 && (row.aug > 0 || row.sep > 0)) {
    return {
      label: 'Phase-Out',
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
      description: 'Ends before November 2026.',
    };
  }

  const max = Math.max(...vals);
  const min = Math.min(...vals.filter(v => v > 0));
  if (max > 250000) {
    return {
      label: 'High Volume',
      badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
      description: 'Key volume driver with >250k units peak.',
    };
  }

  if (max - min > 100000) {
    return {
      label: 'High Volatility',
      badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
      description: 'Large swing between peak and valley months.',
    };
  }

  return {
    label: 'Standard Demand',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    description: 'Active material with moderate demand variance.',
  };
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(num);
}
