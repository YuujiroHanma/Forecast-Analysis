import React from 'react';
import { DEFAULT_MONTH_LABELS, Language, MonthLabels } from '../types';
import { getTranslation } from '../utils/translations';
import {
  BarChart3,
  Sparkles,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Layers,
} from 'lucide-react';

interface HeaderProps {
  language: Language;
  monthLabels?: MonthLabels;
  onLanguageChange: (lang: Language) => void;
  onOpenAiSummary: () => void;
  onOpenImportModal: () => void;
  onExportCsv: () => void;
  onResetData: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  language,
  monthLabels = DEFAULT_MONTH_LABELS,
  onLanguageChange,
  onOpenAiSummary,
  onOpenImportModal,
  onExportCsv,
  onResetData,
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);

  return (
    <header className="bg-[#16191F] border-b border-slate-800 text-slate-200 sticky top-0 z-30 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          {/* Title & Badge */}
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-inner flex-shrink-0">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-light text-white tracking-tight">
                  {t('appTitle')}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  <Layers className="w-3 h-3 mr-1 text-indigo-400" /> {monthLabels[0]} – {monthLabels[4]}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('appSubtitle')}
              </p>
            </div>
          </div>

          {/* Controls & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Upload Excel Button (Primary action) */}
            <button
              id="import-csv-btn"
              onClick={onOpenImportModal}
              className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500 shadow-sm transition-all active:scale-95 cursor-pointer"
              title={language === 'bg' ? 'Качи прогноза от Excel (.xlsx, .xls)' : 'Upload Forecast from Excel (.xlsx, .xls)'}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-indigo-100" />
              {language === 'bg' ? 'Качи Excel (.xlsx)' : 'Upload Excel (.xlsx)'}
            </button>

            {/* Export Excel */}
            <button
              id="export-csv-btn"
              onClick={onExportCsv}
              className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer shadow-sm"
              title="Export to Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
              {t('exportExcel')}
            </button>

            {/* AI Insights Button */}
            <button
              id="ai-insights-btn"
              onClick={onOpenAiSummary}
              className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 shadow-sm transition-all transform active:scale-95 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
              {t('aiInsights')}
            </button>

            {/* Reset */}
            <button
              id="reset-data-btn"
              onClick={onResetData}
              className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1A1D23] hover:bg-rose-950/40 hover:text-rose-300 text-slate-400 border border-slate-800 transition-colors cursor-pointer"
              title="Reset Data"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1" />
              {t('resetData')}
            </button>

            {/* Language Switcher */}
            <div className="flex items-center bg-[#1A1D23] rounded-lg p-0.5 border border-slate-800">
              <button
                id="lang-bg-btn"
                onClick={() => onLanguageChange('bg')}
                className={`px-2 py-1 text-xs rounded font-medium transition-colors ${
                  language === 'bg'
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🇧🇬 BG
              </button>
              <button
                id="lang-en-btn"
                onClick={() => onLanguageChange('en')}
                className={`px-2 py-1 text-xs rounded font-medium transition-colors ${
                  language === 'en'
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🇬🇧 EN
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
