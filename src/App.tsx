/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  DEFAULT_MONTH_LABELS,
  ForecastRow,
  ForecastSnapshot,
  ImportMode,
  Language,
  MonthLabels,
} from './types';
import { INITIAL_FORECAST_DATA } from './data/forecastData';
import { Header } from './components/Header';
import { ForecastHistoryBar } from './components/ForecastHistoryBar';
import { ForecastComparison } from './components/ForecastComparison';
import { KPICards } from './components/KPICards';
import { OverallWaterfallChart } from './components/OverallWaterfallChart';
import { MoMVarianceDrilldown } from './components/MoMVarianceDrilldown';
import { SingleMaterialWaterfall } from './components/SingleMaterialWaterfall';
import { ForecastDataTable } from './components/ForecastDataTable';
import { AISummaryModal } from './components/AISummaryModal';
import { CSVImportModal, ImportMetadata } from './components/CSVImportModal';
import { CheckCircle2, X, AlertTriangle, GitCompareArrows } from 'lucide-react';

const LEGACY_DATA_KEY = 'waterflow_forecast_data_v1';
const LEGACY_MONTHS_KEY = 'waterflow_month_labels_v1';
const SNAPSHOTS_STORAGE_KEY = 'waterflow_forecast_snapshots_v1';
const ACTIVE_SNAPSHOT_KEY = 'waterflow_active_snapshot_v1';
const COMPARE_BASE_KEY = 'waterflow_compare_base_v1';
const LANG_STORAGE_KEY = 'waterflow_app_language';

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

function createInitialBaselineSnapshot(lang: Language): ForecastSnapshot {
  return {
    id: 'baseline-default',
    name: lang === 'bg' ? 'Базова прогноза (77 артикула)' : 'Baseline Forecast (77 SKUs)',
    uploadedAt: new Date().toISOString(),
    monthLabels: DEFAULT_MONTH_LABELS,
    rows: INITIAL_FORECAST_DATA,
    isBaselineDefault: true,
  };
}

