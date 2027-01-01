import YahooFinance from "yahoo-finance2";
import {
  ArenaAssetClass,
  AssetMarketSeries,
  MarketClockInfo,
  QuantCandle,
} from "@/types/arena";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export const CRYPTO_UNIVERSE = ["BTC-USD", "ETH-USD", "SOL-USD"] as const;
export const EQUITY_UNIVERSE = ["SPY", "QQQ", "NVDA"] as const;
export const ARENA_UNIVERSE = [...CRYPTO_UNIVERSE, ...EQUITY_UNIVERSE] as const;

export const MAX_CANDLE_STALE_MINUTES = 25;
export const FIFTEEN_MIN_MS = 15 * 60 * 1000;

/**
 * Calendario oficial explícito de festivos de bolsa US (NYSE / Nasdaq) 2026–2027.
 */
export const NYSE_HOLIDAYS_2026_2027: Record<string, string> = {
  // 2026
  "2026-01-01": "Año Nuevo (New Year's Day)",
  "2026-01-19": "Martin Luther King Jr. Day",
  "2026-02-16": "Presidents' Day",
  "2026-04-03": "Viernes Santo (Good Friday)",
  "2026-05-25": "Memorial Day",
  "2026-06-19": "Juneteenth National Independence Day",
  "2026-07-03": "Independence Day (Observado)",
  "2026-09-07": "Labor Day",
  "2026-11-26": "Thanksgiving Day",
  "2026-12-25": "Navidad (Christmas Day)",
  // 2027
  "2027-01-01": "Año Nuevo (New Year's Day)",
  "2027-01-18": "Martin Luther King Jr. Day",
  "2027-02-15": "Presidents' Day",
  "2027-03-26": "Viernes Santo (Good Friday)",
  "2027-05-31": "Memorial Day",
  "2027-06-18": "Juneteenth (Observado)",
  "2027-07-05": "Independence Day (Observado)",
  "2027-09-06": "Labor Day",
  "2027-11-25": "Thanksgiving Day",
  "2027-12-24": "Navidad (Observada)",
};

/**
 * Extrae fecha YYYY-MM-DD y hora en minutos en zona America/New_York (con soporte DST).
 */
export function getNyDateAndMinutes(date: Date): {
  nyDateKey: string;
  nyMinutes: number;
  nyTimeFormatted: string;
  weekday: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  const year = map.year || "2027";
  const month = map.month || "01";
  const day = map.day || "01";
  const hour = parseInt(map.hour || "0", 10);
  const minute = parseInt(map.minute || "0", 10);
  const weekday = map.weekday || "Mon";

  return {
    nyDateKey: `${year}-${month}-${day}`,
    nyMinutes: hour * 60 + minute,
    nyTimeFormatted: `${String(hour).padStart(2, "0")}:${String(
      minute
    ).padStart(2, "0")}`,
    weekday,
  };
}

export function getUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Separa las velas ya cerradas (cuyo intervalo de 15m finalizó) de una vela actualmente en formación.
 */
export function extractClosed15mCandles(
  candles: QuantCandle[],
  nowMs: number
): QuantCandle[] {
  // Margen de 5s por pequeñas diferencias de reloj
  return candles.filter((c) => c.timestampMs + FIFTEEN_MIN_MS <= nowMs + 5000);
}

/**
 * Determina el estado exacto del mercado regular de EE. UU. (NYSE / Nasdaq)
 * incluyendo festivos explícitos 2026–2027 y liquidación a las 15:45 NY.
 */
export function getMarketClock(
  now = new Date(),
  hasTodayEquityCandle = true
): MarketClockInfo {
  const { nyDateKey, nyMinutes, nyTimeFormatted, weekday } =
    getNyDateAndMinutes(now);
  const utcDateKey = getUtcDateKey(now);

  const holidayName = NYSE_HOLIDAYS_2026_2027[nyDateKey] || null;
  const isWeekend = weekday === "Sat" || weekday === "Sun";
  const isUsWeekday = !isWeekend && !holidayName;

  let usClosedReason: string | null = null;
  if (holidayName) {
    usClosedReason = `Festivo NYSE: ${holidayName}`;
  } else if (isWeekend) {
    usClosedReason = `Fin de semana (${weekday})`;
  } else if (nyMinutes < 570) {
    usClosedReason = `Pre-Market (${nyTimeFormatted} NY · Abre 09:30)`;
  } else if (nyMinutes >= 960) {
    usClosedReason = `After-Hours (${nyTimeFormatted} NY · Cerró 16:00)`;
  } else if (!hasTodayEquityCandle) {
    usClosedReason = "Sin sesión activa confirmada hoy en NYSE";
  }

  // 09:30 = 570 min, 15:45 = 945 min, 16:00 = 960 min
  const inRegularWindow =
    isUsWeekday && nyMinutes >= 570 && nyMinutes < 960 && hasTodayEquityCandle;

  const isUsNewEntryAllowed =
    isUsWeekday && nyMinutes >= 570 && nyMinutes < 945 && hasTodayEquityCandle;

  const shouldFlattenUsEquities = !inRegularWindow || nyMinutes >= 945;

  return {
    nowIso: now.toISOString(),
    utcDateKey,
    nyDateKey,
    nyTimeFormatted,
    nyWeekday: weekday,
    isUsWeekday,
    holidayName,
    usClosedReason,
    isUsRegularMarketOpen: inRegularWindow,
    isUsNewEntryAllowed,
    shouldFlattenUsEquities,
  };
}

