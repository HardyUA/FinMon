import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = 3000;

app.use(express.json({ limit: '256kb' }));

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const apiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;

if (apiKey) {
  aiClient = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveThinkingLevel(depth?: string): ThinkingLevel {
  switch ((depth || 'MEDIUM').toUpperCase()) {
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'XHIGH':
      return ThinkingLevel.XHIGH;
    case 'MEDIUM':
    default:
      return ThinkingLevel.MEDIUM;
  }
}

function extractGroundingSources(response: any): Array<{ title: string; uri: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; uri: string }> = [];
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

// Quota & Rate-Limit Shield for Gemini API
let geminiQuotaCooldownUntil = 0;

function getQuotaCooldownSeconds(): number {
  return Math.max(0, Math.ceil((geminiQuotaCooldownUntil - Date.now()) / 1000));
}

function handleGeminiApiError(context: string, err: any): { isQuota: boolean; retryAfterSeconds: number; message: string } {
  const errMsg = err?.message || String(err || '');
  const isOverloadedOrQuota =
    errMsg.includes('429') ||
    errMsg.includes('RESOURCE_EXHAUSTED') ||
    errMsg.includes('overloaded') ||
    errMsg.includes('503') ||
    errMsg.includes('UNAVAILABLE') ||
    errMsg.includes('quota') ||
    errMsg.includes('Quota exceeded') ||
    err?.status === 429 ||
    err?.status === 503 ||
    err?.status === 'RESOURCE_EXHAUSTED';

  let retryDelayMs = 45000;
  if (isOverloadedOrQuota) {
    const match = errMsg.match(/retry in ([0-9.]+)\s*s/i) || errMsg.match(/retryDelay["']?\s*:\s*["']?(\d+)s/i);
    if (match && match[1]) {
      const parsedSeconds = parseFloat(match[1]);
      if (!isNaN(parsedSeconds) && parsedSeconds > 0) {
        retryDelayMs = Math.ceil(parsedSeconds * 1000) + 2000;
      }
    }
    geminiQuotaCooldownUntil = Date.now() + Math.max(retryDelayMs, 45000);
    const retryAfterSeconds = Math.ceil(Math.max(retryDelayMs, 45000) / 1000);
    console.warn(`[Gemini 4] ${context}: Quota or temporary overload (${retryAfterSeconds}s cooldown).`);
    return {
      isQuota: true,
      retryAfterSeconds,
      message: `Превышен лимит запросов Gemini 4. Повторите попытку через ${retryAfterSeconds} сек.`,
    };
  }

  console.error(`[Gemini 4] ${context} error:`, errMsg);
  return {
    isQuota: false,
    retryAfterSeconds: 0,
    message: errMsg || 'Ошибка при обращении к Gemini 4 API.',
  };
}

// In-memory cache for structured recommendations (5 min TTL) & market pulse (10 min TTL)
interface CacheEntry {
  data: any;
  timestamp: number;
}
const recommendationsCache = new Map<string, CacheEntry>();
let marketPulseCache: CacheEntry | null = null;

// Unified Batch Monobank Screenshot Analyzer (Gemini 4 Vision with strict responseSchema)
async function handleBatchScreenshotAnalysis(req: express.Request, res: express.Response) {
  try {
    const { imageBase64, mimeType = 'image/jpeg', images, clientContext } = req.body;

    const normalizedImages: Array<{ data: string; mimeType: string }> = [];
    if (Array.isArray(images) && images.length > 0) {
      for (const img of images.slice(0, 4)) {
        if (img?.imageBase64) {
          normalizedImages.push({
            data: String(img.imageBase64).replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
            mimeType: img.mimeType || 'image/jpeg',
          });
        }
      }
    } else if (imageBase64) {
      normalizedImages.push({
        data: String(imageBase64).replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
        mimeType: mimeType || 'image/jpeg',
      });
    }

    if (normalizedImages.length === 0) {
      return res.status(400).json({ success: false, error: 'Загрузите хотя бы один скриншот Monobank.' });
    }

    if (!aiClient) {
      return res.status(503).json({
        success: false,
        error: 'GEMINI_API_KEY не настроен на сервере. Распознавание скриншотов временно недоступно.',
      });
    }

    const cooldown = getQuotaCooldownSeconds();
    if (cooldown > 0) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown,
        error: `Лимит запросов Gemini 4 временно исчерпан. Повторите через ${cooldown} сек.`,
      });
    }

    const prompt = `
Ты — специализированный финансовый модуль распознавания интерфейсов Monobank (Украина) на базе Gemini 4.
Тебе передано ${normalizedImages.length} скриншот(ов) пользователя. Объедини данные со ВСЕХ переданных изображений в одну непротиворечивую сводку (не дублируй одинаковые банки или облигации).

Типы экранов Monobank:
- "CAPITAL_SUMMARY" — экран «Капітал» (Чорна картка, Біла картка, Банки UAH, Банки USD, Державні облігації).
- "CARD_BALANCE" — баланс Чёрной или Белой карты.
- "JARS_LIST" — список банок (Подушка, Техника, Здоров'я, На бензин, На Spotify, На сраклинк / Starlink, Капитал, Досуг, Доллары USD).
- "OVDP_PORTFOLIO" — список облигаций ОВДП (коды вроде 238992, 239081, 238968, 239016, 239107, ставки %, суммы в ₴, даты выплат).
- "INSTALLMENTS" — «Покупка частинами» (лимит, ежемесячные платежи).
- "MULTI_SCREEN" — если загружено 2 и более разных экрана.

Текущие известные значения портфеля для расчёта diffSuggestions:
- Черная карта: ${clientContext?.blackCardBalance ?? 'неизвестно'} ₴
- Белая карта: ${clientContext?.whiteCardBalance ?? 'неизвестно'} ₴
- Подушка: ${clientContext?.cushionBalance ?? 'неизвестно'} ₴
- Доллары USD: $${clientContext?.usdBalance ?? 'неизвестно'}
- Досуг: ${clientContext?.leisureBalance ?? 'неизвестно'} ₴

ПРАВИЛА ИЗВЛЕЧЕНИЯ:
1. Извлекай ТОЛЬКО реально видимые на скриншотах числа. Если какого-то поля нет на скриншотах — возвращай null или пустой массив, НЕ придумывай значения.
2. Если виден экран «Капітал», извлеки "cardBalance" (Чорна картка) и "whiteCardBalance" (Біла картка).
3. Для банок сопоставляй id: "cushion" (Подушка), "usd" (Доллары/USD), "tech" (Техника), "health" (Здоров'я), "gas" (Бензин), "spotify" (Spotify), "sracklink" (сраклинк/Starlink), "leisure" (Досуг), "capital_transit" (Капитал).
4. Для ОВДП укажи code (6 цифр), totalInvested (сумма в ₴), rate (годовая ставка %), и units (оцени как Math.round(totalInvested / 1045) если количество штук явно не написано на экране).
5. В diffSuggestions перечисли конкретные найденные обновления с понятной меткой (например: "Белая карта: 29 550.00 ₴", "ОВДП 238992: 69 020.13 ₴").
`;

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

    const parts: any[] = normalizedImages.map((img) => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.data,
      },
    }));
    parts.push({ text: prompt });

    try {
      const response = await aiClient.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = response.text || '{}';
      const parsed = JSON.parse(rawText);
      return res.json({
        success: true,
        data: parsed,
        imagesProcessed: normalizedImages.length,
        engine: GEMINI_MODEL,
      });
    } catch (err: any) {
      const handled = handleGeminiApiError('Analyze screenshots', err);
      return res.status(handled.isQuota ? 429 : 502).json({
        success: false,
        retryAfterSeconds: handled.retryAfterSeconds,
        error: handled.message,
      });
    }
  } catch (error: any) {
    console.error('Screenshot analysis failed:', error);
    return res.status(500).json({ success: false, error: error?.message || 'Failed to analyze screenshots' });
  }
}