function loadInitialSnapshots(lang: Language): ForecastSnapshot[] {
  try {
    const saved = localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as ForecastSnapshot[];
      }
    }

    // Migrate legacy single-dataset storage if present
    const legacyRowsRaw = localStorage.getItem(LEGACY_DATA_KEY);
    if (legacyRowsRaw) {
      const legacyRows = JSON.parse(legacyRowsRaw) as ForecastRow[];
      let legacyMonths: MonthLabels = DEFAULT_MONTH_LABELS;
      const legacyMonthsRaw = localStorage.getItem(LEGACY_MONTHS_KEY);
      if (legacyMonthsRaw) {
        const parsedMonths = JSON.parse(legacyMonthsRaw);
        if (Array.isArray(parsedMonths) && parsedMonths.length === 5) {
          legacyMonths = parsedMonths as MonthLabels;
        }
      }
      if (Array.isArray(legacyRows) && legacyRows.length > 0) {
        return [
          {
            id: 'migrated-initial',
            name: lang === 'bg' ? 'Запазена прогноза #1' : 'Saved Forecast #1',
            uploadedAt: new Date().toISOString(),
            monthLabels: legacyMonths,
            rows: legacyRows,
          },
        ];
      }
    }
  } catch (e) {
    console.error('Failed to load forecast snapshots', e);
  }

  return [createInitialBaselineSnapshot(lang)];
}

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return (saved as Language) || 'bg';
  });

  const [snapshots, setSnapshots] = useState<ForecastSnapshot[]>(() =>
    loadInitialSnapshots(language)
  );

  const [activeSnapshotId, setActiveSnapshotId] = useState<string>(() => {
    const savedId = localStorage.getItem(ACTIVE_SNAPSHOT_KEY);
    if (savedId && snapshots.some(s => s.id === savedId)) {
      return savedId;
    }
    return snapshots[0]?.id || 'baseline-default';
  });

  const [compareBaseId, setCompareBaseId] = useState<string | null>(() => {
    const savedBase = localStorage.getItem(COMPARE_BASE_KEY);
    if (savedBase && snapshots.some(s => s.id === savedBase)) {
      return savedBase;
    }
    return snapshots[1]?.id || null;
  });

  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<{ text: string; showCompareBtn?: boolean } | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const activeSnapshot = useMemo(() => {
    return snapshots.find(s => s.id === activeSnapshotId) || snapshots[0];
  }, [snapshots, activeSnapshotId]);

  const data = activeSnapshot?.rows || [];
  const monthLabels = activeSnapshot?.monthLabels || DEFAULT_MONTH_LABELS;

  // Keep activeSnapshotId & compareBaseId valid if snapshots list changes
  useEffect(() => {
    if (!snapshots.some(s => s.id === activeSnapshotId) && snapshots[0]) {
      setActiveSnapshotId(snapshots[0].id);
    }
    if (snapshots.length >= 2) {
      if (!compareBaseId || compareBaseId === activeSnapshotId || !snapshots.some(s => s.id === compareBaseId)) {
        const fallback = snapshots.find(s => s.id !== activeSnapshotId);
        if (fallback) setCompareBaseId(fallback.id);
      }
    } else if (compareBaseId !== null) {
      setCompareBaseId(null);
    }
  }, [snapshots, activeSnapshotId, compareBaseId]);

  // Persist snapshots safely
  useEffect(() => {
    try {
      localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(snapshots));
      setStorageWarning(null);
    } catch (e) {
      console.error('Failed to persist forecast snapshots', e);
      setStorageWarning(
        language === 'bg'
          ? 'Локалната памет на браузъра е почти пълна. Изтрийте по-стари версии от историята, за да се запазват новите прогнози.'
          : 'Browser local storage is nearly full. Delete older forecast versions from history to keep saving new uploads.'
      );
    }
  }, [snapshots, language]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_SNAPSHOT_KEY, activeSnapshotId);
      if (compareBaseId) {
        localStorage.setItem(COMPARE_BASE_KEY, compareBaseId);
      } else {
        localStorage.removeItem(COMPARE_BASE_KEY);
      }
    } catch {
      // Ignore storage quota errors on small key
    }
  }, [activeSnapshotId, compareBaseId]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ignore
    }
  }, [language]);

  useEffect(() => {
    if (!importNotice) return;
    const timer = window.setTimeout(() => setImportNotice(null), 7000);
    return () => window.clearTimeout(timer);
  }, [importNotice]);

  const updateActiveSnapshotRows = (updater: (rows: ForecastRow[]) => ForecastRow[]) => {
    setSnapshots(prev =>
      prev.map(snap =>
        snap.id === activeSnapshot.id ? { ...snap, rows: updater(snap.rows) } : snap
      )
    );
  };

  const handleUpdateRow = (updated: ForecastRow) => {
    updateActiveSnapshotRows(rows => rows.map(r => (r.id === updated.id ? updated : r)));
  };

  const handleAddRow = (newRow: ForecastRow) => {
    updateActiveSnapshotRows(rows => [newRow, ...rows]);
  };

  const handleDeleteRow = (id: string) => {
    setConfirmDialog({
      title: language === 'bg' ? 'Изтриване на материал' : 'Delete Material',
      message:
        language === 'bg'
          ? 'Сигурни ли сте, че искате да изтриете този запис от текущата прогноза?'
          : 'Are you sure you want to delete this material entry from the active forecast?',
      confirmLabel: language === 'bg' ? 'Изтрий' : 'Delete',
      onConfirm: () => {
        updateActiveSnapshotRows(rows => rows.filter(r => r.id !== id));
        setConfirmDialog(null);
      },
    });
  };

  const handleDeleteSnapshot = (id: string) => {
    const target = snapshots.find(s => s.id === id);
    if (!target || snapshots.length <= 1) return;

    setConfirmDialog({
      title: language === 'bg' ? 'Изтриване на версия' : 'Delete Forecast Version',
      message:
        language === 'bg'
          ? `Сигурни ли сте, че искате да изтриете "${target.name}" от историята?`
          : `Are you sure you want to delete "${target.name}" from saved forecast history?`,
      confirmLabel: language === 'bg' ? 'Изтрий' : 'Delete',
      onConfirm: () => {
        const remaining = snapshots.filter(s => s.id !== id);
        setSnapshots(remaining);
        if (activeSnapshotId === id && remaining[0]) {
          setActiveSnapshotId(remaining[0].id);
        }
        if (compareBaseId === id) {
          const nextBase = remaining.find(s => s.id !== (activeSnapshotId === id ? remaining[0]?.id : activeSnapshotId));
          setCompareBaseId(nextBase?.id || null);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleRenameSnapshot = (id: string, newName: string) => {
    setSnapshots(prev =>
      prev.map(snap => (snap.id === id ? { ...snap, name: newName } : snap))
    );
  };

  const handleSelectSnapshot = (id: string) => {
    if (id === activeSnapshotId) return;
    const prevActive = activeSnapshotId;
    setActiveSnapshotId(id);
    if (compareBaseId === id) {
      setCompareBaseId(prevActive);
    }
  };

  const handleResetData = () => {
    setConfirmDialog({
      title: language === 'bg' ? 'Възстановяване на данните' : 'Reset All Data',
      message:
        language === 'bg'
          ? 'Да се изчисти ли историята и да се възстанови началната базова прогноза (77 материала)?'
          : 'Clear saved forecast history and reset to the initial 77-material baseline?',
      confirmLabel: language === 'bg' ? 'Възстанови' : 'Reset',
      onConfirm: () => {
        const fresh = createInitialBaselineSnapshot(language);
        setSnapshots([fresh]);
        setActiveSnapshotId(fresh.id);
        setCompareBaseId(null);
        localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
        localStorage.removeItem(LEGACY_DATA_KEY);
        localStorage.removeItem(LEGACY_MONTHS_KEY);
        setConfirmDialog(null);
      },
    });
  };

  const handleImportCsv = (
    importedRows: ForecastRow[],
    mode: ImportMode = 'new_version',
    newMonthLabels?: MonthLabels,
    meta?: ImportMetadata
  ) => {
    if (mode === 'new_version') {
      const previousActiveId = activeSnapshot?.id || null;
      const nextId = `snap-${Date.now()}`;
      const newSnapshot: ForecastSnapshot = {
        id: nextId,
        name:
          meta?.snapshotName ||
          (language === 'bg'
            ? `Прогноза #${snapshots.length + 1}`
            : `Forecast #${snapshots.length + 1}`),
        fileName: meta?.fileName,
        uploadedAt: new Date().toISOString(),
        monthLabels: newMonthLabels || monthLabels,
        rows: importedRows,
      };

      setSnapshots(prev => [newSnapshot, ...prev]);
      setActiveSnapshotId(nextId);
      if (previousActiveId) {
        setCompareBaseId(previousActiveId);
      }

      setImportNotice({
        text:
          language === 'bg'
            ? `Запазена нова версия "${newSnapshot.name}" (${importedRows.length} материала). Автоматично сравнена с предишната прогноза.`
            : `Saved new version "${newSnapshot.name}" (${importedRows.length} materials). Automatically compared against previous forecast.`,
        showCompareBtn: true,
      });
      return;
    }

    if (mode === 'replace') {
      setSnapshots(prev =>
        prev.map(snap =>
          snap.id === activeSnapshot.id
            ? {
                ...snap,
                rows: importedRows,
                monthLabels: newMonthLabels || snap.monthLabels,
                uploadedAt: new Date().toISOString(),
              }
            : snap
        )
      );
    } else {
      setSnapshots(prev =>
        prev.map(snap =>
          snap.id === activeSnapshot.id
            ? {
                ...snap,
                rows: [...snap.rows, ...importedRows],
                monthLabels: newMonthLabels || snap.monthLabels,
              }
            : snap
        )
      );
    }

    setImportNotice({
      text:
        language === 'bg'
          ? `Успешно заредени ${importedRows.length} материала в "${activeSnapshot.name}".`
          : `Successfully imported ${importedRows.length} materials into "${activeSnapshot.name}".`,
    });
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
    const safeName = (activeSnapshot?.name || 'waterflow_forecast')
      .replace(/[^a-zA-Z0-9а-яА-Я_-]+/g, '_')
      .slice(0, 40);
    XLSX.writeFile(workbook, `${safeName}.xlsx`);
  };

  const handleSelectWaterfallStep = (_stepIndex: number) => {
    const el = document.getElementById('mom-bridge-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleJumpToComparison = () => {
    const el = document.getElementById('forecast-comparison-section');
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
          <div className="bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>{importNotice.text}</span>
            </div>
            <div className="flex items-center gap-2">
              {importNotice.showCompareBtn && snapshots.length >= 2 && (
                <button
                  onClick={handleJumpToComparison}
                  className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                >
                  <GitCompareArrows className="w-3.5 h-3.5 mr-1" />
                  {language === 'bg' ? 'Към сравнението' : 'Go to Comparison'}
                </button>
              )}
              <button
                onClick={() => setImportNotice(null)}
                className="text-emerald-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Storage Quota Warning */}
      {storageWarning && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3">
          <div className="bg-amber-950/60 border border-amber-700/60 text-amber-200 px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>{storageWarning}</span>
          </div>
        </div>
      )}

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        {/* Saved Forecast Versions History Bar */}
        <ForecastHistoryBar
          snapshots={snapshots}
          activeSnapshotId={activeSnapshot?.id || ''}
          compareBaseId={compareBaseId}
          language={language}
          onSelectSnapshot={handleSelectSnapshot}
          onSetCompareBase={setCompareBaseId}
          onRenameSnapshot={handleRenameSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onOpenUpload={() => setIsImportModalOpen(true)}
          onJumpToComparison={handleJumpToComparison}
        />

        {/* Metric KPI Cards */}
        <KPICards data={data} language={language} monthLabels={monthLabels} />

        {/* Forecast-to-Forecast Version Comparison */}
        <ForecastComparison
          snapshots={snapshots}
          baseId={compareBaseId}
          currentId={activeSnapshot?.id || ''}
          language={language}
          onChangeBaseId={setCompareBaseId}
          onChangeCurrentId={handleSelectSnapshot}
          onOpenUpload={() => setIsImportModalOpen(true)}
        />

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
