import { NextResponse } from "next/server";
import YahooFinance from "yahoo-finance2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

interface QuotePayload {
  symbol: string;
  price: number;
  changePercent: number;
  vix: number;
  updatedAt: string;
}

interface CacheRecord {
  payload: QuotePayload;
  expiresAt: number;
}

const CACHE_TTL_MS = 20_000; // 20 segundos de caché en memoria
const quoteCache = new Map<string, CacheRecord>();

const KNOWN_CRYPTOS = new Set([
  "BTC",
  "ETH",
  "SOL",
  "XRP",
  "ADA",
  "DOGE",
  "BNB",
  "AVAX",
  "LINK",
  "DOT",
  "LTC",
]);

function normalizeYahooTicker(raw: string): string {
  let clean = raw.trim().toUpperCase();

  // Si incluye prefijo de exchange tipo NASDAQ:NVDA o COINBASE:BTCUSD, quedarse con el símbolo
  if (clean.includes(":")) {
    clean = clean.split(":")[1] || clean;
  }

  clean = clean.replace("/", "-");

  if (KNOWN_CRYPTOS.has(clean)) {
    return `${clean}-USD`;
  }

  // Ej. BTCUSD -> BTC-USD, ETHUSD -> ETH-USD
  if (clean.endsWith("USD") && !clean.endsWith("-USD") && clean.length >= 6) {
    const base = clean.slice(0, -3);
    if (KNOWN_CRYPTOS.has(base) || base.length <= 5) {
      return `${base}-USD`;
    }
  }

  return clean;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawTicker = searchParams.get("ticker");

  if (!rawTicker || !rawTicker.trim()) {
    return NextResponse.json(
      { error: "Debes indicar un parámetro 'ticker' válido (ej. SPY, NVDA, BTC)." },
      { status: 400 }
    );
  }

  const normalizedSymbol = normalizeYahooTicker(rawTicker);
  const now = Date.now();

  const cached = quoteCache.get(normalizedSymbol);
  if (cached && cached.expiresAt > now) {
    return NextResponse.json(cached.payload);
  }

  try {
    const [assetSettled, vixSettled] = await Promise.allSettled([
      yahooFinance.quote(normalizedSymbol),
      yahooFinance.quote("^VIX"),
    ]);

    if (assetSettled.status === "rejected" || !assetSettled.value) {
      return NextResponse.json(
        {
          error: `No se encontraron cotizaciones en Yahoo Finance para "${normalizedSymbol}". Verifica el ticker.`,
        },
        { status: 404 }
      );
    }

    const assetQuote = assetSettled.value;
    const price = assetQuote.regularMarketPrice;

    if (typeof price !== "number" || Number.isNaN(price)) {
      return NextResponse.json(
        {
          error: `El símbolo "${normalizedSymbol}" no existe o no dispone de precio de mercado activo.`,
        },
        { status: 404 }
      );
    }

    const changePercent =
      typeof assetQuote.regularMarketChangePercent === "number"
        ? Number(assetQuote.regularMarketChangePercent.toFixed(2))
        : 0;

    let vixValue = 16.5;
    if (
      vixSettled.status === "fulfilled" &&
      vixSettled.value &&
      typeof vixSettled.value.regularMarketPrice === "number"
    ) {
      vixValue = Number(vixSettled.value.regularMarketPrice.toFixed(2));
    }

    const payload: QuotePayload = {
      symbol: assetQuote.symbol || normalizedSymbol,
      price: Number(price.toFixed(price >= 100 ? 2 : 4)),
      changePercent,
      vix: vixValue,
      updatedAt: new Date().toISOString(),
    };

    quoteCache.set(normalizedSymbol, {
      payload,
      expiresAt: now + CACHE_TTL_MS,
    });

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      {
        error: `No fue posible consultar Yahoo Finance para "${normalizedSymbol}".`,
        detail: err instanceof Error ? err.message : "Upstream error",
      },
      { status: 502 }
    );
  }
}
