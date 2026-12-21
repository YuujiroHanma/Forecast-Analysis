import * as XLSX from 'xlsx';
import {
  ForecastRow,
  Language,
  MonthKey,
  MonthLabels,
  VarianceDriver,
  WaterfallItem,
} from '../types';
import {
  calculateMonthlyTotals,
  calculateMoMVarianceDrivers,
  formatNumber,
  getMaterialPattern,
  getShortMonthLabel,
} from './waterfallUtils';

function sanitizeFilePart(value: string): string {
  return (
    value
      .trim()
      .replace(/[^a-zA-Z0-9а-яА-Я_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'forecast'
  );
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function createSlideCanvas(width = 1600, height = 900): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean executive light slide background (great for PowerPoint / PDF / Email)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle top accent bar
  ctx.fillStyle = '#4F46E5';
  ctx.fillRect(0, 0, width, 10);

  return { canvas, ctx };
}

function drawSlideHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  badgeText: string,
  width: number
) {
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 60, 74);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(subtitle, 60, 108);

  // Right period badge
  ctx.font = 'bold 16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 36;
  const badgeX = width - 60 - badgeW;
  drawRoundedRect(ctx, badgeX, 44, badgeW, 38, 8);
  ctx.fillStyle = '#EEF2FF';
  ctx.fill();
  ctx.strokeStyle = '#C7D2FE';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#4338CA';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW / 2, 69);

  // Divider line
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(60, 130);
  ctx.lineTo(width - 60, 130);
  ctx.stroke();
}

