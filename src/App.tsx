import React, { useState, useEffect, Suspense, lazy, useRef } from 'react';
import {
  OvdpBond,
  MonobankJar,
  Installment,
  FinancialMutation,
  CoreTabId,
  SubCatalogId,
  Currency,
} from './types';
import {
  INITIAL_BLACK_CARD_BALANCE,
  INITIAL_WHITE_CARD_BALANCE,
  INITIAL_USD_RATE,
  INITIAL_EUR_RATE,
  INITIAL_BURN_RATE,
  INITIAL_INFLATION_RATE,
  INITIAL_OVDP_BONDS,
  INITIAL_JARS,
  INITIAL_INSTALLMENTS,
} from './data/initialData';

import {
  calculateCouponFlow,
  calculateWeightedAverageRate,
  fromUah,
  toUah,
} from './utils/finance';

import { HeaderConsole } from './components/HeaderConsole';
import { DesktopSidebar, getNavItemById } from './components/DesktopSidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OverviewModule } from './components/modules/OverviewModule';
import { UndoToast, UndoActionInfo } from './components/UndoToast';
import { FinmonBackupData, SnapshotTrigger } from './types/backup';
import { saveRecoverySnapshot, getStoredRecoverySnapshots } from './utils/backupManager';
import {
  cloudLoadPortfolio,
  cloudSavePortfolio,
  initTelegramWebApp,
  triggerHaptic,
} from './services/telegram';
import { hydrateAiSettingsFromCloud } from './services/aiService';
import { fetchMonobankRates } from './services/currencyService';

