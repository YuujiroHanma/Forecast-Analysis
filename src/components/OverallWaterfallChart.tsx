import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from 'recharts';
import { DEFAULT_MONTH_LABELS, ForecastRow, Language, MonthLabels } from '../types';
import { calculateMonthlyTotals, calculateOverallWaterfall, formatNumber } from '../utils/waterfallUtils';
import { exportOverallWaterfallExcel, exportOverallWaterfallPng } from '../utils/exportUtils';
import { getTranslation } from '../utils/translations';
import { Info, BarChart2, Eye, EyeOff, Download, Image as ImageIcon } from 'lucide-react';

interface OverallWaterfallChartProps {
  data: ForecastRow[];
  language: Language;
  monthLabels?: MonthLabels;
  forecastName?: string;
  onSelectStep?: (stepIndex: number) => void;
}

export const OverallWaterfallChart: React.FC<OverallWaterfallChartProps> = ({
  data,
  language,
  monthLabels = DEFAULT_MONTH_LABELS,
  forecastName = 'Waterflow Forecast',
  onSelectStep,
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);
  const [showSubtotals, setShowSubtotals] = useState(true);
  const [inThousands, setInThousands] = useState(false);

  const rawSteps = calculateOverallWaterfall(data, monthLabels);
  const { totals } = calculateMonthlyTotals(data);
  const monthlyTotalsList = [
    { label: monthLabels[0], val: totals.aug },
    { label: monthLabels[1], val: totals.sep },
    { label: monthLabels[2], val: totals.oct },
    { label: monthLabels[3], val: totals.nov },
    { label: monthLabels[4], val: totals.dec },
  ];
  const peakEntry = [...monthlyTotalsList].sort((a, b) => b.val - a.val)[0];

  // Filter out subtotals if toggled off (keep only start, deltas, and end)
  const steps = showSubtotals
    ? rawSteps
    : rawSteps.filter((s, idx) => idx === 0 || !s.isTotal || idx === rawSteps.length - 1);

  const chartData = steps.map(step => {
    const divisor = inThousands ? 1000 : 1;
    return {
      name: step.name,
      displayLabel: step.displayLabel,
      base: step.base / divisor,
      value: step.value / divisor,
      change: step.change,
      isTotal: step.isTotal,
      type: step.type,
      formattedChange: step.formattedChange,
      rawBase: step.base,
      rawValue: step.value,
    };
  });

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      const isPositive = item.change >= 0;

      return (
        <div className="bg-[#1A1D23] border border-slate-700 text-white rounded-lg p-3 shadow-xl text-xs max-w-xs z-50">
          <div className="font-bold text-slate-100 text-sm mb-1">{item.displayLabel}</div>
          {item.isTotal ? (
            <div className="flex justify-between items-center text-indigo-300 font-semibold my-1">
              <span>Total Volume:</span>
              <span className="text-sm text-white">{formatNumber(item.rawValue)} units</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between items-center text-slate-300 my-1">
                <span>Variance (Delta):</span>
                <span
                  className={`font-bold text-sm ${
                    isPositive ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isPositive ? '+' : ''}
                  {formatNumber(item.change)} units
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-400 border-t border-slate-800 pt-1 mt-1">
                <span>Stack Starting Base:</span>
                <span>{formatNumber(item.rawBase)} units</span>
              </div>
            </>
          )}
          <div className="text-[10px] text-slate-500 mt-2 italic">
            Click bar to inspect specific material drivers for this step.
          </div>
        </div>
      );
    }
    return null;
  };

  const getBarColor = (type: string, isTotal?: boolean) => {
    if (isTotal) return '#4F46E5'; // Indigo-600
    if (type === 'positive') return '#10B981'; // Emerald-500
    return '#F43F5E'; // Rose-500
  };

  return (
    <div className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm my-6">
      {/* Chart Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center space-x-2">
            <BarChart2 className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-light text-white">
              {t('overallWaterfallTitle')}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('overallWaterfallSub')}
          </p>
        </div>

        {/* Toggles & Standalone Export */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowSubtotals(!showSubtotals)}
            className={`inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showSubtotals
                ? 'bg-indigo-600/20 border-indigo-500/30 text-indigo-300'
                : 'bg-[#1A1D23] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {showSubtotals ? <Eye className="w-3.5 h-3.5 mr-1.5" /> : <EyeOff className="w-3.5 h-3.5 mr-1.5" />}
            {t('showSubtotals')}
          </button>

          <button
            onClick={() => setInThousands(!inThousands)}
            className={`inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              inThousands
                ? 'bg-indigo-600/20 border-indigo-500/30 text-indigo-300'
                : 'bg-[#1A1D23] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t('viewInThousands')}
          </button>

          <div className="h-5 w-px bg-slate-800 mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={() => exportOverallWaterfallPng(steps, monthLabels, forecastName, language, inThousands)}
            className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1A1D23] hover:bg-slate-800 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Експорт на графиката като PNG за презентация' : 'Export Waterfall Chart as PNG slide'}
          >
            <ImageIcon className="w-3.5 h-3.5 mr-1.5 text-indigo-400" />
            PNG
          </button>

          <button
            type="button"
            onClick={() => exportOverallWaterfallExcel(steps, monthLabels, forecastName, language)}
            className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Експорт само на Waterfall стъпките в Excel' : 'Export Waterfall steps to Excel'}
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
            Excel
          </button>
        </div>
      </div>

      {/* Waterfall Legend */}
      <div className="flex flex-wrap items-center gap-6 mb-4 text-xs font-medium text-slate-400">
        <div className="flex items-center space-x-2">
          <span className="w-3.5 h-3.5 rounded bg-indigo-600 inline-block shadow-sm"></span>
          <span>Monthly Total / Milestone</span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="w-3.5 h-3.5 rounded bg-emerald-500 inline-block shadow-sm"></span>
          <span>Volume Increase (+ Step)</span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="w-3.5 h-3.5 rounded bg-rose-500 inline-block shadow-sm"></span>
          <span>Volume Reduction (- Step)</span>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="h-80 w-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 20, right: 20, left: 20, bottom: 25 }}
            onClick={(state: any) => {
              if (state && state.activeTooltipIndex !== undefined && onSelectStep) {
                onSelectStep(state.activeTooltipIndex);
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2F3A" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: '#94A3B8', fontWeight: 500 }}
              axisLine={{ stroke: '#334155' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#94A3B8' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) =>
                inThousands ? `${(val).toLocaleString()}k` : (val >= 1000000 ? `${(val/1000000).toFixed(1)}M` : `${(val/1000).toFixed(0)}k`)
              }
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }} />
            <ReferenceLine y={0} stroke="#475569" />

            {/* Invisible Base Bar */}
            <Bar dataKey="base" stackId="waterfall" fill="transparent" isAnimationActive={false} />

            {/* Visible Delta / Total Bar */}
            <Bar dataKey="value" stackId="waterfall" radius={[4, 4, 0, 0]} isAnimationActive={true}>
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={getBarColor(entry.type, entry.isTotal)}
                  className="cursor-pointer hover:opacity-85 transition-opacity"
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Explanatory Footer */}
      <div className="mt-4 pt-3 border-t border-slate-800 flex items-center text-xs text-slate-500">
        <Info className="w-4 h-4 mr-1.5 text-indigo-400 flex-shrink-0" />
        <span>
          {language === 'bg'
            ? `Графиката показва нетната траектория от ${monthLabels[0]} (база) до ${monthLabels[4]}. Пиковото търсене е в ${peakEntry?.label} (${formatNumber(peakEntry?.val || 0)} бр.).`
            : `The waterfall chart highlights the net trajectory from ${monthLabels[0]} (base) to ${monthLabels[4]}. Peak demand occurs in ${peakEntry?.label} (${formatNumber(peakEntry?.val || 0)} units).`}
        </span>
      </div>
    </div>
  );
};