const screenshotJsonLimit = express.json({ limit: '10mb' });
app.post('/api/analyze-screenshot', screenshotJsonLimit, handleBatchScreenshotAnalysis);
app.post('/api/parse-screenshots', screenshotJsonLimit, handleBatchScreenshotAnalysis);

// Helper to build the FinMon Wealth Consilium system prompt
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
- Черная карта: ${Number(portfolioData?.blackCardBalance || 0).toLocaleString('uk-UA')} ₴ · Белая карта: ${Number(portfolioData?.whiteCardBalance || 0).toLocaleString('uk-UA')} ₴.
- Банки: ${jarsList}.
- Рассрочки Monobank (0.00001%): ${Number(portfolioData?.activeInstallmentsMonthly || 0).toLocaleString('uk-UA')} ₴/мес.
- Месячные расходы (Burn Rate): ${Number(portfolioData?.burnRate || 15000).toLocaleString('uk-UA')} ₴/мес.
- Активная стратегия: ${portfolioData?.strategy || 'balanced'} (Баланс = 8% фонд радости; Рост/Защита = 5% фонд радости).

ТРЕБОВАНИЯ К ОТВЕТУ:
- Отвечай на русском языке, структурно, чётко, с конкретными цифрами и расчётами из портфеля (используй аккуратный Markdown: заголовки, списки, выделение ключевых сумм).
- Учитывай, что ОВДП в Украине не облагаются налогами (0% НДФЛ и 0% ВЗ против 23% на банковских депозитах), а 1 лот ОВДП на вторичном рынке стоит ~1 050 ₴.
- Не противоречь стратегии пользователя. Если включён веб-поиск, опирайся на найденные актуальные курсы НБУ / Monobank и доходности ОВДП.`;
}

// Endpoint 2A: Streaming AI Wealth Advisor (SSE with Gemini 4 ThinkingLevel + Google Search Grounding)
app.post('/api/ai-advisor/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: any) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const { query, scenario, portfolioData, thinkingDepth = 'MEDIUM', useWebSearch = false } = req.body;
    const cleanQuery = (query || '').trim();
    if (!cleanQuery && !scenario) {
      sendEvent({ type: 'error', message: 'Введите вопрос или выберите сценарий.' });
      return res.end();
    }

    // Parse natural language financial mutations immediately (deterministic & reliable)
    const mutations = extractNaturalLanguageMutations(cleanQuery, portfolioData);

    if (!aiClient) {
      sendEvent({
        type: 'error',
        message: 'GEMINI_API_KEY не настроен на сервере. ИИ-консультация недоступна.',
        mutations,
      });
      return res.end();
    }

    const cooldown = getQuotaCooldownSeconds();
    if (cooldown > 0) {
      sendEvent({
        type: 'error',
        retryAfterSeconds: cooldown,
        message: `Квота Gemini 4 временно исчерпана. Повторите попытку через ${cooldown} сек.`,
        mutations,
      });
      return res.end();
    }

    const thinkingLevel = resolveThinkingLevel(thinkingDepth);
    const systemInstruction = buildAdvisorSystemInstruction(portfolioData);
    const mutationContext =
      mutations.length > 0
        ? `\n\n[СИСТЕМА: Следующие операции из сообщения пользователя уже распознаны и будут применены к портфелю: ${mutations
            .map((m) => m.description)
            .join('; ')}. Подтверди их выполнение и посчитай эффект для портфеля.]`
        : '';

    const userPrompt = scenario
      ? `Сценарий: "${scenario}". Вопрос: ${cleanQuery || 'Дай детальный пошаговый план и расчёт.'}${mutationContext}`
      : `${cleanQuery}${mutationContext}`;

    const config: any = {
      systemInstruction,
      thinkingConfig: { thinkingLevel },
    };

    if (useWebSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    const stream = await aiClient.models.generateContentStream({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config,
    });

    let lastChunk: any = null;
    for await (const chunk of stream) {
      lastChunk = chunk;
      const delta = chunk.text;
      if (delta) {
        sendEvent({ type: 'chunk', text: delta });
      }
    }

    const sources = extractGroundingSources(lastChunk);
    sendEvent({
      type: 'done',
      engine: GEMINI_MODEL,
      thinkingLevel: thinkingDepth,
      sources,
      mutations,
    });
    return res.end();
  } catch (err: any) {
    const handled = handleGeminiApiError('AI Advisor Stream', err);
    sendEvent({
      type: 'error',
      retryAfterSeconds: handled.retryAfterSeconds,
      message: handled.message,
    });
    return res.end();
  }
});

// Endpoint 2B: Non-streaming AI Wealth Advisor (kept for compatibility, upgraded to Gemini 4)
app.post('/api/ai-advisor', async (req, res) => {
  try {
    const { query, scenario, portfolioData, thinkingDepth = 'MEDIUM', useWebSearch = false } = req.body;
    const mutations = extractNaturalLanguageMutations(query, portfolioData);

    if (!aiClient) {
      return res.status(503).json({
        success: false,
        error: 'GEMINI_API_KEY не настроен на сервере.',
        mutations,
      });
    }

    const cooldown = getQuotaCooldownSeconds();
    if (cooldown > 0) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown,
        error: `Квота Gemini 4 временно исчерпана. Повторите через ${cooldown} сек.`,
        mutations,
      });
    }

    const systemInstruction = buildAdvisorSystemInstruction(portfolioData);
    const userMessage = scenario
      ? `Сценарий: "${scenario}". Вопрос: ${query || 'Дай детальные рекомендации и расчёт.'}`
      : `${query || ''}`;

    const config: any = {
      systemInstruction,
      thinkingConfig: { thinkingLevel: resolveThinkingLevel(thinkingDepth) },
    };
    if (useWebSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    try {
      const response = await aiClient.models.generateContent({
        model: GEMINI_MODEL,
        contents: userMessage,
        config,
      });

      return res.json({
        success: true,
        advice: response.text || '',
        mutations,
        sources: extractGroundingSources(response),
        engine: GEMINI_MODEL,
      });
    } catch (err: any) {
      const handled = handleGeminiApiError('AI Advisor', err);
      return res.status(handled.isQuota ? 429 : 502).json({
        success: false,
        retryAfterSeconds: handled.retryAfterSeconds,
        error: handled.message,
        mutations,
      });
    }
  } catch (error: any) {
    console.error('AI Advisor error:', error);
    return res.status(500).json({ success: false, error: error?.message || 'Advisor error' });
  }
});

// Endpoint 3: Live Market Pulse via Gemini 4 + Google Search Grounding (10-min cache)
app.get('/api/market-pulse', async (req, res) => {
  try {
    const force = req.query.force === '1';
    if (!force && marketPulseCache && Date.now() - marketPulseCache.timestamp < 600000) {
      return res.json({ success: true, cached: true, data: marketPulseCache.data });
    }

    if (!aiClient) {
      return res.status(503).json({
        success: false,
        error: 'GEMINI_API_KEY не настроен на сервере. Живая сверка рынка недоступна.',
      });
    }

    const cooldown = getQuotaCooldownSeconds();
    if (cooldown > 0) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown,
        error: `Квота Gemini 4 временно исчерпана. Повторите через ${cooldown} сек.`,
      });
    }

    const prompt = `Найди в сети актуальные на сегодня финансовые показатели Украины:
1. Официальный курс доллара США НБУ (USD/UAH).
2. Карточный курс продажи доллара в Monobank (USD/UAH).
3. Текущий диапазон доходности гривневых военных ОВДП на первичном/вторичном рынке (например, "15.2%–17.0%").
4. Последний опубликованный уровень годовой инфляции в Украине (в %).

Верни ТОЛЬКО валидный JSON-объект (без markdown-обёрток) следующей структуры:
{
  "usdRateNbu": number | null,
  "usdRateMonoSell": number | null,
  "ovdpYieldRange": "строка, например 15.3% – 16.8%",
  "inflationRate": number | null,
  "summary": "Короткая сводка в 1-2 предложениях на русском языке об актуальном курсе и ставках ОВДП."
}`;

    try {
      const response = await aiClient.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const raw = (response.text || '').trim();
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      let parsed: any = {};
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {
          parsed = {};
        }
      }

      const sources = extractGroundingSources(response);
      const pulseData = {
        usdRateNbu: typeof parsed.usdRateNbu === 'number' && parsed.usdRateNbu > 20 ? parsed.usdRateNbu : null,
        usdRateMonoSell: typeof parsed.usdRateMonoSell === 'number' && parsed.usdRateMonoSell > 20 ? parsed.usdRateMonoSell : null,
        ovdpYieldRange: typeof parsed.ovdpYieldRange === 'string' && parsed.ovdpYieldRange.trim() ? parsed.ovdpYieldRange : '15.3% – 16.8%',
        inflationRate: typeof parsed.inflationRate === 'number' ? parsed.inflationRate : null,
        summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary : raw.slice(0, 260),
        sources,
        updatedAt: new Date().toISOString(),
        engine: GEMINI_MODEL,
      };

      marketPulseCache = { data: pulseData, timestamp: Date.now() };
      return res.json({ success: true, cached: false, data: pulseData });
    } catch (err: any) {
      const handled = handleGeminiApiError('Market Pulse', err);
      return res.status(handled.isQuota ? 429 : 502).json({
        success: false,
        retryAfterSeconds: handled.retryAfterSeconds,
        error: handled.message,
      });
    }
  } catch (error: any) {
    console.error('Market pulse error:', error);
    return res.status(500).json({ success: false, error: error?.message || 'Market pulse error' });
  }
});

// Endpoint 4: AI Structured Recommendations & Tips (Gemini 4 + strict responseSchema + 5 min cache)
app.post('/api/ai-advisor/recommendations', async (req, res) => {
  try {
    const { portfolioData, force = false } = req.body;

    const p = portfolioData || {};
    const netWorthUah = Number(p.netWorthUah) || 263887.26;
    const ovdpInvested = Number(p.ovdpTotalInvested) || 172481.48;
    const ovdpCount = Number(p.ovdpCount) || 164;
    const ovdpAnnualCoupon = Number(p.ovdpAnnualCoupon) || 26720;
    const ovdpMonthlyCoupon = Number(p.ovdpMonthlyCoupon) || 2226;
    const cushionBalance = Number(p.cushionBalance) || 25041.21;
    const cushionGoal = Number(p.cushionGoal) || 50000;
    const usdBalance = Number(p.usdBalance) || 510.83;
    const usdRate = Number(p.usdRate) || 45.25;
    const blackCardBalance = Number(p.blackCardBalance) || 295.24;
    const activeInstallmentsMonthly = Number(p.activeInstallmentsMonthly) || 1327;
    const freeCashForLots = Number(p.freeCashForLots) || 295.24;
    const burnRate = Number(p.burnRate) || 15000;
    const weightedOvdpRate = Number(p.weightedOvdpRate) || 16.32;
    const strategy = p.strategy || 'balanced';

    // Check 5-minute memory cache
    const cacheKey = `${Math.round(netWorthUah / 500)}_${Math.round(ovdpInvested / 500)}_${ovdpCount}_${Math.round(cushionBalance / 500)}_${Math.round(usdBalance)}_${strategy}`;
    const cached = recommendationsCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.timestamp < 300000) {
      return res.json({
        success: true,
        cached: true,
        ...cached.data,
      });
    }

    const cooldown = getQuotaCooldownSeconds();
    if (!aiClient || cooldown > 0) {
      return res.status(cooldown > 0 ? 429 : 503).json({
        success: false,
        retryAfterSeconds: cooldown,
        error:
          cooldown > 0
            ? `Лимит запросов Gemini 4 временно исчерпан. Повторите через ${cooldown} сек.`
            : 'GEMINI_API_KEY не настроен на сервере.',
      });
    }

    const prompt = `
