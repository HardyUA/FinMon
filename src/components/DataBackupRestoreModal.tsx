import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Download,
  Upload,
  History,
  FileJson,
  FileSpreadsheet,
  Copy,
  Check,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Plus,
  Trash2,
  Calendar,
  Sparkles,
  ArrowRight,
  Database,
  ArrowUpDown,
  Lock,
} from 'lucide-react';
import {
  FinmonBackupData,
  FinmonBackupFile,
  RecoverySnapshot,
  SnapshotTrigger,
} from '../types/backup';
import {
  exportBackupJson,
  generateStatisticsCsv,
  triggerFileDownload,
  validateAndParseBackupJson,
  formatSnapshotDate,
  getStoredRecoverySnapshots,
  saveRecoverySnapshot,
  deleteRecoverySnapshot,
  clearAllRecoverySnapshots,
} from '../utils/backupManager';
import { formatUah, formatUsd } from '../utils/finance';

interface DataBackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentData: FinmonBackupData;
  netWorthUah: number;
  netWorthUsd: number;
  cushionBalance: number;
  onRestoreData: (restoredData: FinmonBackupData, sourceTitle: string) => void;
  initialTab?: 'export' | 'import' | 'history';
}

export const DataBackupRestoreModal: React.FC<DataBackupRestoreModalProps> = ({
  isOpen,
  onClose,
  currentData,
  netWorthUah,
  netWorthUsd,
  cushionBalance,
  onRestoreData,
  initialTab = 'export',
}) => {
  const [activeTab, setActiveTab] = useState<'export' | 'import' | 'history'>(initialTab);
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>([]);
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedCsv, setCopiedCsv] = useState(false);

  // Manual snapshot creation state
  const [manualTitle, setManualTitle] = useState('');
  const [snapshotCreatedNotice, setSnapshotCreatedNotice] = useState(false);

  // Import state
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [isManualInputMode, setIsManualInputMode] = useState(false);
  const [parsedImportFile, setParsedImportFile] = useState<FinmonBackupFile | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [autoBackupBeforeImport, setAutoBackupBeforeImport] = useState(true);
  const [restoreConfirmId, setRestoreConfirmId] = useState<string | null>(null);
  const [importSuccessNotice, setImportSuccessNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load snapshots when modal opens
  useEffect(() => {
    if (isOpen) {
      setSnapshots(getStoredRecoverySnapshots());
      setImportError(null);
      setParsedImportFile(null);
      setRawJsonInput('');
      setRestoreConfirmId(null);
      setImportSuccessNotice(false);
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const refreshSnapshots = () => {
    setSnapshots(getStoredRecoverySnapshots());
  };

  const handleCreateManualSnapshot = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const title = manualTitle.trim() || `Ручная точка от ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    saveRecoverySnapshot(title, 'manual', currentData, { netWorthUah, netWorthUsd });
    setManualTitle('');
    refreshSnapshots();
    setSnapshotCreatedNotice(true);
    setTimeout(() => setSnapshotCreatedNotice(false), 3000);
  };

  const handleDeleteSnapshot = (id: string) => {
    const updated = deleteRecoverySnapshot(id);
    setSnapshots(updated);
  };

  const handleClearAllSnapshots = () => {
    if (window.confirm('Точно удалить все точки восстановления? Это действие нельзя отменить.')) {
      clearAllRecoverySnapshots();
      setSnapshots([]);
    }
  };

  const handleExecuteRestoreSnapshot = (snap: RecoverySnapshot) => {
    // 1. Auto backup current state before restoring
    saveRecoverySnapshot(
      `Автобэкап перед откатом к: ${snap.title}`,
      'before_mutation',
      currentData,
      { netWorthUah, netWorthUsd }
    );

    // 2. Restore data
    onRestoreData(snap.data, snap.title);
    setRestoreConfirmId(null);
    refreshSnapshots();
    setImportSuccessNotice(true);
    setTimeout(() => {
      setImportSuccessNotice(false);
      onClose();
    }, 1500);
  };

  const handleDownloadSnapshot = (snap: RecoverySnapshot) => {
    exportBackupJson(snap.data, {
      netWorthUah: snap.netWorthUah,
      netWorthUsd: snap.netWorthUsd,
      cushionBalance: snap.data.jars.find((j) => j.id === 'cushion')?.balance || 0,
    });
  };

  // Export handlers
  const handleDownloadJson = () => {
    exportBackupJson(currentData, { netWorthUah, netWorthUsd, cushionBalance });
  };

  const handleCopyJson = () => {
    const fullJson = JSON.stringify(
      {
        format: 'finmon_backup_package',
        timestamp: new Date().toISOString(),
        data: currentData,
      },
      null,
      2
    );
    navigator.clipboard.writeText(fullJson).then(() => {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2500);
    });
  };

  const handleDownloadCsv = () => {
    const csv = generateStatisticsCsv(currentData, { netWorthUah, netWorthUsd, cushionBalance });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `finmon_statistics_${dateStr}.csv`, 'text/csv');
  };

  const handleCopyCsv = () => {
    const csv = generateStatisticsCsv(currentData, { netWorthUah, netWorthUsd, cushionBalance });
    navigator.clipboard.writeText(csv).then(() => {
      setCopiedCsv(true);
      setTimeout(() => setCopiedCsv(false), 2500);
    });
  };

  // Import file processing
  const processImportString = (content: string) => {
    setImportError(null);
    const result = validateAndParseBackupJson(content);
    if (!result.isValid || !result.parsedFile) {
      setImportError(result.error || 'Ошибка проверки данных бэкапа');
      setParsedImportFile(null);
    } else {
      setParsedImportFile(result.parsedFile);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      processImportString(text);
    };
    reader.onerror = () => {
      setImportError('Не удалось прочитать выбранный файл.');
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = () => {
    if (!parsedImportFile) return;

    if (autoBackupBeforeImport) {
      saveRecoverySnapshot(
        `Автобэкап перед импортом от ${new Date().toLocaleDateString('ru-RU')}`,
        'before_import',
        currentData,
        { netWorthUah, netWorthUsd }
      );
    }

    onRestoreData(parsedImportFile.data, `Импорт файла от ${parsedImportFile.timestamp}`);
    refreshSnapshots();
    setImportSuccessNotice(true);
    setTimeout(() => {
      setImportSuccessNotice(false);
      onClose();
    }, 1500);
  };

  // Helper trigger badge styling
  const renderTriggerBadge = (trigger: SnapshotTrigger) => {
    switch (trigger) {
      case 'before_delete':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
            Защита удаления
          </span>
        );
      case 'before_reset':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
            Перед сбросом
          </span>
        );
      case 'before_import':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
            Перед импортом
          </span>
        );
      case 'manual':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Ручная копия
          </span>
        );
      case 'auto_interval':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
            Авто-снимок
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-700 text-slate-300">
            Точка отката
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#0E1420] border border-slate-700/80 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white">Резервное копирование и данные</h2>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Local-First
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Экспорт, импорт статистики и защита от случайного изменения или удаления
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

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-[#0B0F17]/80 px-4 sm:px-6 pt-2">
          <button
            onClick={() => setActiveTab('export')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'export'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Экспорт статистики & JSON</span>
          </button>

          <button
            onClick={() => setActiveTab('import')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'import'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Импорт & Восстановление</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-500/5'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Точки отката</span>
            {snapshots.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                {snapshots.length}
              </span>
            )}
          </button>
        </div>

        {/* Success Feedback Notification */}
        {importSuccessNotice && (
          <div className="mx-6 mt-4 p-3 bg-emerald-950/80 border border-emerald-500/50 rounded-xl text-emerald-200 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Данные успешно применены! Все графики и балансы обновлены.</span>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          
          {/* TAB 1: EXPORT */}
          {activeTab === 'export' && (
            <div className="space-y-4">
              
              {/* Snapshot overview banner */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400 font-medium">Текущее состояние базы:</div>
                  <div className="text-lg font-bold text-white font-mono mt-0.5">
                    {formatUah(netWorthUah)} <span className="text-xs font-normal text-slate-400">({formatUsd(netWorthUsd)})</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    <span>ОВДП: <b className="text-slate-200">{currentData.bonds.length} выпусков</b></span>
                    <span>Банок: <b className="text-slate-200">{currentData.jars.length} шт</b></span>
                    <span>Рассрочек: <b className="text-slate-200">{currentData.installments.length} шт</b></span>
                    <span>Подушка: <b className="text-emerald-300">{formatUah(cushionBalance)}</b></span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      saveRecoverySnapshot(
                        `Ручной снапшот от ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`,
                        'manual',
                        currentData,
                        { netWorthUah, netWorthUsd }
                      );
                      refreshSnapshots();
                      setSnapshotCreatedNotice(true);
                      setTimeout(() => setSnapshotCreatedNotice(false), 3000);
                    }}
                    className="px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Создать локальную контрольную точку"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Создать точку отката</span>
                  </button>
                </div>
              </div>

              {snapshotCreatedNotice && (
                <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Точка восстановления успешно создана и сохранена во вкладке «Точки отката».</span>
                </div>
              )}

              {/* Main Export Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* 1. Full JSON Backup */}
                <div className="bg-[#121824] border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between hover:border-emerald-500/40 transition-colors">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                        <FileJson className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">Полный бэкап (JSON)</h3>
                        <p className="text-[11px] text-slate-400">Все балансы, ОВДП, банки, рассрочки и история</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed mt-2 mb-4">
                      Идеально для переноса на другое устройство, сохранения на диск или восстановления при случайном сбросе.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      onClick={handleDownloadJson}
                      className="flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-bold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors shadow-sm cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Скачать .json</span>
                    </button>
                    <button
                      onClick={handleCopyJson}
                      className="p-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors cursor-pointer"
                      title="Копировать в буфер"
                    >
                      {copiedJson ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* 2. Statistics CSV */}
                <div className="bg-[#121824] border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between hover:border-emerald-500/40 transition-colors">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">Отчет статистики (CSV)</h3>
                        <p className="text-[11px] text-slate-400">Таблица для Excel, Google Sheets, Numbers</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed mt-2 mb-4">
                      Структурированные таблицы с доходностью облигаций, датами выплат купонов, статусом накопительных банок.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      onClick={handleDownloadCsv}
                      className="flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors shadow-sm cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Скачать .csv</span>
                    </button>
                    <button
                      onClick={handleCopyCsv}
                      className="p-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors cursor-pointer"
                      title="Копировать в буфер"
                    >
                      {copiedCsv ? <Check className="w-4 h-4 text-sky-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

              </div>

              {/* Data Safety Note */}
              <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/40 text-xs text-slate-400 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-200">100% Конфиденциальность:</span> Все данные хранятся исключительно в памяти вашего браузера (Local-First). Экспортируемые файлы принадлежат только вам и не передаются на сторонние серверы.
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: IMPORT */}
          {activeTab === 'import' && (
            <div className="space-y-4">
              
              {/* File Dropzone */}
              {!isManualInputMode ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-700 hover:border-emerald-500/80 rounded-xl p-6 sm:p-8 text-center bg-slate-900/40 hover:bg-slate-900/70 transition-all cursor-pointer flex flex-col items-center justify-center gap-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Выберите файл бэкапа (.json)</p>
                    <p className="text-xs text-slate-400 mt-0.5">или перетащите файл сюда с компьютера</p>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono">Поддерживаются стандартные файлы FinMon Backup</span>
                </div>
              ) : (
                /* Manual Text Area Mode */
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Вставьте содержимое файла JSON:</span>
                    <button
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard.readText();
                          setRawJsonInput(text);
                          processImportString(text);
                        } catch (e) {
                          alert('Не удалось прочитать буфер обмена. Вставьте текст вручную (Ctrl+V).');
                        }
                      }}
                      className="text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Вставить из буфера</span>
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={rawJsonInput}
                    onChange={(e) => {
                      setRawJsonInput(e.target.value);
                      processImportString(e.target.value);
                    }}
                    placeholder='{"format": "finmon_backup_package", "data": { ... }}'
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {/* Mode Toggle */}
              <div className="flex items-center justify-end text-xs">
                <button
                  onClick={() => {
                    setIsManualInputMode(!isManualInputMode);
                    setImportError(null);
                    setParsedImportFile(null);
                  }}
                  className="text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  {isManualInputMode ? '← Загрузить файл с диска' : 'Или вставить JSON текстом →'}
                </button>
              </div>

              {/* Error Message */}
              {importError && (
                <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-950/30 text-rose-300 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Ошибка валидации:</span> {importError}
                  </div>
                </div>
              )}

              {/* Validated File Diff Preview */}
              {parsedImportFile && (
                <div className="border border-emerald-500/40 bg-emerald-950/10 rounded-xl p-4 space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-400"></div>
                      <span className="text-xs font-bold text-emerald-300">Файл успешно проверен и готов к импорту</span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      Экспорт от: {formatSnapshotDate(parsedImportFile.timestamp)}
                    </span>
                  </div>

                  {/* Comparison Diff Table */}
                  <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800">
                    <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800">
                      <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5">Текущее в приложении</div>
                      <div className="font-mono font-bold text-slate-200 mb-1">{formatUah(netWorthUah)}</div>
                      <div className="space-y-0.5 text-[11px] text-slate-400">
                        <div>ОВДП: {currentData.bonds.length} шт</div>
                        <div>Банок: {currentData.jars.length} шт</div>
                        <div>Рассрочек: {currentData.installments.length} шт</div>
                      </div>
                    </div>

                    <div className="bg-emerald-950/30 p-3 rounded-lg border border-emerald-500/30">
                      <div className="text-[10px] uppercase font-bold text-emerald-400 mb-1.5">Будет загружено из файла</div>
                      <div className="font-mono font-bold text-emerald-300 mb-1">
                        {formatUah(parsedImportFile.summary.netWorthUah)}
                      </div>
                      <div className="space-y-0.5 text-[11px] text-emerald-200/80">
                        <div>ОВДП: {parsedImportFile.data.bonds.length} шт</div>
                        <div>Банок: {parsedImportFile.data.jars.length} шт</div>
                        <div>Рассрочек: {parsedImportFile.data.installments.length} шт</div>
                      </div>
                    </div>
                  </div>

                  {/* Safety Checkbox */}
                  <label className="flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoBackupBeforeImport}
                      onChange={(e) => setAutoBackupBeforeImport(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                    />
                    <span>Автоматически создать точку отката текущих данных перед импортом (рекомендуется)</span>
                  </label>

                  {/* Apply Button */}
                  <button
                    onClick={handleExecuteImport}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors shadow-lg shadow-emerald-950 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Применить и восстановить данные</span>
                  </button>
                </div>
              )}

            </div>
          )}

          {/* TAB 3: RESTORE POINTS & HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              
              {/* Create Manual Snapshot Form */}
              <form onSubmit={handleCreateManualSnapshot} className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex gap-2">
                <input
                  type="text"
                  placeholder="Название точки отката (например: 'Перед покупкой ОВДП', 'Срез на 1 число')..."
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Создать точку</span>
                </button>
              </form>

              {/* Informative Shield Banner */}
              <div className="p-3 rounded-xl border border-blue-500/20 bg-blue-950/20 text-xs text-blue-300 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-blue-200">Автозащита от случайных изменений:</span> При удалении облигаций или рассрочек, а также перед сбросом базы или импортом, система автоматически фиксирует снимок. Вы можете мгновенно восстановить любое прошлое состояние.
                </div>
              </div>

              {/* Snapshots List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                  <span>История снимков ({snapshots.length}):</span>
                  {snapshots.length > 0 && (
                    <button
                      onClick={handleClearAllSnapshots}
                      className="text-rose-400 hover:text-rose-300 hover:underline cursor-pointer"
                    >
                      Очистить все точки
                    </button>
                  )}
                </div>

                {snapshots.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-slate-800 bg-slate-900/30">
                    <History className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                    <p className="text-xs font-medium text-slate-400">Точек отката пока нет</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Они создаются автоматически при удалении записей или вручную через кнопку выше.
                    </p>
                  </div>
                ) : (
                  snapshots.map((snap) => {
                    const isConfirming = restoreConfirmId === snap.id;

                    return (
                      <div
                        key={snap.id}
                        className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {renderTriggerBadge(snap.trigger)}
                            <span className="text-xs font-bold text-white">{snap.title}</span>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-500" />
                              {formatSnapshotDate(snap.timestamp)}
                            </span>
                            <span>·</span>
                            <span className="text-emerald-300 font-semibold">{formatUah(snap.netWorthUah)}</span>
                            <span>·</span>
                            <span>ОВДП: {snap.bondsCount}</span>
                            <span>·</span>
                            <span>Банки: {snap.jarsCount}</span>
                          </div>
                        </div>

                        {/* Actions for snapshot */}
                        <div className="flex items-center gap-1.5 self-end sm:self-auto">
                          {isConfirming ? (
                            <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
                              <span className="text-[11px] font-semibold text-amber-300">Точно восстановить?</span>
                              <button
                                onClick={() => handleExecuteRestoreSnapshot(snap)}
                                className="px-2.5 py-1 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                              >
                                Да, вернуть
                              </button>
                              <button
                                onClick={() => setRestoreConfirmId(null)}
                                className="px-2 py-1 text-xs text-slate-400 hover:text-white rounded-lg cursor-pointer"
                              >
                                Отмена
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => setRestoreConfirmId(snap.id)}
                                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg transition-colors cursor-pointer"
                                title="Восстановить это состояние"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Восстановить</span>
                              </button>

                              <button
                                onClick={() => handleDownloadSnapshot(snap)}
                                className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg border border-slate-800 transition-colors cursor-pointer"
                                title="Скачать JSON этого снимка"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => handleDeleteSnapshot(snap.id)}
                                className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 rounded-lg border border-transparent hover:border-rose-900/50 transition-colors cursor-pointer"
                                title="Удалить точку"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Шифрование и хранение на стороне клиента (Local Storage)</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Закрыть
          </button>
        </div>

      </div>
    </div>
  );
};