function drawSlideFooter(ctx: CanvasRenderingContext2D, forecastName: string, width: number, height: number) {
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(60, height - 54);
  ctx.lineTo(width - 60, height - 54);
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Waterflow Forecast Analysis • ${forecastName}`, 60, height - 26);

  ctx.textAlign = 'right';
  ctx.fillText(new Date().toLocaleDateString(), width - 60, height - 26);
}

/* ============================================================================
 * 1. KPI EXECUTIVE SUMMARY EXPORT (Excel + PNG)
 * ========================================================================== */

export function exportKPISummaryExcel(
  data: ForecastRow[],
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const { totals, grandTotal, avgMonthly } = calculateMonthlyTotals(data);
  const [m1, m2, m3, m4, m5] = monthLabels;
  const [s1, s2, s3, s4, s5] = monthLabels.map(getShortMonthLabel);

  const monthlyList = [
    { name: m1, val: totals.aug },
    { name: m2, val: totals.sep },
    { name: m3, val: totals.oct },
    { name: m4, val: totals.nov },
    { name: m5, val: totals.dec },
  ];
  const peak = [...monthlyList].sort((a, b) => b.val - a.val)[0];
  const deltas = [
    { label: `${s1} -> ${s2}`, val: totals.sep - totals.aug },
    { label: `${s2} -> ${s3}`, val: totals.oct - totals.sep },
    { label: `${s3} -> ${s4}`, val: totals.nov - totals.oct },
    { label: `${s4} -> ${s5}`, val: totals.dec - totals.nov },
  ];
  const maxInc = [...deltas].sort((a, b) => b.val - a.val)[0];
  const maxDec = [...deltas].sort((a, b) => a.val - b.val)[0];
  const activeCount = data.filter(
    r => r.aug > 0 || r.sep > 0 || r.oct > 0 || r.nov > 0 || r.dec > 0
  ).length;

  const summaryRows = [
    { Metric: isBg ? 'Прогноза / Файл' : 'Forecast File', Value: forecastName },
    { Metric: isBg ? 'Период' : 'Period', Value: `${m1} – ${m5}` },
    { Metric: isBg ? 'Общо Прогнозирано Количество' : 'Total Forecasted Volume', Value: grandTotal },
    { Metric: isBg ? 'Средно Месечно Количество' : 'Average Monthly Volume', Value: avgMonthly },
    { Metric: isBg ? 'Пиков Месец' : 'Peak Month', Value: `${peak.name} (${formatNumber(peak.val)})` },
    { Metric: isBg ? 'Най-голям Месечен Ръст' : 'Max MoM Increase', Value: `${maxInc.label} (+${formatNumber(maxInc.val)})` },
    { Metric: isBg ? 'Най-голям Месечен Спад' : 'Max MoM Decrease', Value: `${maxDec.label} (${formatNumber(maxDec.val)})` },
    { Metric: isBg ? 'Активни Материали' : 'Active Materials', Value: `${activeCount} / ${data.length}` },
  ];

  const monthlyRows = monthlyList.map((m, idx) => {
    const prev = idx > 0 ? monthlyList[idx - 1].val : null;
    const delta = prev !== null ? m.val - prev : 0;
    return {
      [isBg ? 'Месец' : 'Month']: m.name,
      [isBg ? 'Количество' : 'Volume']: m.val,
      [isBg ? 'Дял (%)' : 'Share (%)']: grandTotal > 0 ? `${Math.round((m.val / grandTotal) * 1000) / 10}%` : '0%',
      [isBg ? 'Месечна Промяна (Δ)' : 'MoM Delta']: idx === 0 ? '—' : delta,
    };
  });

  const wb = XLSX.utils.book_new();
  const wsKpi = XLSX.utils.json_to_sheet(summaryRows);
  wsKpi['!cols'] = [{ wch: 32 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, wsKpi, 'KPI Summary');

  const wsMonthly = XLSX.utils.json_to_sheet(monthlyRows);
  wsMonthly['!cols'] = [{ wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsMonthly, 'Monthly Totals');

  XLSX.writeFile(wb, `${sanitizeFilePart(forecastName)}_KPI_Summary.xlsx`);
}

export function exportKPISummaryPng(
  data: ForecastRow[],
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const { totals, grandTotal, avgMonthly } = calculateMonthlyTotals(data);
  const [m1, m2, m3, m4, m5] = monthLabels;
  const [s1, s2, s3, s4, s5] = monthLabels.map(getShortMonthLabel);

  const monthlyList = [
    { name: m1, val: totals.aug },
    { name: m2, val: totals.sep },
    { name: m3, val: totals.oct },
    { name: m4, val: totals.nov },
    { name: m5, val: totals.dec },
  ];
  const peak = [...monthlyList].sort((a, b) => b.val - a.val)[0];
  const deltas = [
    { label: `${s1} ➔ ${s2}`, val: totals.sep - totals.aug },
    { label: `${s2} ➔ ${s3}`, val: totals.oct - totals.sep },
    { label: `${s3} ➔ ${s4}`, val: totals.nov - totals.oct },
    { label: `${s4} ➔ ${s5}`, val: totals.dec - totals.nov },
  ];
  const maxInc = [...deltas].sort((a, b) => b.val - a.val)[0];
  const maxDec = [...deltas].sort((a, b) => a.val - b.val)[0];
  const activeCount = data.filter(
    r => r.aug > 0 || r.sep > 0 || r.oct > 0 || r.nov > 0 || r.dec > 0
  ).length;
  const peakPct = grandTotal > 0 ? Math.round((peak.val / grandTotal) * 100) : 0;

  const { canvas, ctx } = createSlideCanvas(1600, 740);
  drawSlideHeader(
    ctx,
    isBg ? 'Ключови Показатели (KPI Обобщение)' : 'Executive Forecast KPI Summary',
    forecastName,
    `${m1} – ${m5}`,
    1600
  );

  const cards = [
    {
      label: isBg ? 'ОБЩ ОБЕМ' : 'TOTAL VOLUME',
      value: formatNumber(grandTotal),
      sub: `${isBg ? 'Средно' : 'Avg'} ${formatNumber(avgMonthly)} / ${isBg ? 'мес.' : 'mo'}`,
      accent: '#4F46E5',
    },
    {
      label: isBg ? 'ПИКОВ МЕСЕЦ' : 'PEAK MONTH',
      value: peak.name,
      sub: `${formatNumber(peak.val)} (${peakPct}%)`,
      accent: '#D97706',
    },
    {
      label: isBg ? 'НАЙ-ГОЛЯМ РЪСТ' : 'MAX INCREASE',
      value: `+${formatNumber(maxInc.val)}`,
      sub: maxInc.label,
      accent: '#059669',
    },
    {
      label: isBg ? 'НАЙ-ГОЛЯМ СПАД' : 'MAX DECREASE',
      value: formatNumber(maxDec.val),
      sub: maxDec.label,
      accent: '#E11D48',
    },
    {
      label: isBg ? 'АКТИВНИ МАТЕРИАЛИ' : 'ACTIVE SKUs',
      value: `${activeCount} / ${data.length}`,
      sub: `${data.length - activeCount} ${isBg ? 'нулеви' : 'zero-demand'}`,
      accent: '#0284C7',
    },
  ];

  const cardW = 280;
  const cardH = 190;
  const gap = 20;
  const startX = 60;
  const cardY = 175;

  cards.forEach((c, idx) => {
    const x = startX + idx * (cardW + gap);
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 14);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Accent strip
    drawRoundedRect(ctx, x, cardY, cardW, 6, 3);
    ctx.fillStyle = c.accent;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = c.accent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(c.label, x + 22, cardY + 42);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText(c.value, x + 22, cardY + 106);

    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillText(c.sub, x + 22, cardY + 150);
  });

  // Monthly breakdown bar below KPIs
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(
    isBg ? 'Месечно разпределение на обемите' : 'Monthly Demand Breakdown',
    60,
    430
  );

  const mBoxW = 280;
  const mBoxH = 170;
  const mBoxY = 455;
  const maxMonthlyVal = Math.max(...monthlyList.map(m => m.val), 1);

  monthlyList.forEach((m, idx) => {
    const x = startX + idx * (mBoxW + gap);
    drawRoundedRect(ctx, x, mBoxY, mBoxW, mBoxH, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(m.name, x + 20, mBoxY + 36);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(formatNumber(m.val), x + 20, mBoxY + 86);

    const share = grandTotal > 0 ? Math.round((m.val / grandTotal) * 100) : 0;
    ctx.fillStyle = '#4F46E5';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`${share}% ${isBg ? 'от общия обем' : 'of total volume'}`, x + 20, mBoxY + 116);

    // Progress bar
    drawRoundedRect(ctx, x + 20, mBoxY + 136, mBoxW - 40, 12, 6);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();

    const fillW = Math.max(8, ((mBoxW - 40) * m.val) / maxMonthlyVal);
    drawRoundedRect(ctx, x + 20, mBoxY + 136, fillW, 12, 6);
    ctx.fillStyle = m.name === peak.name ? '#D97706' : '#4F46E5';
    ctx.fill();
  });

  drawSlideFooter(ctx, forecastName, 1600, 740);
  triggerCanvasDownload(canvas, `${sanitizeFilePart(forecastName)}_KPI_Summary.png`);
}

/* ============================================================================
 * 2. OVERALL WATERFALL CHART EXPORT (Excel + PNG)
 * ========================================================================== */

export function exportOverallWaterfallExcel(
  steps: WaterfallItem[],
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const rows = steps.map(step => ({
    [isBg ? 'Стъпка / Месец' : 'Step / Month']: step.displayLabel,
    [isBg ? 'Тип' : 'Type']: step.isTotal
      ? isBg ? 'Месечна Сума' : 'Monthly Total'
      : step.type === 'positive'
      ? isBg ? 'Увеличение (+)' : 'Increase (+)'
      : isBg ? 'Намаление (-)' : 'Decrease (-)',
    [isBg ? 'Стойност / Отклонение' : 'Value / Delta']: step.change,
    [isBg ? 'База' : 'Stack Base']: step.base,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 20 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Overall Waterfall');
  XLSX.writeFile(
    wb,
    `${sanitizeFilePart(forecastName)}_Overall_Waterfall_${sanitizeFilePart(monthLabels[0])}-${sanitizeFilePart(monthLabels[4])}.xlsx`
  );
}

function drawWaterfallPlot(
  ctx: CanvasRenderingContext2D,
  steps: WaterfallItem[],
  rect: { x: number; y: number; w: number; h: number },
  inThousands = false
) {
  const maxVal = Math.max(...steps.map(s => s.base + s.value), 1) * 1.15;
  const gridLines = 5;

  // Horizontal grid lines + Y axis ticks
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= gridLines; i++) {
    const val = (maxVal / gridLines) * i;
    const y = rect.y + rect.h - (rect.h * i) / gridLines;

    ctx.strokeStyle = i === 0 ? '#CBD5E1' : '#E2E8F0';
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(rect.x, y);
    ctx.lineTo(rect.x + rect.w, y);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    const label = inThousands
      ? `${Math.round(val / 1000).toLocaleString()}k`
      : val >= 1000000
      ? `${(val / 1000000).toFixed(1)}M`
      : val >= 1000
      ? `${Math.round(val / 1000)}k`
      : `${Math.round(val)}`;
    ctx.fillText(label, rect.x - 14, y + 4);
  }

  // Bars
  const slotW = rect.w / Math.max(steps.length, 1);
  const barW = Math.min(86, slotW * 0.56);

  steps.forEach((step, idx) => {
    const centerX = rect.x + idx * slotW + slotW / 2;
    const x = centerX - barW / 2;

    const topVal = step.base + step.value;
    const topY = rect.y + rect.h - (topVal / maxVal) * rect.h;
    const bottomY = rect.y + rect.h - (step.base / maxVal) * rect.h;
    const barH = Math.max(3, bottomY - topY);

    const fill = step.isTotal
      ? '#4F46E5'
      : step.type === 'positive'
      ? '#10B981'
      : '#F43F5E';

    drawRoundedRect(ctx, x, topY, barW, barH, 6);
    ctx.fillStyle = fill;
    ctx.fill();

    // Value label above bar
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = step.isTotal
      ? '#1E293B'
      : step.type === 'positive'
      ? '#059669'
      : '#E11D48';

    const displayVal = inThousands
      ? `${step.change > 0 && !step.isTotal ? '+' : ''}${Math.round(step.change / 1000).toLocaleString()}k`
      : step.formattedChange;
    ctx.fillText(displayVal, centerX, Math.max(rect.y - 6, topY - 10));

    // X-axis label
    ctx.fillStyle = '#334155';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(step.name, centerX, rect.y + rect.h + 28);
  });
}

export function exportOverallWaterfallPng(
  steps: WaterfallItem[],
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language,
  inThousands = false
) {
  const isBg = language === 'bg';
  const { canvas, ctx } = createSlideCanvas(1600, 900);

  drawSlideHeader(
    ctx,
    isBg ? 'Обща Waterfall Графика на Търсенето' : 'Overall Demand Waterfall Analysis',
    `${forecastName} • ${isBg ? 'Месечна траектория и отклонения' : 'Step-by-step monthly demand evolution'}`,
    `${monthLabels[0]} – ${monthLabels[4]}`,
    1600
  );

  // Legend
  const legendItems = [
    { color: '#4F46E5', label: isBg ? 'Месечна Сума' : 'Monthly Total' },
    { color: '#10B981', label: isBg ? 'Увеличение (+)' : 'Volume Increase (+)' },
    { color: '#F43F5E', label: isBg ? 'Намаление (-)' : 'Volume Reduction (-)' },
  ];
  let lx = 60;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  legendItems.forEach(item => {
    drawRoundedRect(ctx, lx, 152, 18, 18, 4);
    ctx.fillStyle = item.color;
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillText(item.label, lx + 26, 167);
    lx += ctx.measureText(item.label).width + 64;
  });

  drawWaterfallPlot(ctx, steps, { x: 120, y: 220, w: 1410, h: 560 }, inThousands);
  drawSlideFooter(ctx, forecastName, 1600, 900);

  triggerCanvasDownload(canvas, `${sanitizeFilePart(forecastName)}_Overall_Waterfall.png`);
}

/* ============================================================================
 * 3. MoM VARIANCE BRIDGE EXPORT (Excel + PNG)
 * ========================================================================== */

export function exportMoMVarianceExcel(
  data: ForecastRow[],
  fromMonth: MonthKey,
  toMonth: MonthKey,
  fromLabel: string,
  toLabel: string,
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const { positiveDrivers, negativeDrivers, totalStepDelta } = calculateMoMVarianceDrivers(
    data,
    fromMonth,
    toMonth
  );

  const wb = XLSX.utils.book_new();

  const buildDriverRows = (drivers: VarianceDriver[], direction: string) =>
    drivers.map((d, idx) => ({
      '#': idx + 1,
      [isBg ? 'Посока' : 'Direction']: direction,
      [isBg ? 'Материал' : 'Part Number']: d.partNumber,
      [fromLabel]: d.fromValue,
      [toLabel]: d.toValue,
      [isBg ? 'Разлика (Δ)' : 'Delta']: d.delta,
      [isBg ? 'Промяна (%)' : 'Change (%)']: `${d.delta > 0 ? '+' : ''}${d.percentageChange}%`,
    }));

  const stepSummary = [
    {
      [isBg ? 'Стъпка' : 'Bridge Step']: `${fromLabel} -> ${toLabel}`,
      [isBg ? 'Нетна Промяна' : 'Net Step Variance']: totalStepDelta,
      [isBg ? 'Увеличени Материали' : 'Growth Drivers']: positiveDrivers.length,
      [isBg ? 'Намалени Материали' : 'Reduction Drivers']: negativeDrivers.length,
    },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(stepSummary);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 20 }, { wch: 22 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Step Summary');

  const combinedDrivers = [
    ...buildDriverRows(positiveDrivers, isBg ? 'Увеличение (+)' : 'Increase (+)'),
    ...buildDriverRows(negativeDrivers, isBg ? 'Намаление (-)' : 'Decrease (-)'),
  ];
  const wsDrivers = XLSX.utils.json_to_sheet(
    combinedDrivers.length > 0
      ? combinedDrivers
      : [{ Info: isBg ? 'Няма отклонения за тази стъпка' : 'No variance drivers for this step' }]
  );
  wsDrivers['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 24 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDrivers, 'Variance Drivers');

  // All 4 steps overview sheet
  const pairs: [MonthKey, MonthKey, string, string][] = [
    ['aug', 'sep', monthLabels[0], monthLabels[1]],
    ['sep', 'oct', monthLabels[1], monthLabels[2]],
    ['oct', 'nov', monthLabels[2], monthLabels[3]],
    ['nov', 'dec', monthLabels[3], monthLabels[4]],
  ];
  const allStepsRows = pairs.map(([f, t, fLbl, tLbl]) => {
    const res = calculateMoMVarianceDrivers(data, f, t);
    return {
      [isBg ? 'Преход' : 'Step']: `${fLbl} -> ${tLbl}`,
      [isBg ? 'Нетна Промяна (Δ)' : 'Net Delta']: res.totalStepDelta,
      [isBg ? 'Брой Увеличения' : 'Positive Drivers']: res.positiveDrivers.length,
      [isBg ? 'Топ Увеличение' : 'Top Growth SKU']: res.positiveDrivers[0]
        ? `${res.positiveDrivers[0].partNumber} (+${formatNumber(res.positiveDrivers[0].delta)})`
        : '—',
      [isBg ? 'Брой Намаления' : 'Negative Drivers']: res.negativeDrivers.length,
      [isBg ? 'Топ Намаление' : 'Top Drop SKU']: res.negativeDrivers[0]
        ? `${res.negativeDrivers[0].partNumber} (${formatNumber(res.negativeDrivers[0].delta)})`
        : '—',
    };
  });
  const wsAll = XLSX.utils.json_to_sheet(allStepsRows);
  wsAll['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 18 }, { wch: 26 }, { wch: 18 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, wsAll, 'All MoM Steps');

  XLSX.writeFile(
    wb,
    `${sanitizeFilePart(forecastName)}_MoM_${sanitizeFilePart(fromLabel)}_to_${sanitizeFilePart(toLabel)}.xlsx`
  );
}

export function exportMoMVariancePng(
  positiveDrivers: VarianceDriver[],
  negativeDrivers: VarianceDriver[],
  totalStepDelta: number,
  fromLabel: string,
  toLabel: string,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const { canvas, ctx } = createSlideCanvas(1600, 960);

  drawSlideHeader(
    ctx,
    isBg ? 'Месечни Отклонения (MoM Bridge)' : 'Month-over-Month Variance Drivers',
    `${forecastName} • ${isBg ? 'Основни материали, движещи промяната' : 'Top material drivers for consecutive month transition'}`,
    `${fromLabel} ➔ ${toLabel}`,
    1600
  );

  // Net Step Banner
  drawRoundedRect(ctx, 60, 152, 1480, 74, 12);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(
    `${isBg ? 'НЕТНА ПРОМЯНА ЗА СТЪПКАТА' : 'NET STEP VARIANCE'} (${fromLabel} ➔ ${toLabel})`,
    88,
    182
  );

  ctx.fillStyle = totalStepDelta >= 0 ? '#059669' : '#E11D48';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(
    `${totalStepDelta >= 0 ? '+' : ''}${formatNumber(totalStepDelta)} ${isBg ? 'бр.' : 'units'}`,
    88,
    214
  );

  const drawColumn = (
    drivers: VarianceDriver[],
    x: number,
    title: string,
    isPositive: boolean
  ) => {
    const colW = 720;
    const colY = 250;
    const colH = 620;

    drawRoundedRect(ctx, x, colY, colW, colH, 14);
    ctx.fillStyle = isPositive ? '#ECFDF5' : '#FFF1F2';
    ctx.fill();
    ctx.strokeStyle = isPositive ? '#A7F3D0' : '#FECDD3';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = isPositive ? '#047857' : '#BE123C';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`${title} (${drivers.length})`, x + 24, colY + 40);

    const top = drivers.slice(0, 8);
    const maxAbs = Math.max(...top.map(d => Math.abs(d.delta)), 1);

    if (top.length === 0) {
      ctx.fillStyle = '#64748B';
      ctx.font = 'italic 15px system-ui, sans-serif';
      ctx.fillText(
        isBg ? 'Няма материали в тази категория.' : 'No variance drivers in this category.',
        x + 24,
        colY + 96
      );
      return;
    }

    top.forEach((d, idx) => {
      const rowY = colY + 62 + idx * 66;
      drawRoundedRect(ctx, x + 20, rowY, colW - 40, 56, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = isPositive ? '#D1FAE5' : '#FFE4E6';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`#${idx + 1}  ${d.partNumber}`, x + 34, rowY + 23);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 13px system-ui, sans-serif';
      ctx.fillText(`${formatNumber(d.fromValue)} ➔ ${formatNumber(d.toValue)}`, x + 34, rowY + 42);

      ctx.textAlign = 'right';
      ctx.fillStyle = isPositive ? '#059669' : '#E11D48';
      ctx.font = 'bold 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `${isPositive ? '+' : ''}${formatNumber(d.delta)}`,
        x + colW - 36,
        rowY + 24
      );

      // Mini bar
      const barMaxW = 190;
      const barX = x + colW - 36 - barMaxW;
      drawRoundedRect(ctx, barX, rowY + 34, barMaxW, 8, 4);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();

      const fillW = Math.max(10, (barMaxW * Math.abs(d.delta)) / maxAbs);
      drawRoundedRect(ctx, barX, rowY + 34, fillW, 8, 4);
      ctx.fillStyle = isPositive ? '#10B981' : '#F43F5E';
      ctx.fill();
    });
  };

  drawColumn(
    positiveDrivers,
    60,
    isBg ? 'Топ Фактори за Увеличение (+)' : 'Top Growth Drivers (+)',
    true
  );
  drawColumn(
    negativeDrivers,
    820,
    isBg ? 'Топ Фактори за Намаление (-)' : 'Top Reduction Drivers (-)',
    false
  );

  drawSlideFooter(ctx, forecastName, 1600, 960);
  triggerCanvasDownload(
    canvas,
    `${sanitizeFilePart(forecastName)}_MoM_${sanitizeFilePart(fromLabel)}_to_${sanitizeFilePart(toLabel)}.png`
  );
}

