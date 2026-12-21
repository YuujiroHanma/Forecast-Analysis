import React, { useState, useEffect } from 'react';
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
import { calculateSinglePartWaterfall, formatNumber, getMaterialPattern, getShortMonthLabel } from '../utils/waterfallUtils';
import { exportMaterialAnalysisExcel, exportMaterialAnalysisPng } from '../utils/exportUtils';
import { getTranslation } from '../utils/translations';
import { Layers, Columns, Download, Image as ImageIcon } from 'lucide-react';

interface SingleMaterialWaterfallProps {
  data: ForecastRow[];
  language: Language;
  monthLabels?: MonthLabels;
  forecastName?: string;
}

export const SingleMaterialWaterfall: React.FC<SingleMaterialWaterfallProps> = ({
  data,
  language,
  monthLabels = DEFAULT_MONTH_LABELS,
  forecastName = 'Waterflow Forecast',
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);
  const shortMonths = monthLabels.map(getShortMonthLabel);

  // Default to a high-volume item like '995372' or first active item
  const activeRows = data.filter(r => r.aug > 0 || r.sep > 0 || r.oct > 0 || r.nov > 0 || r.dec > 0);
  const defaultPart = activeRows.find(r => r.partNumber === '995372') || activeRows[0] || data[0];

  const [selectedPart, setSelectedPart] = useState<string>(defaultPart?.partNumber || '');
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [selectedPart2, setSelectedPart2] = useState<string>(
    data.find(r => r.partNumber === '4441226AA')?.partNumber || data[1]?.partNumber || ''
  );

  // Sync selection when a new Excel dataset replaces current rows
  useEffect(() => {
    if (data.length > 0 && !data.some(r => r.partNumber === selectedPart)) {
      const nextDefault = activeRows[0] || data[0];
      if (nextDefault) setSelectedPart(nextDefault.partNumber);
    }
    if (data.length > 1 && !data.some(r => r.partNumber === selectedPart2)) {
      const nextSecond = data[1] || data[0];
      if (nextSecond) setSelectedPart2(nextSecond.partNumber);
    }
  }, [data]);

  const material1 = data.find(r => r.partNumber === selectedPart) || data[0];
  const material2 = data.find(r => r.partNumber === selectedPart2) || data[1];

  const chartData1 = material1 ? calculateSinglePartWaterfall(material1, monthLabels) : [];
  const chartData2 = material2 ? calculateSinglePartWaterfall(material2, monthLabels) : [];

  const pattern1 = material1 ? getMaterialPattern(material1) : null;
  const pattern2 = material2 ? getMaterialPattern(material2) : null;

  const total1 = material1 ? material1.aug + material1.sep + material1.oct + material1.nov + material1.dec : 0;
  const total2 = material2 ? material2.aug + material2.sep + material2.oct + material2.nov + material2.dec : 0;

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      return (
        <div className="bg-[#1A1D23] border border-slate-700 text-white rounded-lg p-2.5 shadow-xl text-xs z-50">
          <div className="font-bold text-slate-100 mb-1">{item.displayLabel}</div>
          {item.isTotal ? (
            <div>Volume: <span className="font-bold text-indigo-300">{formatNumber(item.change)}</span></div>
          ) : (
            <div>
              Delta: <span className={`font-bold ${item.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {item.change >= 0 ? '+' : ''}{formatNumber(item.change)}
              </span>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  const renderWaterfallChart = (chartData: any[], partNum: string) => {
    return (
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 15, right: 10, left: 10, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2A2F3A" />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A3B8' }} />
            <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
            <Tooltip content={<CustomTooltip />} />
            <ReferenceLine y={0} stroke="#475569" />
            <Bar dataKey="base" stackId="single" fill="transparent" />
            <Bar dataKey="value" stackId="single" radius={[4, 4, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${partNum}-${index}`}
                  fill={
                    entry.isTotal
                      ? '#4F46E5'
                      : entry.type === 'positive'
                      ? '#10B981'
                      : '#F43F5E'
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  };

  return (
    <div id="single-material-section" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm my-6">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-light text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-400" />
            {t('singleMaterialTitle')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Deep dive into a specific part number's month-by-month demand waterfall.
          </p>
        </div>

        {/* Mode Toggle & Standalone Export */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCompareMode(!compareMode)}
            className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
              compareMode
                ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/30'
                : 'bg-[#1A1D23] text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            <Columns className="w-3.5 h-3.5 mr-1.5" />
            {t('comparisonTitle')}
          </button>

          {material1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  exportMaterialAnalysisPng(
                    material1,
                    chartData1,
                    compareMode && material2 ? material2 : null,
                    compareMode && material2 ? chartData2 : null,
                    monthLabels,
                    forecastName,
                    language
                  )
                }
                className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1A1D23] hover:bg-slate-800 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                title={language === 'bg' ? 'Експорт на материала като PNG слайд' : 'Export Material Waterfall as PNG slide'}
              >
                <ImageIcon className="w-3.5 h-3.5 mr-1.5 text-indigo-400" />
                PNG
              </button>

              <button
                type="button"
                onClick={() =>
                  exportMaterialAnalysisExcel(
                    material1,
                    compareMode && material2 ? material2 : null,
                    monthLabels,
                    forecastName,
                    language
                  )
                }
                className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
                title={language === 'bg' ? 'Експорт само на избрания материал в Excel' : 'Export Material Analysis to Excel'}
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
                Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1">
            {t('selectPartNumber')} Material #1
          </label>
          <select
            value={selectedPart}
            onChange={e => setSelectedPart(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#1A1D23] border border-slate-800 rounded-lg font-mono font-bold text-white focus:border-indigo-500 focus:outline-none"
          >
            {data.map(r => (
              <option key={r.id} value={r.partNumber} className="bg-[#16191F]">
                {r.partNumber} (Total: {formatNumber(r.aug + r.sep + r.oct + r.nov + r.dec)})
              </option>
            ))}
          </select>
        </div>

        {compareMode && (
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              Material #2 (Comparison)
            </label>
            <select
              value={selectedPart2}
              onChange={e => setSelectedPart2(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#1A1D23] border border-slate-800 rounded-lg font-mono font-bold text-white focus:border-indigo-500 focus:outline-none"
            >
              {data.map(r => (
                <option key={r.id} value={r.partNumber} className="bg-[#16191F]">
                  {r.partNumber} (Total: {formatNumber(r.aug + r.sep + r.oct + r.nov + r.dec)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Material Display Grid */}
      <div className={`grid grid-cols-1 ${compareMode ? 'lg:grid-cols-2' : 'grid-cols-1'} gap-6`}>
        {/* Material 1 Card */}
        {material1 && (
          <div className="bg-[#1A1D23]/60 rounded-xl p-4 border border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <span className="font-mono text-base font-extrabold text-indigo-300 mr-2">
                  {material1.partNumber}
                </span>
                {pattern1 && (
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${pattern1.badgeColor}`}>
                    {pattern1.label}
                  </span>
                )}
              </div>
              <div className="text-xs font-bold text-slate-300">
                Total: <span className="text-indigo-400 font-extrabold text-sm">{formatNumber(total1)}</span>
              </div>
            </div>

            {/* Monthly Table */}
            <div className="grid grid-cols-5 gap-1 text-center bg-[#0F1115] p-2 rounded-lg border border-slate-800 text-xs mb-4">
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[0]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material1.aug)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[1]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material1.sep)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[2]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material1.oct)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[3]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material1.nov)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[4]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material1.dec)}</div>
              </div>
            </div>

            {/* Individual Waterfall Chart */}
            {renderWaterfallChart(chartData1, material1.partNumber)}
          </div>
        )}

        {/* Material 2 Card (Compare Mode) */}
        {compareMode && material2 && (
          <div className="bg-[#1A1D23]/60 rounded-xl p-4 border border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <span className="font-mono text-base font-extrabold text-indigo-300 mr-2">
                  {material2.partNumber}
                </span>
                {pattern2 && (
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${pattern2.badgeColor}`}>
                    {pattern2.label}
                  </span>
                )}
              </div>
              <div className="text-xs font-bold text-slate-300">
                Total: <span className="text-indigo-400 font-extrabold text-sm">{formatNumber(total2)}</span>
              </div>
            </div>

            {/* Monthly Table */}
            <div className="grid grid-cols-5 gap-1 text-center bg-[#0F1115] p-2 rounded-lg border border-slate-800 text-xs mb-4">
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[0]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material2.aug)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[1]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material2.sep)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[2]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material2.oct)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[3]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material2.nov)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">{shortMonths[4]}</div>
                <div className="font-bold text-slate-200">{formatNumber(material2.dec)}</div>
              </div>
            </div>

            {/* Individual Waterfall Chart */}
            {renderWaterfallChart(chartData2, material2.partNumber)}
          </div>
        )}
      </div>
    </div>
  );
};
