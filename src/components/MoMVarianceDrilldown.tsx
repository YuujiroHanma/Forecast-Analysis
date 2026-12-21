import React, { useState, useMemo } from 'react';
import { DEFAULT_MONTH_LABELS, ForecastRow, Language, MonthKey, MonthLabels } from '../types';
import { calculateMoMVarianceDrivers, formatNumber, getShortMonthLabel } from '../utils/waterfallUtils';
import { exportMoMVarianceExcel, exportMoMVariancePng } from '../utils/exportUtils';
import { getTranslation } from '../utils/translations';
import { TrendingUp, TrendingDown, ArrowRight, ArrowUpRight, ArrowDownRight, Search, Download, Image as ImageIcon } from 'lucide-react';

interface MoMVarianceDrilldownProps {
  data: ForecastRow[];
  language: Language;
  monthLabels?: MonthLabels;
  forecastName?: string;
}

interface StepConfig {
  id: string;
  label: string;
  from: MonthKey;
  to: MonthKey;
  fromLabel: string;
  toLabel: string;
}

export const MoMVarianceDrilldown: React.FC<MoMVarianceDrilldownProps> = ({
  data,
  language,
  monthLabels = DEFAULT_MONTH_LABELS,
  forecastName = 'Waterflow Forecast',
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);
  const [activeStepId, setActiveStepId] = useState<string>('aug-sep');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const STEPS: StepConfig[] = useMemo(() => {
    const [m1, m2, m3, m4, m5] = monthLabels;
    const [s1, s2, s3, s4, s5] = monthLabels.map(getShortMonthLabel);
    return [
      { id: 'aug-sep', label: `${s1} ➔ ${s2}`, from: 'aug', to: 'sep', fromLabel: m1, toLabel: m2 },
      { id: 'sep-oct', label: `${s2} ➔ ${s3}`, from: 'sep', to: 'oct', fromLabel: m2, toLabel: m3 },
      { id: 'oct-nov', label: `${s3} ➔ ${s4}`, from: 'oct', to: 'nov', fromLabel: m3, toLabel: m4 },
      { id: 'nov-dec', label: `${s4} ➔ ${s5}`, from: 'nov', to: 'dec', fromLabel: m4, toLabel: m5 },
    ];
  }, [monthLabels]);

  const currentStep = STEPS.find(s => s.id === activeStepId) || STEPS[0];
  const { positiveDrivers, negativeDrivers, totalStepDelta } = calculateMoMVarianceDrivers(
    data,
    currentStep.from,
    currentStep.to
  );

  const filteredPos = positiveDrivers.filter(d =>
    d.partNumber.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredNeg = negativeDrivers.filter(d =>
    d.partNumber.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const maxPosDelta = positiveDrivers[0]?.delta || 1;
  const maxNegDelta = Math.abs(negativeDrivers[0]?.delta || 1);

  return (
    <div id="mom-bridge-section" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm my-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-light text-white flex items-center gap-2">
            <ArrowRight className="w-5 h-5 text-indigo-400" />
            {t('momTitle')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Identify the material numbers driving volume increases or decreases across consecutive months.
          </p>
        </div>

        {/* Step Selector Pills & Standalone Export */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#1A1D23] p-1 rounded-xl border border-slate-800">
            {STEPS.map(step => (
              <button
                key={step.id}
                onClick={() => setActiveStepId(step.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeStepId === step.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {step.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              exportMoMVariancePng(
                filteredPos,
                filteredNeg,
                totalStepDelta,
                currentStep.fromLabel,
                currentStep.toLabel,
                forecastName,
                language
              )
            }
            className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1A1D23] hover:bg-slate-800 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Експорт на MoM анализа като PNG слайд' : 'Export MoM Variance as PNG slide'}
          >
            <ImageIcon className="w-3.5 h-3.5 mr-1.5 text-indigo-400" />
            PNG
          </button>

          <button
            type="button"
            onClick={() =>
              exportMoMVarianceExcel(
                data,
                currentStep.from,
                currentStep.to,
                currentStep.fromLabel,
                currentStep.toLabel,
                monthLabels,
                forecastName,
                language
              )
            }
            className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Експорт само на месечните отклонения в Excel' : 'Export MoM Variance to Excel'}
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
            Excel
          </button>
        </div>
      </div>

      {/* Net Step Delta Summary Banner */}
      <div className="bg-[#1A1D23] rounded-xl p-4 mb-6 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
            Bridge Step: {currentStep.fromLabel} ➔ {currentStep.toLabel}
          </div>
          <div className="flex items-baseline space-x-3 mt-1">
            <span className={`text-2xl font-semibold ${totalStepDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {totalStepDelta >= 0 ? '+' : ''}{formatNumber(totalStepDelta)} units
            </span>
            <span className="text-xs font-medium text-slate-400">
              Net step variance
            </span>
          </div>
        </div>

        {/* Search filter for drivers */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search driver material..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#0F1115] border border-slate-800 text-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Two Columns: Top Growth vs Top Reduction Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Positive Drivers */}
        <div className="bg-emerald-950/20 rounded-xl p-4 border border-emerald-900/40">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-emerald-900/40">
            <div className="flex items-center space-x-2 text-emerald-400 font-bold text-sm">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>{t('topPositiveDrivers')}</span>
            </div>
            <span className="text-xs font-bold text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-800/50">
              {filteredPos.length} Materials
            </span>
          </div>

          {filteredPos.length === 0 ? (
            <div className="text-xs text-slate-500 italic py-6 text-center">
              No positive variance drivers found for this step.
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {filteredPos.slice(0, 15).map((driver, idx) => {
                const barWidth = Math.max(8, Math.round((driver.delta / maxPosDelta) * 100));
                return (
                  <div key={driver.partNumber} className="bg-[#1A1D23] p-2.5 rounded-lg border border-emerald-900/30">
                    <div className="flex justify-between items-center text-xs font-semibold text-slate-200 mb-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] text-slate-500 w-4 font-mono">#{idx + 1}</span>
                        <span className="font-mono text-indigo-300">{driver.partNumber}</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-400 font-bold">
                        <span>+{formatNumber(driver.delta)}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                      <span>{formatNumber(driver.fromValue)} ➔ {formatNumber(driver.toValue)}</span>
                      <span>{driver.percentageChange > 0 ? `+${driver.percentageChange}%` : ''}</span>
                    </div>

                    {/* Visual Bar */}
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidth}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Negative Drivers */}
        <div className="bg-rose-950/20 rounded-xl p-4 border border-rose-900/40">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-rose-900/40">
            <div className="flex items-center space-x-2 text-rose-400 font-bold text-sm">
              <TrendingDown className="w-4 h-4 text-rose-400" />
              <span>{t('topNegativeDrivers')}</span>
            </div>
            <span className="text-xs font-bold text-rose-300 bg-rose-950/80 px-2 py-0.5 rounded-full border border-rose-800/50">
              {filteredNeg.length} Materials
            </span>
          </div>

          {filteredNeg.length === 0 ? (
            <div className="text-xs text-slate-500 italic py-6 text-center">
              No volume reduction drivers found for this step.
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {filteredNeg.slice(0, 15).map((driver, idx) => {
                const absDelta = Math.abs(driver.delta);
                const barWidth = Math.max(8, Math.round((absDelta / maxNegDelta) * 100));
                return (
                  <div key={driver.partNumber} className="bg-[#1A1D23] p-2.5 rounded-lg border border-rose-900/30">
                    <div className="flex justify-between items-center text-xs font-semibold text-slate-200 mb-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] text-slate-500 w-4 font-mono">#{idx + 1}</span>
                        <span className="font-mono text-indigo-300">{driver.partNumber}</span>
                      </div>
                      <div className="flex items-center space-x-2 text-rose-400 font-bold">
                        <span>{formatNumber(driver.delta)}</span>
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                      <span>{formatNumber(driver.fromValue)} ➔ {formatNumber(driver.toValue)}</span>
                      <span>{driver.percentageChange}%</span>
                    </div>

                    {/* Visual Bar */}
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-rose-500 h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidth}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
