import {
  AiFinancialTip,
  FinancialMutation,
  GroundingSource,
  MarketPulseData,
  ThinkingDepth,
} from '../types';
import { extractNaturalLanguageMutations } from '../utils/finance';
import { cloudLoadSettings, cloudSaveSettings } from './telegram';

const API_KEY_STORAGE = 'finmon_gemini_api_key';
const MODEL_STORAGE = 'finmon_gemini_model';
const MARKET_PULSE_CACHE_KEY = 'finmon_market_pulse_v1';
const MARKET_PULSE_TTL_MS = 10 * 60 * 1000;

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const AVAILABLE_GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (по умолчанию)' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (публичный API)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (публичный API)' },
];

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function getStoredModel(): string {
  try {
    return localStorage.getItem(MODEL_STORAGE) || DEFAULT_GEMINI_MODEL;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function hasClientApiKey(): boolean {
  return getStoredApiKey().trim().length > 10;
}

export async function saveAiSettings(apiKey: string, model: string): Promise<void> {
  const cleanKey = apiKey.trim();
  const cleanModel = model.trim() || DEFAULT_GEMINI_MODEL;
  try {
    if (cleanKey) localStorage.setItem(API_KEY_STORAGE, cleanKey);
    else localStorage.removeItem(API_KEY_STORAGE);
    localStorage.setItem(MODEL_STORAGE, cleanModel);
  } catch {
    // ignore storage errors
  }
  await cloudSaveSettings(cleanKey, cleanModel);
}

export async function hydrateAiSettingsFromCloud(): Promise<void> {
  const cloud = await cloudLoadSettings();
  if (!cloud) return;
  try {
    if (cloud.apiKey && !localStorage.getItem(API_KEY_STORAGE)) {
      localStorage.setItem(API_KEY_STORAGE, cloud.apiKey);
    }
    if (cloud.model && !localStorage.getItem(MODEL_STORAGE)) {
      localStorage.setItem(MODEL_STORAGE, cloud.model);
    }
  } catch {
    // ignore
  }
}

async function loadBrowserGenAi(apiKey: string) {
  const mod = await import('@google/genai/web');
  return {
    ai: new mod.GoogleGenAI({ apiKey }),
    ThinkingLevel: mod.ThinkingLevel,
    Type: mod.Type,
  };
}

function resolveThinkingLevel(ThinkingLevelEnum: any, depth?: ThinkingDepth) {
  switch ((depth || 'MEDIUM').toUpperCase()) {
    case 'LOW':
      return ThinkingLevelEnum.LOW;
    case 'HIGH':
      return ThinkingLevelEnum.HIGH;
    case 'XHIGH':
      return ThinkingLevelEnum.XHIGH;
    case 'MEDIUM':
    default:
      return ThinkingLevelEnum.MEDIUM;
  }
}

function extractGroundingSources(response: any): GroundingSource[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ title: String(title), uri: String(uri) });
    }
  }
  return sources.slice(0, 6);
}

function buildAdvisorSystemInstruction(portfolioData: any): string {
  const jarsList = Array.isArray(portfolioData?.jars)
    ? portfolioData.jars.map((j: any) => `${j.name} (${j.id}): ${j.balance} ${j.currency}`).join(', ')
    : 'нет данных';

  return `Ты — FinMon Wealth Consilium: персональный финансовый аналитик по управлению капиталом в Украине (Monobank, ОВДП 0% налога, подушка безопасности, валютный щит, рассрочки 0%).

КОНТЕКСТ ПОРТФЕЛЯ ПОЛЬЗОВАТЕЛЯ:
- Чистый капитал (Net Worth): ${Number(portfolioData?.netWorthUah || 0).toLocaleString('uk-UA')} ₴ ($${Number(portfolioData?.netWorthUsd || 0).toLocaleString('en-US')})
- ОВДП: ${portfolioData?.ovdpCount || 0} шт. на ${Number(portfolioData?.ovdpTotalInvested || 0).toLocaleString('uk-UA')} ₴, средняя ставка ${portfolioData?.weightedOvdpRate || 16.32}%, купоны ${Number(portfolioData?.ovdpAnnualCoupon || 0).toLocaleString('uk-UA')} ₴/год (${Number(portfolioData?.ovdpMonthlyCoupon || 0).toLocaleString('uk-UA')} ₴/мес, 0% НДФЛ и 0% ВЗ).
- Подушка безопасности: ${Number(portfolioData?.cushionBalance || 0).toLocaleString('uk-UA')} ₴ из цели ${Number(portfolioData?.cushionGoal || 50000).toLocaleString('uk-UA')} ₴.
- Валюта USD: $${portfolioData?.usdBalance || 0} (курс ${portfolioData?.usdRate || 45.25} ₴/$, доля ~${portfolioData?.usdSharePercent || 0}%, цель $1 000 для валютных ОВДП).
- Чёрная карта: ${Number(portfolioData?.blackCardBalance || 0).toLocaleString('uk-UA')} ₴ · Белая карта: ${Number(portfolioData?.whiteCardBalance || 0).toLocaleString('uk-UA')} ₴.
- Банки: ${jarsList}.
- Рассрочки Monobank (0.00001%): ${Number(portfolioData?.activeInstallmentsMonthly || 0).toLocaleString('uk-UA')} ₴/мес.
- Месячные расходы (Burn Rate): ${Number(portfolioData?.burnRate || 15000).toLocaleString('uk-UA')} ₴/мес.
- Активная стратегия: ${portfolioData?.strategy || 'balanced'}.

ТРЕБОВАНИЯ К ОТВЕТУ:
- Отвечай на русском языке, структурно, чётко, с конкретными цифрами и расчётами из портфеля.
- Учитывай, что ОВДП не облагаются налогами (0% против 23% на депозитах), а 1 лот на вторичном рынке стоит ~1 050 ₴.`;
}

