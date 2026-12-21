import React from 'react';
import { DEFAULT_MONTH_LABELS, ForecastRow, Language, MonthLabels } from '../types';
import { calculateMonthlyTotals, formatNumber, getShortMonthLabel } from '../utils/waterfallUtils';
import { exportKPISummaryExcel, exportKPISummaryPng } from '../utils/exportUtils';
import { getTranslation } from '../utils/translations';
import { TrendingUp, TrendingDown, Layers, Calendar, PackageCheck, Download, Image as ImageIcon } from 'lucide-react';

interface KPICardsProps {
  data: ForecastRow[];
  language: Language;
  monthLabels?: MonthLabels;
  forecastName?: string;
}

export const KPICards: React.FC<KPICardsProps> = ({
  data,
  language,
  monthLabels = DEFAULT_MONTH_LABELS,
  forecastName = 'Waterflow Forecast',
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);
  const { totals, grandTotal } = calculateMonthlyTotals(data);
  const [m1, m2, m3, m4, m5] = monthLabels;
  const [s1, s2, s3, s4, s5] = monthLabels.map(getShortMonthLabel);

  // Peak month
  const monthlyList = [
    { name: m1, val: totals.aug },
    { name: m2, val: totals.sep },
    { name: m3, val: totals.oct },
    { name: m4, val: totals.nov },
    { name: m5, val: totals.dec },
  ];

  const peakMonth = [...monthlyList].sort((a, b) => b.val - a.val)[0];

  // MoM deltas
  const deltas = [
    { label: `${s1} ➔ ${s2}`, val: totals.sep - totals.aug },
    { label: `${s2} ➔ ${s3}`, val: totals.oct - totals.sep },
    { label: `${s3} ➔ ${s4}`, val: totals.nov - totals.oct },
    { label: `${s4} ➔ ${s5}`, val: totals.dec - totals.nov },
  ];

  const maxIncrease = [...deltas].sort((a, b) => b.val - a.val)[0];
  const maxDecrease = [...deltas].sort((a, b) => a.val - b.val)[0];

  const activeCount = data.filter(
    r => r.aug > 0 || r.sep > 0 || r.oct > 0 || r.nov > 0 || r.dec > 0
  ).length;

  const peakPct = grandTotal > 0 ? Math.round(((peakMonth?.val || 0) / grandTotal) * 100) : 0;

  return (
    <section className="my-6">
      {/* Compact KPI Header & Standalone Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-white">
            {language === 'bg' ? 'Ключови показатели (KPI)' : 'Key Performance Indicators'}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-indigo-300 font-medium">{forecastName}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => exportKPISummaryPng(data, monthLabels, forecastName, language)}
            className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#1A1D23] hover:bg-slate-800 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Свали KPI слайд като PNG за презентация' : 'Export KPI Slide as PNG'}
          >
            <ImageIcon className="w-3.5 h-3.5 mr-1 text-indigo-400" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => exportKPISummaryExcel(data, monthLabels, forecastName, language)}
            className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Експорт само на KPI обобщението в Excel' : 'Export KPI Summary to Excel'}
          >
            <Download className="w-3.5 h-3.5 mr-1 text-emerald-400" />
            Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {/* Total Volume */}
      <div id="kpi-total-volume" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm hover:border-slate-700 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400">{t('totalDemand')}</span>
          <div className="p-1.5 bg-indigo-500/10 text-indigo-400 rounded-lg">
            <Layers className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-semibold text-white">
          {formatNumber(grandTotal)}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          Avg {formatNumber(Math.round(grandTotal / 5))} units/mo
        </div>
      </div>

      {/* Peak Month */}
      <div id="kpi-peak-month" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm hover:border-slate-700 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-400">{t('peakMonth')}</span>
          <div className="p-1.5 bg-amber-500/10 text-amber-400 rounded-lg">
            <Calendar className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-semibold text-white">
          {peakMonth?.name}
        </div>
        <div className="text-xs text-amber-400/80 font-medium mt-1">
          {formatNumber(peakMonth?.val || 0)} units ({peakPct}% of total)
        </div>
      </div>

      {/* Max Increase */}
      <div id="kpi-max-increase" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm hover:border-slate-700 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-emerald-500">{t('maxIncrease')}</span>
          <div className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-semibold text-emerald-400">
          +{formatNumber(maxIncrease?.val || 0)}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          Step: <span className="font-semibold text-slate-300">{maxIncrease?.label}</span>
        </div>
      </div>

      {/* Max Decrease */}
      <div id="kpi-max-decrease" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm hover:border-slate-700 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-rose-500">{t('maxDecrease')}</span>
          <div className="p-1.5 bg-rose-500/10 text-rose-400 rounded-lg">
            <TrendingDown className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-semibold text-rose-400">
          {formatNumber(maxDecrease?.val || 0)}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          Step: <span className="font-semibold text-slate-300">{maxDecrease?.label}</span>
        </div>
      </div>

      {/* Active Part Numbers */}
      <div id="kpi-active-materials" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm hover:border-slate-700 transition-all">
        <div className="flex items-center justify-between text-slate-500 mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-400">{t('activeMaterials')}</span>
          <div className="p-1.5 bg-sky-500/10 text-sky-400 rounded-lg">
            <PackageCheck className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-semibold text-white">
          {activeCount} / {data.length}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          {data.length - activeCount} zero-forecast items
        </div>
      </div>
      </div>
    </section>
  );
};
