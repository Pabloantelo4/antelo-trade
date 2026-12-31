import YahooFinance from "yahoo-finance2";
import { runQuantitativeAudit } from "@/lib/quantEngine";
import {
  closeBotTradeRecord,
  fetchBotDashboardData,
  getBotStateAndOpenTrades,
  insertBotLogRecord,
  insertBotTradeRecord,
  updateBotStateRecord,
} from "@/lib/botRepository";
import {
  BotDashboardPayload,
  TradeDirection,
  TrendState,
} from "@/types/trade";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export const BOT_WATCHLIST = ["SPY", "QQQ", "NVDA", "BTC-USD"] as const;

interface AssetMarketScan {
  ticker: string;
  price: number;
  changePct: number;
  sma20: number;
  ema9: number;
  atr: number;
  htfTrend: TrendState;
  ltfTrend: TrendState;
  alreadyMovedPct: number;
  expectedMovePct: number;
}

function calcSMA(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function calcEMA(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

async function scanTickerFromYahoo(
  ticker: string
): Promise<AssetMarketScan | null> {
  try {
    const period1 = new Date(Date.now() - 5 * 24 * 3600 * 1000);
    const [quoteRes, chartRes] = await Promise.allSettled([
      yahooFinance.quote(ticker),
      yahooFinance.chart(ticker, {
        period1,
        interval: "15m",
      }),
    ]);

    if (
      quoteRes.status !== "fulfilled" ||
      !quoteRes.value ||
      typeof quoteRes.value.regularMarketPrice !== "number"
    ) {
      return null;
    }

    const q = quoteRes.value;
    const price = q.regularMarketPrice;
    const changePct =
      typeof q.regularMarketChangePercent === "number"
        ? q.regularMarketChangePercent
        : 0;

    let closes: number[] = [];
    let trs: number[] = [];

    if (chartRes.status === "fulfilled" && chartRes.value?.quotes?.length) {
      const bars = chartRes.value.quotes.filter(
        (b) =>
          typeof b.close === "number" &&
          typeof b.high === "number" &&
          typeof b.low === "number"
      );
      closes = bars.map((b) => b.close as number);
      trs = bars.map((b) => (b.high as number) - (b.low as number));
    }

    const recent20 = closes.slice(-20);
    const recent9 = closes.slice(-9);

    const sma20 = recent20.length >= 5 ? calcSMA(recent20) : price * 0.997;
    const ema9 = recent9.length >= 4 ? calcEMA(recent9, 9) : price;
    const rawAtr = trs.length >= 5 ? calcSMA(trs.slice(-14)) : price * 0.008;
    const atr = Math.max(rawAtr, price * 0.005);

    const htfTrend: TrendState =
      price > sma20 * 1.0015
        ? "BULLISH"
        : price < sma20 * 0.9985
        ? "BEARISH"
        : "RANGE";

    const ltfTrend: TrendState =
      ema9 > sma20 * 1.001 && price >= ema9 * 0.999
        ? "BULLISH"
        : ema9 < sma20 * 0.999 && price <= ema9 * 1.001
        ? "BEARISH"
        : "RANGE";

    const isCrypto = ticker.includes("BTC");
    const expectedMovePct = isCrypto
      ? 3.5
      : ticker === "NVDA"
      ? 3.1
      : 1.45;
    const alreadyMovedPct = Math.min(
      expectedMovePct * 1.15,
      Math.abs(changePct)
    );

    return {
      ticker,
      price,
      changePct,
      sma20,
      ema9,
      atr,
      htfTrend,
      ltfTrend,
      alreadyMovedPct,
      expectedMovePct,
    };
  } catch {
    return null;
  }
}

export interface BotCycleSummary {
  executedAt: string;
  vix: number;
  closedCount: number;
  openedCount: number;
  skippedCount: number;
  dashboard: BotDashboardPayload;
}

/**
 * Ejecuta un ciclo completo de auditoría y ejecución autónoma de Bot Antelo:
 * 1) Lee precios reales y velas de ['SPY', 'QQQ', 'NVDA', 'BTC-USD'] + ^VIX
 * 2) Gestiona posiciones OPEN (cierra si tocó TP o SL y actualiza balance_eur)
 * 3) Si tiene < 2 abiertas, evalúa setups estrictos (Tendencia + R:R >= 2.0 + VIX)
 *    arriesgando exactamente el 1% del capital actual.
 */
export async function runBotAnteloCycle(): Promise<BotCycleSummary> {
  const executedAt = new Date().toISOString();
  const { state, openTrades, usingSupabase } = await getBotStateAndOpenTrades();

  let currentBalance = state.balance_eur;
  let disciplineCount = state.discipline_count;
  let closedCount = 0;
  let openedCount = 0;
  let skippedCount = 0;

  // 1. Consultar ^VIX y Watchlist en paralelo
  const [vixSettled, ...assetScans] = await Promise.all([
    yahooFinance.quote("^VIX").catch(() => null),
    ...BOT_WATCHLIST.map((sym) => scanTickerFromYahoo(sym)),
  ]);

  const vix =
    vixSettled && typeof vixSettled.regularMarketPrice === "number"
      ? Number(vixSettled.regularMarketPrice.toFixed(2))
      : 16.5;

  const scanMap = new Map<string, AssetMarketScan>();
  for (const scan of assetScans) {
    if (scan) scanMap.set(scan.ticker, scan);
  }

  // 2. Gestión de operaciones abiertas
  const remainingOpenTrades = [...openTrades];
  for (const trade of openTrades) {
    const scan = scanMap.get(trade.ticker);
    if (!scan) continue;

    const livePrice = scan.price;
    const isLong = trade.direction === "LONG";
    const stopDist = Math.max(0.0001, Math.abs(trade.entry_price - trade.stop_loss));
    // size_eur almacena el riesgo monetario 1R asignado (o exposición); calculamos R múltiplo limpio
    const rewardMultiple =
      Math.abs(trade.take_profit - trade.entry_price) / stopDist;

    const hitTP = isLong
      ? livePrice >= trade.take_profit
      : livePrice <= trade.take_profit;
    const hitSL = isLong
      ? livePrice <= trade.stop_loss
      : livePrice >= trade.stop_loss;

    if (hitTP) {
      const pnlEur = Number((trade.size_eur * rewardMultiple).toFixed(2));
      currentBalance = Number((currentBalance + pnlEur).toFixed(2));
      disciplineCount += 1;
      closedCount += 1;

      await closeBotTradeRecord(trade.id, "CLOSED_TP", pnlEur, usingSupabase);
      await insertBotLogRecord(
        trade.ticker,
        "CLOSE",
        `TP alcanzado en ${trade.ticker} a $${livePrice.toFixed(2)} (+${pnlEur.toFixed(2)} €). Nuevo balance: ${currentBalance.toFixed(2)} €.`,
        usingSupabase
      );
      const idx = remainingOpenTrades.findIndex((t) => t.id === trade.id);
      if (idx >= 0) remainingOpenTrades.splice(idx, 1);
    } else if (hitSL) {
      const pnlEur = Number((-trade.size_eur).toFixed(2));
      currentBalance = Number((currentBalance + pnlEur).toFixed(2));
      disciplineCount += 1;
      closedCount += 1;

      await closeBotTradeRecord(trade.id, "CLOSED_SL", pnlEur, usingSupabase);
      await insertBotLogRecord(
        trade.ticker,
        "CLOSE",
        `Stop Loss respetado sin dudar en ${trade.ticker} a $${livePrice.toFixed(2)} (${pnlEur.toFixed(2)} € · -1.0R exacto). Capital protegido.`,
        usingSupabase
      );
      const idx = remainingOpenTrades.findIndex((t) => t.id === trade.id);
      if (idx >= 0) remainingOpenTrades.splice(idx, 1);
    }
  }

  // 3. Búsqueda de nuevas entradas si tiene menos de 2 posiciones abiertas
  let slotsAvailable = Math.max(0, 2 - remainingOpenTrades.length);
  const openTickers = new Set(remainingOpenTrades.map((t) => t.ticker));

  if (slotsAvailable === 0) {
    await insertBotLogRecord(
      "CARTERA",
      "SKIP",
      `Límite máximo de exposición alcanzado (2/2 posiciones abiertas). Bot Antelo mantiene disciplina sin sobre-operar.`,
      usingSupabase
    );
    disciplineCount += 1;
    skippedCount += 1;
  } else if (vix >= 26) {
    await insertBotLogRecord(
      "^VIX",
      "SKIP",
      `Veto global de volatilidad: VIX en ${vix} (≥26). Se bloquean nuevas aperturas para preservar liquidez.`,
      usingSupabase
    );
    disciplineCount += 1;
    skippedCount += 1;
  } else {
    for (const ticker of BOT_WATCHLIST) {
      if (slotsAvailable <= 0) break;
      if (openTickers.has(ticker)) continue;

      const scan = scanMap.get(ticker);
      if (!scan) continue;

      // Evaluar si existe dirección tendencial clara
      if (scan.htfTrend === "RANGE" || scan.htfTrend !== scan.ltfTrend) {
        skippedCount += 1;
        disciplineCount += 1;
        await insertBotLogRecord(
          ticker,
          "SKIP",
          `Descartado por disciplina en ${ticker} ($${scan.price.toFixed(2)}): falta alineación fractal (HTF ${scan.htfTrend} vs LTF ${scan.ltfTrend}).`,
          usingSupabase
        );
        continue;
      }

      const direction: TradeDirection =
        scan.htfTrend === "BULLISH" ? "LONG" : "SHORT";
      const stopOffset = Math.max(scan.atr * 1.25, scan.price * 0.0085);
      // Objetivo cuantitativo buscando R:R 2.35 (>= 2.0 obligatorio)
      const rewardOffset = stopOffset * 2.35;

      const decimals = scan.price >= 1000 ? 1 : 2;
      const entryPrice = Number(scan.price.toFixed(decimals));
      const stopLoss = Number(
        (direction === "LONG"
          ? scan.price - stopOffset
          : scan.price + stopOffset
        ).toFixed(decimals)
      );
      const takeProfit = Number(
        (direction === "LONG"
          ? scan.price + rewardOffset
          : scan.price - rewardOffset
        ).toFixed(decimals)
      );

      const audit = runQuantitativeAudit({
        ticker,
        direction,
        timeframe: "15M",
        currentPrice: entryPrice,
        entryPrice,
        stopLoss,
        takeProfit,
        strategyMode: "SWING_INTRADAY",
        thesis: "Escaneo sistemático Bot Antelo 24/7 con filtro EMA9/SMA20 y ATR.",
        htfTrend: scan.htfTrend,
        ltfTrend: scan.ltfTrend,
        vixValue: vix,
        macroEventRisk: "NONE",
        macroEventLabel: "Filtro Cuantitativo Live",
        overnightHold: false,
        expectedMovePct: scan.expectedMovePct,
        alreadyMovedPct: scan.alreadyMovedPct,
      });

      const hasVeto =
        audit.verdict === "NO OPERAR (NO TRADE)" ||
        audit.verdict === "ESPERAR CONFIRMACIÓN (WAIT)" ||
        audit.contextFilters.some((f) => f.vetoActive);

      if (
        !hasVeto &&
        (audit.grade === "A" || audit.grade === "B") &&
        audit.asymmetry.rrRatio >= 2.0
      ) {
        // Arriesga exactamente el 1% de su capital actual
        const riskOnePctEur = Number((currentBalance * 0.01).toFixed(2));

        await insertBotTradeRecord(
          {
            ticker,
            direction,
            entry_price: entryPrice,
            stop_loss: stopLoss,
            take_profit: takeProfit,
            size_eur: riskOnePctEur,
            status: "OPEN",
            grade: audit.grade,
          },
          usingSupabase
        );

        await insertBotLogRecord(
          ticker,
          "OPEN",
          `Entrada Grado ${audit.grade} (${direction}) en ${ticker} a $${entryPrice} · SL $${stopLoss} · TP $${takeProfit} (R:R 1:${audit.asymmetry.rrRatio}). Riesgo 1% (${riskOnePctEur.toFixed(2)} €).`,
          usingSupabase
        );

        disciplineCount += 1;
        openedCount += 1;
        slotsAvailable -= 1;
        openTickers.add(ticker);
      } else {
        skippedCount += 1;
        disciplineCount += 1;
        await insertBotLogRecord(
          ticker,
          "SKIP",
          `Señal descartada en ${ticker} (Nota ${audit.grade}, ${audit.verdict}): recorrido diario consumido al ${audit.asymmetry.expectedMoveConsumedPct}% o sin ventaja estadística limpia.`,
          usingSupabase
        );
      }
    }
  }

  await updateBotStateRecord(
    {
      balance_eur: currentBalance,
      last_run_at: executedAt,
      discipline_count: disciplineCount,
    },
    usingSupabase
  );

  const dashboard = await fetchBotDashboardData();

  return {
    executedAt,
    vix,
    closedCount,
    openedCount,
    skippedCount,
    dashboard,
  };
}