function missingKeyMessage(): string {
  return 'Укажите Gemini API-ключ в Настройках (⚙️), чтобы ИИ работал напрямую без локального сервера.';
}

export async function analyzeScreenshots(
  images: Array<{ imageBase64: string; mimeType: string }>,
  clientContext: any
): Promise<any> {
  const apiKey = getStoredApiKey().trim();
  const model = getStoredModel();

  if (apiKey) {
    const { ai, ThinkingLevel, Type } = await loadBrowserGenAi(apiKey);
    const normalized = images.slice(0, 4).map((img) => ({
      data: String(img.imageBase64).replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
      mimeType: img.mimeType || 'image/jpeg',
    }));

    const prompt = `Ты — специализированный модуль распознавания интерфейсов Monobank (Украина).
Тебе передано ${normalized.length} скриншот(ов). Объедини данные в одну сводку без дублей.
Известные значения: Чёрная карта ${clientContext?.blackCardBalance ?? '—'} ₴, Белая карта ${clientContext?.whiteCardBalance ?? '—'} ₴, Подушка ${clientContext?.cushionBalance ?? '—'} ₴, USD $${clientContext?.usdBalance ?? '—'}.
1. Извлекай ТОЛЬКО реально видимые на скриншотах числа.
2. Сопоставляй банки: "cushion" (Подушка), "usd_buffer" (Доллары/USD), "tech" (Техника), "health" (Здоров'я), "gas" (Бензин), "spotify" (Spotify), "sracklink" (сраклинк/Starlink), "leisure" (Досуг), "capital_transit" (Капитал).
3. Для ОВДП укажи code (6 цифр), totalInvested, rate, units.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        screenType: { type: Type.STRING },
        title: { type: Type.STRING },
        confidence: { type: Type.NUMBER },
        summary: { type: Type.STRING },
        extracted: {
          type: Type.OBJECT,
          properties: {
            cardBalance: { type: Type.NUMBER, nullable: true },
            whiteCardBalance: { type: Type.NUMBER, nullable: true },
            jars: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  name: { type: Type.STRING },
                  balance: { type: Type.NUMBER },
                  goal: { type: Type.NUMBER, nullable: true },
                  currency: { type: Type.STRING },
                },
                required: ['id', 'name', 'balance', 'currency'],
              },
            },
            ovdp: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  code: { type: Type.STRING },
                  units: { type: Type.NUMBER },
                  totalInvested: { type: Type.NUMBER },
                  rate: { type: Type.NUMBER },
                  nextPaymentDate: { type: Type.STRING, nullable: true },
                },
                required: ['code', 'units', 'totalInvested', 'rate'],
              },
            },
          },
        },
        diffSuggestions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              field: { type: Type.STRING },
              oldValue: { type: Type.STRING, nullable: true },
              newValue: { type: Type.STRING },
              label: { type: Type.STRING },
            },
            required: ['field', 'newValue', 'label'],
          },
        },
      },
      required: ['screenType', 'title', 'confidence', 'summary', 'extracted', 'diffSuggestions'],
    };

    const parts: any[] = normalized.map((img) => ({
      inlineData: { mimeType: img.mimeType, data: img.data },
    }));
    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
        responseSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return JSON.parse(response.text || '{}');
  }

  try {
    const res = await fetch('/api/parse-screenshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ images, clientContext }),
    });
    const resData = await res.json().catch(() => ({}));
    if (res.ok && resData?.success && resData?.data) {
      return resData.data;
    }
    throw new Error(resData?.error || missingKeyMessage());
  } catch (err: any) {
    throw new Error(err?.message || missingKeyMessage());
  }
}

export async function streamAdvisor(params: {
  query: string;
  portfolioData: any;
  thinkingDepth: ThinkingDepth;
  useWebSearch: boolean;
  signal?: AbortSignal;
  onChunk: (delta: string) => void;
}): Promise<{
  engine: string;
  sources: GroundingSource[];
  mutations: FinancialMutation[];
}> {
  const { query, portfolioData, thinkingDepth, useWebSearch, signal, onChunk } = params;
  const mutations = extractNaturalLanguageMutations(query, portfolioData);
  const apiKey = getStoredApiKey().trim();
  const model = getStoredModel();

  if (apiKey) {
    const { ai, ThinkingLevel } = await loadBrowserGenAi(apiKey);
    const systemInstruction = buildAdvisorSystemInstruction(portfolioData);
    const mutationNote =
      mutations.length > 0
        ? `\n\n[СИСТЕМА: Операции распознаны и применены: ${mutations.map((m) => m.description).join('; ')}. Подтверди их и посчитай эффект.]`
        : '';

    const config: any = {
      systemInstruction,
      thinkingConfig: { thinkingLevel: resolveThinkingLevel(ThinkingLevel, thinkingDepth) },
    };
    if (useWebSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    const stream = await ai.models.generateContentStream({
      model,
      contents: `${query}${mutationNote}`,
      config,
    });

    let lastChunk: any = null;
    for await (const chunk of stream) {
      if (signal?.aborted) break;
      lastChunk = chunk;
      if (chunk.text) onChunk(chunk.text);
    }

    return {
      engine: model,
      sources: extractGroundingSources(lastChunk),
      mutations,
    };
  }

  const res = await fetch('/api/ai-advisor/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, portfolioData, thinkingDepth, useWebSearch }),
    signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    const err: any = new Error(errText || missingKeyMessage());
    err.mutations = mutations;
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let engine = DEFAULT_GEMINI_MODEL;
  let sources: GroundingSource[] = [];
  let doneMutations = mutations;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const event = JSON.parse(jsonStr);
        if (event.type === 'chunk' && typeof event.text === 'string') {
          onChunk(event.text);
        } else if (event.type === 'done') {
          engine = event.engine || engine;
          if (Array.isArray(event.sources)) sources = event.sources;
          if (Array.isArray(event.mutations)) doneMutations = event.mutations;
        } else if (event.type === 'error') {
          const err: any = new Error(event.message || 'Ошибка генерации ответа.');
          err.mutations = Array.isArray(event.mutations) ? event.mutations : mutations;
          throw err;
        }
      } catch (e: any) {
        if (e?.mutations !== undefined) throw e;
      }
    }
  }

  return { engine, sources, mutations: doneMutations };
}

export async function fetchRecommendations(portfolioData: any): Promise<{
  summary: string;
  tips: AiFinancialTip[];
}> {
  const apiKey = getStoredApiKey().trim();
  const model = getStoredModel();

  if (apiKey) {
    const { ai, ThinkingLevel, Type } = await loadBrowserGenAi(apiKey);
    const prompt = `Проанализируй портфель инвестора (Украина, ОВДП 0% налога, Monobank):
- Капитал: ${Number(portfolioData.netWorthUah || 0).toLocaleString('uk-UA')} ₴
- ОВДП: ${portfolioData.ovdpCount || 0} шт. на ${Number(portfolioData.ovdpTotalInvested || 0).toLocaleString('uk-UA')} ₴, ставка ${portfolioData.weightedOvdpRate || 16.3}%
- Подушка: ${Number(portfolioData.cushionBalance || 0).toLocaleString('uk-UA')} / ${Number(portfolioData.cushionGoal || 50000).toLocaleString('uk-UA')} ₴
- USD: $${portfolioData.usdBalance || 0} (курс ${portfolioData.usdRate || 45.25})
- Свободный кэш: ${Number(portfolioData.freeCashForLots || 0).toLocaleString('uk-UA')} ₴
- Стратегия: ${portfolioData.strategy || 'balanced'}
Сформируй 4 компактных практических совета на русском языке.`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            healthScore: { type: Type.NUMBER },
            tips: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  details: { type: Type.STRING },
                  impact: { type: Type.STRING },
                  actionText: { type: Type.STRING },
                  actionType: { type: Type.STRING },
                  actionPayload: { type: Type.STRING },
                },
                required: ['id', 'category', 'priority', 'title', 'summary', 'details'],
              },
            },
          },
          required: ['summary', 'healthScore', 'tips'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(response.text || '{}');
    if (Array.isArray(parsed?.tips) && parsed.tips.length > 0) {
      return { summary: parsed.summary || '', tips: parsed.tips };
    }
    throw new Error('Пустой ответ Gemini API.');
  }

  const res = await fetch('/api/ai-advisor/recommendations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ portfolioData, force: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data?.success && Array.isArray(data.tips) && data.tips.length > 0) {
    return { summary: data.summary || '', tips: data.tips };
  }
  throw new Error(data?.error || missingKeyMessage());
}

export async function fetchMarketPulse(force = false): Promise<{
  data: MarketPulseData;
  fromCache?: boolean;
}> {
  if (!force) {
    try {
      const cachedRaw = localStorage.getItem(MARKET_PULSE_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as { data: MarketPulseData; timestamp: number };
        if (cached?.data && Date.now() - cached.timestamp < MARKET_PULSE_TTL_MS) {
          return { data: cached.data, fromCache: true };
        }
      }
    } catch {
      // ignore cache errors
    }
  }

  const apiKey = getStoredApiKey().trim();
  const model = getStoredModel();

  try {
    if (apiKey) {
      const { ai, ThinkingLevel } = await loadBrowserGenAi(apiKey);
      const prompt = `Найди актуальные на сегодня показатели Украины:
1. Официальный курс USD/UAH НБУ.
2. Курс продажи USD/UAH в Monobank.
3. Диапазон доходности гривневых ОВДП.
4. Уровень годовой инфляции в Украине (%).
Верни ТОЛЬКО JSON-объект без markdown: {"usdRateNbu": number|null, "usdRateMonoSell": number|null, "ovdpYieldRange": string, "inflationRate": number|null, "summary": string}`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      const raw = (response.text || '').trim();
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
      const pulseData: MarketPulseData = {
        usdRateNbu: typeof parsed.usdRateNbu === 'number' && parsed.usdRateNbu > 20 ? parsed.usdRateNbu : null,
        usdRateMonoSell: typeof parsed.usdRateMonoSell === 'number' && parsed.usdRateMonoSell > 20 ? parsed.usdRateMonoSell : null,
        ovdpYieldRange: typeof parsed.ovdpYieldRange === 'string' && parsed.ovdpYieldRange.trim() ? parsed.ovdpYieldRange : '15.3% – 16.8%',
        inflationRate: typeof parsed.inflationRate === 'number' ? parsed.inflationRate : null,
        summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary : raw.slice(0, 220),
        sources: extractGroundingSources(response),
        updatedAt: new Date().toISOString(),
        engine: model,
      };
      try {
        localStorage.setItem(MARKET_PULSE_CACHE_KEY, JSON.stringify({ data: pulseData, timestamp: Date.now() }));
      } catch {
        // ignore
      }
      return { data: pulseData };
    }

    const res = await fetch(`/api/market-pulse${force ? '?force=1' : ''}`, {
      signal: AbortSignal.timeout(15000),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && json?.data) {
      try {
        localStorage.setItem(MARKET_PULSE_CACHE_KEY, JSON.stringify({ data: json.data, timestamp: Date.now() }));
      } catch {
        // ignore
      }
      return { data: json.data };
    }
    throw new Error(json?.error || missingKeyMessage());
  } catch (err: any) {
    try {
      const staleRaw = localStorage.getItem(MARKET_PULSE_CACHE_KEY);
      if (staleRaw) {
        const stale = JSON.parse(staleRaw) as { data: MarketPulseData };
        if (stale?.data) {
          return { data: stale.data, fromCache: true };
        }
      }
    } catch {
      // ignore
    }
    throw new Error(err?.message || missingKeyMessage());
  }
}