export interface MarketFetchOutcome {
  ticker: string;
  assetClass: ArenaAssetClass;
  series: AssetMarketSeries | null;
  errorReason: string | null;
}

/**
 * Obtiene velas reales de 15m desde Coinbase Exchange (sin API key, sin bloqueo 451 en Vercel)
 * y valida que la última vela no supere los 25 minutos de antigüedad.
 */
export async function fetchCoinbase15mSeries(
  pair: (typeof CRYPTO_UNIVERSE)[number],
  now = new Date()
): Promise<MarketFetchOutcome> {
  try {
    const endpoint = `https://api.exchange.coinbase.com/products/${encodeURIComponent(
      pair
    )}/candles?granularity=900`;

    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "AnteloTrade-QuantArena/2.0",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        ticker: pair,
        assetClass: "CRYPTO",
        series: null,
        errorReason: `Coinbase Exchange devolvió HTTP ${res.status} para ${pair}.`,
      };
    }

    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw) || raw.length < 25) {
      return {
        ticker: pair,
        assetClass: "CRYPTO",
        series: null,
        errorReason: `Respuesta incompleta de velas 15m en Coinbase para ${pair}.`,
      };
    }

    const sorted = [...raw]
      .filter((row): row is number[] => Array.isArray(row) && row.length >= 6)
      .sort((a, b) => a[0] - b[0]);

    const candles: QuantCandle[] = sorted.map((row) => {
      const timestampMs = Number(row[0]) * 1000;
      return {
        timestampMs,
        isoTime: new Date(timestampMs).toISOString(),
        low: Number(row[1]),
        high: Number(row[2]),
        open: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
      };
    });

    const lastCandle = candles[candles.length - 1];
    const dataAgeMinutes = Number(
      ((now.getTime() - lastCandle.timestampMs) / 60000).toFixed(1)
    );
    const isStale = dataAgeMinutes > MAX_CANDLE_STALE_MINUTES;
    const staleReason = isStale
      ? `Datos obsoletos en ${pair}: última vela con ${dataAgeMinutes} min de antigüedad (> ${MAX_CANDLE_STALE_MINUTES}m máx).`
      : null;

    const closedCandles = extractClosed15mCandles(candles, now.getTime());

    return {
      ticker: pair,
      assetClass: "CRYPTO",
      errorReason: null,
      series: {
        ticker: pair,
        assetClass: "CRYPTO",
        source: "COINBASE_EXCHANGE",
        currentPrice: lastCandle.close,
        candles,
        closedCandles: closedCandles.length >= 20 ? closedCandles : candles.slice(0, -1),
        lastCandleTimestampMs: lastCandle.timestampMs,
        dataAgeMinutes,
        isStale,
        staleReason,
        isTradeableNow: !isStale,
      },
    };
  } catch (err) {
    return {
      ticker: pair,
      assetClass: "CRYPTO",
      series: null,
      errorReason: `Fallo de red consultando Coinbase para ${pair}: ${
        err instanceof Error ? err.message : "Error desconocido"
      }`,
    };
  }
}

/**
 * Obtiene velas reales de 15m (RTH) y precio actual para Equities US desde Yahoo Finance,
 * validando frescura de datos (25m) cuando el mercado regular de EE. UU. está abierto.
 */