Ты — FinMon Wealth Consilium, аналитический AI-движок личных финансов в Украине (Monobank, ОВДП 0% налога, инфляция НБУ).
Проанализируй текущий срез портфеля инвестора:
- Капитал: ${netWorthUah.toLocaleString('uk-UA')} ₴ ($${(netWorthUah / usdRate).toFixed(0)})
- Портфель ОВДП: ${ovdpCount} шт., сумма ${ovdpInvested.toLocaleString('uk-UA')} ₴, средняя ставка ${weightedOvdpRate}%, годовой купон ${ovdpAnnualCoupon.toLocaleString('uk-UA')} ₴ (0% налогов)
- Подушка безопасности: ${cushionBalance.toLocaleString('uk-UA')} ₴ из цели ${cushionGoal.toLocaleString('uk-UA')} ₴ (дефицит: ${Math.max(0, cushionGoal - cushionBalance).toLocaleString('uk-UA')} ₴)
- Доллары (USD): $${usdBalance} из порога $1,000 для валютных ОВДП (доля валюты: ${((usdBalance * usdRate / (netWorthUah || 1)) * 100).toFixed(1)}%)
- Черная карта (кэш): ${blackCardBalance.toLocaleString('uk-UA')} ₴
- Свободный кэш для покупки лотов ОВДП: ${freeCashForLots.toLocaleString('uk-UA')} ₴ (1 лот ~1050 ₴)
- Рассрочки Monobank: ${activeInstallmentsMonthly.toLocaleString('uk-UA')} ₴/мес
- Месячный расход (Burn Rate): ${burnRate.toLocaleString('uk-UA')} ₴/мес
- Активная стратегия: ${strategy}
- Цель: 1 000 000 ₴ (осталось ${Math.max(0, 1000000 - netWorthUah).toLocaleString('uk-UA')} ₴)