/* ============================================================================
 * 4. SINGLE / DUAL MATERIAL WATERFALL EXPORT (Excel + PNG)
 * ========================================================================== */

export function exportMaterialAnalysisExcel(
  material1: ForecastRow,
  material2: ForecastRow | null,
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const [m1, m2, m3, m4, m5] = monthLabels;
  const rowsToExport = material2 ? [material1, material2] : [material1];

  const formatted = rowsToExport.map(r => {
    const total = r.aug + r.sep + r.oct + r.nov + r.dec;
    const pattern = getMaterialPattern(r);
    return {
      [isBg ? 'Завод / Клиент' : 'Plant / Client']: r.plantName || 'Default Plant',
      [isBg ? 'Материал' : 'Part Number']: r.partNumber,
      [m1]: r.aug,
      [m2]: r.sep,
      [m3]: r.oct,
      [m4]: r.nov,
      [m5]: r.dec,
      [isBg ? 'Общо 5M' : 'Total 5M']: total,
      [isBg ? 'Профил' : 'Demand Pattern']: pattern.label,
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(formatted);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Material Analysis');

  const suffix = material2
    ? `Compare_${sanitizeFilePart(material1.partNumber)}_vs_${sanitizeFilePart(material2.partNumber)}`
    : `Material_${sanitizeFilePart(material1.partNumber)}`;
  XLSX.writeFile(wb, `${sanitizeFilePart(forecastName)}_${suffix}.xlsx`);
}

export function exportMaterialAnalysisPng(
  material1: ForecastRow,
  steps1: WaterfallItem[],
  material2: ForecastRow | null,
  steps2: WaterfallItem[] | null,
  monthLabels: MonthLabels,
  forecastName: string,
  language: Language
) {
  const isBg = language === 'bg';
  const isDual = Boolean(material2 && steps2);
  const { canvas, ctx } = createSlideCanvas(1600, 900);

  drawSlideHeader(
    ctx,
    isDual
      ? isBg
        ? `Сравнение на Материали: ${material1.partNumber} vs ${material2!.partNumber}`
        : `Material Comparison: ${material1.partNumber} vs ${material2!.partNumber}`
      : isBg
      ? `Waterfall Анализ на Материал: ${material1.partNumber}`
      : `Individual Material Waterfall: ${material1.partNumber}`,
    `${forecastName} • ${material1.plantName || 'Default Plant'}`,
    `${monthLabels[0]} – ${monthLabels[4]}`,
    1600
  );

  const shortMonths = monthLabels.map(getShortMonthLabel);

  const drawMaterialPanel = (
    mat: ForecastRow,
    steps: WaterfallItem[],
    panelX: number,
    panelW: number
  ) => {
    const total = mat.aug + mat.sep + mat.oct + mat.nov + mat.dec;
    const pattern = getMaterialPattern(mat);

    // Header box
    drawRoundedRect(ctx, panelX, 155, panelW, 118, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#4338CA';
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(mat.partNumber, panelX + 20, 192);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`${isBg ? 'Общо' : 'Total'}: ${formatNumber(total)}`, panelX + panelW - 20, 192);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(`${mat.plantName || 'Default Plant'} • ${pattern.label}`, panelX + 20, 214);

    // 5-month inline figures
    const vals = [mat.aug, mat.sep, mat.oct, mat.nov, mat.dec];
    const cellW = (panelW - 40) / 5;
    vals.forEach((v, i) => {
      const cx = panelX + 20 + i * cellW + cellW / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(shortMonths[i], cx, 240);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 14px ui-monospace, monospace';
      ctx.fillText(formatNumber(v), cx, 260);
    });

    // Waterfall chart area
    drawWaterfallPlot(ctx, steps, {
      x: panelX + 64,
      y: 315,
      w: panelW - 84,
      h: 475,
    });
  };

  if (isDual && material2 && steps2) {
    drawMaterialPanel(material1, steps1, 60, 720);
    drawMaterialPanel(material2, steps2, 820, 720);
  } else {
    drawMaterialPanel(material1, steps1, 60, 1480);
  }

  drawSlideFooter(ctx, forecastName, 1600, 900);
  const suffix = isDual
    ? `Compare_${sanitizeFilePart(material1.partNumber)}_vs_${sanitizeFilePart(material2!.partNumber)}`
    : `Material_${sanitizeFilePart(material1.partNumber)}`;
  triggerCanvasDownload(canvas, `${sanitizeFilePart(forecastName)}_${suffix}.png`);
}

/* ============================================================================
 * 5. FILTERED DATA TABLE EXPORT (Excel)
 * ========================================================================== */

export function exportFilteredTableExcel(
  rows: ForecastRow[],
  monthLabels: MonthLabels,
  forecastName: string,
  filterLabel: string,
  language: Language
) {
  const isBg = language === 'bg';
  const [m1, m2, m3, m4, m5] = monthLabels;

  const formatted = rows.map(r => {
    const total = r.aug + r.sep + r.oct + r.nov + r.dec;
    const pattern = getMaterialPattern(r);
    return {
      [isBg ? 'Завод / Клиент' : 'Plant / Client']: r.plantName || 'Default Plant',
      [isBg ? 'Номер на Част (Материал)' : 'Customer Part Number']: r.partNumber,
      [m1]: r.aug,
      [m2]: r.sep,
      [m3]: r.oct,
      [m4]: r.nov,
      [m5]: r.dec,
      [isBg ? 'Общо 5M' : 'Total 5M']: total,
      [isBg ? 'Профил' : 'Demand Pattern']: pattern.label,
    };
  });

  const ws = XLSX.utils.json_to_sheet(formatted);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 26 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Forecast Data');

  const filterPart = filterLabel ? `_${sanitizeFilePart(filterLabel)}` : '';
  XLSX.writeFile(wb, `${sanitizeFilePart(forecastName)}${filterPart}_Table.xlsx`);
}
