import React, { useState, useRef, useEffect } from 'react';
import {
  Eye,
  EyeOff,
  ExternalLink,
  RefreshCw,
  Download,
  Upload,
  Cloud,
  Trash2,
  Check,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { PortfolioState } from '../types';
import { getEffectiveRates } from '../utils/format';
import { getTelegramUserName, hasTelegramCloudStorage, openExternalLink } from '../services/telegram';
import { exportPortfolioJson, parseImportedPortfolioJson } from '../services/storage';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  state: PortfolioState;
  monoToken: string;
  syncingMono: boolean;
  monoError: string | null;
  onConnectMono: (token: string) => Promise<boolean>;
  onDisconnectMono: () => void;
  onUnhideAllMono: () => void;
  onUpdateCustomRates: (customUsd: number | null, customEur: number | null) => void;
  onRefreshPublicRates: () => Promise<void>;
  onImportState: (next: PortfolioState) => void;
  onResetAll: () => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  onClose,
  state,
  monoToken,
  syncingMono,
  monoError,
  onConnectMono,
  onDisconnectMono,
  onUnhideAllMono,
  onUpdateCustomRates,
  onRefreshPublicRates,
  onImportState,
  onResetAll,
}) => {
  const [tokenDraft, setTokenDraft] = useState(monoToken);
  const [showToken, setShowToken] = useState(false);
  const [usdDraft, setUsdDraft] = useState('');
  const [eurDraft, setEurDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const effRates = getEffectiveRates(state.rates);
  const isTgCloud = hasTelegramCloudStorage();
  const tgName = getTelegramUserName();

  useEffect(() => {
    if (!open) return;
    setTokenDraft(monoToken);
    setUsdDraft(state.rates.customUsd ? String(state.rates.customUsd) : '');
    setEurDraft(state.rates.customEur ? String(state.rates.customEur) : '');
    setImportError(null);
    setImportSuccess(false);
    setConfirmClear(false);
  }, [open, monoToken, state.rates.customUsd, state.rates.customEur]);

  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenDraft.trim()) return;
    await onConnectMono(tokenDraft.trim());
  };

  const handleApplyRates = () => {
    const parsedUsd = parseFloat(usdDraft.replace(',', '.'));
    const parsedEur = parseFloat(eurDraft.replace(',', '.'));
    onUpdateCustomRates(
      Number.isFinite(parsedUsd) && parsedUsd > 10 ? Math.round(parsedUsd * 100) / 100 : null,
      Number.isFinite(parsedEur) && parsedEur > 10 ? Math.round(parsedEur * 100) / 100 : null
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = parseImportedPortfolioJson(String(ev.target?.result || ''));
        onImportState(parsed);
        setImportError(null);
        setImportSuccess(true);
        window.setTimeout(() => setImportSuccess(false), 2500);
      } catch (err: any) {
        setImportError(err?.message || 'Ошибка чтения файла.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Настройки"
      subtitle="Monobank API, курсы и резервная копия"
    >
      <div className="space-y-5 text-xs">
        {/* 1. Monobank Personal Read-Only API */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Monobank API (только чтение)</span>
            </span>
            <button
              type="button"
              onClick={() => openExternalLink('https://api.monobank.ua/')}
              className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Получить токен</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          <form onSubmit={handleSaveToken} className="space-y-2">
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                placeholder="Вставьте X-Token с api.monobank.ua"
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl pl-3 pr-10 font-mono text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Показать токен"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {monoError && (
              <div className="p-2.5 rounded-xl bg-rose-950/30 border border-rose-800/50 text-rose-300">
                {monoError}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={syncingMono || !tokenDraft.trim()}
                className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingMono ? 'animate-spin' : ''}`} />
                <span>{monoToken ? 'Синхронизировать' : 'Подключить и загрузить'}</span>
              </button>

              {monoToken && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnectMono();
                    setTokenDraft('');
                  }}
                  className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium cursor-pointer"
                >
                  Отключить
                </button>
              )}
            </div>
          </form>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Токен даёт доступ только к просмотру балансов — переводить или списывать средства через него нельзя. Хранится локально и в вашем Telegram CloudStorage.
          </p>

          {state.hiddenMonoIds.length > 0 && (
            <button
              type="button"
              onClick={onUnhideAllMono}
              className="text-sky-400 hover:text-sky-300 font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Показать скрытые счета ({state.hiddenMonoIds.length})</span>
            </button>
          )}
        </section>

        {/* 2. Currency Rates */}
        <section className="pt-4 border-t border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">
              Курсы валют (оценка по курсу покупки Monobank)
            </span>
            <button
              type="button"
              onClick={() => void onRefreshPublicRates()}
              className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Обновить</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="wallet-inset p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-sky-400 font-mono font-semibold">USD $</span>
                <span className="text-slate-400 font-mono">
                  {state.rates.usdBuy.toFixed(2)} / {state.rates.usdSell.toFixed(2)}
                </span>
              </div>
              <input
                type="number"
                step="0.05"
                value={usdDraft}
                placeholder={`Авто (${effRates.usd.toFixed(2)})`}
                onChange={(e) => setUsdDraft(e.target.value)}
                onBlur={handleApplyRates}
                className="w-full h-9 bg-[#111723] border border-slate-800 rounded-lg px-2.5 font-mono text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="wallet-inset p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-indigo-400 font-mono font-semibold">EUR €</span>
                <span className="text-slate-400 font-mono">
                  {state.rates.eurBuy.toFixed(2)} / {state.rates.eurSell.toFixed(2)}
                </span>
              </div>
              <input
                type="number"
                step="0.05"
                value={eurDraft}
                placeholder={`Авто (${effRates.eur.toFixed(2)})`}
                onChange={(e) => setEurDraft(e.target.value)}
                onBlur={handleApplyRates}
                className="w-full h-9 bg-[#111723] border border-slate-800 rounded-lg px-2.5 font-mono text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {(state.rates.customUsd || state.rates.customEur) && (
            <button
              type="button"
              onClick={() => {
                setUsdDraft('');
                setEurDraft('');
                onUpdateCustomRates(null, null);
              }}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Сбросить к автокурсу Monobank
            </button>
          )}
        </section>

        {/* 3. Backup & Cloud */}
        <section className="pt-4 border-t border-slate-800/80 space-y-3">
          <div className="wallet-inset p-3 flex items-center gap-2.5">
            <Cloud className={`w-4 h-4 shrink-0 ${isTgCloud ? 'text-emerald-400' : 'text-slate-500'}`} />
            <div className="min-w-0">
              <div className="font-medium text-white truncate">
                {isTgCloud
                  ? `Telegram Cloud${tgName ? ` · ${tgName}` : ''}`
                  : 'Локальное хранилище браузера'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {isTgCloud
                  ? 'Данные синхронизируются автоматически'
                  : 'Откройте через @HRDYFinMonBot для синхронизации между устройствами'}
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => exportPortfolioJson(state)}
              className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Скачать бэкап</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {importSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Импортировано</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Загрузить (.json)</span>
                </>
              )}
            </button>
          </div>

          {importError && (
            <div className="p-2.5 rounded-xl bg-rose-950/30 border border-rose-800/50 text-rose-300">
              {importError}
            </div>
          )}

          <div className="pt-1">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full h-10 rounded-xl bg-rose-950/20 hover:bg-rose-950/40 border border-rose-900/40 text-rose-400 font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Очистить все данные</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="flex-1 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                >
                  Да, очистить
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-10 px-4 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </BottomSheet>
  );
};
