import { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff, Landmark, PiggyBank, Settings, SlidersHorizontal, Wallet } from 'lucide-react';
import {
  AccountItem,
  BondItem,
  Currency,
  InstallmentItem,
  JarItem,
  PortfolioState,
  TabId,
} from './types';
import { getEffectiveRates } from './utils/format';
import {
  cloudLoadMonoToken,
  cloudLoadState,
  cloudSaveMonoToken,
  cloudSaveState,
  initTelegramWebApp,
  triggerHaptic,
} from './services/telegram';
import {
  fetchMonoClientData,
  fetchMonoPublicRates,
  getMonoCooldownSeconds,
} from './services/monobank';
import {
  createEmptyState,
  getStoredMonoToken,
  loadInitialState,
  mergeMonoSyncIntoState,
  saveStateLocal,
  setStoredMonoToken,
} from './services/storage';
import { WalletTab } from './components/WalletTab';
import { BondsTab } from './components/BondsTab';
import { PlanTab } from './components/PlanTab';
import { SettingsSheet } from './components/SettingsSheet';

const TABS: Array<{ id: TabId; label: string; icon: typeof Wallet }> = [
  { id: 'wallet', label: 'Кошелёк', icon: Wallet },
  { id: 'bonds', label: 'ОВДП', icon: Landmark },
  { id: 'plan', label: 'План', icon: SlidersHorizontal },
];

