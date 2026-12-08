const CHUNK_SIZE = 3400;
const META_KEY = 'fm2_meta';
const CHUNK_PREFIX = 'fm2_c';
const MONO_TOKEN_KEY = 'fm2_mono_token';
const CLOUD_TIMEOUT_MS = 2500;

interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id?: number;
      first_name?: string;
      username?: string;
    };
  };
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
  CloudStorage?: {
    getItem: (key: string, cb: (err: unknown, value?: string) => void) => void;
    setItem: (key: string, value: string, cb: (err: unknown, ok?: boolean) => void) => void;
  };
}

function getTg(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp || null;
}

export function isTelegramMiniApp(): boolean {
  const tg = getTg();
  return Boolean(tg && typeof tg.initData === 'string' && tg.initData.length > 0);
}

export function hasTelegramCloudStorage(): boolean {
  const tg = getTg();
  return Boolean(tg?.CloudStorage && isTelegramMiniApp());
}

export function getTelegramUserName(): string | null {
  return getTg()?.initDataUnsafe?.user?.first_name || null;
}

export function initTelegramWebApp(): void {
  const tg = getTg();
  if (!tg) return;
  try {
    tg.ready?.();
    tg.expand?.();
    tg.setHeaderColor?.('#090D14');
    tg.setBackgroundColor?.('#090D14');
  } catch {
    // ignore outside Telegram WebView
  }
}

export function openExternalLink(url: string): void {
  const tg = getTg();
  try {
    if (tg?.openLink && isTelegramMiniApp()) {
      tg.openLink(url);
      return;
    }
  } catch {
    // fallback below
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function triggerHaptic(kind: 'light' | 'success' | 'warning' = 'light'): void {
  const hf = getTg()?.HapticFeedback;
  if (!hf) return;
  try {
    if (kind === 'light') hf.impactOccurred?.('light');
    else hf.notificationOccurred?.(kind);
  } catch {
    // ignore
  }
}

function cloudGetItem(key: string): Promise<string | null> {
  const cs = getTg()?.CloudStorage;
  if (!cs || !isTelegramMiniApp()) return Promise.resolve(null);

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), CLOUD_TIMEOUT_MS);
    try {
      cs.getItem(key, (err, value) => {
        window.clearTimeout(timer);
        if (err || typeof value !== 'string') resolve(null);
        else resolve(value);
      });
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

function cloudSetItem(key: string, value: string): Promise<boolean> {
  const cs = getTg()?.CloudStorage;
  if (!cs || !isTelegramMiniApp()) return Promise.resolve(false);

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(false), CLOUD_TIMEOUT_MS);
    try {
      cs.setItem(key, value, (err, ok) => {
        window.clearTimeout(timer);
        resolve(!err && Boolean(ok));
      });
    } catch {
      window.clearTimeout(timer);
      resolve(false);
    }
  });
}

export async function cloudSaveState(jsonStr: string, updatedAt: number): Promise<boolean> {
  if (!hasTelegramCloudStorage()) return false;
  const chunks: string[] = [];
  for (let i = 0; i < jsonStr.length; i += CHUNK_SIZE) {
    chunks.push(jsonStr.slice(i, i + CHUNK_SIZE));
  }
  if (chunks.length > 25) return false;

  const results = await Promise.all(
    chunks.map((chunk, idx) => cloudSetItem(`${CHUNK_PREFIX}${idx}`, chunk))
  );
  if (results.some((ok) => !ok)) return false;

  return cloudSetItem(META_KEY, JSON.stringify({ chunks: chunks.length, updatedAt }));
}

export async function cloudLoadState(): Promise<{ jsonStr: string; updatedAt: number } | null> {
  if (!hasTelegramCloudStorage()) return null;
  const metaRaw = await cloudGetItem(META_KEY);
  if (!metaRaw) return null;

  try {
    const meta = JSON.parse(metaRaw) as { chunks?: number; updatedAt?: number };
    const count = Number(meta?.chunks) || 0;
    if (count <= 0 || count > 25) return null;

    const parts = await Promise.all(
      Array.from({ length: count }, (_, idx) => cloudGetItem(`${CHUNK_PREFIX}${idx}`))
    );
    if (parts.some((p) => p === null)) return null;

    return {
      jsonStr: parts.join(''),
      updatedAt: Number(meta.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

export async function cloudSaveMonoToken(token: string): Promise<boolean> {
  if (!hasTelegramCloudStorage()) return false;
  return cloudSetItem(MONO_TOKEN_KEY, token.trim());
}

export async function cloudLoadMonoToken(): Promise<string> {
  if (!hasTelegramCloudStorage()) return '';
  const val = await cloudGetItem(MONO_TOKEN_KEY);
  return val ? val.trim() : '';
}