export async function fetchYahooEquity15mSeries(
  ticker: (typeof EQUITY_UNIVERSE)[number],
  now = new Date()
): Promise<MarketFetchOutcome> {
  try {
    const period1 = new Date(now.getTime() - 10 * 24 * 3600 * 1000);

    const [quoteSettled, chartSettled] = await Promise.allSettled([
      yahooFinance.quote(ticker),
      yahooFinance.chart(ticker, {
        period1,
        interval: "15m",
        includePrePost: false,
      }),
    ]);

    let candles: QuantCandle[] = [];
    if (
      chartSettled.status === "fulfilled" &&
      chartSettled.value?.quotes?.length
    ) {
      candles = chartSettled.value.quotes
        .filter(
          (b) =>
            b.date instanceof Date &&
            typeof b.open === "number" &&
            typeof b.high === "number" &&
            typeof b.low === "number" &&
            typeof b.close === "number"
        )
        .map((b) => ({
          timestampMs: (b.date as Date).getTime(),
          isoTime: (b.date as Date).toISOString(),
          open: Number(b.open),
          high: Number(b.high),
          low: Number(b.low),
          close: Number(b.close),
          volume: typeof b.volume === "number" ? Number(b.volume) : 0,
        }))
        .sort((a, b) => a.timestampMs - b.timestampMs);
    }

    const quotePrice =
      quoteSettled.status === "fulfilled" &&
      typeof quoteSettled.value?.regularMarketPrice === "number"
        ? Number(quoteSettled.value.regularMarketPrice)
        : null;

    const currentPrice =
      quotePrice ??
      (candles.length > 0 ? candles[candles.length - 1].close : 0);

    if (!currentPrice || candles.length < 15) {
      return {
        ticker,
        assetClass: "EQUITY",
        series: null,
        errorReason: `Yahoo Finance no devolvió suficientes velas 15m o precio válido para ${ticker}.`,
      };
    }

    const lastCandle = candles[candles.length - 1];
    const lastCandleNyDate = getNyDateAndMinutes(
      new Date(lastCandle.timestampMs)
    ).nyDateKey;
    const { nyDateKey: todayNyDate, nyMinutes } = getNyDateAndMinutes(now);
    const allowFirstBarGrace = nyMinutes >= 570 && nyMinutes <= 586;
    const hasTodayCandle =
      lastCandleNyDate === todayNyDate || allowFirstBarGrace;

    const clock = getMarketClock(now, hasTodayCandle);
    const dataAgeMinutes = Number(
      ((now.getTime() - lastCandle.timestampMs) / 60000).toFixed(1)
    );

    // En equities, el chequeo de frescura (25 min) aplica cuando la sesión regular US está abierta
    const isStale =
      clock.isUsRegularMarketOpen && dataAgeMinutes > MAX_CANDLE_STALE_MINUTES;
    const staleReason = isStale
      ? `Datos obsoletos en ${ticker} durante sesión RTH abierta: última vela con ${dataAgeMinutes} min (> ${MAX_CANDLE_STALE_MINUTES}m máx).`
      : null;

    const closedCandles = extractClosed15mCandles(candles, now.getTime());

    return {
      ticker,
      assetClass: "EQUITY",
      errorReason: null,
      series: {
        ticker,
        assetClass: "EQUITY",
        source: "YAHOO_FINANCE",
        currentPrice,
        candles,
        closedCandles: closedCandles.length >= 15 ? closedCandles : candles,
        lastCandleTimestampMs: lastCandle.timestampMs,
        dataAgeMinutes,
        isStale,
        staleReason,
        isTradeableNow: clock.isUsNewEntryAllowed && !isStale,
        lastBarDateNy: lastCandleNyDate,
      },
    };
  } catch (err) {
    return {
      ticker,
      assetClass: "EQUITY",
      series: null,
      errorReason: `Fallo de red consultando Yahoo Finance para ${ticker}: ${
        err instanceof Error ? err.message : "Error desconocido"
      }`,
    };
  }
}

/**
 * Carga en paralelo los 6 activos de la Arena Cuantitativa, separa fallos/datos obsoletos
 * y calcula el reloj oficial NYSE (incluyendo festivos 2026–2027).
 */
export async function fetchAllArenaMarketData(now = new Date()): Promise<{
  seriesMap: Map<string, AssetMarketSeries>;
  staleOrFailedAssets: {
    ticker: string;
    assetClass: ArenaAssetClass;
    reason: string;
  }[];
  marketClock: MarketClockInfo;
}> {
  const outcomes = await Promise.all([
    fetchCoinbase15mSeries("BTC-USD", now),
    fetchCoinbase15mSeries("ETH-USD", now),
    fetchCoinbase15mSeries("SOL-USD", now),
    fetchYahooEquity15mSeries("SPY", now),
    fetchYahooEquity15mSeries("QQQ", now),
    fetchYahooEquity15mSeries("NVDA", now),
  ]);

  const seriesMap = new Map<string, AssetMarketSeries>();
  const staleOrFailedAssets: {
    ticker: string;
    assetClass: ArenaAssetClass;
    reason: string;
  }[] = [];

  for (const out of outcomes) {
    if (!out.series) {
      staleOrFailedAssets.push({
        ticker: out.ticker,
        assetClass: out.assetClass,
        reason: out.errorReason || `Sin datos de mercado para ${out.ticker}`,
      });
      continue;
    }

    if (out.series.isStale && out.series.staleReason) {
      staleOrFailedAssets.push({
        ticker: out.ticker,
        assetClass: out.assetClass,
        reason: out.series.staleReason,
      });
    }

    seriesMap.set(out.ticker, out.series);
  }

  const todayNy = getNyDateAndMinutes(now).nyDateKey;
  const { nyMinutes } = getNyDateAndMinutes(now);
  const allowFirstBarGrace = nyMinutes >= 570 && nyMinutes <= 586;

  const anyEquityHasTodayBar = EQUITY_UNIVERSE.some(
    (sym) => seriesMap.get(sym)?.lastBarDateNy === todayNy
  );

  const marketClock = getMarketClock(
    now,
    anyEquityHasTodayBar || allowFirstBarGrace
  );

  for (const sym of EQUITY_UNIVERSE) {
    const item = seriesMap.get(sym);
    if (item) {
      item.isTradeableNow = marketClock.isUsNewEntryAllowed && !item.isStale;
    }
  }

  return { seriesMap, staleOrFailedAssets, marketClock };
}
