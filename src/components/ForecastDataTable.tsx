import React, { useState, useMemo } from 'react';
import { DEFAULT_MONTH_LABELS, ForecastRow, Language, MonthLabels, QuickFilter } from '../types';
import { formatNumber, getMaterialPattern } from '../utils/waterfallUtils';
import { exportFilteredTableExcel } from '../utils/exportUtils';
import { getTranslation } from '../utils/translations';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  ChevronUp,
  ChevronDown,
  Table as TableIcon,
  Download,
} from 'lucide-react';

interface ForecastDataTableProps {
  data: ForecastRow[];
  language: Language;
  monthLabels?: MonthLabels;
  forecastName?: string;
  onUpdateRow: (updated: ForecastRow) => void;
  onAddRow: (newRow: ForecastRow) => void;
  onDeleteRow: (id: string) => void;
}

type SortField = 'plantName' | 'partNumber' | 'aug' | 'sep' | 'oct' | 'nov' | 'dec' | 'total';

export const ForecastDataTable: React.FC<ForecastDataTableProps> = ({
  data,
  language,
  monthLabels = DEFAULT_MONTH_LABELS,
  forecastName = 'Waterflow Forecast',
  onUpdateRow,
  onAddRow,
  onDeleteRow,
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedPlant, setSelectedPlant] = useState('ALL');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [sortField, setSortField] = useState<SortField>('partNumber');
  const [sortAsc, setSortAsc] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ForecastRow | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [pageSize, setPageSize] = useState<number>(15);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Extract unique plant names dynamically
  const plantNames = useMemo(() => {
    const set = new Set<string>();
    data.forEach(r => {
      set.add(r.plantName || 'Naples 1100');
    });
    return Array.from(set);
  }, [data]);

  // Extract categories dynamically
  const categories = useMemo(() => {
    const set = new Set<string>();
    data.forEach(r => {
      if (r.partNumber.startsWith('4441')) set.add('4441*');
      else if (r.partNumber.startsWith('995') || r.partNumber.startsWith('996') || r.partNumber.startsWith('994') || r.partNumber.startsWith('998')) set.add('995/996*');
      else if (r.partNumber.startsWith('GHD') || r.partNumber.startsWith('GHH')) set.add('GHD/GHH*');
      else if (r.partNumber.startsWith('S1A') || r.partNumber.startsWith('S1B')) set.add('S1*');
      else if (r.partNumber.startsWith('512') || r.partNumber.startsWith('514') || r.partNumber.startsWith('510')) set.add('510-514*');
      else if (r.partNumber.startsWith('AAV')) set.add('AAV*');
      else if (r.partNumber.startsWith('EAV')) set.add('EAV*');
      else if (r.partNumber.startsWith('HRB')) set.add('HRB*');
      else set.add('Other');
    });
    return Array.from(set);
  }, [data]);

  // Filter & Search Logic
  const filteredData = useMemo(() => {
    return data.filter(row => {
      // Search
      const searchLower = search.toLowerCase();
      const plantStr = (row.plantName || 'Naples 1100').toLowerCase();
      const partStr = row.partNumber.toLowerCase();
      const matchesSearch = partStr.includes(searchLower) || plantStr.includes(searchLower);
      if (!matchesSearch) return false;

      // Plant Filter
      if (selectedPlant !== 'ALL') {
        const rowPlant = row.plantName || 'Naples 1100';
        if (rowPlant !== selectedPlant) return false;
      }

      // Category
      if (selectedCategory !== 'ALL') {
        if (selectedCategory === '4441*' && !row.partNumber.startsWith('4441')) return false;
        if (selectedCategory === '995/996*' && !['995', '996', '994', '998'].some(p => row.partNumber.startsWith(p))) return false;
        if (selectedCategory === 'GHD/GHH*' && !['GHD', 'GHH'].some(p => row.partNumber.startsWith(p))) return false;
        if (selectedCategory === 'S1*' && !['S1A', 'S1B'].some(p => row.partNumber.startsWith(p))) return false;
        if (selectedCategory === '510-514*' && !['512', '514', '510'].some(p => row.partNumber.startsWith(p))) return false;
        if (selectedCategory === 'AAV*' && !row.partNumber.startsWith('AAV')) return false;
        if (selectedCategory === 'EAV*' && !row.partNumber.startsWith('EAV')) return false;
        if (selectedCategory === 'HRB*' && !row.partNumber.startsWith('HRB')) return false;
      }

      // Quick Filters
      const total = row.aug + row.sep + row.oct + row.nov + row.dec;
      if (quickFilter === 'active' && total === 0) return false;
      if (quickFilter === 'zero' && total > 0) return false;

      const pattern = getMaterialPattern(row);
      if (quickFilter === 'phase_in' && pattern.label !== 'Phase-In') return false;
      if (quickFilter === 'phase_out' && pattern.label !== 'Phase-Out') return false;
      if (quickFilter === 'volatility' && pattern.label !== 'High Volatility') return false;

      return true;
    });
  }, [data, search, selectedPlant, selectedCategory, quickFilter]);

  // Sorting
  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      let valA: any = a[sortField as keyof ForecastRow];
      let valB: any = b[sortField as keyof ForecastRow];

      if (sortField === 'plantName') {
        valA = a.plantName || 'Naples 1100';
        valB = b.plantName || 'Naples 1100';
      } else if (sortField === 'total') {
        valA = a.aug + a.sep + a.oct + a.nov + a.dec;
        valB = b.aug + b.sep + b.oct + b.nov + b.dec;
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortField, sortAsc]);

  // Pagination
  const totalPages = Math.ceil(sortedData.length / pageSize) || 1;
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, currentPage, pageSize]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleStartEdit = (row: ForecastRow) => {
    setEditingId(row.id);
    setEditForm({ ...row });
  };

  const handleSaveEdit = () => {
    if (editForm) {
      onUpdateRow(editForm);
      setEditingId(null);
      setEditForm(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  // Add Row State
  const [newPlantName, setNewPlantName] = useState('Naples 1100');
  const [newPartNumber, setNewPartNumber] = useState('');
  const [newAug, setNewAug] = useState(0);
  const [newSep, setNewSep] = useState(0);
  const [newOct, setNewOct] = useState(0);
  const [newNov, setNewNov] = useState(0);
  const [newDec, setNewDec] = useState(0);

  const handleCreateNewRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartNumber.trim()) return;

    const newRow: ForecastRow = {
      id: Date.now().toString(),
      plantName: newPlantName.trim() || 'Naples 1100',
      partNumber: newPartNumber.trim().toUpperCase(),
      aug: Number(newAug) || 0,
      sep: Number(newSep) || 0,
      oct: Number(newOct) || 0,
      nov: Number(newNov) || 0,
      dec: Number(newDec) || 0,
    };

    onAddRow(newRow);
    setNewPartNumber('');
    setNewAug(0);
    setNewSep(0);
    setNewOct(0);
    setNewNov(0);
    setNewDec(0);
    setIsAddModalOpen(false);
  };

  return (
    <div id="data-table-section" className="bg-[#16191F] rounded-xl p-5 border border-slate-800 shadow-sm my-6">
      {/* Table Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-light text-white flex items-center gap-2">
            <TableIcon className="w-5 h-5 text-indigo-400" />
            {t('dataTableTitle')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            View, search, edit, or add material demand forecast values in real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => {
              const parts: string[] = [];
              if (selectedPlant !== 'ALL') parts.push(selectedPlant);
              if (selectedCategory !== 'ALL') parts.push(selectedCategory);
              if (quickFilter !== 'all') parts.push(quickFilter);
              exportFilteredTableExcel(
                sortedData,
                monthLabels,
                forecastName,
                parts.join('_'),
                language
              );
            }}
            className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
            title={language === 'bg' ? 'Експорт само на показаните (филтрирани) редове в Excel' : 'Export filtered table rows to Excel'}
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
            {language === 'bg'
              ? `Експорт таблица (${sortedData.length})`
              : `Export Table (${sortedData.length})`}
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1" />
            {t('addRow')}
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-5 bg-[#1A1D23] p-3 rounded-xl border border-slate-800 text-xs">
        {/* Search */}
        <div className="md:col-span-3 relative">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input
            type="text"
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-3 py-1.5 bg-[#0F1115] border border-slate-800 text-slate-200 rounded-lg focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {/* Plant Filter */}
        <div className="md:col-span-2">
          <select
            value={selectedPlant}
            onChange={e => {
              setSelectedPlant(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full py-1.5 px-3 bg-[#0F1115] border border-slate-800 rounded-lg font-medium text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL" className="bg-[#16191F]">
              {language === 'bg' ? 'Всички Заводи/Клиенти' : 'All Plants / Customers'}
            </option>
            {plantNames.map(p => (
              <option key={p} value={p} className="bg-[#16191F]">
                {p}
              </option>
            ))}
          </select>
        </div>

        {/* Category Filter */}
        <div className="md:col-span-2">
          <select
            value={selectedCategory}
            onChange={e => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full py-1.5 px-3 bg-[#0F1115] border border-slate-800 rounded-lg font-medium text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="ALL" className="bg-[#16191F]">{t('allCategories')}</option>
            {categories.map(c => (
              <option key={c} value={c} className="bg-[#16191F]">
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Filter Buttons */}
        <div className="md:col-span-5 flex flex-wrap items-center gap-1">
          <button
            onClick={() => { setQuickFilter('all'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              quickFilter === 'all' ? 'bg-indigo-600 text-white font-bold' : 'bg-[#0F1115] text-slate-400 border border-slate-800 hover:text-white'
            }`}
          >
            {language === 'bg' ? `Всички (${data.length})` : `All (${data.length})`}
          </button>
          <button
            onClick={() => { setQuickFilter('active'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              quickFilter === 'active' ? 'bg-indigo-600 text-white font-bold' : 'bg-[#0F1115] text-slate-400 border border-slate-800 hover:text-white'
            }`}
          >
            {t('filterActive')}
          </button>
          <button
            onClick={() => { setQuickFilter('volatility'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              quickFilter === 'volatility' ? 'bg-indigo-600 text-white font-bold' : 'bg-[#0F1115] text-slate-400 border border-slate-800 hover:text-white'
            }`}
          >
            {t('filterVolatility')}
          </button>
          <button
            onClick={() => { setQuickFilter('phase_in'); setCurrentPage(1); }}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              quickFilter === 'phase_in' ? 'bg-indigo-600 text-white font-bold' : 'bg-[#0F1115] text-slate-400 border border-slate-800 hover:text-white'
            }`}
          >
            {t('filterPhaseIn')}
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-x-auto border border-slate-800 rounded-lg shadow-sm">
        <table className="min-w-full divide-y divide-slate-800/80 text-xs">
          <thead className="bg-[#1A1D23] text-slate-400 font-semibold uppercase tracking-wider">
            <tr>
              <th
                onClick={() => handleSort('plantName' as any)}
                className="px-3 py-3 text-left cursor-pointer hover:text-white"
              >
                <div className="flex items-center space-x-1">
                  <span>Plant Name</span>
                  {sortField === ('plantName' as any) && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th
                onClick={() => handleSort('partNumber')}
                className="px-3 py-3 text-left cursor-pointer hover:text-white"
              >
                <div className="flex items-center space-x-1">
                  <span>{t('partNumberCol')}</span>
                  {sortField === 'partNumber' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th onClick={() => handleSort('aug')} className="px-3 py-3 text-right cursor-pointer hover:text-white">
                <div className="flex items-center justify-end space-x-1">
                  <span>{monthLabels[0]}</span>
                  {sortField === 'aug' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th onClick={() => handleSort('sep')} className="px-3 py-3 text-right cursor-pointer hover:text-white">
                <div className="flex items-center justify-end space-x-1">
                  <span>{monthLabels[1]}</span>
                  {sortField === 'sep' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th onClick={() => handleSort('oct')} className="px-3 py-3 text-right cursor-pointer hover:text-white">
                <div className="flex items-center justify-end space-x-1">
                  <span>{monthLabels[2]}</span>
                  {sortField === 'oct' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th onClick={() => handleSort('nov')} className="px-3 py-3 text-right cursor-pointer hover:text-white">
                <div className="flex items-center justify-end space-x-1">
                  <span>{monthLabels[3]}</span>
                  {sortField === 'nov' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th onClick={() => handleSort('dec')} className="px-3 py-3 text-right cursor-pointer hover:text-white">
                <div className="flex items-center justify-end space-x-1">
                  <span>{monthLabels[4]}</span>
                  {sortField === 'dec' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th onClick={() => handleSort('total')} className="px-3 py-3 text-right cursor-pointer hover:text-white">
                <div className="flex items-center justify-end space-x-1 font-bold text-indigo-400">
                  <span>{t('totalCol')}</span>
                  {sortField === 'total' && (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                </div>
              </th>

              <th className="px-3 py-3 text-left">{t('patternCol')}</th>
              <th className="px-3 py-3 text-center">{t('actionsCol')}</th>
            </tr>
          </thead>

          <tbody className="bg-[#16191F] divide-y divide-slate-800/80 font-mono">
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-slate-500 font-sans italic">
                  {t('noDataFound')}
                </td>
              </tr>
            ) : (
              paginatedData.map(row => {
                const isEditing = editingId === row.id;
                const total = row.aug + row.sep + row.oct + row.nov + row.dec;
                const pattern = getMaterialPattern(row);

                return (
                  <tr key={row.id} className="hover:bg-indigo-950/20 transition-colors">
                    {/* Plant Name */}
                    <td className="px-3 py-2.5 font-medium text-slate-400">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editForm?.plantName || 'Naples 1100'}
                          onChange={e => setEditForm(prev => prev ? { ...prev, plantName: e.target.value } : null)}
                          className="w-full px-2 py-1 bg-[#0F1115] border border-indigo-500 rounded text-xs font-mono text-white"
                        />
                      ) : (
                        row.plantName || 'Naples 1100'
                      )}
                    </td>

                    {/* Part Number */}
                    <td className="px-3 py-2.5 font-bold text-indigo-300">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editForm?.partNumber || ''}
                          onChange={e => setEditForm(prev => prev ? { ...prev, partNumber: e.target.value } : null)}
                          className="w-full px-2 py-1 bg-[#0F1115] border border-indigo-500 rounded text-xs font-mono font-bold text-white"
                        />
                      ) : (
                        row.partNumber
                      )}
                    </td>

                    {/* AUG */}
                    <td className="px-3 py-2.5 text-right font-medium text-slate-200">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm?.aug || 0}
                          onChange={e => setEditForm(prev => prev ? { ...prev, aug: Number(e.target.value) } : null)}
                          className="w-20 px-1 py-0.5 text-right bg-[#0F1115] border border-indigo-500 rounded text-xs text-white"
                        />
                      ) : (
                        formatNumber(row.aug)
                      )}
                    </td>

                    {/* SEP */}
                    <td className="px-3 py-2.5 text-right font-medium text-slate-200">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm?.sep || 0}
                          onChange={e => setEditForm(prev => prev ? { ...prev, sep: Number(e.target.value) } : null)}
                          className="w-20 px-1 py-0.5 text-right bg-[#0F1115] border border-indigo-500 rounded text-xs text-white"
                        />
                      ) : (
                        formatNumber(row.sep)
                      )}
                    </td>

                    {/* OCT */}
                    <td className="px-3 py-2.5 text-right font-medium text-slate-200">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm?.oct || 0}
                          onChange={e => setEditForm(prev => prev ? { ...prev, oct: Number(e.target.value) } : null)}
                          className="w-20 px-1 py-0.5 text-right bg-[#0F1115] border border-indigo-500 rounded text-xs text-white"
                        />
                      ) : (
                        formatNumber(row.oct)
                      )}
                    </td>

                    {/* NOV */}
                    <td className="px-3 py-2.5 text-right font-medium text-slate-200">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm?.nov || 0}
                          onChange={e => setEditForm(prev => prev ? { ...prev, nov: Number(e.target.value) } : null)}
                          className="w-20 px-1 py-0.5 text-right bg-[#0F1115] border border-indigo-500 rounded text-xs text-white"
                        />
                      ) : (
                        formatNumber(row.nov)
                      )}
                    </td>

                    {/* DEC */}
                    <td className="px-3 py-2.5 text-right font-medium text-slate-200">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm?.dec || 0}
                          onChange={e => setEditForm(prev => prev ? { ...prev, dec: Number(e.target.value) } : null)}
                          className="w-20 px-1 py-0.5 text-right bg-[#0F1115] border border-indigo-500 rounded text-xs text-white"
                        />
                      ) : (
                        formatNumber(row.dec)
                      )}
                    </td>

                    {/* Total */}
                    <td className="px-3 py-2.5 text-right font-bold text-indigo-400">
                      {formatNumber(total)}
                    </td>

                    {/* Pattern Badge */}
                    <td className="px-3 py-2.5 font-sans">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${pattern.badgeColor}`}>
                        {pattern.label}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-3 py-2.5 text-center font-sans">
                      {isEditing ? (
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={handleSaveEdit}
                            className="p-1 text-emerald-400 hover:bg-emerald-950/50 rounded transition-colors cursor-pointer"
                            title="Save"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="p-1 text-slate-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            title="Cancel"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => handleStartEdit(row)}
                            className="p-1 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            title={t('editRow')}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteRow(row.id)}
                            className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-950/50 rounded transition-colors cursor-pointer"
                            title={t('deleteRow')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 text-xs text-slate-400">
        <div>
          Showing {paginatedData.length ? (currentPage - 1) * pageSize + 1 : 0} to{' '}
          {Math.min(currentPage * pageSize, sortedData.length)} of {sortedData.length} items
        </div>

        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1">
            <span>Per page:</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="py-1 px-2 border border-slate-800 bg-[#0F1115] text-slate-200 rounded font-medium"
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center space-x-1">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-slate-800 rounded bg-[#1A1D23] font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="font-bold text-slate-200">
              {currentPage} / {totalPages}
            </span>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 border border-slate-800 rounded bg-[#1A1D23] font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add New Row Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#16191F] rounded-xl shadow-2xl border border-slate-800 max-w-md w-full p-6 text-slate-200">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-800">
              <h3 className="font-bold text-white text-base">{t('addRow')}</h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewRow} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-400 mb-1">
                    Plant Name:
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Naples 1100"
                    value={newPlantName}
                    onChange={e => setNewPlantName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-[#0F1115] border border-slate-800 rounded-lg font-mono text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-400 mb-1">
                    Material / Part Number:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. S1A99999"
                    value={newPartNumber}
                    onChange={e => setNewPartNumber(e.target.value)}
                    className="w-full px-3 py-1.5 bg-[#0F1115] border border-slate-800 rounded-lg font-mono font-bold text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">{monthLabels[0]}:</label>
                  <input
                    type="number"
                    value={newAug}
                    onChange={e => setNewAug(Number(e.target.value))}
                    className="w-full px-2 py-1 bg-[#0F1115] border border-slate-800 rounded text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">{monthLabels[1]}:</label>
                  <input
                    type="number"
                    value={newSep}
                    onChange={e => setNewSep(Number(e.target.value))}
                    className="w-full px-2 py-1 bg-[#0F1115] border border-slate-800 rounded text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">{monthLabels[2]}:</label>
                  <input
                    type="number"
                    value={newOct}
                    onChange={e => setNewOct(Number(e.target.value))}
                    className="w-full px-2 py-1 bg-[#0F1115] border border-slate-800 rounded text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">{monthLabels[3]}:</label>
                  <input
                    type="number"
                    value={newNov}
                    onChange={e => setNewNov(Number(e.target.value))}
                    className="w-full px-2 py-1 bg-[#0F1115] border border-slate-800 rounded text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">{monthLabels[4]}:</label>
                <input
                  type="number"
                  value={newDec}
                  onChange={e => setNewDec(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-[#0F1115] border border-slate-800 rounded text-white font-mono"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-800 mt-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 border border-slate-800 bg-[#1A1D23] text-slate-300 rounded-lg font-medium hover:bg-slate-800 cursor-pointer"
                >
                  {t('cancelRow')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-500 cursor-pointer"
                >
                  {t('saveRow')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
