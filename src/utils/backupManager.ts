import {
  FinmonBackupData,
  FinmonBackupFile,
  FinmonBackupSummary,
  RecoverySnapshot,
  SnapshotTrigger,
  ImportValidationResult,
} from '../types/backup';
import { toUah } from './finance';

export const RECOVERY_SNAPSHOTS_STORAGE_KEY = 'finmon_recovery_snapshots';
const MAX_SNAPSHOTS = 25;
const APP_VERSION = '2.4.0';

/**
 * Retrieve all saved recovery snapshots from localStorage
 */
export function getStoredRecoverySnapshots(): RecoverySnapshot[] {
  try {
    const raw = localStorage.getItem(RECOVERY_SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }
    return [];
  } catch (err) {
    console.warn('Failed to load recovery snapshots from localStorage', err);
    return [];
  }
}

/**
 * Save a new recovery snapshot (rotates out oldest if exceeding MAX_SNAPSHOTS)
 */
export function saveRecoverySnapshot(
  title: string,
  trigger: SnapshotTrigger,
  data: FinmonBackupData,
  stats: { netWorthUah: number; netWorthUsd: number }
): RecoverySnapshot {
  const currentSnapshots = getStoredRecoverySnapshots();

  const newSnapshot: RecoverySnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    title,
    trigger,
    netWorthUah: Math.round(stats.netWorthUah * 100) / 100,
    netWorthUsd: Math.round(stats.netWorthUsd * 100) / 100,
    bondsCount: data.bonds ? data.bonds.length : 0,
    jarsCount: data.jars ? data.jars.length : 0,
    installmentsCount: data.installments ? data.installments.length : 0,
    data: JSON.parse(JSON.stringify(data)),
  };

  const updated = [newSnapshot, ...currentSnapshots].slice(0, MAX_SNAPSHOTS);

  try {
    localStorage.setItem(RECOVERY_SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('LocalStorage quota warning when saving snapshot, trimming older snapshots', err);
    try {
      const trimmed = [newSnapshot, ...currentSnapshots.slice(0, 10)];
      localStorage.setItem(RECOVERY_SNAPSHOTS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch (e2) {
      console.warn('Failed to write snapshot even after trimming', e2);
    }
  }

  return newSnapshot;
}

/**
 * Delete a specific recovery snapshot
 */
export function deleteRecoverySnapshot(id: string): RecoverySnapshot[] {
  const current = getStoredRecoverySnapshots();
  const updated = current.filter((s) => s.id !== id);
  try {
    localStorage.setItem(RECOVERY_SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('Failed to delete snapshot', err);
  }
  return updated;
}

/**
 * Clear all stored snapshots
 */
export function clearAllRecoverySnapshots(): void {
  try {
    localStorage.removeItem(RECOVERY_SNAPSHOTS_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear snapshots', err);
  }
}

/**
 * Assemble a full portable backup package
 */
export function buildBackupPackage(
  data: FinmonBackupData,
  stats: {
    netWorthUah: number;
    netWorthUsd: number;
    netWorthEur?: number;
    cushionBalance: number;
  }
): FinmonBackupFile {
  const eurRate = data.eurRate && data.eurRate > 0 ? data.eurRate : 49.2;
  const rates = { usdRate: data.usdRate || 45.25, eurRate };
  const totalBondsInvested = data.bonds.reduce(
    (acc, b) => acc + toUah(Number(b.totalInvested) || 0, b.currency, rates),
    0
  );

  const summary: FinmonBackupSummary = {
    exportedAt: new Date().toISOString(),
    appName: 'FinMon',
    appVersion: APP_VERSION,
    netWorthUah: Math.round(stats.netWorthUah * 100) / 100,
    netWorthUsd: Math.round(stats.netWorthUsd * 100) / 100,
    netWorthEur: Math.round((stats.netWorthEur ?? stats.netWorthUah / eurRate) * 100) / 100,
    blackCardBalance: data.blackCardBalance,
    whiteCardBalance: data.whiteCardBalance,
    cushionBalance: stats.cushionBalance,
    totalBondsCount: data.bonds.length,
    totalBondsInvested: Math.round(totalBondsInvested * 100) / 100,
    totalJarsCount: data.jars.length,
    totalInstallmentsCount: data.installments.length,
    burnRate: data.burnRate,
    strategy: data.portfolioStrategy,
  };

  return {
    format: 'finmon_backup_package',
    version: APP_VERSION,
    timestamp: new Date().toISOString(),
    summary,
    data: JSON.parse(JSON.stringify(data)),
  };
}

/**
 * Trigger browser file download with a given text/blob
 */
export function triggerFileDownload(content: string, filename: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export full backup as downloadable JSON file
 */
export function exportBackupJson(
  data: FinmonBackupData,
  stats: {
    netWorthUah: number;
    netWorthUsd: number;
    cushionBalance: number;
  }
): void {
  const backup = buildBackupPackage(data, stats);
  const jsonStr = JSON.stringify(backup, null, 2);
  const dateStr = new Date().toISOString().slice(0, 10);
  const timeStr = new Date().toTimeString().slice(0, 5).replace(':', '');
  const filename = `finmon_backup_${dateStr}_${timeStr}.json`;
  triggerFileDownload(jsonStr, filename, 'application/json');
}

/**
 * Generate formatted CSV statistics report (ready for Excel / Google Sheets)
 */
export function generateStatisticsCsv(
  data: FinmonBackupData,
  stats: {
    netWorthUah: number;
    netWorthUsd: number;
    netWorthEur?: number;
    cushionBalance: number;
  }
): string {
  const eurRate = data.eurRate && data.eurRate > 0 ? data.eurRate : 49.2;
  const eurVal = stats.netWorthEur ?? (eurRate > 0 ? stats.netWorthUah / eurRate : 0);
  const date = new Date().toLocaleString('uk-UA');
  const lines: string[] = [];

  lines.push('ФИНАНСОВЫЙ ОТЧЕТ FINMON');
  lines.push(`Дата экспорта;${date}`);
  lines.push(`Версия;${APP_VERSION}`);
  lines.push(`Курс USD/UAH;${data.usdRate.toFixed(2)} ₴`);
  lines.push(`Курс EUR/UAH;${eurRate.toFixed(2)} ₴`);
  lines.push('');

  // 1. Сводка активов
  lines.push('СВОДКА КАПИТАЛА (NET WORTH)');
  lines.push('Показатель;Значение UAH;Значение USD;Значение EUR');
  lines.push(
    `Общий капитал;${stats.netWorthUah.toFixed(2)};${stats.netWorthUsd.toFixed(2)};${eurVal.toFixed(2)}`
  );
  lines.push(
    `Черная карта Monobank;${data.blackCardBalance.toFixed(2)};${(data.blackCardBalance / data.usdRate).toFixed(2)};${(data.blackCardBalance / eurRate).toFixed(2)}`
  );
  lines.push(
    `Белая карта Monobank;${data.whiteCardBalance.toFixed(2)};${(data.whiteCardBalance / data.usdRate).toFixed(2)};${(data.whiteCardBalance / eurRate).toFixed(2)}`
  );
  lines.push(
    `Подушка безопасности;${stats.cushionBalance.toFixed(2)};${(stats.cushionBalance / data.usdRate).toFixed(2)};${(stats.cushionBalance / eurRate).toFixed(2)}`
  );
  lines.push(
    `Расходы в месяц;${data.burnRate.toFixed(2)};${(data.burnRate / data.usdRate).toFixed(2)};${(data.burnRate / eurRate).toFixed(2)}`
  );
  lines.push('');

  // 2. Портфель ОВДП
  lines.push('ПОРТФЕЛЬ ОВДП');
  lines.push('Код;Валюта;Штук;Вложено;Номинал;Ставка %;Купон;Выплата;Погашение');
  data.bonds.forEach((b) => {
    lines.push(
      `"${b.code}";"${b.currency || 'UAH'}";${b.units};${b.totalInvested.toFixed(2)};${b.nominalValue.toFixed(2)};${b.nominalRate}%;${b.couponPayment.toFixed(2)};${b.nextPaymentDate};${b.maturityDate}`
    );
  });
  lines.push('');

  // 3. Счета и банки Monobank
  lines.push('СЧЕТА И БАНКИ MONOBANK');
  lines.push('Название;Валюта;Баланс;Цель;Прогресс %');
  data.jars.forEach((j) => {
    const prog = j.goal > 0 ? ((j.balance / j.goal) * 100).toFixed(1) + '%' : '—';
    lines.push(`"${j.name}";"${j.currency}";${j.balance.toFixed(2)};${j.goal.toFixed(2)};${prog}`);
  });
  lines.push('');

  // 4. Рассрочки
  lines.push('РАССРОЧКИ');
  lines.push('Магазин;Платеж в месяц UAH;Осталось месяцев;Всего месяцев;Общая сумма UAH');
  data.installments.forEach((i) => {
    lines.push(
      `"${i.merchant}";${i.monthlyPayment.toFixed(2)};${i.remainingMonths};${i.totalMonths};${i.totalAmount.toFixed(2)}`
    );
  });

  return lines.join('\r\n');
}

/**
 * Validate and safely parse an incoming backup file or raw JSON
 */
export function validateAndParseBackupJson(jsonString: string): ImportValidationResult {
  if (!jsonString || !jsonString.trim()) {
    return { isValid: false, error: 'Файл или текст пуст. Укажите корректный JSON бэкапа.' };
  }

  try {
    const parsed = JSON.parse(jsonString);

    // Accept both standard FinmonBackupFile and legacy raw data objects
    let dataPayload: FinmonBackupData | null = null;
    let summaryPayload: FinmonBackupSummary | null = null;

    if (parsed.format === 'finmon_backup_package' && parsed.data) {
      dataPayload = parsed.data;
      summaryPayload = parsed.summary;
    } else if (parsed.bonds || parsed.jars || parsed.blackCardBalance !== undefined) {
      // Direct raw data object
      dataPayload = parsed as FinmonBackupData;
    }

    if (!dataPayload) {
      return {
        isValid: false,
        error: 'Неверный формат бэкапа. Отсутствуют ключевые финансовые поля (bonds, jars, cardBalance).',
      };
    }

    // Validate essential types
    if (!Array.isArray(dataPayload.bonds)) {
      return { isValid: false, error: 'Поле "bonds" (облигации ОВДП) повреждено или не является списком.' };
    }
    if (!Array.isArray(dataPayload.jars)) {
      return { isValid: false, error: 'Поле "jars" (банки Monobank) повреждено или не является списком.' };
    }

    // Sanitize numerical fields
    const blackCard = typeof dataPayload.blackCardBalance === 'number' ? dataPayload.blackCardBalance : 0;
    const whiteCard = typeof dataPayload.whiteCardBalance === 'number' ? dataPayload.whiteCardBalance : 0;
    const usdRate = typeof dataPayload.usdRate === 'number' && dataPayload.usdRate > 0 ? dataPayload.usdRate : 45.25;
    const eurRate = typeof dataPayload.eurRate === 'number' && dataPayload.eurRate > 0 ? dataPayload.eurRate : 49.2;
    const burnRate = typeof dataPayload.burnRate === 'number' && dataPayload.burnRate > 0 ? dataPayload.burnRate : 15000;
    const inflationRate = typeof dataPayload.inflationRate === 'number' ? dataPayload.inflationRate : 9.0;
    const bonusAmount = typeof dataPayload.bonusAmount === 'number' ? dataPayload.bonusAmount : 45000;
    const strategy = ['balanced', 'growth', 'safety'].includes(dataPayload.portfolioStrategy)
      ? dataPayload.portfolioStrategy
      : 'balanced';

    const rates = { usdRate, eurRate };
    // Calculate approximate net worth from file data
    const bondsInvested = dataPayload.bonds.reduce(
      (acc, b) => acc + toUah(Number(b.totalInvested) || 0, b.currency, rates),
      0
    );
    const jarsTotalUah = dataPayload.jars.reduce(
      (acc, j) => acc + toUah(Number(j.balance) || 0, j.currency, rates),
      0
    );
    const calculatedNwUah = bondsInvested + jarsTotalUah + blackCard + whiteCard;
    const calculatedNwUsd = calculatedNwUah / usdRate;

    const sanitizedData: FinmonBackupData = {
      blackCardBalance: blackCard,
      whiteCardBalance: whiteCard,
      usdRate,
      eurRate,
      burnRate,
      inflationRate,
      portfolioStrategy: strategy,
      bonusAmount,
      bonds: dataPayload.bonds,
      jars: dataPayload.jars,
      installments: Array.isArray(dataPayload.installments) ? dataPayload.installments : [],
      events: Array.isArray(dataPayload.events) ? dataPayload.events : [],
      joyPurchases: Array.isArray(dataPayload.joyPurchases) ? dataPayload.joyPurchases : [],
      wishlistItems: Array.isArray(dataPayload.wishlistItems) ? dataPayload.wishlistItems : [],
      monthlySnapshots: Array.isArray(dataPayload.monthlySnapshots) ? dataPayload.monthlySnapshots : undefined,
      creditLimit: typeof dataPayload.creditLimit === 'number' ? dataPayload.creditLimit : undefined,
    };

    const finalFile: FinmonBackupFile = {
      format: 'finmon_backup_package',
      version: parsed.version || APP_VERSION,
      timestamp: parsed.timestamp || summaryPayload?.exportedAt || new Date().toISOString(),
      summary: summaryPayload || {
        exportedAt: parsed.timestamp || new Date().toISOString(),
        appName: 'FinMon Terminal',
        appVersion: parsed.version || APP_VERSION,
        netWorthUah: calculatedNwUah,
        netWorthUsd: calculatedNwUsd,
        blackCardBalance: blackCard,
        whiteCardBalance: whiteCard,
        cushionBalance: sanitizedData.jars.find((j) => j.id === 'cushion')?.balance || 0,
        totalBondsCount: sanitizedData.bonds.length,
        totalBondsInvested: bondsInvested,
        totalJarsCount: sanitizedData.jars.length,
        totalInstallmentsCount: sanitizedData.installments.length,
        burnRate,
        strategy,
      },
      data: sanitizedData,
    };

    return {
      isValid: true,
      parsedFile: finalFile,
      stats: {
        date: finalFile.timestamp,
        bondsCount: sanitizedData.bonds.length,
        jarsCount: sanitizedData.jars.length,
        installmentsCount: sanitizedData.installments.length,
        netWorthUah: Math.round(calculatedNwUah),
        netWorthUsd: Math.round(calculatedNwUsd),
      },
    };
  } catch (err: any) {
    return {
      isValid: false,
      error: `Ошибка синтаксиса JSON: ${err?.message || 'Невозможно распарсить файл'}`,
    };
  }
}

/**
 * Format timestamp into human-readable date & time string
 */
export function formatSnapshotDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString('ru-RU', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return isoString;
  }
}