const OvdpModule = lazy(() =>
  import('./components/modules/OvdpModule').then((m) => ({ default: m.OvdpModule }))
);
const JarsModule = lazy(() =>
  import('./components/modules/JarsModule').then((m) => ({ default: m.JarsModule }))
);
const AdvisorModule = lazy(() =>
  import('./components/modules/AdvisorModule').then((m) => ({ default: m.AdvisorModule }))
);
const ScreenshotScanModal = lazy(() =>
  import('./components/ScreenshotScanModal').then((m) => ({ default: m.ScreenshotScanModal }))
);
const DataBackupRestoreModal = lazy(() =>
  import('./components/DataBackupRestoreModal').then((m) => ({ default: m.DataBackupRestoreModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);

function readJsonStorage<T>(key: string, fallback: T, isValid?: (v: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (isValid && !isValid(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function readNumberStorage(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const num = parseFloat(raw);
    return Number.isFinite(num) ? num : fallback;
  } catch {
    return fallback;
  }
}

function normalizeCoreTab(raw: string | null): CoreTabId {
  if (raw === 'ovdp' || raw === 'jars' || raw === 'advisor' || raw === 'overview') return raw;
  return 'overview';
}

function migrateJarsWithEur(rawJars: MonobankJar[]): MonobankJar[] {
  const migratedKey = 'finmon_eur_migrated_v1';
  let alreadyMigrated = false;
  try {
    alreadyMigrated = localStorage.getItem(migratedKey) === 'true';
  } catch {
    // ignore
  }
  if (alreadyMigrated) return rawJars;

  let next = rawJars.filter((j) => !(j.id === 'capital_transit' && j.balance === 0));
  if (!next.some((j) => j.currency === 'EUR')) {
    next = [
      ...next,
      {
        id: 'eur_buffer',
        name: 'Евро',
        cluster: 'sweep',
        balance: 0,
        goal: 1000,
        currency: 'EUR',
        color: '#818CF8',
        description: 'Валютный резерв в евро (€).',
      },
    ];
  }
  try {
    localStorage.setItem(migratedKey, 'true');
  } catch {
    // ignore
  }
  return next;
}

export default function App() {
  const [blackCardBalance, setBlackCardBalance] = useState<number>(() =>
    readNumberStorage('finmon_blackCard', INITIAL_BLACK_CARD_BALANCE)
  );
  const [whiteCardBalance, setWhiteCardBalance] = useState<number>(() =>
    readNumberStorage('finmon_whiteCard', INITIAL_WHITE_CARD_BALANCE)
  );
  const [usdRate, setUsdRate] = useState<number>(() =>
    readNumberStorage('finmon_usdRate', INITIAL_USD_RATE)
  );
  const [eurRate, setEurRate] = useState<number>(() =>
    readNumberStorage('finmon_eurRate', INITIAL_EUR_RATE)
  );
  const [burnRate, setBurnRate] = useState<number>(() =>
    readNumberStorage('finmon_burnRate', INITIAL_BURN_RATE)
  );
  const [inflationRate, setInflationRate] = useState<number>(() =>
    readNumberStorage('finmon_inflationRate', INITIAL_INFLATION_RATE)
  );
  const [creditLimit, setCreditLimit] = useState<number>(() =>
    readNumberStorage('finmon_creditLimit', 75000)
  );

  const [bonds, setBonds] = useState<OvdpBond[]>(() =>
    readJsonStorage('finmon_bonds', INITIAL_OVDP_BONDS, Array.isArray)
  );
  const [jars, setJars] = useState<MonobankJar[]>(() =>
    migrateJarsWithEur(readJsonStorage('finmon_jars', INITIAL_JARS, Array.isArray))
  );
  const [installments, setInstallments] = useState<Installment[]>(() =>
    readJsonStorage('finmon_installments', INITIAL_INSTALLMENTS, Array.isArray)
  );
  const [bonusAmount, setBonusAmount] = useState<number>(() =>
    readNumberStorage('finmon_bonus_amount', 30000)
  );

  const [activeTab, setActiveTab] = useState<CoreTabId>(() =>
    normalizeCoreTab(localStorage.getItem('finmon_activeTab'))
  );
  const [jarsSection, setJarsSection] = useState<'accounts' | 'installments'>('accounts');

  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [backupModalTab, setBackupModalTab] = useState<'export' | 'import' | 'history'>('export');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [undoActionInfo, setUndoActionInfo] = useState<UndoActionInfo | null>(null);
  const [lastUndoSnapshot, setLastUndoSnapshot] = useState<FinmonBackupData | null>(null);
  const [recoverySnapshotsCount, setRecoverySnapshotsCount] = useState<number>(
    () => getStoredRecoverySnapshots().length
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('finmon_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const cloudHydratedRef = useRef(false);

  const refreshRecoverySnapshotsCount = () => {
    setRecoverySnapshotsCount(getStoredRecoverySnapshots().length);
  };

  // Initialize Telegram Mini App, hydrate from CloudStorage, and pull live Monobank FX rates
  useEffect(() => {
    initTelegramWebApp();

    void (async () => {
      await hydrateAiSettingsFromCloud();
      const cloud = await cloudLoadPortfolio();
      if (cloud?.jsonStr) {
        try {
          const parsed = JSON.parse(cloud.jsonStr) as FinmonBackupData;
          const localUpdatedAt = readNumberStorage('finmon_updated_at', 0);
          if (cloud.updatedAt > localUpdatedAt && Array.isArray(parsed.bonds) && Array.isArray(parsed.jars)) {
            setBlackCardBalance(Number(parsed.blackCardBalance) || 0);
            setWhiteCardBalance(Number(parsed.whiteCardBalance) || 0);
            setUsdRate(Number(parsed.usdRate) || INITIAL_USD_RATE);
            if (parsed.eurRate && Number(parsed.eurRate) > 10) {
              setEurRate(Number(parsed.eurRate));
            }
            setBurnRate(Number(parsed.burnRate) || INITIAL_BURN_RATE);
            setInflationRate(Number(parsed.inflationRate) || INITIAL_INFLATION_RATE);
            if (parsed.creditLimit) setCreditLimit(Number(parsed.creditLimit));
            setBonusAmount(Number(parsed.bonusAmount) || 30000);
            setBonds(parsed.bonds);
            setJars(migrateJarsWithEur(parsed.jars));
            setInstallments(Array.isArray(parsed.installments) ? parsed.installments : []);
            localStorage.setItem('finmon_updated_at', String(cloud.updatedAt));
          }
        } catch {
          // ignore invalid cloud payload
        }
      }
      cloudHydratedRef.current = true;
    })();

    void (async () => {
      const live = await fetchMonobankRates(false);
      if (live) {
        setUsdRate(live.usdRate);
        setEurRate(live.eurRate);
      }
    })();
  }, []);

  const handleRefreshRates = async (): Promise<boolean> => {
    const live = await fetchMonobankRates(true);
    if (!live) return false;
    setUsdRate(live.usdRate);
    setEurRate(live.eurRate);
    triggerHaptic('light');
    return true;
  };

  // Single debounced persistence to localStorage + Telegram CloudStorage
  useEffect(() => {
    const localTimer = window.setTimeout(() => {
      try {
        localStorage.setItem('finmon_blackCard', blackCardBalance.toString());
        localStorage.setItem('finmon_whiteCard', whiteCardBalance.toString());
        localStorage.setItem('finmon_usdRate', usdRate.toString());
        localStorage.setItem('finmon_eurRate', eurRate.toString());
        localStorage.setItem('finmon_burnRate', burnRate.toString());
        localStorage.setItem('finmon_inflationRate', inflationRate.toString());
        localStorage.setItem('finmon_creditLimit', creditLimit.toString());
        localStorage.setItem('finmon_bonus_amount', bonusAmount.toString());
        localStorage.setItem('finmon_activeTab', activeTab);
        localStorage.setItem('finmon_bonds', JSON.stringify(bonds));
        localStorage.setItem('finmon_jars', JSON.stringify(jars));
        localStorage.setItem('finmon_installments', JSON.stringify(installments));
        localStorage.setItem('finmon_updated_at', String(Date.now()));
      } catch {
        // ignore quota errors
      }
    }, 250);

    const cloudTimer = window.setTimeout(() => {
      if (!cloudHydratedRef.current) return;
      const payload: FinmonBackupData = {
        blackCardBalance,
        whiteCardBalance,
        usdRate,
        eurRate,
        burnRate,
        inflationRate,
        creditLimit,
        portfolioStrategy: 'balanced',
        bonusAmount,
        bonds,
        jars,
        installments,
      };
      void cloudSavePortfolio(JSON.stringify(payload), Date.now());
    }, 800);

    return () => {
      window.clearTimeout(localTimer);
      window.clearTimeout(cloudTimer);
    };
  }, [
    blackCardBalance,
    whiteCardBalance,
    usdRate,
    eurRate,
    burnRate,
    inflationRate,
    creditLimit,
    bonusAmount,
    activeTab,
    bonds,
    jars,
    installments,
  ]);

  // Derived Financial Computations
  const rates = { usdRate, eurRate };
  const totalOvdpInvested = bonds.reduce(
    (sum, b) => sum + toUah(b.totalInvested, b.currency, rates),
    0
  );
  const totalOvdpUnits = bonds.reduce((sum, b) => sum + b.units, 0);
  const weightedOvdpRate = calculateWeightedAverageRate(bonds, rates);
  const couponFlow = calculateCouponFlow(bonds, rates);

  const cushionJar = jars.find((j) => j.id === 'cushion');
  const cushionBalance = cushionJar ? cushionJar.balance : 0;
  const cushionGoal = cushionJar ? cushionJar.goal : 50000;

  const usdBalance = jars
    .filter((j) => j.currency === 'USD')
    .reduce((sum, j) => sum + j.balance, 0);
  const eurBalance = jars
    .filter((j) => j.currency === 'EUR')
    .reduce((sum, j) => sum + j.balance, 0);

  const leisureJar = jars.find((j) => j.id === 'leisure');
  const leisureBalance = leisureJar ? leisureJar.balance : 0;

  const totalJarsUah = jars.reduce(
    (sum, j) => sum + toUah(j.balance, j.currency, rates),
    0
  );
  const otherJarsBalance = Math.max(
    0,
    totalJarsUah - cushionBalance - usdBalance * usdRate - eurBalance * eurRate
  );

  const totalCardsCash = blackCardBalance + whiteCardBalance;
  const netWorthUah = totalOvdpInvested + totalJarsUah + totalCardsCash;
  const netWorthUsd = usdRate > 0 ? netWorthUah / usdRate : 0;
  const netWorthEur = eurRate > 0 ? netWorthUah / eurRate : 0;

  const totalLiquidityReserve = cushionBalance + totalCardsCash;
  const exactRunwayMonths = burnRate > 0 ? totalLiquidityReserve / burnRate : 0;
  const runwayMonths = Math.floor(exactRunwayMonths);
  const runwayDays = Math.round((exactRunwayMonths - runwayMonths) * 30);

  const monthlyInstallments = installments.reduce((sum, i) => sum + i.monthlyPayment, 0);

  const getCurrentBackupData = (): FinmonBackupData => ({
    blackCardBalance,
    whiteCardBalance,
    usdRate,
    eurRate,
    burnRate,
    inflationRate,
    creditLimit,
    portfolioStrategy: 'balanced',
    bonusAmount,
    bonds,
    jars,
    installments,
  });

  // Periodic background safety snapshot (every 25 minutes)
  useEffect(() => {
    const timer = window.setInterval(() => {
      saveRecoverySnapshot(
        `Авто-снимок от ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`,
        'auto_interval',
        getCurrentBackupData(),
        { netWorthUah, netWorthUsd }
      );
      refreshRecoverySnapshotsCount();
    }, 25 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [blackCardBalance, whiteCardBalance, usdRate, eurRate, bonds, jars, installments]);

  const handleRestoreData = (restored: FinmonBackupData, sourceTitle: string) => {
    const prevData = getCurrentBackupData();
    saveRecoverySnapshot(`Перед откатом: ${sourceTitle}`, 'before_mutation', prevData, {
      netWorthUah,
      netWorthUsd,
    });

    setBlackCardBalance(restored.blackCardBalance);
    setWhiteCardBalance(restored.whiteCardBalance);
    setUsdRate(restored.usdRate);
    if (restored.eurRate && restored.eurRate > 10) setEurRate(restored.eurRate);
    setBurnRate(restored.burnRate);
    setInflationRate(restored.inflationRate);
    if (restored.creditLimit) setCreditLimit(restored.creditLimit);
    setBonusAmount(restored.bonusAmount);
    setBonds(restored.bonds);
    setJars(restored.jars);
    setInstallments(restored.installments);
    if (restored.monthlySnapshots) {
      localStorage.setItem(
        'finmon_monthly_networth_snapshots',
        JSON.stringify(restored.monthlySnapshots)
      );
    }
    refreshRecoverySnapshotsCount();
    triggerHaptic('success');

    setUndoActionInfo({
      id: `undo-restore-${Date.now()}`,
      message: `Восстановлено: ${sourceTitle}`,
      subMessage: 'Можно отменить в любой момент.',
      onUndo: () => handleRestoreData(prevData, 'Откат'),
      onOpenHistory: () => {
        setBackupModalTab('history');
        setBackupModalOpen(true);
      },
      durationMs: 12000,
    });
  };

  const recordUndoableAction = (
    message: string,
    subMessage: string,
    trigger: SnapshotTrigger,
    prevData: FinmonBackupData
  ) => {
    setLastUndoSnapshot(JSON.parse(JSON.stringify(prevData)));
    saveRecoverySnapshot(message, trigger, prevData, { netWorthUah, netWorthUsd });
    refreshRecoverySnapshotsCount();
    triggerHaptic('success');

    setUndoActionInfo({
      id: `undo-${Date.now()}`,
      message,
      subMessage,
      onUndo: () => {
        setBlackCardBalance(prevData.blackCardBalance);
        setWhiteCardBalance(prevData.whiteCardBalance);
        setUsdRate(prevData.usdRate);
        if (prevData.eurRate) setEurRate(prevData.eurRate);
        setBurnRate(prevData.burnRate);
        setInflationRate(prevData.inflationRate);
        if (prevData.creditLimit) setCreditLimit(prevData.creditLimit);
        setBonusAmount(prevData.bonusAmount);
        setBonds(prevData.bonds);
        setJars(prevData.jars);
        setInstallments(prevData.installments);
      },
      onOpenHistory: () => {
        setBackupModalTab('history');
        setBackupModalOpen(true);
      },
      durationMs: 12000,
    });
  };

  const handleNavigateTo = (target: SubCatalogId) => {
    if (target === 'overview' || target === 'analytics') {
      setActiveTab('overview');
    } else if (target === 'ovdp' || target === 'cashflow') {
      setActiveTab('ovdp');
    } else if (target === 'jars') {
      setJarsSection('accounts');
      setActiveTab('jars');
    } else if (target === 'installments') {
      setJarsSection('installments');
      setActiveTab('jars');
    } else if (
      target === 'advisor' ||
      target === 'simulator' ||
      target === 'milestones' ||
      target === 'runway'
    ) {
      setActiveTab('advisor');
    }
  };

  const handleDeleteBond = (id: string) => {
    const target = bonds.find((b) => b.id === id);
    const prevData = getCurrentBackupData();
    setBonds((prev) => prev.filter((b) => b.id !== id));
    recordUndoableAction(
      `Удалён выпуск ${target?.code || id}`,
      'Облигация убрана из портфеля.',
      'before_delete',
      prevData
    );
  };

  const handleDeleteJar = (id: string) => {
    const target = jars.find((j) => j.id === id);
    const prevData = getCurrentBackupData();
    setJars((prev) => prev.filter((j) => j.id !== id));
    recordUndoableAction(
      `Удалён счёт «${target?.name || id}»`,
      'Можно восстановить в один клик.',
      'before_delete',
      prevData
    );
  };

  const handleDeleteInstallment = (id: string) => {
    const target = installments.find((i) => i.id === id);
    const prevData = getCurrentBackupData();
    setInstallments((prev) => prev.filter((i) => i.id !== id));
    recordUndoableAction(
      `Закрыта рассрочка ${target?.merchant || id}`,
      'Платежи убраны из календаря.',
      'before_delete',
      prevData
    );
  };

  const handleResetToBase = () => {
    const prevData = getCurrentBackupData();
    setBlackCardBalance(INITIAL_BLACK_CARD_BALANCE);
    setWhiteCardBalance(INITIAL_WHITE_CARD_BALANCE);
    setUsdRate(INITIAL_USD_RATE);
    setEurRate(INITIAL_EUR_RATE);
    setBurnRate(INITIAL_BURN_RATE);
    setInflationRate(INITIAL_INFLATION_RATE);
    setCreditLimit(75000);
    setBonds(INITIAL_OVDP_BONDS);
    setJars(INITIAL_JARS);
    setInstallments(INITIAL_INSTALLMENTS);

    recordUndoableAction(
      'Портфель сброшен к базовым данным',
      'Предыдущее состояние сохранено.',
      'before_reset',
      prevData
    );
  };

  const handleUpdateJarBalance = (id: string, newBalance: number) => {
    setJars((prev) => prev.map((j) => (j.id === id ? { ...j, balance: newBalance } : j)));
  };

  const handleUpdateJarGoal = (id: string, newGoal: number) => {
    setJars((prev) => prev.map((j) => (j.id === id ? { ...j, goal: newGoal } : j)));
  };

  const getAccountCurrency = (accountId: string): Currency => {
    if (accountId === 'card_black' || accountId === 'card_white') return 'UAH';
    return jars.find((j) => j.id === accountId)?.currency || 'UAH';
  };

  const handleTransfer = (fromId: string, toId: string, amountInSourceCurrency: number) => {
    if (amountInSourceCurrency <= 0 || fromId === toId) return;

    const fromCur = getAccountCurrency(fromId);
    const amountUah = toUah(amountInSourceCurrency, fromCur, rates);

    if (fromId === 'card_black' && blackCardBalance < amountInSourceCurrency) return;
    if (fromId === 'card_white' && whiteCardBalance < amountInSourceCurrency) return;

    const prevData = getCurrentBackupData();

    if (fromId === 'card_black') {
      setBlackCardBalance((prev) => Math.max(0, Math.round((prev - amountInSourceCurrency) * 100) / 100));
    } else if (fromId === 'card_white') {
      setWhiteCardBalance((prev) => Math.max(0, Math.round((prev - amountInSourceCurrency) * 100) / 100));
    }

    if (toId === 'card_black') {
      setBlackCardBalance((prev) => Math.round((prev + amountUah) * 100) / 100);
    } else if (toId === 'card_white') {
      setWhiteCardBalance((prev) => Math.round((prev + amountUah) * 100) / 100);
    }

    setJars((prev) =>
      prev.map((j) => {
        let next = j.balance;
        if (j.id === fromId) {
          next = Math.max(0, next - amountInSourceCurrency);
        }
        if (j.id === toId) {
          next = next + fromUah(amountUah, j.currency, rates);
        }
        return { ...j, balance: Math.round(next * 100) / 100 };
      })
    );

    recordUndoableAction(
      `Перевод выполнен`,
      'Балансы счетов обновлены по текущему курсу.',
      'before_mutation',
      prevData
    );
  };

  const handleApplyExtractedData = (extracted: any) => {
    if (!extracted) return;
    const prevData = getCurrentBackupData();

    if (
      extracted.cardBalance !== null &&
      extracted.cardBalance !== undefined &&
      !isNaN(Number(extracted.cardBalance))
    ) {
      setBlackCardBalance(Number(extracted.cardBalance));
    }
    if (
      extracted.whiteCardBalance !== null &&
      extracted.whiteCardBalance !== undefined &&
      !isNaN(Number(extracted.whiteCardBalance))
    ) {
      setWhiteCardBalance(Number(extracted.whiteCardBalance));
    }
    if (Array.isArray(extracted.jars) && extracted.jars.length > 0) {
      setJars((prev) =>
        prev.map((j) => {
          const match = extracted.jars.find((ej: any) => {
            const ejName = String(ej.name || '').toLowerCase();
            const jName = j.name.toLowerCase();
            return (
              ej.id === j.id ||
              (ej.currency === 'USD' && j.currency === 'USD') ||
              (ej.currency === 'EUR' && j.currency === 'EUR') ||
              (ejName && (ejName.includes(jName) || jName.includes(ejName)))
            );
          });
          if (
            match &&
            match.balance !== undefined &&
            match.balance !== null &&
            !isNaN(Number(match.balance))
          ) {
            return { ...j, balance: Number(match.balance) };
          }
          return j;
        })
      );
    }
    if (Array.isArray(extracted.ovdp) && extracted.ovdp.length > 0) {
      setBonds((prev) =>
        prev.map((b) => {
          const match = extracted.ovdp.find(
            (eo: any) =>
              String(eo.code || '').includes(b.code) || b.code.includes(String(eo.code || ''))
          );
          if (match && match.totalInvested !== undefined && !isNaN(Number(match.totalInvested))) {
            const updatedUnits =
              match.units && Number(match.units) > 0 ? Math.round(Number(match.units)) : b.units;
            const updatedRate =
              match.rate && Number(match.rate) > 0 ? Number(match.rate) : b.nominalRate;
            const updatedNominal = updatedUnits * 1000;
            const updatedCoupon =
              Math.round(
                ((updatedNominal * (updatedRate / 100)) / (12 / b.couponFrequencyMonths)) * 100
              ) / 100;
            return {
              ...b,
              units: updatedUnits,
              totalInvested: Number(match.totalInvested),
              nominalValue: updatedNominal,
              nominalRate: updatedRate,
              couponPayment: updatedCoupon,
            };
          }
          return b;
        })
      );
    }

    recordUndoableAction(
      'Данные скриншотов применены',
      'Балансы и портфель обновлены.',
      'before_mutation',
      prevData
    );
  };

  const handleApplyMutations = (mutations: FinancialMutation[]) => {
    if (!mutations || mutations.length === 0) return;
    const prevData = getCurrentBackupData();

    let nextBlackCard = blackCardBalance;
    let nextWhiteCard = whiteCardBalance;
    let nextJars = jars.map((j) => ({ ...j }));
    let nextBonds = bonds.map((b) => ({ ...b }));
    let nextInstallments = installments.map((i) => ({ ...i }));

    const matchJar = (j: MonobankJar, targetRaw: string) => {
      const t = targetRaw.toLowerCase();
      const jId = j.id.toLowerCase();
      const jName = j.name.toLowerCase();
      return (
        jId === t ||
        jName.includes(t) ||
        (t.includes('подушк') && jId === 'cushion') ||
        ((t.includes('usd') || t.includes('доллар')) && j.currency === 'USD') ||
        ((t.includes('eur') || t.includes('евро') || t === 'eur') && j.currency === 'EUR') ||
        (t.includes('техник') && jId === 'tech') ||
        (t.includes('здоров') && jId === 'health') ||
        ((t.includes('сраклинк') || t.includes('starlink')) && jId === 'sracklink') ||
        (t.includes('spotify') && jId === 'spotify') ||
        (t.includes('досуг') && jId === 'leisure') ||
        (t.includes('бензин') && jId === 'gas')
      );
    };

    mutations.forEach((mut) => {
      if (mut.type === 'JAR_UPDATE') {
        const targetId = mut.target || '';
        nextJars = nextJars.map((j) => {
          if (!matchJar(j, targetId)) return j;
          let val = j.balance;
          if (mut.action === 'add') val += mut.amount;
          else if (mut.action === 'subtract') val = Math.max(0, val - mut.amount);
          else if (mut.action === 'set') val = mut.amount;
          return { ...j, balance: Math.round(val * 100) / 100 };
        });
      } else if (mut.type === 'CARD_UPDATE') {
        const targetLower = (mut.target || '').toLowerCase();
        const isWhite = targetLower.includes('white') || targetLower.includes('бел');
        const applyOp = (cur: number) => {
          let v = cur;
          if (mut.action === 'add') v += mut.amount;
          else if (mut.action === 'subtract') v = Math.max(0, v - mut.amount);
          else if (mut.action === 'set') v = mut.amount;
          return Math.round(v * 100) / 100;
        };
        if (isWhite) nextWhiteCard = applyOp(nextWhiteCard);
        else nextBlackCard = applyOp(nextBlackCard);
      } else if (mut.type === 'TRANSFER') {
        const fromTarget = (mut.from || 'blackCard').toLowerCase();
        const toTarget = (mut.to || 'cushion').toLowerCase();
        const amtUah = toUah(mut.amount, mut.currency || 'UAH', rates);

        if (fromTarget.includes('white') || fromTarget.includes('бел')) {
          nextWhiteCard = Math.max(0, Math.round((nextWhiteCard - amtUah) * 100) / 100);
        } else if (fromTarget.includes('card') || fromTarget.includes('карт')) {
          nextBlackCard = Math.max(0, Math.round((nextBlackCard - amtUah) * 100) / 100);
        } else {
          nextJars = nextJars.map((j) => {
            if (!matchJar(j, fromTarget)) return j;
            const deduct = fromUah(amtUah, j.currency, rates);
            return { ...j, balance: Math.max(0, Math.round((j.balance - deduct) * 100) / 100) };
          });
        }

        if (toTarget.includes('white') || toTarget.includes('бел')) {
          nextWhiteCard = Math.round((nextWhiteCard + amtUah) * 100) / 100;
        } else if (toTarget.includes('card') || toTarget.includes('карт')) {
          nextBlackCard = Math.round((nextBlackCard + amtUah) * 100) / 100;
        } else {
          nextJars = nextJars.map((j) => {
            if (!matchJar(j, toTarget)) return j;
            const addVal = fromUah(amtUah, j.currency, rates);
            return { ...j, balance: Math.round((j.balance + addVal) * 100) / 100 };
          });
        }
      } else if (mut.type === 'BUY_OVDP') {
        const units =
          mut.units || Math.max(1, Math.floor(mut.amount / (mut.pricePerUnit || 1050)));
        const pricePerUnit = mut.pricePerUnit || 1050;
        const totalCost = units * pricePerUnit;

        if (mut.deductCash) {
          const fromCard = Math.min(nextBlackCard, totalCost);
          nextBlackCard = Math.round((nextBlackCard - fromCard) * 100) / 100;
        }

        const idx = nextBonds.findIndex((b) => b.code === mut.code || b.code === '239081');
        const targetIdx = idx >= 0 ? idx : 0;
        if (nextBonds[targetIdx]) {
          const b = nextBonds[targetIdx];
          const newUnits = b.units + units;
          const newNominal = b.nominalValue + units * 1000;
          const newCoupon = (newNominal * (b.nominalRate / 100)) / (12 / b.couponFrequencyMonths);
          nextBonds[targetIdx] = {
            ...b,
            units: newUnits,
            totalInvested: Math.round((b.totalInvested + totalCost) * 100) / 100,
            nominalValue: newNominal,
            couponPayment: Math.round(newCoupon * 100) / 100,
          };
        }
      } else if (mut.type === 'INSTALLMENT_UPDATE' && mut.action === 'pay_month') {
        const merchantTarget = (mut.target || '').toLowerCase();
        nextInstallments = nextInstallments.map((inst) =>
          inst.merchant.toLowerCase().includes(merchantTarget) || !merchantTarget
            ? { ...inst, remainingMonths: Math.max(0, inst.remainingMonths - 1) }
            : inst
        );
      }
    });

    setBlackCardBalance(nextBlackCard);
    setWhiteCardBalance(nextWhiteCard);
    setJars(nextJars);
    setBonds(nextBonds);
    setInstallments(nextInstallments);

    recordUndoableAction(
      `Выполнено операций: ${mutations.length}`,
      mutations.map((m) => m.description).join('; '),
      'before_mutation',
      prevData
    );
  };

  const handleUndoLastMutation = () => {
    if (!lastUndoSnapshot) return;
    setBlackCardBalance(lastUndoSnapshot.blackCardBalance);
    setWhiteCardBalance(lastUndoSnapshot.whiteCardBalance);
    setJars(lastUndoSnapshot.jars);
    setBonds(lastUndoSnapshot.bonds);
    setInstallments(lastUndoSnapshot.installments);
    setLastUndoSnapshot(null);
    setUndoActionInfo(null);
  };

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('finmon_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeNavMeta = getNavItemById(activeTab);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex selection:bg-emerald-500/30 selection:text-emerald-200">
      <DesktopSidebar
        activeTab={activeTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        onSelectTab={handleNavigateTo}
        onOpenBackupModal={(tab) => {
          setBackupModalTab(tab || 'export');
          setBackupModalOpen(true);
        }}
        onOpenSettings={() => setSettingsModalOpen(true)}
        snapshotsCount={recoverySnapshotsCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <HeaderConsole
          activeTitle={activeNavMeta.label}
          usdRate={usdRate}
          eurRate={eurRate}
          onUpdateUsdRate={setUsdRate}
          onUpdateEurRate={setEurRate}
          onRefreshRates={handleRefreshRates}
          onOpenScanModal={() => setScanModalOpen(true)}
          onResetToBase={handleResetToBase}
          onOpenBackupModal={(tab) => {
            setBackupModalTab(tab || 'export');
            setBackupModalOpen(true);
          }}
          onOpenSettings={() => setSettingsModalOpen(true)}
          snapshotsCount={recoverySnapshotsCount}
        />

        <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-5 py-4 pb-24 lg:pb-6">
          {activeTab === 'overview' && (
            <OverviewModule
              netWorthUah={netWorthUah}
              netWorthUsd={netWorthUsd}
              netWorthEur={netWorthEur}
              totalOvdpInvested={totalOvdpInvested}
              totalOvdpUnits={totalOvdpUnits}
              weightedOvdpRate={weightedOvdpRate}
              annualCoupon={couponFlow.annual}
              monthlyCoupon={couponFlow.monthly}
              runwayMonths={runwayMonths}
              runwayDays={runwayDays}
              burnRate={burnRate}
              onUpdateBurnRate={setBurnRate}
              usdRate={usdRate}
              eurRate={eurRate}
              blackCardBalance={blackCardBalance}
              whiteCardBalance={whiteCardBalance}
              cushionBalance={cushionBalance}
              cushionGoal={cushionGoal}
              usdBalance={usdBalance}
              eurBalance={eurBalance}
              otherJarsBalance={otherJarsBalance}
              jars={jars}
              bonds={bonds}
              onNavigateToTab={handleNavigateTo}
            />
          )}

          {activeTab === 'jars' && (
            <Suspense fallback={<div className="fm-card h-72 animate-pulse" />}>
              <JarsModule
                jars={jars}
                installments={installments}
                monthlyCoupon={couponFlow.monthly}
                creditLimit={creditLimit}
                blackCardBalance={blackCardBalance}
                whiteCardBalance={whiteCardBalance}
                usdRate={usdRate}
                eurRate={eurRate}
                initialSection={jarsSection}
                onUpdateJarBalance={handleUpdateJarBalance}
                onUpdateJarGoal={handleUpdateJarGoal}
                onDeleteJar={handleDeleteJar}
                onUpdateBlackCard={setBlackCardBalance}
                onUpdateWhiteCard={setWhiteCardBalance}
                onTransfer={handleTransfer}
                onAddJar={(jar) => setJars((prev) => [...prev, jar])}
                onAddInstallment={(inst) => setInstallments((prev) => [...prev, inst])}
                onDeleteInstallment={handleDeleteInstallment}
                onPayInstallmentMonth={(id) =>
                  setInstallments((prev) =>
                    prev.map((i) =>
                      i.id === id
                        ? { ...i, remainingMonths: Math.max(0, i.remainingMonths - 1) }
                        : i
                    )
                  )
                }
              />
            </Suspense>
          )}

          {activeTab === 'ovdp' && (
            <Suspense fallback={<div className="fm-card h-72 animate-pulse" />}>
              <OvdpModule
                bonds={bonds}
                usdRate={usdRate}
                eurRate={eurRate}
                onAddBond={(bond) => setBonds((prev) => [...prev, bond])}
                onUpdateBond={(bond) =>
                  setBonds((prev) => prev.map((b) => (b.id === bond.id ? bond : b)))
                }
                onDeleteBond={handleDeleteBond}
              />
            </Suspense>
          )}

          {activeTab === 'advisor' && (
            <Suspense fallback={<div className="fm-card h-72 animate-pulse" />}>
              <AdvisorModule
                netWorthUah={netWorthUah}
                netWorthUsd={netWorthUsd}
                netWorthEur={netWorthEur}
                ovdpCount={totalOvdpUnits}
                ovdpTotalInvested={totalOvdpInvested}
                ovdpAnnualCoupon={couponFlow.annual}
                ovdpMonthlyCoupon={couponFlow.monthly}
                cushionBalance={cushionBalance}
                cushionGoal={cushionGoal}
                usdBalance={usdBalance}
                eurBalance={eurBalance}
                usdRate={usdRate}
                eurRate={eurRate}
                blackCardBalance={blackCardBalance}
                whiteCardBalance={whiteCardBalance}
                jars={jars}
                activeInstallmentsMonthly={monthlyInstallments}
                burnRate={burnRate}
                weightedOvdpRate={weightedOvdpRate}
                bonusAmount={bonusAmount}
                onUpdateBonusAmount={setBonusAmount}
                onApplyMutations={handleApplyMutations}
                onUndoLastMutation={handleUndoLastMutation}
                onOpenSettings={() => setSettingsModalOpen(true)}
                canUndo={!!lastUndoSnapshot}
              />
            </Suspense>
          )}
        </main>
      </div>

      <MobileBottomNav activeTab={activeTab} onSelectTab={handleNavigateTo} />

      {scanModalOpen && (
        <Suspense fallback={null}>
          <ScreenshotScanModal
            isOpen={scanModalOpen}
            onClose={() => setScanModalOpen(false)}
            onApplyExtractedData={handleApplyExtractedData}
            onOpenSettings={() => setSettingsModalOpen(true)}
            currentContext={{
              cushionBalance,
              usdBalance,
              eurBalance,
              blackCardBalance,
              whiteCardBalance,
              leisureBalance,
            }}
          />
        </Suspense>
      )}

      {backupModalOpen && (
        <Suspense fallback={null}>
          <DataBackupRestoreModal
            isOpen={backupModalOpen}
            onClose={() => {
              setBackupModalOpen(false);
              refreshRecoverySnapshotsCount();
            }}
            currentData={getCurrentBackupData()}
            netWorthUah={netWorthUah}
            netWorthUsd={netWorthUsd}
            cushionBalance={cushionBalance}
            onRestoreData={handleRestoreData}
            initialTab={backupModalTab}
          />
        </Suspense>
      )}

      {settingsModalOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            isOpen={settingsModalOpen}
            onClose={() => setSettingsModalOpen(false)}
            burnRate={burnRate}
            onUpdateBurnRate={setBurnRate}
            creditLimit={creditLimit}
            onUpdateCreditLimit={setCreditLimit}
            onSyncTelegramCloud={() =>
              cloudSavePortfolio(JSON.stringify(getCurrentBackupData()), Date.now())
            }
          />
        </Suspense>
      )}

      <UndoToast actionInfo={undoActionInfo} onDismiss={() => setUndoActionInfo(null)} />
    </div>
  );
}
