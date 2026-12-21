/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { DEFAULT_MONTH_LABELS, ForecastRow, Language, MonthLabels } from './types';
import { INITIAL_FORECAST_DATA } from './data/forecastData';
import { Header } from './components/Header';
import { KPICards } from './components/KPICards';
import { OverallWaterfallChart } from './components/OverallWaterfallChart';
import { MoMVarianceDrilldown } from './components/MoMVarianceDrilldown';
import { SingleMaterialWaterfall } from './components/SingleMaterialWaterfall';
import { ForecastDataTable } from './components/ForecastDataTable';
import { AISummaryModal } from './components/AISummaryModal';
import { CSVImportModal } from './components/CSVImportModal';
import { CheckCircle2, X, AlertTriangle } from 'lucide-react';

const STORAGE_KEY = 'waterflow_forecast_data_v1';
const MONTHS_STORAGE_KEY = 'waterflow_month_labels_v1';
const LANG_STORAGE_KEY = 'waterflow_app_language';

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export default function App() {
  const [data, setData] = useState<ForecastRow[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved forecast data', e);
      }
    }
    return INITIAL_FORECAST_DATA;
  });

  const [monthLabels, setMonthLabels] = useState<MonthLabels>(() => {
    const saved = localStorage.getItem(MONTHS_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 5) {
          return parsed as MonthLabels;
        }
      } catch (e) {
        console.error('Failed to parse saved month labels', e);
      }
    }
    return DEFAULT_MONTH_LABELS;
  });

  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return (saved as Language) || 'bg';
  });

  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    localStorage.setItem(MONTHS_STORAGE_KEY, JSON.stringify(monthLabels));
  }, [monthLabels]);

  useEffect(() => {
    localStorage.setItem(LANG_STORAGE_KEY, language);
  }, [language]);

  useEffect(() => {
    if (!importNotice) return;
    const timer = window.setTimeout(() => setImportNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [importNotice]);

  const handleUpdateRow = (updated: ForecastRow) => {
    setData(prev => prev.map(r => (r.id === updated.id ? updated : r)));
  };

  const handleAddRow = (newRow: ForecastRow) => {
    setData(prev => [newRow, ...prev]);
  };

  const handleDeleteRow = (id: string) => {
    setConfirmDialog({
      title: language === 'bg' ? 'Изтриване на материал' : 'Delete Material',
      message:
        language === 'bg'
          ? 'Сигурни ли сте, че искате да изтриете този запис от прогнозата?'
          : 'Are you sure you want to delete this material forecast entry?',
      confirmLabel: language === 'bg' ? 'Изтрий' : 'Delete',
      onConfirm: () => {
        setData(prev => prev.filter(r => r.id !== id));
        setConfirmDialog(null);
      },
    });
  };

  const handleResetData = () => {
    setConfirmDialog({
      title: language === 'bg' ? 'Възстановяване на данните' : 'Reset Dataset',
      message:
        language === 'bg'
          ? 'Да се възстановят ли началните 77 материала и стандартните месеци (AUG-2026 – DEC-2026)?'
          : 'Reset dataset to the original 77 part numbers and default months (AUG-2026 – DEC-2026)?',
      confirmLabel: language === 'bg' ? 'Възстанови' : 'Reset',
      onConfirm: () => {
        setData(INITIAL_FORECAST_DATA);
        setMonthLabels(DEFAULT_MONTH_LABELS);
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(MONTHS_STORAGE_KEY);
        setConfirmDialog(null);
      },
    });
  };

  const handleImportCsv = (
    importedRows: ForecastRow[],
    mode: 'append' | 'replace' = 'replace',
    newMonthLabels?: MonthLabels
  ) => {
    if (mode === 'replace') {
      setData(importedRows);
    } else {
      setData(prev => [...prev, ...importedRows]);
    }
    if (newMonthLabels) {
      setMonthLabels(newMonthLabels);
    }
    setImportNotice(
      language === 'bg'
        ? `Успешно заредени ${importedRows.length} материала от Excel.`
        : `Successfully imported ${importedRows.length} materials from Excel.`
    );
  };

  const handleExportCsv = () => {
    const [m1, m2, m3, m4, m5] = monthLabels;
    const formattedData = data.map(r => ({
      'Plant Name': r.plantName || 'Naples 1100',
      'Customer Part Number (Material)': r.partNumber,
      [m1]: r.aug,
      [m2]: r.sep,
      [m3]: r.oct,
      [m4]: r.nov,
      [m5]: r.dec,
      'Total 5M Forecast': r.aug + r.sep + r.oct + r.nov + r.dec,
    }));

    const worksheet = XLSX.utils.json_to_sheet(formattedData);
    worksheet['!cols'] = [
      { wch: 18 },
      { wch: 30 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Waterflow Forecast');
    XLSX.writeFile(workbook, 'waterflow_forecast_analysis.xlsx');
  };

  const handleSelectWaterfallStep = (_stepIndex: number) => {
    const el = document.getElementById('mom-bridge-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1115] text-slate-300 font-sans antialiased pb-16">
      {/* Header */}
      <Header
        language={language}
        monthLabels={monthLabels}
        onLanguageChange={setLanguage}
        onOpenAiSummary={() => setIsAiModalOpen(true)}
        onOpenImportModal={() => setIsImportModalOpen(true)}
        onExportCsv={handleExportCsv}
        onResetData={handleResetData}
      />

      {/* Import Success Notice */}
      {importNotice && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs shadow-sm">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{importNotice}</span>
            </div>
            <button
              onClick={() => setImportNotice(null)}
              className="text-emerald-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        {/* Metric KPI Cards */}
        <KPICards data={data} language={language} monthLabels={monthLabels} />

        {/* Overall Waterfall Chart */}
        <OverallWaterfallChart
          data={data}
          language={language}
          monthLabels={monthLabels}
          onSelectStep={handleSelectWaterfallStep}
        />

        {/* Month-over-Month Variance Bridge */}
        <MoMVarianceDrilldown data={data} language={language} monthLabels={monthLabels} />

        {/* Single Material Waterfall Explorer */}
        <SingleMaterialWaterfall data={data} language={language} monthLabels={monthLabels} />

        {/* Interactive Master Data Table */}
        <ForecastDataTable
          data={data}
          language={language}
          monthLabels={monthLabels}
          onUpdateRow={handleUpdateRow}
          onAddRow={handleAddRow}
          onDeleteRow={handleDeleteRow}
        />
      </main>

      {/* AI Summary Modal */}
      <AISummaryModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        data={data}
        language={language}
        monthLabels={monthLabels}
      />

      {/* Excel / CSV Import Modal */}
      <CSVImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportCsv}
        language={language}
        currentMonthLabels={monthLabels}
      />

      {/* In-App Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#16191F] border border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6 text-slate-200">
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 flex-shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">{confirmDialog.title}</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#1A1D23] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg cursor-pointer"
              >
                {language === 'bg' ? 'Отказ' : 'Cancel'}
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className="px-4 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg cursor-pointer"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