export default function App() {
  const [state, setState] = useState<PortfolioState>(() => loadInitialState());
  const [monoToken, setMonoToken] = useState<string>(() => getStoredMonoToken());
  const [activeTab, setActiveTab] = useState<TabId>('wallet');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncingMono, setSyncingMono] = useState(false);
  const [monoError, setMonoError] = useState<string | null>(null);

  const cloudReadyRef = useRef(false);

  const runMonoSync = async (tokenToUse: string, silentIfCooldown = false): Promise<boolean> => {
    const clean = tokenToUse.trim();
    if (!clean) return false;

    if (silentIfCooldown && getMonoCooldownSeconds() > 0) {
      return false;
    }

    setSyncingMono(true);
    setMonoError(null);
    try {
      const monoData = await fetchMonoClientData(clean);
      setState((prev) => mergeMonoSyncIntoState(prev, monoData));
      triggerHaptic('success');
      return true;
    } catch (err: any) {
      if (!silentIfCooldown || err?.name !== 'MonoCooldownError') {
        setMonoError(err?.message || 'Не удалось синхронизироваться с Monobank.');
      }
      return false;
    } finally {
      setSyncingMono(false);
    }
  };

  // Boot: init Telegram, hydrate Telegram CloudStorage, refresh public rates & Monobank accounts
  useEffect(() => {
    initTelegramWebApp();

    void (async () => {
      const [cloudStateRes, cloudToken] = await Promise.all([
        cloudLoadState(),
        cloudLoadMonoToken(),
      ]);

      let activeToken = getStoredMonoToken();
      if (cloudToken && !activeToken) {
        activeToken = cloudToken;
        setStoredMonoToken(cloudToken);
        setMonoToken(cloudToken);
      }

      if (cloudStateRes?.jsonStr) {
        try {
          const parsed = JSON.parse(cloudStateRes.jsonStr) as PortfolioState;
          if (
            parsed?.version === 2 &&
            cloudStateRes.updatedAt > (state.updatedAt || 0)
          ) {
            setState(parsed);
          }
        } catch {
          // ignore malformed cloud payload
        }
      }

      cloudReadyRef.current = true;

      const publicRates = await fetchMonoPublicRates(false);
      if (publicRates) {
        setState((prev) => ({
          ...prev,
          rates: {
            ...publicRates,
            customUsd: prev.rates.customUsd ?? null,
            customEur: prev.rates.customEur ?? null,
          },
        }));
      }

      if (activeToken) {
        await runMonoSync(activeToken, true);
      }
    })();
  }, []);

  // Persist locally & sync to Telegram CloudStorage
  useEffect(() => {
    const localTimer = window.setTimeout(() => {
      saveStateLocal(state);
    }, 200);

    const cloudTimer = window.setTimeout(() => {
      if (!cloudReadyRef.current) return;
      void cloudSaveState(JSON.stringify(state), state.updatedAt);
    }, 700);

    return () => {
      window.clearTimeout(localTimer);
      window.clearTimeout(cloudTimer);
    };
  }, [state]);

  const updateState = (updater: (prev: PortfolioState) => PortfolioState) => {
    setState((prev) => ({
      ...updater(prev),
      updatedAt: Date.now(),
    }));
  };

  const handleConnectMono = async (token: string): Promise<boolean> => {
    const clean = token.trim();
    setStoredMonoToken(clean);
    setMonoToken(clean);
    void cloudSaveMonoToken(clean);
    return runMonoSync(clean, false);
  };

  const handleDisconnectMono = () => {
    setStoredMonoToken('');
    setMonoToken('');
    setMonoError(null);
    void cloudSaveMonoToken('');
    updateState((prev) => ({
      ...prev,
      monoClientName: undefined,
      monoLastSyncAt: undefined,
      accounts: prev.accounts.filter((a) => a.source !== 'mono'),
      jars: prev.jars.filter((j) => j.source !== 'mono'),
    }));
  };

  const handleRefreshPublicRates = async () => {
    const fresh = await fetchMonoPublicRates(true);
    if (fresh) {
      updateState((prev) => ({
        ...prev,
        rates: {
          ...fresh,
          customUsd: prev.rates.customUsd ?? null,
          customEur: prev.rates.customEur ?? null,
        },
      }));
    }
  };

  const effRates = getEffectiveRates(state.rates);

  return (
    <div className="min-h-screen bg-[#090D14] text-slate-100 flex flex-col selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Compact Minimal Header */}
      <header className="sticky top-0 z-30 bg-[#090D14]/90 backdrop-blur-md border-b border-slate-800/70">
        <div className="max-w-xl mx-auto h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <PiggyBank className="w-4 h-4 text-emerald-400" />
            </div>
            <span className="text-sm font-bold tracking-tight text-white">FinMon</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="h-8 px-2.5 rounded-xl bg-[#111723] border border-slate-800/90 text-[11px] font-mono text-slate-300 hover:border-slate-700 flex items-center gap-2 cursor-pointer"
              title="Курсы валют и настройки"
            >
              <span>
                <span className="text-sky-400">$</span> {effRates.usd.toFixed(2)}
              </span>
              <span className="text-slate-700">·</span>
              <span>
                <span className="text-indigo-400">€</span> {effRates.eur.toFixed(2)}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                updateState((prev) => ({ ...prev, privacyMode: !prev.privacyMode }))
              }
              className="w-8 h-8 rounded-xl bg-[#111723] border border-slate-800/90 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              title={state.privacyMode ? 'Показать суммы' : 'Скрыть суммы'}
              aria-label={state.privacyMode ? 'Показать суммы' : 'Скрыть суммы'}
            >
              {state.privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="w-8 h-8 rounded-xl bg-[#111723] border border-slate-800/90 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              title="Настройки"
              aria-label="Настройки"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-xl w-full mx-auto px-3.5 sm:px-4 pt-4 pb-24">
        {activeTab === 'wallet' && (
          <WalletTab
            state={state}
            hasMonoToken={Boolean(monoToken)}
            syncingMono={syncingMono}
            monoError={monoError}
            onSyncMono={async () => {
              await runMonoSync(monoToken, false);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenBondsTab={() => setActiveTab('bonds')}
            onSelectCurrency={(displayCurrency: Currency) =>
              updateState((prev) => ({ ...prev, displayCurrency }))
            }
            onAddAccount={(acc: AccountItem) =>
              updateState((prev) => ({ ...prev, accounts: [...prev.accounts, acc] }))
            }
            onUpdateAccount={(acc: AccountItem) =>
              updateState((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) => (a.id === acc.id ? acc : a)),
              }))
            }
            onDeleteAccount={(id: string) =>
              updateState((prev) => ({
                ...prev,
                accounts: prev.accounts.filter((a) => a.id !== id),
              }))
            }
            onHideMonoItem={(id: string) =>
              updateState((prev) => ({
                ...prev,
                hiddenMonoIds: prev.hiddenMonoIds.includes(id)
                  ? prev.hiddenMonoIds
                  : [...prev.hiddenMonoIds, id],
              }))
            }
            onAddJar={(jar: JarItem) =>
              updateState((prev) => ({ ...prev, jars: [...prev.jars, jar] }))
            }
            onUpdateJar={(jar: JarItem) =>
              updateState((prev) => ({
                ...prev,
                jars: prev.jars.map((j) => (j.id === jar.id ? jar : j)),
              }))
            }
            onDeleteJar={(id: string) =>
              updateState((prev) => ({
                ...prev,
                jars: prev.jars.filter((j) => j.id !== id),
              }))
            }
            onAddInstallment={(inst: InstallmentItem) =>
              updateState((prev) => ({ ...prev, installments: [...prev.installments, inst] }))
            }
            onPayInstallmentMonth={(id: string) =>
              updateState((prev) => ({
                ...prev,
                installments: prev.installments.map((i) =>
                  i.id === id ? { ...i, remainingMonths: Math.max(0, i.remainingMonths - 1) } : i
                ),
              }))
            }
            onDeleteInstallment={(id: string) =>
              updateState((prev) => ({
                ...prev,
                installments: prev.installments.filter((i) => i.id !== id),
              }))
            }
          />
        )}

        {activeTab === 'bonds' && (
          <BondsTab
            state={state}
            onAddBond={(bond: BondItem) =>
              updateState((prev) => ({ ...prev, bonds: [...prev.bonds, bond] }))
            }
            onUpdateBond={(bond: BondItem) =>
              updateState((prev) => ({
                ...prev,
                bonds: prev.bonds.map((b) => (b.id === bond.id ? bond : b)),
              }))
            }
            onDeleteBond={(id: string) =>
              updateState((prev) => ({
                ...prev,
                bonds: prev.bonds.filter((b) => b.id !== id),
              }))
            }
          />
        )}

        {activeTab === 'plan' && (
          <PlanTab
            state={state}
            onUpdateBurnRate={(burnRateUah: number) =>
              updateState((prev) => ({ ...prev, burnRateUah }))
            }
            onUpdateTargetGoal={(targetGoalUah: number) =>
              updateState((prev) => ({ ...prev, targetGoalUah }))
            }
          />
        )}
      </main>

      {/* Bottom 3-Tab Navigation Bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#090D14]/92 backdrop-blur-md border-t border-slate-800/80 pb-[env(safe-area-inset-bottom)]"
        aria-label="Основная навигация"
      >
        <div className="max-w-xl mx-auto h-14 grid grid-cols-3 items-center px-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setActiveTab(tab.id);
                }}
                className={`h-12 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Unified Settings Sheet */}
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={state}
        monoToken={monoToken}
        syncingMono={syncingMono}
        monoError={monoError}
        onConnectMono={handleConnectMono}
        onDisconnectMono={handleDisconnectMono}
        onUnhideAllMono={() => updateState((prev) => ({ ...prev, hiddenMonoIds: [] }))}
        onUpdateCustomRates={(customUsd, customEur) =>
          updateState((prev) => ({
            ...prev,
            rates: { ...prev.rates, customUsd, customEur },
          }))
        }
        onRefreshPublicRates={handleRefreshPublicRates}
        onImportState={(imported) => setState(imported)}
        onResetAll={() => {
          setState(createEmptyState());
          setMonoError(null);
        }}
      />
    </div>
  );
}
