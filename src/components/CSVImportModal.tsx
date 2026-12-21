import React, { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { DEFAULT_MONTH_LABELS, ForecastRow, ImportMode, Language, MonthLabels } from '../types';
import { getTranslation } from '../utils/translations';
import { formatNumber } from '../utils/waterfallUtils';
import {
  buildForecastRowsFromSheet,
  ColumnMapping,
  downloadExcelTemplate,
  extractSheetData,
  ParsedSheetData,
  parseNumericCell,
} from '../utils/excelParser';
import {
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Download,
  ClipboardPaste,
  SlidersHorizontal,
  Table2,
  Tag,
} from 'lucide-react';

export interface ImportMetadata {
  snapshotName?: string;
  fileName?: string;
}

interface CSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (
    rows: ForecastRow[],
    mode: ImportMode,
    monthLabels?: MonthLabels,
    meta?: ImportMetadata
  ) => void;
  language: Language;
  currentMonthLabels?: MonthLabels;
}

export const CSVImportModal: React.FC<CSVImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  language,
  currentMonthLabels = DEFAULT_MONTH_LABELS,
}) => {
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(language, key);
  const isBg = language === 'bg';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<'file' | 'paste'>('file');
  const [isDragging, setIsDragging] = useState(false);

  // Excel workbook state
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [sheetData, setSheetData] = useState<ParsedSheetData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [snapshotName, setSnapshotName] = useState<string>('');
  const [showMapping, setShowMapping] = useState(false);

  // Paste tab state
  const [csvText, setCsvText] = useState('');

  // Shared state
  const [importMode, setImportMode] = useState<ImportMode>('new_version');
  const [updateMonthLabels, setUpdateMonthLabels] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const previewResult = useMemo(() => {
    if (!sheetData || !mapping) return null;
    try {
      return buildForecastRowsFromSheet(sheetData, mapping);
    } catch {
      return null;
    }
  }, [sheetData, mapping]);

  const totalPreviewVolume = useMemo(() => {
    if (!previewResult) return 0;
    return previewResult.rows.reduce((sum, r) => sum + r.aug + r.sep + r.oct + r.nov + r.dec, 0);
  }, [previewResult]);

  if (!isOpen) return null;

  const resetFileState = () => {
    setWorkbook(null);
    setSheetNames([]);
    setSelectedSheet('');
    setSheetData(null);
    setMapping(null);
    setFileName(null);
    setSnapshotName('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const loadWorkbookSheet = (wb: XLSX.WorkBook, name: string, customHeaderRow?: number) => {
    const parsed = extractSheetData(wb, name, customHeaderRow);
    setSelectedSheet(name);
    setSheetData(parsed);
    setMapping(parsed.suggestedMapping);
    setError(null);
  };

  const processUploadedFile = (file: File) => {
    setError(null);
    setFileName(file.name);
    const cleanedName = file.name.replace(/\.(xlsx|xls|xlsm|xlsb|csv|tsv|txt)$/i, '').trim();
    if (cleanedName) {
      setSnapshotName(cleanedName);
    }
    const lowerName = file.name.toLowerCase();
    const isSpreadsheet =
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.xlsm') ||
      lowerName.endsWith('.xlsb') ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.tsv');

    if (!isSpreadsheet && !lowerName.endsWith('.txt')) {
      setError(
        isBg
          ? 'Неподдържан формат. Качете Excel (.xlsx, .xls) или CSV файл.'
          : 'Unsupported file format. Please upload an Excel (.xlsx, .xls) or CSV file.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = evt => {
      try {
        const buffer = evt.target?.result;
        if (!buffer) {
          throw new Error('Empty file');
        }
        const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          setError(isBg ? 'Файлът не съдържа листове с данни.' : 'The Excel file contains no sheets.');
          return;
        }
        setWorkbook(wb);
        setSheetNames(wb.SheetNames);
        loadWorkbookSheet(wb, wb.SheetNames[0]);
      } catch {
        setError(
          isBg
            ? 'Грешка при четене на Excel файла. Проверете дали файлът не е защитен с парола или повреден.'
            : 'Error reading Excel file. Please verify the file is not password-protected or corrupted.'
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  const handleSheetChange = (nextSheet: string) => {
    if (!workbook) return;
    loadWorkbookSheet(workbook, nextSheet);
  };

  const handleHeaderRowChange = (rowIdx: number) => {
    if (!workbook || !selectedSheet) return;
    loadWorkbookSheet(workbook, selectedSheet, rowIdx);
  };

  const handleUpdateMonthCol = (monthIndex: number, colIndex: number) => {
    if (!mapping) return;
    const nextCols: [number, number, number, number, number] = [
      mapping.monthCols[0],
      mapping.monthCols[1],
      mapping.monthCols[2],
      mapping.monthCols[3],
      mapping.monthCols[4],
    ];
    nextCols[monthIndex] = colIndex;
    setMapping({ ...mapping, monthCols: nextCols });
  };

  const handleConfirmImport = () => {
    setError(null);

    if (activeTab === 'file') {
      if (!previewResult || previewResult.rows.length === 0) {
        setError(
          isBg
            ? 'Не бяха открити валидни редове с материали. Проверете избраните колони (Настройка на колони).'
            : 'No valid forecast rows detected. Check the column mapping settings.'
        );
        return;
      }

      const fallbackName =
        snapshotName.trim() ||
        (fileName ? fileName.replace(/\.(xlsx|xls|xlsm|xlsb|csv|tsv|txt)$/i, '') : '') ||
        (isBg
          ? `Прогноза ${new Date().toLocaleDateString('bg-BG')}`
          : `Forecast ${new Date().toLocaleDateString('en-GB')}`);

      onImport(
        previewResult.rows,
        importMode,
        updateMonthLabels ? previewResult.monthLabels : undefined,
        { snapshotName: fallbackName, fileName: fileName || undefined }
      );
      resetFileState();
      onClose();
      return;
    }

    // Paste tab import
    if (!csvText.trim()) {
      setError(
        isBg
          ? 'Моля, поставете таблични данни от Excel или CSV.'
          : 'Please paste spreadsheet rows from Excel or CSV.'
      );
      return;
    }

    try {
      const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
      const parsedRows: ForecastRow[] = [];
      let detectedLabels: MonthLabels | undefined;

      lines.forEach((line, idx) => {
        const parts = line.split(/\t|;|,/).map(p => p.trim().replace(/^["']|["']$/g, ''));
        if (
          idx === 0 &&
          (line.toLowerCase().includes('part') ||
            line.toLowerCase().includes('material') ||
            line.toLowerCase().includes('plant') ||
            line.toLowerCase().includes('customer') ||
            line.toLowerCase().includes('aug') ||
            line.toLowerCase().includes('авг'))
        ) {
          if (parts.length >= 7) {
            detectedLabels = [parts[2], parts[3], parts[4], parts[5], parts[6]];
          } else if (parts.length >= 6) {
            detectedLabels = [parts[1], parts[2], parts[3], parts[4], parts[5]];
          }
          return;
        }

        if (parts.length >= 7) {
          const plantName = parts[0];
          const partNumber = parts[1];
          if (partNumber) {
            parsedRows.push({
              id: `pasted-${Date.now()}-${idx}`,
              plantName: plantName || 'Default Plant',
              partNumber: partNumber.toUpperCase(),
              aug: parseNumericCell(parts[2]),
              sep: parseNumericCell(parts[3]),
              oct: parseNumericCell(parts[4]),
              nov: parseNumericCell(parts[5]),
              dec: parseNumericCell(parts[6]),
            });
          }
        } else if (parts.length >= 6) {
          const partNumber = parts[0];
          if (partNumber) {
            parsedRows.push({
              id: `pasted-${Date.now()}-${idx}`,
              plantName: 'Default Plant',
              partNumber: partNumber.toUpperCase(),
              aug: parseNumericCell(parts[1]),
              sep: parseNumericCell(parts[2]),
              oct: parseNumericCell(parts[3]),
              nov: parseNumericCell(parts[4]),
              dec: parseNumericCell(parts[5]),
            });
          }
        }
      });

      if (parsedRows.length === 0) {
        setError(
          isBg
            ? 'Не бяха намерени валидни редове. Формат: Завод, Материал, Месец1, Месец2, Месец3, Месец4, Месец5'
            : 'No valid forecast rows found. Format: PlantName, PartNumber, M1, M2, M3, M4, M5'
        );
        return;
      }

      const fallbackName =
        snapshotName.trim() ||
        (isBg
          ? `Прогноза ${new Date().toLocaleDateString('bg-BG')}`
          : `Forecast ${new Date().toLocaleDateString('en-GB')}`);

      onImport(
        parsedRows,
        importMode,
        updateMonthLabels ? detectedLabels : undefined,
        { snapshotName: fallbackName }
      );
      setCsvText('');
      setSnapshotName('');
      onClose();
    } catch {
      setError(isBg ? 'Грешка при обработката на данните.' : 'Failed to parse pasted rows.');
    }
  };

  const handleLoadSample = () => {
    setActiveTab('paste');
    setError(null);
    setCsvText(`Plant Name, Customer Part Number, ${currentMonthLabels.join(', ')}
Naples 1100, NEW_PART_101, 5000, 12000, 18000, 10000, 8000
Naples 1100, NEW_PART_102, 0, 4000, 8000, 12000, 16000
Naples 1100, NEW_PART_103, 15000, 10000, 5000, 0, 0`);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-[#16191F] text-slate-200 rounded-2xl shadow-2xl border border-slate-800 max-w-3xl w-full max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white text-base">
                {isBg ? 'Качване на Прогнози от Excel (.xlsx, .xls)' : 'Upload Forecast from Excel (.xlsx, .xls)'}
              </h3>
              <p className="text-xs text-slate-400">
                {isBg
                  ? 'Автоматично разпознаване на листове, колони и месеци + преглед преди импорт'
                  : 'Automatic sheet, column, and month detection with live preview before import'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4 overflow-y-auto flex-1 space-y-4">
          {/* Tabs + Template Button */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center bg-[#0F1115] p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('file');
                  setError(null);
                }}
                className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'file'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                {isBg ? 'Excel / CSV Файл' : 'Excel / CSV File'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('paste');
                  setError(null);
                }}
                className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'paste'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5 mr-1.5" />
                {isBg ? 'Постави от Excel (Copy/Paste)' : 'Paste from Excel'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => downloadExcelTemplate(currentMonthLabels)}
              className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              {isBg ? 'Свали Excel Шаблон (.xlsx)' : 'Download Excel Template (.xlsx)'}
            </button>
          </div>

          {/* Tab 1: Excel File Upload */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              {/* Drag & Drop Zone */}
              <div
                onDragOver={e => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer ${
                  isDragging
                    ? 'border-emerald-400 bg-emerald-500/10'
                    : fileName
                    ? 'border-emerald-500/40 bg-emerald-950/20 hover:border-emerald-400/60'
                    : 'border-slate-700 bg-[#0F1115] hover:border-indigo-500/60 hover:bg-[#13161C]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.xlsm,.xlsb,.csv,.tsv"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <div className="flex flex-col items-center space-y-2">
                  <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  {fileName ? (
                    <>
                      <div className="text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{fileName}</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {isBg
                          ? 'Кликнете или пуснете друг Excel файл, за да го смените'
                          : 'Click or drop another Excel file to replace'}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-semibold text-white">
                        {isBg
                          ? 'Провлачете Excel файл тук или кликнете за избор'
                          : 'Drag & drop an Excel file here, or click to browse'}
                      </div>
                      <p className="text-xs text-slate-500">
                        {isBg
                          ? 'Поддържа .xlsx, .xls, .xlsm, .csv (всички колони и месеци се разпознават автоматично)'
                          : 'Supports .xlsx, .xls, .xlsm, .csv (sheets, columns & month headers auto-detected)'}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Sheet & Column Mapping Bar */}
              {sheetData && mapping && (
                <div className="bg-[#0F1115] border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {/* Sheet selector if multiple sheets */}
                      {sheetNames.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400 font-medium">
                            {isBg ? 'Лист (Sheet):' : 'Sheet:'}
                          </span>
                          <select
                            value={selectedSheet}
                            onChange={e => handleSheetChange(e.target.value)}
                            className="bg-[#16191F] border border-slate-700 text-white rounded-lg px-2.5 py-1 text-xs font-medium focus:border-indigo-500 focus:outline-none"
                          >
                            {sheetNames.map(name => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                        <Table2 className="w-4 h-4" />
                        <span>
                          {previewResult?.rows.length || 0}{' '}
                          {isBg ? 'материала' : 'materials'}
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="text-slate-300 font-mono">
                          {formatNumber(totalPreviewVolume)} {isBg ? 'бр.' : 'units'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowMapping(prev => !prev)}
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          showMapping
                            ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-300'
                            : 'bg-[#16191F] border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 mr-1.5" />
                        {isBg ? 'Настройка на колони' : 'Map Columns'}
                      </button>

                      <button
                        type="button"
                        onClick={resetFileState}
                        className="text-xs text-slate-400 hover:text-rose-400 px-2 py-1 cursor-pointer"
                      >
                        {isBg ? 'Изчисти' : 'Clear'}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Column Mapping Controls */}
                  {showMapping && (
                    <div className="pt-3 border-t border-slate-800 space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-slate-400 mb-1">
                            {isBg ? 'Заглавен ред №' : 'Header Row #'}
                          </label>
                          <select
                            value={sheetData.headerRowIndex}
                            onChange={e => handleHeaderRowChange(Number(e.target.value))}
                            className="w-full bg-[#16191F] border border-slate-700 text-white rounded-lg px-2 py-1.5"
                          >
                            {Array.from({ length: Math.min(12, sheetData.rawRows.length) }).map((_, i) => (
                              <option key={i} value={i}>
                                {isBg ? `Ред ${i + 1}` : `Row ${i + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-slate-400 mb-1">
                            {isBg ? 'Завод / Клиент (по избор)' : 'Plant / Customer (Optional)'}
                          </label>
                          <select
                            value={mapping.plantCol}
                            onChange={e => setMapping({ ...mapping, plantCol: Number(e.target.value) })}
                            className="w-full bg-[#16191F] border border-slate-700 text-white rounded-lg px-2 py-1.5"
                          >
                            <option value={-1}>{isBg ? '— Без колона —' : '— None —'}</option>
                            {sheetData.headers.map((h, i) => (
                              <option key={i} value={i}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-indigo-300 font-semibold mb-1">
                            {isBg ? 'Материал / Номер *' : 'Part / Material Number *'}
                          </label>
                          <select
                            value={mapping.partCol}
                            onChange={e => setMapping({ ...mapping, partCol: Number(e.target.value) })}
                            className="w-full bg-[#16191F] border border-indigo-500/50 text-white rounded-lg px-2 py-1.5"
                          >
                            {sheetData.headers.map((h, i) => (
                              <option key={i} value={i}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {[0, 1, 2, 3, 4].map(mIdx => (
                          <div key={mIdx}>
                            <label className="block text-slate-400 mb-1">
                              {isBg ? `Месец ${mIdx + 1}` : `Month ${mIdx + 1}`}
                            </label>
                            <select
                              value={mapping.monthCols[mIdx]}
                              onChange={e => handleUpdateMonthCol(mIdx, Number(e.target.value))}
                              className="w-full bg-[#16191F] border border-slate-700 text-white rounded-lg px-2 py-1.5"
                            >
                              <option value={-1}>— 0 —</option>
                              {sheetData.headers.map((h, i) => (
                                <option key={i} value={i}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Live Preview Table */}
                  {previewResult && previewResult.rows.length > 0 && (
                    <div className="overflow-x-auto border border-slate-800 rounded-lg">
                      <table className="min-w-full text-[11px] divide-y divide-slate-800">
                        <thead className="bg-[#16191F] text-slate-400 uppercase">
                          <tr>
                            <th className="px-2.5 py-2 text-left">{isBg ? 'Завод' : 'Plant'}</th>
                            <th className="px-2.5 py-2 text-left text-indigo-300">{isBg ? 'Материал' : 'Part Number'}</th>
                            {previewResult.monthLabels.map((lbl, i) => (
                              <th key={i} className="px-2.5 py-2 text-right">
                                {lbl}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 font-mono">
                          {previewResult.rows.slice(0, 5).map(r => (
                            <tr key={r.id} className="hover:bg-slate-800/30">
                              <td className="px-2.5 py-1.5 text-slate-400">{r.plantName}</td>
                              <td className="px-2.5 py-1.5 text-indigo-300 font-semibold">{r.partNumber}</td>
                              <td className="px-2.5 py-1.5 text-right text-slate-200">{formatNumber(r.aug)}</td>
                              <td className="px-2.5 py-1.5 text-right text-slate-200">{formatNumber(r.sep)}</td>
                              <td className="px-2.5 py-1.5 text-right text-slate-200">{formatNumber(r.oct)}</td>
                              <td className="px-2.5 py-1.5 text-right text-slate-200">{formatNumber(r.nov)}</td>
                              <td className="px-2.5 py-1.5 text-right text-slate-200">{formatNumber(r.dec)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {previewResult.rows.length > 5 && (
                        <div className="px-3 py-1.5 bg-[#16191F] text-[11px] text-slate-500 border-t border-slate-800">
                          {isBg
                            ? `Показани са първите 5 от общо ${previewResult.rows.length} реда`
                            : `Showing first 5 of ${previewResult.rows.length} rows`}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Copy & Paste */}
          {activeTab === 'paste' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                {isBg
                  ? 'Копирайте редове директно от Excel (Ctrl+C) и ги поставете тук (Ctrl+V):'
                  : 'Copy rows directly from Excel (Ctrl+C) and paste them here (Ctrl+V):'}
              </p>
              <textarea
                rows={6}
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                placeholder={`Plant Name\tCustomer Part Number\t${currentMonthLabels.join('\t')}\nNaples 1100\tQGH56636\t700\t2100\t700\t2800\t2100\nNaples 1100\tS1A52484\t27072\t36864\t23040\t38016\t41472`}
                className="w-full p-3 text-xs bg-[#0F1115] border border-slate-700 rounded-xl font-mono text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {/* Import Options & Version Naming */}
          <div className="p-3.5 bg-[#0F1115] border border-slate-800 rounded-xl space-y-3 text-xs">
            <div className="space-y-2">
              <span className="font-semibold text-slate-300 block">
                {isBg ? 'Как да се запази прогнозата:' : 'How to save this forecast:'}
              </span>
              <div className="flex flex-col gap-2">
                <label className="flex items-center space-x-2 cursor-pointer text-white font-medium">
                  <input
                    type="radio"
                    name="importMode"
                    value="new_version"
                    checked={importMode === 'new_version'}
                    onChange={() => setImportMode('new_version')}
                    className="accent-indigo-500"
                  />
                  <span>
                    {isBg
                      ? 'Запази като нова версия (пази предишните и прави сравнение)'
                      : 'Save as a new version (keeps previous forecasts & auto-compares)'}
                  </span>
                </label>
                <div className="flex flex-wrap gap-4 pl-5 text-slate-400">
                  <label className="flex items-center space-x-1.5 cursor-pointer hover:text-slate-200">
                    <input
                      type="radio"
                      name="importMode"
                      value="append"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="accent-indigo-500"
                    />
                    <span>{isBg ? 'Прибави към текущата версия' : 'Append to current version'}</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer hover:text-slate-200">
                    <input
                      type="radio"
                      name="importMode"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="accent-indigo-500"
                    />
                    <span>{isBg ? 'Презапиши текущата версия' : 'Overwrite current version'}</span>
                  </label>
                </div>
              </div>
            </div>

            {importMode === 'new_version' && (
              <div className="pt-2 border-t border-slate-800/80">
                <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
                  <Tag className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{isBg ? 'Име на версията:' : 'Forecast Version Name:'}</span>
                </label>
                <input
                  type="text"
                  value={snapshotName}
                  onChange={e => setSnapshotName(e.target.value)}
                  placeholder={
                    isBg
                      ? 'напр. Прогноза Седмица 14 / Август v2'
                      : 'e.g. Forecast Week 14 / Aug v2'
                  }
                  className="w-full px-3 py-1.5 bg-[#16191F] border border-slate-700 rounded-lg text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <label className="flex items-center space-x-2 cursor-pointer text-slate-400 pt-2 border-t border-slate-800/80">
              <input
                type="checkbox"
                checked={updateMonthLabels}
                onChange={e => setUpdateMonthLabels(e.target.checked)}
                className="accent-emerald-500 rounded"
              />
              <span>
                {isBg
                  ? 'Използвай имената на месеците от Excel файла в графиките и таблицата'
                  : 'Update chart & table month headers from the uploaded Excel columns'}
              </span>
            </label>
          </div>

          {error && (
            <div className="p-3 bg-rose-950/50 border border-rose-800/70 text-rose-300 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={handleLoadSample}
            className="text-xs font-medium text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
          >
            {t('loadSample')}
          </button>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#1A1D23] hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              {t('cancelRow')}
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              className="inline-flex items-center px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              {activeTab === 'file' && previewResult
                ? isBg
                  ? `Импортирай ${previewResult.rows.length} реда`
                  : `Import ${previewResult.rows.length} Rows`
                : t('importButton')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
