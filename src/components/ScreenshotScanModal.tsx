import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Upload,
  X,
  Check,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import { analyzeScreenshots } from '../services/aiService';

interface QueuedScreenshot {
  id: string;
  dataUrl: string;
  mimeType: string;
  name: string;
}

interface ScreenshotScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyExtractedData: (extracted: any) => void;
  onOpenSettings?: () => void;
  currentContext: {
    cushionBalance: number;
    usdBalance: number;
    eurBalance?: number;
    blackCardBalance: number;
    whiteCardBalance?: number;
    leisureBalance: number;
  };
}

const MAX_BATCH_IMAGES = 4;
const MAX_IMAGE_WIDTH = 1400;
const JPEG_QUALITY = 0.84;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Не удалось прочитать файл'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Ошибка чтения файла'));
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_IMAGE_WIDTH / bitmap.width);
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const raw = await readFileAsDataUrl(file);
        return { dataUrl: raw, mimeType: file.type || 'image/jpeg' };
      }
      ctx.drawImage(bitmap, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      return { dataUrl: compressed, mimeType: 'image/jpeg' };
    } finally {
      bitmap.close();
    }
  } catch {
    const raw = await readFileAsDataUrl(file);
    return { dataUrl: raw, mimeType: file.type || 'image/jpeg' };
  }
}

export const ScreenshotScanModal: React.FC<ScreenshotScanModalProps> = ({
  isOpen,
  onClose,
  onApplyExtractedData,
  onOpenSettings,
  currentContext,
}) => {
  const [queuedImages, setQueuedImages] = useState<QueuedScreenshot[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanResult, setScanResult] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addDataUrlToQueue = (dataUrl: string, mimeType: string, name: string) => {
    setQueuedImages((prev) => {
      if (prev.length >= MAX_BATCH_IMAGES) {
        setErrorMsg(`Можно загрузить максимум ${MAX_BATCH_IMAGES} скриншота за один раз.`);
        return prev;
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          mimeType: mimeType || 'image/jpeg',
          name,
        },
      ];
    });
    setScanResult(null);
    setErrorMsg(null);
  };

  const processFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;

    const remainingSlots = MAX_BATCH_IMAGES - queuedImages.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Достигнут лимит (${MAX_BATCH_IMAGES} скриншота). Удалите лишний, чтобы добавить новый.`);
      return;
    }

    for (const file of list.slice(0, remainingSlots)) {
      try {
        const { dataUrl, mimeType } = await compressImageFile(file);
        addDataUrlToQueue(dataUrl, mimeType, file.name || 'Скриншот');
      } catch {
        setErrorMsg('Не удалось обработать один из файлов изображения.');
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        void processFiles(pastedFiles);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('paste', handlePaste);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, queuedImages.length, onClose]);

  if (!isOpen) return null;

  const removeImage = (id: string) => {
    setQueuedImages((prev) => prev.filter((img) => img.id !== id));
    setScanResult(null);
    setErrorMsg(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleAnalyze = async () => {
    if (queuedImages.length === 0) return;
    setAnalyzing(true);
    setErrorMsg(null);

    try {
      const data = await analyzeScreenshots(
        queuedImages.map((img) => ({
          imageBase64: img.dataUrl,
          mimeType: img.mimeType,
        })),
        currentContext
      );
      setScanResult(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не удалось распознать скриншоты.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApply = () => {
    if (scanResult?.extracted) {
      onApplyExtractedData(scanResult.extracted);
      setQueuedImages([]);
      setScanResult(null);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Сканер скриншотов Monobank"
    >
      <div
        className="bg-[#101623] border-t sm:border border-slate-700/80 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full p-4 sm:p-5 shadow-2xl relative max-h-[92vh] overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Сканер Monobank · {queuedImages.length}/{MAX_BATCH_IMAGES}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                До {MAX_BATCH_IMAGES} скриншотов за один проход: Капитал, ОВДП, Банки, Карты
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 -mr-2 cursor-pointer"
            aria-label="Закрыть сканер"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden Multi-File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleFileInput}
        />

        {/* Upload / Batch Queue */}
        <div className="space-y-3.5">
          {queuedImages.length === 0 ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border border-dashed border-slate-700 hover:border-emerald-500/60 rounded-xl p-6 text-center bg-[#0B0F17] transition-colors cursor-pointer"
            >
              <Upload className="w-8 h-8 text-slate-500 mx-auto mb-2" />
              <p className="text-xs sm:text-sm font-semibold text-slate-200">
                Выберите от 1 до {MAX_BATCH_IMAGES} скриншотов Monobank
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Перетащите файлы, нажмите для выбора или вставьте через{' '}
                <kbd className="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-[10px] text-slate-300">
                  Ctrl+V
                </kbd>
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Batch Thumbnail Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {queuedImages.map((img, index) => (
                  <div
                    key={img.id}
                    className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#0B0F17] aspect-[9/14] group"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-slate-200">
                      #{index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/75 text-slate-300 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                      aria-label="Удалить скриншот"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {queuedImages.length < MAX_BATCH_IMAGES && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border border-dashed border-slate-700 hover:border-emerald-500/60 bg-[#0B0F17] aspect-[9/14] flex flex-col items-center justify-center gap-1.5 text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[11px] font-medium">Добавить</span>
                  </button>
                )}
              </div>

              {/* Analyze Action */}
              {!scanResult && (
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={analyzing}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {analyzing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Анализирую ({queuedImages.length})...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>Распознать ({queuedImages.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Error Message */}
        {errorMsg && (
          <div className="mt-3 p-3 rounded-lg bg-rose-950/30 border border-rose-800/50 text-rose-300 text-xs space-y-1.5">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {onOpenSettings && errorMsg.includes('ключ') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
              >
                Открыть настройки ИИ →
              </button>
            )}
          </div>
        )}

        {/* Unified Diff Preview */}
        {scanResult && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{scanResult.title || 'Сводка распознанных данных'}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{scanResult.summary}</p>
              </div>
              <span className="text-[11px] font-mono text-emerald-400 shrink-0">
                {Math.round((scanResult.confidence || 0.95) * 100)}%
              </span>
            </div>

            {Array.isArray(scanResult.diffSuggestions) && scanResult.diffSuggestions.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0B0F17] divide-y divide-slate-800/80 text-xs font-mono">
                {scanResult.diffSuggestions.map((diff: any, idx: number) => (
                  <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-300 font-sans truncate">{diff.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {diff.oldValue && (
                        <span className="text-slate-500 line-through text-[11px]">{diff.oldValue}</span>
                      )}
                      <span className="text-emerald-400 font-semibold">{diff.newValue}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setScanResult(null)}
                className="min-h-[40px] px-3.5 text-xs font-medium text-slate-400 hover:text-white bg-slate-800/80 rounded-xl cursor-pointer"
              >
                Назад
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="min-h-[40px] flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Применить к портфелю</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
