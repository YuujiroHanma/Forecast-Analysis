import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { ForecastSnapshot, Language } from '../types';
import { formatNumber } from '../utils/waterfallUtils';
import {
  compareForecastSnapshots,
  exportComparisonToExcel,
  MaterialComparisonStatus,
} from '../utils/comparisonUtils';
import {
  GitCompareArrows,
  ArrowLeftRight,
  Download,
  TrendingUp,
  TrendingDown,
  PlusCircle,
  MinusCircle,
  Search,
  ChevronDown,
  ChevronRight,
  Upload,
} from 'lucide-react';

interface ForecastComparisonProps {
  snapshots: ForecastSnapshot[];
  baseId: string | null;
  currentId: string;
  language: Language;
  onChangeBaseId: (id: string) => void;
  onChangeCurrentId: (id: string) => void;
  onOpenUpload: () => void;
}

type StatusFilter = 'changed' | 'all' | 'increased' | 'decreased' | 'added' | 'removed';

export const ForecastComparison: React.FC<ForecastComparisonProps> = ({
  snapshots,
  baseId,
  currentId,
  language,
  onChangeBaseId,
  onChangeCurrentId,
  onOpenUpload,
}) => {
  const isBg = language === 'bg';
  const [overlappingOnly, setOverlappingOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('changed');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedPart, setExpandedPart] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(25);

  const currentSnapshot = useMemo(
    () => snapshots.find(s => s.id === currentId) || snapshots[0] || null,
    [snapshots, currentId]
  );

  const baseSnapshot = useMemo(() => {
    if (snapshots.length < 2) return null;
    const found = snapshots.find(s => s.id === baseId && s.id !== currentSnapshot?.id);
    if (found) return found;
    return snapshots.find(s => s.id !== currentSnapshot?.id) || null;
  }, [snapshots, baseId, currentSnapshot]);

  const comparison = useMemo(() => {
    if (!baseSnapshot || !currentSnapshot) return null;
    return compareForecastSnapshots(baseSnapshot, currentSnapshot, overlappingOnly);
  }, [baseSnapshot, currentSnapshot, overlappingOnly]);

  const filteredMaterials = useMemo(() => {
    if (!comparison) return [];
    const q = searchQuery.trim().toLowerCase();
    return comparison.materials.filter(m => {
      if (q && !m.partNumber.toLowerCase().includes(q) && !m.plantName.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter === 'changed') return m.status !== 'unchanged';
      if (statusFilter === 'all') return true;
      return m.status === statusFilter;
    });
  }, [comparison, searchQuery, statusFilter]);

  if (snapshots.length < 2 || !comparison || !baseSnapshot || !currentSnapshot) {
    return (
      <section
        id="forecast-comparison-section"
        className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm my-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex-shrink-0">
              <GitCompareArrows className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-medium text-white">
                {isBg ? 'Сравнение между версии на прогнози' : 'Forecast-to-Forecast Comparison'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isBg
                  ? 'В момента имате 1 запазена прогноза. Качете втори Excel файл, за да видите автоматично сравнение по месеци, нови/отпаднали материали и разлики по артикул.'
                  : 'You currently have 1 saved forecast. Upload a second Excel forecast to automatically compare monthly changes, added/removed SKUs, and per-material deltas.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-colors cursor-pointer flex-shrink-0 self-start sm:self-auto"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            {isBg ? 'Качи прогноза за сравнение' : 'Upload Forecast to Compare'}
          </button>
        </div>
      </section>
    );
  }

  const { totals, monthlyPoints } = comparison;
  const hasPartialOverlap =
    comparison.overlappingCount > 0 &&
    comparison.overlappingCount <
      new Set([
        ...baseSnapshot.monthLabels.map(m => m.trim().toUpperCase()),
        ...currentSnapshot.monthLabels.map(m => m.trim().toUpperCase()),
      ]).size;

  const handleSwap = () => {
    const prevBase = baseSnapshot.id;
    const prevCurr = currentSnapshot.id;
    onChangeBaseId(prevCurr);
    onChangeCurrentId(prevBase);
  };

  const getStatusBadge = (status: MaterialComparisonStatus) => {
    switch (status) {
      case 'added':
        return {
          label: isBg ? 'Нов' : 'New',
          cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        };
      case 'removed':
        return {
          label: isBg ? 'Отпаднал' : 'Removed',
          cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        };
      case 'increased':
        return {
          label: isBg ? 'Увеличение' : 'Increased',
          cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        };
      case 'decreased':
        return {
          label: isBg ? 'Намаление' : 'Decreased',
          cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        };
      default:
        return {
          label: isBg ? 'Без промяна' : 'Unchanged',
          cls: 'bg-slate-800 text-slate-400 border-slate-700',
        };
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const point = payload[0]?.payload;
    if (!point) return null;
    return (
      <div className="bg-[#1A1D23] border border-slate-700 rounded-lg p-3 shadow-xl text-xs text-slate-200 space-y-1">
        <div className="font-bold text-white border-b border-slate-800 pb-1 mb-1">{label}</div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">{baseSnapshot.name}:</span>
          <span className="font-mono font-semibold text-slate-200">{formatNumber(point.baseTotal)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-indigo-300">{currentSnapshot.name}:</span>
          <span className="font-mono font-semibold text-white">{formatNumber(point.currentTotal)}</span>
        </div>
        <div className="flex justify-between gap-4 pt-1 border-t border-slate-800">
          <span className="text-slate-400">{isBg ? 'Разлика (Δ):' : 'Variance (Δ):'}</span>
          <span
            className={`font-mono font-bold ${
              point.delta > 0 ? 'text-emerald-400' : point.delta < 0 ? 'text-rose-400' : 'text-slate-400'
            }`}
          >
            {point.delta > 0 ? '+' : ''}
            {formatNumber(point.delta)}
            {point.percentChange !== null ? ` (${point.delta > 0 ? '+' : ''}${point.percentChange}%)` : ''}
          </span>
        </div>
      </div>
    );
  };

  return (
    <section
      id="forecast-comparison-section"
      className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm my-6 space-y-5"
    >
      {/* Header & Version Pickers */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-light text-white flex items-center gap-2">
            <GitCompareArrows className="w-5 h-5 text-amber-400" />
            {isBg ? 'Сравнение на Прогнози (Предишна vs Нова)' : 'Forecast Version Comparison (Baseline vs Current)'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isBg
              ? 'Автоматичен анализ на разликите по месеци и по всеки отделен материал между две качени прогнози.'
              : 'Automatic monthly and material-level variance analysis between any two saved forecasts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Baseline Select */}
          <div className="flex items-center gap-1.5 bg-[#0F1115] border border-slate-800 rounded-lg px-2.5 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
              {isBg ? 'Предишна:' : 'Base:'}
            </span>
            <select
              value={baseSnapshot.id}
              onChange={e => onChangeBaseId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-none max-w-[165px]"
            >
              {snapshots
                .filter(s => s.id !== currentSnapshot.id)
                .map(s => (
                  <option key={s.id} value={s.id} className="bg-[#16191F]">
                    {s.name}
                  </option>
                ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            className="p-2 rounded-lg bg-[#1A1D23] hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title={isBg ? 'Размени версиите' : 'Swap versions'}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          {/* Current Select */}
          <div className="flex items-center gap-1.5 bg-[#0F1115] border border-indigo-500/40 rounded-lg px-2.5 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">
              {isBg ? 'Текуща:' : 'Current:'}
            </span>
            <select
              value={currentSnapshot.id}
              onChange={e => onChangeCurrentId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-none max-w-[165px]"
            >
              {snapshots
                .filter(s => s.id !== baseSnapshot.id)
                .map(s => (
                  <option key={s.id} value={s.id} className="bg-[#16191F]">
                    {s.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Export Comparison Excel */}
          <button
            type="button"
            onClick={() => exportComparisonToExcel(comparison)}
            className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            {isBg ? 'Експорт Сравнение (.xlsx)' : 'Export Variance (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Rolling Forecast Overlap Toggle (shown only when month ranges partially shift) */}
      {hasPartialOverlap && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F1115] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs">
          <span className="text-slate-400">
            {isBg
              ? `Засечени са ${comparison.overlappingCount} общи месеца между двете прогнози.`
              : `Detected ${comparison.overlappingCount} overlapping months between the two forecasts.`}
          </span>
          <div className="inline-flex bg-[#16191F] p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setOverlappingOnly(true)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                overlappingOnly ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {isBg ? `Само общи месеци (${comparison.overlappingCount})` : `Overlapping Only (${comparison.overlappingCount})`}
            </button>
            <button
              type="button"
              onClick={() => setOverlappingOnly(false)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                !overlappingOnly ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {isBg ? 'Всички месеци' : 'All Months'}
            </button>
          </div>
        </div>
      )}

      {/* 4 Comparison Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Net Total Delta */}
        <div className="bg-[#0F1115] rounded-xl p-4 border border-slate-800">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              {isBg ? 'Нетна Промяна в Обема' : 'Net Volume Variance'}
            </span>
            {totals.delta >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-400" />
            )}
          </div>
          <div
            className={`text-xl font-semibold font-mono ${
              totals.delta > 0 ? 'text-emerald-400' : totals.delta < 0 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {totals.delta > 0 ? '+' : ''}
            {formatNumber(totals.delta)}
            {totals.percentChange !== null && (
              <span className="text-xs ml-1.5 opacity-85">
                ({totals.delta > 0 ? '+' : ''}
                {totals.percentChange}%)
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            {formatNumber(totals.baseTotal)} ➔ {formatNumber(totals.currentTotal)}
          </div>
        </div>

        {/* Changed Materials */}
        <div className="bg-[#0F1115] rounded-xl p-4 border border-slate-800">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400 mb-1">
            {isBg ? 'Променени Материали' : 'Changed Materials'}
          </div>
          <div className="text-xl font-semibold text-white">
            {totals.increasedCount + totals.decreasedCount}
            <span className="text-xs font-normal text-slate-500 ml-1.5">
              / {comparison.materials.length}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] mt-1">
            <span className="text-emerald-400 font-medium">▲ {totals.increasedCount}</span>
            <span className="text-rose-400 font-medium">▼ {totals.decreasedCount}</span>
            <span className="text-slate-500">= {totals.unchangedCount}</span>
          </div>
        </div>

        {/* Added Materials */}
        <div className="bg-[#0F1115] rounded-xl p-4 border border-slate-800">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-sky-400">
              {isBg ? 'Нови Материали' : 'Added Materials'}
            </span>
            <PlusCircle className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-semibold text-sky-300">{totals.addedCount}</div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            +{formatNumber(totals.addedVolume)} {isBg ? 'бр.' : 'units'}
          </div>
        </div>

        {/* Removed Materials */}
        <div className="bg-[#0F1115] rounded-xl p-4 border border-slate-800">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-400">
              {isBg ? 'Отпаднали Материали' : 'Removed Materials'}
            </span>
            <MinusCircle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-semibold text-amber-300">{totals.removedCount}</div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            -{formatNumber(totals.removedVolume)} {isBg ? 'бр.' : 'units'}
          </div>
        </div>
      </div>

      {/* Side-by-Side Monthly Bar Chart + Monthly Delta Strip */}
      <div className="bg-[#0F1115] rounded-xl p-4 border border-slate-800">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyPoints} margin={{ top: 10, right: 16, left: 10, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#242933" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={{ stroke: '#334155' }} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={val =>
                  val >= 1000000 ? `${(val / 1000000).toFixed(1)}M` : `${(val / 1000).toFixed(0)}k`
                }
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#CBD5E1' }} />
              <Bar
                dataKey="baseTotal"
                name={`${isBg ? 'Предишна' : 'Base'}: ${baseSnapshot.name}`}
                fill="#475569"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="currentTotal"
                name={`${isBg ? 'Текуща' : 'Current'}: ${currentSnapshot.name}`}
                fill="#6366F1"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Monthly Delta Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 mt-4 pt-3 border-t border-slate-800">
          {monthlyPoints.map(pt => (
            <div key={pt.label} className="bg-[#16191F] rounded-lg p-2.5 border border-slate-800/80 text-center">
              <div className="text-[10px] font-semibold text-slate-400 uppercase">{pt.label}</div>
              <div
                className={`text-xs font-mono font-bold mt-0.5 ${
                  pt.delta > 0 ? 'text-emerald-400' : pt.delta < 0 ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {pt.delta > 0 ? '+' : ''}
                {formatNumber(pt.delta)}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                {pt.percentChange !== null ? `${pt.delta > 0 ? '+' : ''}${pt.percentChange}%` : '—'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Material-Level Variance Drilldown Table */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Status Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'changed', label: isBg ? 'Само променени' : 'Changed Only' },
                { id: 'increased', label: isBg ? `Увеличения (${totals.increasedCount})` : `Increased (${totals.increasedCount})` },
                { id: 'decreased', label: isBg ? `Намаления (${totals.decreasedCount})` : `Decreased (${totals.decreasedCount})` },
                { id: 'added', label: isBg ? `Нови (${totals.addedCount})` : `New (${totals.addedCount})` },
                { id: 'removed', label: isBg ? `Отпаднали (${totals.removedCount})` : `Removed (${totals.removedCount})` },
                { id: 'all', label: isBg ? `Всички (${comparison.materials.length})` : `All (${comparison.materials.length})` },
              ] as { id: StatusFilter; label: string }[]
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setVisibleCount(25);
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'bg-[#0F1115] text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={isBg ? 'Търси материал в сравнението...' : 'Search compared material...'}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0F1115] border border-slate-800 rounded-lg text-slate-200 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-800 rounded-xl">
          <table className="min-w-full divide-y divide-slate-800 text-xs">
            <thead className="bg-[#1A1D23] text-slate-400 uppercase tracking-wider font-semibold">
              <tr>
                <th className="px-3 py-2.5 text-left w-8"></th>
                <th className="px-3 py-2.5 text-left">{isBg ? 'Материал' : 'Part Number'}</th>
                <th className="px-3 py-2.5 text-left">{isBg ? 'Статус' : 'Status'}</th>
                <th className="px-3 py-2.5 text-right">{isBg ? 'Предишна' : 'Baseline'}</th>
                <th className="px-3 py-2.5 text-right">{isBg ? 'Текуща' : 'Current'}</th>
                <th className="px-3 py-2.5 text-right">{isBg ? 'Разлика (Δ)' : 'Variance (Δ)'}</th>
                <th className="px-3 py-2.5 text-right">%</th>
              </tr>
            </thead>
            <tbody className="bg-[#16191F] divide-y divide-slate-800/80 font-mono">
              {filteredMaterials.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500 font-sans italic">
                    {isBg
                      ? 'Няма открити разлики по избраните филтри.'
                      : 'No material variances match the current filter.'}
                  </td>
                </tr>
              ) : (
                filteredMaterials.slice(0, visibleCount).map(item => {
                  const badge = getStatusBadge(item.status);
                  const isExpanded = expandedPart === item.partNumber;

                  return (
                    <React.Fragment key={item.partNumber}>
                      <tr
                        onClick={() => setExpandedPart(isExpanded ? null : item.partNumber)}
                        className="hover:bg-indigo-950/20 transition-colors cursor-pointer"
                      >
                        <td className="px-3 py-2.5 text-slate-500">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-indigo-400" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-indigo-300">{item.partNumber}</div>
                          <div className="text-[10px] text-slate-500 font-sans">{item.plantName}</div>
                        </td>
                        <td className="px-3 py-2.5 font-sans">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-400">
                          {formatNumber(item.baseTotal)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-100 font-semibold">
                          {formatNumber(item.currentTotal)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-bold ${
                            item.delta > 0
                              ? 'text-emerald-400'
                              : item.delta < 0
                              ? 'text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.delta > 0 ? '+' : ''}
                          {formatNumber(item.delta)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right ${
                            item.delta > 0
                              ? 'text-emerald-400/90'
                              : item.delta < 0
                              ? 'text-rose-400/90'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.percentChange !== null
                            ? `${item.delta > 0 ? '+' : ''}${item.percentChange}%`
                            : item.status === 'added'
                            ? 'NEW'
                            : '—'}
                        </td>
                      </tr>

                      {/* Expanded Per-Month Breakdown */}
                      {isExpanded && (
                        <tr className="bg-[#0F1115]">
                          <td colSpan={7} className="px-4 py-3">
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                              {item.monthlyDetails.map(md => (
                                <div
                                  key={md.label}
                                  className="bg-[#16191F] border border-slate-800 rounded-lg p-2 text-center"
                                >
                                  <div className="text-[10px] font-sans font-semibold text-slate-400 uppercase mb-1">
                                    {md.label}
                                  </div>
                                  <div className="text-[11px] text-slate-300">
                                    {formatNumber(md.baseVal)} ➔{' '}
                                    <span className="font-bold text-white">{formatNumber(md.currentVal)}</span>
                                  </div>
                                  <div
                                    className={`text-[11px] font-bold mt-0.5 ${
                                      md.delta > 0
                                        ? 'text-emerald-400'
                                        : md.delta < 0
                                        ? 'text-rose-400'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {md.delta > 0 ? '+' : ''}
                                    {formatNumber(md.delta)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredMaterials.length > visibleCount && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setVisibleCount(c => c + 30)}
              className="px-4 py-1.5 text-xs font-medium bg-[#1A1D23] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg cursor-pointer"
            >
              {isBg
                ? `Покажи още (${filteredMaterials.length - visibleCount} оставащи)`
                : `Show more (${filteredMaterials.length - visibleCount} remaining)`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
