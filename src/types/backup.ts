import { OvdpBond, MonobankJar, Installment, JoyPurchase, WishlistItem, CashFlowItem, NetWorthSnapshot, PortfolioStrategy } from './index';

export interface FinmonBackupData {
  blackCardBalance: number;
  whiteCardBalance: number;
  usdRate: number;
  eurRate?: number;
  burnRate: number;
  inflationRate: number;
  portfolioStrategy: PortfolioStrategy;
  bonusAmount: number;
  bonds: OvdpBond[];
  jars: MonobankJar[];
  installments: Installment[];
  events?: CashFlowItem[];
  joyPurchases?: JoyPurchase[];
  wishlistItems?: WishlistItem[];
  monthlySnapshots?: NetWorthSnapshot[];
  creditLimit?: number;
}

export interface FinmonBackupSummary {
  exportedAt: string;
  appName: string;
  appVersion: string;
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur?: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  cushionBalance: number;
  totalBondsCount: number;
  totalBondsInvested: number;
  totalJarsCount: number;
  totalInstallmentsCount: number;
  burnRate: number;
  strategy: PortfolioStrategy;
}

export interface FinmonBackupFile {
  format: 'finmon_backup_package';
  version: string;
  timestamp: string;
  summary: FinmonBackupSummary;
  data: FinmonBackupData;
  checksum?: string;
}

export type SnapshotTrigger =
  | 'manual'
  | 'auto_interval'
  | 'before_delete'
  | 'before_reset'
  | 'before_import'
  | 'before_mutation';

export interface RecoverySnapshot {
  id: string;
  timestamp: string;
  title: string;
  trigger: SnapshotTrigger;
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur?: number;
  bondsCount: number;
  jarsCount: number;
  installmentsCount: number;
  data: FinmonBackupData;
}

export interface ImportValidationResult {
  isValid: boolean;
  error?: string;
  parsedFile?: FinmonBackupFile;
  stats?: {
    date: string;
    bondsCount: number;
    jarsCount: number;
    installmentsCount: number;
    netWorthUah: number;
    netWorthUsd: number;
  };
}
