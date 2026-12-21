import React, { useState } from 'react';
import { ForecastSnapshot, Language } from '../types';
import { calculateMonthlyTotals, formatNumber } from '../utils/waterfallUtils';
import {
  History,
  Trash2,
  Edit2,
  Check,
  X,
  FileSpreadsheet,
  Plus,
  Clock,
} from 'lucide-react';

interface ForecastHistoryBarProps {
  snapshots: ForecastSnapshot[];
  activeSnapshotId: string;
  language: Language;
  onSelectSnapshot: (id: string) => void;
  onRenameSnapshot: (id: string, newName: string) => void;
  onDeleteSnapshot: (id: string) => void;
  onOpenUpload: () => void;
}

export const ForecastHistoryBar: React.FC<ForecastHistoryBarProps> = ({
  snapshots,
  activeSnapshotId,
  language,
  onSelectSnapshot,
  onRenameSnapshot,
  onDeleteSnapshot,
  onOpenUpload,
}) => {
  const isBg = language === 'bg';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const formatTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString(isBg ? 'bg-BG' : 'en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const handleStartRename = (snap: ForecastSnapshot, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(snap.id);
    setDraftName(snap.name);
  };

  const handleConfirmRename = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (draftName.trim()) {
      onRenameSnapshot(id, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <section className="bg-[#16191F] rounded-xl p-4 border border-slate-800 shadow-sm mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">
            {isBg ? 'Запазени прогнози (файлове)' : 'Saved Forecasts (Files)'}
          </h2>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {snapshots.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 mr-1" />
          {isBg ? 'Качи нов файл (.xlsx)' : 'Upload New File (.xlsx)'}
        </button>
      </div>

      {/* Horizontal scrollable list of saved forecast files */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {snapshots.map(snap => {
          const isActive = snap.id === activeSnapshotId;
          const { grandTotal } = calculateMonthlyTotals(snap.rows);

          return (
            <div
              key={snap.id}
              onClick={() => onSelectSnapshot(snap.id)}
              className={`min-w-[235px] max-w-[280px] flex-shrink-0 rounded-xl p-3 border transition-all cursor-pointer ${
                isActive
                  ? 'bg-indigo-950/35 border-indigo-500/70 shadow-sm'
                  : 'bg-[#0F1115] border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Top row: Name + actions */}
              <div className="flex items-start justify-between gap-2 mb-1.5">
                {editingId === snap.id ? (
                  <div
                    className="flex items-center gap-1 flex-1"
                    onClick={e => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={draftName}
                      onChange={e => setDraftName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && draftName.trim()) {
                          onRenameSnapshot(snap.id, draftName.trim());
                          setEditingId(null);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      className="w-full px-2 py-0.5 text-xs bg-[#16191F] border border-indigo-500 rounded text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={e => handleConfirmRename(snap.id, e)}
                      className="p-1 text-emerald-400 hover:bg-slate-800 rounded cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setEditingId(null);
                      }}
                      className="p-1 text-slate-400 hover:bg-slate-800 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileSpreadsheet
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        isActive ? 'text-indigo-400' : 'text-slate-500'
                      }`}
                    />
                    <span
                      className="text-xs font-semibold text-white truncate"
                      title={snap.name}
                    >
                      {snap.name}
                    </span>
                  </div>
                )}

                {editingId !== snap.id && (
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={e => handleStartRename(snap, e)}
                      className="p-1 text-slate-500 hover:text-indigo-300 rounded cursor-pointer"
                      title={isBg ? 'Преименувай' : 'Rename'}
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    {snapshots.length > 1 && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          onDeleteSnapshot(snap.id);
                        }}
                        className="p-1 text-slate-500 hover:text-rose-400 rounded cursor-pointer"
                        title={isBg ? 'Изтрий файла' : 'Delete file'}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Meta: Period + Volume */}
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>
                  {snap.monthLabels[0]} – {snap.monthLabels[4]}
                </span>
                <span className="font-mono text-slate-200 font-semibold">
                  {formatNumber(grandTotal)}
                </span>
              </div>

              {/* Bottom: Timestamp + Active badge */}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[10px]">
                <span className="text-slate-500 flex items-center gap-1 truncate">
                  <Clock className="w-3 h-3 flex-shrink-0" />
                  {formatTimestamp(snap.uploadedAt)}
                </span>

                {isActive ? (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30 flex-shrink-0">
                    {isBg ? 'Избран' : 'Selected'}
                  </span>
                ) : (
                  <span className="text-slate-500 flex-shrink-0">
                    {snap.rows.length} {isBg ? 'арт.' : 'SKUs'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