Сформируй 4–5 конкретных, компактных и практически применимых финансовых советов на русском языке.
Обязательно опирайся на реальные цифры портфеля, 0% налог на ОВДП (против 23% на депозитах), квантование лотов (~1 050 ₴), подушку безопасности и валютный щит.
`;

    const recommendationsSchema = {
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
    };

    try {
      const response = await aiClient.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: recommendationsSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = response.text || '{}';
      const parsed = JSON.parse(rawText);
      if (parsed && Array.isArray(parsed.tips) && parsed.tips.length > 0) {
        const resultData = {
          engine: GEMINI_MODEL,
          ...parsed,
        };
        const now = Date.now();
        for (const [k, v] of recommendationsCache) {
          if (now - v.timestamp > 300000) recommendationsCache.delete(k);
        }
        if (recommendationsCache.size >= 100) {
          const oldest = recommendationsCache.keys().next().value;
          if (oldest) recommendationsCache.delete(oldest);
        }
        recommendationsCache.set(cacheKey, { data: resultData, timestamp: now });
        return res.json({
          success: true,
          ...resultData,
        });
      }

      return res.status(502).json({
        success: false,
        error: 'Gemini 4 вернул пустой список рекомендаций. Попробуйте повторить аудит.',
      });
    } catch (err: any) {
      const handled = handleGeminiApiError('Structured recommendations', err);
      return res.status(handled.isQuota ? 429 : 502).json({
        success: false,
        retryAfterSeconds: handled.retryAfterSeconds,
        error: handled.message,
      });
    }
  } catch (error: any) {
    console.error('Recommendations error:', error);
    return res.status(500).json({ success: false, error: error?.message || 'Recommendations error' });
  }
});


// Helper: Extract natural language mutations from user messages
function extractNaturalLanguageMutations(query: string | undefined, p: any): any[] {
  if (!query) return [];
  const q = query.toLowerCase();
  const mutations: any[] = [];

  // Helper to extract amounts: e.g. "5000", "5 000", "15k", "2.5k", "$50", "50$"
  const parseAmount = (text: string): number | null => {
    // Check 15k, 2.5k
    const kMatch = text.match(/(\d+(?:[.,]\d+)?)\s*k\b/i);
    if (kMatch) {
      return parseFloat(kMatch[1].replace(',', '.')) * 1000;
    }
    // Check $50
    const dollarMatch = text.match(/\$\s*(\d+(?:[.,]\d+)?)/);
    if (dollarMatch) {
      return parseFloat(dollarMatch[1].replace(',', '.'));
    }
    // Check 50$ or 50 долл
    const dollarAfterMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:\$|долл|usd)/);
    if (dollarAfterMatch) {
      return parseFloat(dollarAfterMatch[1].replace(',', '.'));
    }
    // Standard number: 5000 or 5 000 or 5000.50
    const numMatch = text.match(/(\d[\d\s]*(?:[.,]\d+)?)/);
    if (numMatch) {
      const clean = numMatch[1].replace(/\s+/g, '').replace(',', '.');
      const val = parseFloat(clean);
      return isNaN(val) ? null : val;
    }
    return null;
  };

  // 0. Bonus / Windfall Waterfall Split (Распредели премию / закинул премию / сплит бонуса)
  const isBonusDistribute =
    (q.includes('преми') || q.includes('бонус')) &&
    (q.includes('распредели') || q.includes('закинул') || q.includes('сплит') || q.includes('примени') || q.includes('раскидай'));

  if (isBonusDistribute) {
    const bonusAmt = parseAmount(q) || 25000;
    const cushionBalance = Number(p?.cushionBalance) || 40113.16;
    const cushionGoal = Number(p?.cushionGoal) || 50000;
    const cushionDeficit = Math.max(0, cushionGoal - cushionBalance);
    const usdRate = Number(p?.usdRate) || 42.5;

    const rewardAlloc = Math.round(bonusAmt * 0.08);
    const cushionAlloc = Math.min(cushionDeficit, Math.round(bonusAmt * 0.40));
    const remainingForInvest = Math.max(0, bonusAmt - rewardAlloc - cushionAlloc);
    const usdAllocUah = Math.round(remainingForInvest * 0.25);
    const ovdpAllocUah = Math.max(0, remainingForInvest - usdAllocUah);
    const ovdpLots = Math.floor(ovdpAllocUah / 1050);
    const exactOvdpSpent = ovdpLots * 1050;
    const totalUsdAllocUah = usdAllocUah + (ovdpAllocUah - exactOvdpSpent);
    const usdPurchased = Number((totalUsdAllocUah / usdRate).toFixed(2));

    const now = Date.now();

    if (cushionAlloc > 0) {
      mutations.push({
        id: `mut-${now}-cushion`,
        type: 'JAR_UPDATE',
        target: 'cushion',
        action: 'add',
        amount: cushionAlloc,
        currency: 'UAH',
        description: `Пополнение банки «Подушка» на +${cushionAlloc.toLocaleString('uk-UA')} ₴`,
      });
    }

    if (ovdpLots > 0) {
      mutations.push({
        id: `mut-${now}-ovdp`,
        type: 'BUY_OVDP',
        action: 'buy',
        code: '239081',
        units: ovdpLots,
        pricePerUnit: 1050,
        amount: exactOvdpSpent,
        currency: 'UAH',
        description: `Покупка ${ovdpLots} шт. ОВДП (~${exactOvdpSpent.toLocaleString('uk-UA')} ₴)`,
      });
    }

    if (usdPurchased > 0) {
      mutations.push({
        id: `mut-${now}-usd`,
        type: 'JAR_UPDATE',
        target: 'usd',
        action: 'add',
        amount: usdPurchased,
        currency: 'USD',
        description: `Пополнение банки «Доллары»: +$${usdPurchased} USD`,
      });
    }

    if (rewardAlloc > 0) {
      mutations.push({
        id: `mut-${now}-leisure`,
        type: 'JAR_UPDATE',
        target: 'leisure',
        action: 'add',
        amount: rewardAlloc,
        currency: 'UAH',
        description: `Пополнение банки «Досуг и игры» на +${rewardAlloc.toLocaleString('uk-UA')} ₴`,
      });
    }

    return mutations;
  }

  // 1. Cushion (Подушка)
  if (q.includes('подушк') || q.includes('подушку') || q.includes('подушке')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('стал');
      const isSub = q.includes('снял') || q.includes('взял') || q.includes('потратил') || q.includes('минус');
      const isTransferFromCard = q.includes('с карты') || q.includes('перевел') || q.includes('перекинул');

      if (isTransferFromCard) {
        mutations.push({
          id: `mut-${Date.now()}-1`,
          type: 'TRANSFER',
          from: 'blackCard',
          to: 'cushion',
          action: 'add',
          amount: amt,
          currency: 'UAH',
          description: `Перевод ${amt.toLocaleString('uk-UA')} ₴ с Черной карты в банку «Подушка»`,
        });
      } else {
        mutations.push({
          id: `mut-${Date.now()}-1`,
          type: 'JAR_UPDATE',
          target: 'cushion',
          action: isSet ? 'set' : isSub ? 'subtract' : 'add',
          amount: amt,
          currency: 'UAH',
          description: isSet
            ? `Установка баланса банки «Подушка»: ${amt.toLocaleString('uk-UA')} ₴`
            : isSub
            ? `Списание из банки «Подушка»: -${amt.toLocaleString('uk-UA')} ₴`
            : `Пополнение банки «Подушка» на +${amt.toLocaleString('uk-UA')} ₴`,
        });
      }
    }
  }

  // 2. USD (Доллары / USD)
  else if (q.includes('доллар') || q.includes('usd') || q.includes('$')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс');
      const isSub = q.includes('снял') || q.includes('продал') || q.includes('потратил');
      mutations.push({
        id: `mut-${Date.now()}-2`,
        type: 'JAR_UPDATE',
        target: 'usd',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'USD',
        description: isSet
          ? `Установка баланса банки «Доллары»: $${amt}`
          : isSub
          ? `Списание из банки «Доллары»: -$${amt}`
          : `Пополнение банки «Доллары» на +$${amt}`,
      });
    }
  }

  // 3. Black Card (Черная карта)
  else if (q.includes('черн') || q.includes('карту') || q.includes('карте') || q.includes('карта')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('осталось');
      const isSub = q.includes('снял') || q.includes('потратил') || q.includes('оплатил');
      mutations.push({
        id: `mut-${Date.now()}-3`,
        type: 'CARD_UPDATE',
        target: 'blackCard',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'UAH',
        description: isSet
          ? `Установка баланса Черной карты: ${amt.toLocaleString('uk-UA')} ₴`
          : isSub
          ? `Списание с Черной карты: -${amt.toLocaleString('uk-UA')} ₴`
          : `Пополнение Черной карты на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  }

  // 4. OVDP (Облигации)
  else if (q.includes('овдп') || q.includes('облигац') || q.includes('бумаг') || q.includes('лот')) {
    const unitsMatch = q.match(/(\d+)\s*(?:шт|штук|бумаг|лотов|облигац)?/);
    const units = unitsMatch ? parseInt(unitsMatch[1], 10) : 1;
    if (units > 0 && (q.includes('купил') || q.includes('взял') || q.includes('добавил') || q.includes('+'))) {
      mutations.push({
        id: `mut-${Date.now()}-4`,
        type: 'BUY_OVDP',
        action: 'buy',
        code: '239081',
        units,
        pricePerUnit: 1050,
        amount: units * 1050,
        currency: 'UAH',
        deductCash: true,
        description: `Покупка ${units} шт. ОВДП (~${(units * 1050).toLocaleString('uk-UA')} ₴)`,
      });
    }
  }

  // 5. Other Jars (Техника, Досуг, Бензин, Spotify)
  else if (q.includes('техник') || q.includes('здоровь')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${Date.now()}-5`,
        type: 'JAR_UPDATE',
        target: 'health',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «Техника и здоровье» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  } else if (q.includes('досуг') || q.includes('игр')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${Date.now()}-6`,
        type: 'JAR_UPDATE',
        target: 'leisure',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «Досуг и игры» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  } else if (q.includes('бензин')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${Date.now()}-7`,
        type: 'JAR_UPDATE',
        target: 'gas',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «На бензин» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  }

  return mutations;
}

// Dev and Prod setup
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`FinMon server running on http://0.0.0.0:${port}`);
  });
}

process.on('uncaughtException', (err) => {
  console.error('[FinMon Server] Uncaught exception:', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[FinMon Server] Unhandled rejection:', reason);
});

startServer().catch((err) => {
  console.error('[FinMon Server] Failed to start server:', err);
});
