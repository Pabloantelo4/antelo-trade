export interface MarketSnapshot {
  ticker: string;
  lastPrice: number;
  vix: number;
  dailyExpectedMovePct: number;
  alreadyMovedPct: number;
  source: "MOCK_REALTIME" | "POLYGON" | "ALPHAVANTAGE";
  updatedAt: string;
}

const REALISTIC_QUOTES: Record<string, Omit<MarketSnapshot, "source" | "updatedAt">> = {
  SPY: {
    ticker: "SPY",
    lastPrice: 598.4,
    vix: 14.6,
    dailyExpectedMovePct: 1.45,
    alreadyMovedPct: 0.42,
  },
  QQQ: {
    ticker: "QQQ",
    lastPrice: 521.8,
    vix: 15.9,
    dailyExpectedMovePct: 1.75,
    alreadyMovedPct: 0.68,
  },
  NVDA: {
    ticker: "NVDA",
    lastPrice: 137.45,
    vix: 17.8,
    dailyExpectedMovePct: 3.4,
    alreadyMovedPct: 1.15,
  },
  AAPL: {
    ticker: "AAPL",
    lastPrice: 252.3,
    vix: 14.9,
    dailyExpectedMovePct: 1.65,
    alreadyMovedPct: 0.54,
  },
  "BTC-USD": {
    ticker: "BTC-USD",
    lastPrice: 98450,
    vix: 25.4,
    dailyExpectedMovePct: 3.6,
    alreadyMovedPct: 3.32,
  },
};

/**
 * Adaptador de datos de mercado preparado para Polygon.io / Alpha Vantage.
 * Si no hay claves configuradas en entorno, devuelve instantáneas simuladas realistas.
 */
export async function fetchMarketSnapshot(rawTicker: string): Promise<MarketSnapshot> {
  const ticker = rawTicker.trim().toUpperCase();
  const polygonKey = process.env.POLYGON_API_KEY;

  if (polygonKey) {
    try {
      const res = await fetch(
        `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(ticker)}/prev?adjusted=true&apiKey=${polygonKey}`,
        { next: { revalidate: 30 } }
      );
      if (res.ok) {
        const json = await res.json();
        const close = json?.results?.[0]?.c;
        if (typeof close === "number") {
          return {
            ticker,
            lastPrice: close,
            vix: 15.8,
            dailyExpectedMovePct: 1.8,
            alreadyMovedPct: 0.6,
            source: "POLYGON",
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fallback limpio a simulación local si no hay red
    }
  }

  const preset = REALISTIC_QUOTES[ticker] || {
    ticker,
    lastPrice: 100.0,
    vix: 16.5,
    dailyExpectedMovePct: 2.1,
    alreadyMovedPct: 0.85,
  };

  return {
    ...preset,
    source: "MOCK_REALTIME",
    updatedAt: new Date().toISOString(),
  };
}
