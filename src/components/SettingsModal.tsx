import React, { useState, useEffect } from 'react';
import {
  X,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  Cloud,
  ExternalLink,
  Sliders,
} from 'lucide-react';
import {
  AVAILABLE_GEMINI_MODELS,
  getStoredApiKey,
  getStoredModel,
  saveAiSettings,
} from '../services/aiService';
import { getTelegramUserName, hasTelegramCloudStorage } from '../services/telegram';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  burnRate: number;
  onUpdateBurnRate: (val: number) => void;
  creditLimit: number;
  onUpdateCreditLimit: (val: number) => void;
  onSyncTelegramCloud?: () => Promise<boolean>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  burnRate,
  onUpdateBurnRate,
  creditLimit,
  onUpdateCreditLimit,
  onSyncTelegramCloud,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const [localBurnRate, setLocalBurnRate] = useState(burnRate);
  const [localCreditLimit, setLocalCreditLimit] = useState(creditLimit);

  const isTgCloud = hasTelegramCloudStorage();
  const tgName = getTelegramUserName();

  useEffect(() => {
    if (!isOpen) return;
    setApiKey(getStoredApiKey());
    setModel(getStoredModel());
    setLocalBurnRate(burnRate);
    setLocalCreditLimit(creditLimit);
    setSavedNotice(false);
    setCloudStatus(null);
  }, [isOpen, burnRate, creditLimit]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAiSettings(apiKey, model);
    if (localBurnRate > 0) onUpdateBurnRate(localBurnRate);
    if (localCreditLimit > 0) onUpdateCreditLimit(localCreditLimit);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleManualCloudSync = async () => {
    if (!onSyncTelegramCloud) return;
    setCloudStatus('Синхронизация...');
    const ok = await onSyncTelegramCloud();
    setCloudStatus(ok ? 'Сохранено в Telegram CloudStorage' : 'Недоступно вне Telegram Mini App');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Настройки FinMon"
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="fm-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl p-4 sm:p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Настройки</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* AI Configuration */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              <span>Gemini API (для GitHub Pages и Telegram)</span>
            </span>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
            >
              <span>Получить ключ</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza... (оставьте пустым при работе через локальный сервер)"
              className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg pl-3 pr-10 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Показать или скрыть ключ"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Модель Gemini</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              {AVAILABLE_GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Ключ хранится только в вашем браузере и личном Telegram CloudStorage. В код на GitHub он не попадает.
          </p>
        </div>

        {/* Portfolio Parameters */}
        <div className="pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Расходы в месяц (₴)</label>
            <input
              type="number"
              min="1000"
              step="500"
              value={localBurnRate}
              onChange={(e) => setLocalBurnRate(parseFloat(e.target.value) || 0)}
              className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Кредитный лимит Моно (₴)</label>
            <input
              type="number"
              min="1000"
              step="1000"
              value={localCreditLimit}
              onChange={(e) => setLocalCreditLimit(parseFloat(e.target.value) || 0)}
              className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Telegram CloudStorage Status */}
        <div className="fm-inset p-3 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className={`w-4 h-4 shrink-0 ${isTgCloud ? 'text-emerald-400' : 'text-slate-500'}`} />
            <div className="min-w-0">
              <div className="font-medium text-slate-200 truncate">
                {isTgCloud
                  ? `Telegram Cloud${tgName ? ` · ${tgName}` : ''}`
                  : 'Локальный режим браузера'}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {cloudStatus || (isTgCloud ? 'Автосинхронизация между устройствами' : 'Откройте через бота Telegram для синхронизации')}
              </div>
            </div>
          </div>

          {isTgCloud && onSyncTelegramCloud && (
            <button
              type="button"
              onClick={handleManualCloudSync}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 shrink-0 cursor-pointer"
            >
              Синхр.
            </button>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          <span className="text-xs text-emerald-400 font-medium">
            {savedNotice ? 'Настройки сохранены' : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Закрыть
            </button>
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Сохранить</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
