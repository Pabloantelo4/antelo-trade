import {
  ArenaAssetClass,
  ArenaBotId,
  ArenaBotRow,
  ArenaDirection,
  ArenaPositionRow,
  QuantCandle,
} from "@/types/arena";
import { FullAssetQuantSnapshot } from "@/lib/quant/indicators";
import { getNyDateAndMinutes } from "@/lib/quant/marketData";

export interface BotDefinitionSeed {
  bot_id: ArenaBotId;
  name: string;
  methodology: string;
  paper_reference: string;
  is_benchmark: boolean;
}

export const ARENA_BOT_DEFINITIONS: BotDefinitionSeed[] = [
  {
    bot_id: "bot_noise_momentum",
    name: "Noise Area Momentum",
    methodology:
      "Ruptura de Banda de Ruido Intradía filtrada por Session VWAP con Trailing Stop dinámico",
    paper_reference:
      "Zarattini, Aziz & Barbon (2024) — Beat the Market: Intraday Momentum",
    is_benchmark: false,
  },
  {
    bot_id: "bot_orb_rvol",
    name: "ORB 30m + RVOL In-Play",
    methodology:
      "Opening Range Breakout (primeros 30m) con RVOL ≥ 1.5x y compresión ≤ 1.2 ATR",
    paper_reference:
      "Zarattini, Barbon & Aziz (2024) — Can Day Trading Really Be Profitable?",
    is_benchmark: false,
  },
  {
    bot_id: "bot_ou_reversion",
    name: "Ornstein-Uhlenbeck VWAP",
    methodology:
      "Reversión Estadística a VWAP (|Z| ≥ 2.0) en régimen estacionario (ADX < 22, ER < 0.30)",
    paper_reference:
      "Avellaneda & Lee (2010) — Statistical Arbitrage & O-U Mean Reversion",
    is_benchmark: false,
  },
  {
    bot_id: "bot_er_triple_barrier",
    name: "Kaufman ER + Triple Barrier",
    methodology:
      "Ruptura Keltner (EMA20 ± 2·ATR14) confirmada por Eficiencia Fractal ER ≥ 0.35 y Barrera 4h",
    paper_reference:
      "López de Prado (2018) & Kaufman (1995) — Triple-Barrier Labeling",
    is_benchmark: false,
  },
  {
    bot_id: "bot_benchmark_hold",
    name: "Benchmark Cesta 1/N Hold",
    methodology:
      "Buy & Hold pasivo equiponderado sobre los 6 activos (BTC, ETH, SOL, SPY, QQQ, NVDA)",
    paper_reference:
      "DeMiguel, Garlappi & Uppal (2009) — Optimal Versus Naive Diversification",
    is_benchmark: true,
  },
];

export function createInitialBotRow(
  def: BotDefinitionSeed,
  todayUtc: string
): ArenaBotRow {
  return {
    bot_id: def.bot_id,
    name: def.name,
    methodology: def.methodology,
    paper_reference: def.paper_reference,
    is_benchmark: def.is_benchmark,
    is_paused: false,
    initial_balance: 1000,
    balance: 1000,
    peak_balance: 1000,
    max_drawdown_pct: 0,
    daily_pnl: 0,
    daily_pnl_date: todayUtc,
    trades_count: 0,
    wins_count: 0,
    gross_profit: 0,
    gross_loss: 0,
    total_fees: 0,
    updated_at: new Date().toISOString(),
  };
}

export interface StrategySignalDecision {
  triggered: boolean;
  direction?: ArenaDirection;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  timeStopAt?: string;
  reason: string;
  metrics: Record<string, number | string | boolean>;
}

/**
 * Calcula el timestamp de cierre obligatorio:
 * - Para bot_er_triple_barrier: exactamente +4 horas (o 15:45 NY si es equity y ocurre antes).
 * - Para otros bots en EQUITY: 15:45 NY de la sesión actual.
 * - Para otros bots en CRYPTO: +12 horas como horizonte intradía máximo.
 */
export function computePositionTimeStop(
  botId: ArenaBotId,
  assetClass: ArenaAssetClass,
  now: Date
): string {
  const fourHoursMs = 4 * 3600 * 1000;
  const twelveHoursMs = 12 * 3600 * 1000;

  let horizonMs =
    botId === "bot_er_triple_barrier"
      ? now.getTime() + fourHoursMs
      : now.getTime() + twelveHoursMs;

  if (assetClass === "EQUITY") {
    const { nyMinutes } = getNyDateAndMinutes(now);
    const minutesUntil1545 = Math.max(5, 945 - nyMinutes);
    const eod1545Ms = now.getTime() + minutesUntil1545 * 60 * 1000;
    horizonMs = Math.min(horizonMs, eod1545Ms);
  }

  return new Date(horizonMs).toISOString();
}

function roundPrice(px: number): number {
  if (px >= 1000) return Number(px.toFixed(2));
  if (px >= 10) return Number(px.toFixed(2));
  return Number(px.toFixed(4));
}

function isBullishRejectionCandle(c: QuantCandle): boolean {
  const range = Math.max(1e-8, c.high - c.low);
  const lowerWick = Math.min(c.open, c.close) - c.low;
  return c.close > c.open || lowerWick / range >= 0.35;
}

function isBearishRejectionCandle(c: QuantCandle): boolean {
  const range = Math.max(1e-8, c.high - c.low);
  const upperWick = c.high - Math.max(c.open, c.close);
  return c.close < c.open || upperWick / range >= 0.35;
}

/**
 * Evalúa la señal de entrada para cualquiera de los 4 bots cuantitativos activos.
 */
export function evaluateBotStrategy(
  botId: Exclude<ArenaBotId, "bot_benchmark_hold">,
  ticker: string,
  assetClass: ArenaAssetClass,
  snap: FullAssetQuantSnapshot,
  now: Date
): StrategySignalDecision {
  const close = snap.lastCandle.close;
  const entry = roundPrice(snap.price);
  const atr = Math.max(snap.atr14, entry * 0.002);

  const baseMetrics = {
    close: roundPrice(close),
    vwap: roundPrice(snap.vwap),
    atr14: roundPrice(atr),
    adx14: snap.adx14,
    er14: snap.er14,
    zScore: snap.zScoreVwap,
    rvol: snap.rvol,
  };

  switch (botId) {
    /* ---------------------------------------------------------------------
     * 1. bot_noise_momentum (Zarattini, Aziz & Barbon 2024)
     * LONG si cierre > UpperNoise & cierre > VWAP
     * SHORT si cierre < LowerNoise & cierre < VWAP
     * Trailing stop dinámico en banda / VWAP
     * --------------------------------------------------------------------- */
    case "bot_noise_momentum": {
      const longSignal = close > snap.upperNoise && close > snap.vwap;
      const shortSignal = close < snap.lowerNoise && close < snap.vwap;

      if (longSignal) {
        // Trailing inicial apoyado en max(VWAP, UpperNoise) con margen mínimo 0.6 ATR y máximo 1.5 ATR
        const dynamicAnchor = Math.min(snap.upperNoise, snap.vwap);
        const rawDist = Math.max(
          0.6 * atr,
          Math.min(1.5 * atr, entry - dynamicAnchor + 0.15 * atr)
        );
        const sl = roundPrice(entry - rawDist);
        const tp = roundPrice(entry + 2.6 * rawDist);

        return {
          triggered: true,
          direction: "LONG",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Ruptura alcista de Noise Area en ${ticker}: Cierre ($${roundPrice(
            close
          )}) > UpperNoise ($${roundPrice(
            snap.upperNoise
          )}) y > VWAP ($${roundPrice(snap.vwap)}). Trailing activo en banda/VWAP.`,
          metrics: {
            ...baseMetrics,
            upperNoise: roundPrice(snap.upperNoise),
            lowerNoise: roundPrice(snap.lowerNoise),
            sigmaOpenPct: snap.sigmaOpenPct,
          },
        };
      }

      if (shortSignal) {
        const dynamicAnchor = Math.max(snap.lowerNoise, snap.vwap);
        const rawDist = Math.max(
          0.6 * atr,
          Math.min(1.5 * atr, dynamicAnchor - entry + 0.15 * atr)
        );
        const sl = roundPrice(entry + rawDist);
        const tp = roundPrice(entry - 2.6 * rawDist);

        return {
          triggered: true,
          direction: "SHORT",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Ruptura bajista de Noise Area en ${ticker}: Cierre ($${roundPrice(
            close
          )}) < LowerNoise ($${roundPrice(
            snap.lowerNoise
          )}) y < VWAP ($${roundPrice(snap.vwap)}). Trailing activo en banda/VWAP.`,
          metrics: {
            ...baseMetrics,
            upperNoise: roundPrice(snap.upperNoise),
            lowerNoise: roundPrice(snap.lowerNoise),
            sigmaOpenPct: snap.sigmaOpenPct,
          },
        };
      }

      return {
        triggered: false,
        reason: `${ticker} dentro de zona de ruido [$${roundPrice(
          snap.lowerNoise
        )} – $${roundPrice(snap.upperNoise)}] (Cierre $${roundPrice(
          close
        )}, VWAP $${roundPrice(snap.vwap)}). Sin ventaja direccional.`,
        metrics: {
          ...baseMetrics,
          upperNoise: roundPrice(snap.upperNoise),
          lowerNoise: roundPrice(snap.lowerNoise),
        },
      };
    }

    /* ---------------------------------------------------------------------
     * 2. bot_orb_rvol (Opening Range 30m = 2 velas 15m + RVOL >= 1.5)
     * Filtro RVOL >= 1.5 y rango <= 1.2 * ATR14; ruptura alineada con VWAP.
     * SL = 1.0 * ATR14, TP = 2.0 * ATR14.
     * --------------------------------------------------------------------- */
    case "bot_orb_rvol": {
      if (!snap.orbReady) {
        return {
          triggered: false,
          reason: `${ticker}: formando rango inicial de 30m (2 primeras velas de 15m aún no completadas).`,
          metrics: baseMetrics,
        };
      }

      const maxAllowedOrb = 1.2 * atr;
      if (snap.rvol < 1.5) {
        return {
          triggered: false,
          reason: `${ticker}: RVOL insuficiente (${snap.rvol}x < 1.50x requerido para confirmar activo 'In-Play').`,
          metrics: {
            ...baseMetrics,
            orbHigh: roundPrice(snap.orbHigh),
            orbLow: roundPrice(snap.orbLow),
          },
        };
      }

      if (snap.orbRange > maxAllowedOrb) {
        return {
          triggered: false,
          reason: `${ticker}: Rango ORB30m ($${roundPrice(
            snap.orbRange
          )}) excesivamente expandido (> 1.2·ATR14 = $${roundPrice(
            maxAllowedOrb
          )}).`,
          metrics: {
            ...baseMetrics,
            orbRange: roundPrice(snap.orbRange),
            maxOrb: roundPrice(maxAllowedOrb),
          },
        };
      }

      if (close > snap.orbHigh && close > snap.vwap) {
        const sl = roundPrice(entry - 1.0 * atr);
        const tp = roundPrice(entry + 2.0 * atr);
        return {
          triggered: true,
          direction: "LONG",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Breakout ORB30m alcista en ${ticker} sobre $${roundPrice(
            snap.orbHigh
          )} alineado con VWAP ($${roundPrice(snap.vwap)}) y RVOL ${
            snap.rvol
          }x (≥1.5x). SL 1.0·ATR, TP 2.0·ATR.`,
          metrics: {
            ...baseMetrics,
            orbHigh: roundPrice(snap.orbHigh),
            orbLow: roundPrice(snap.orbLow),
          },
        };
      }

      if (close < snap.orbLow && close < snap.vwap) {
        const sl = roundPrice(entry + 1.0 * atr);
        const tp = roundPrice(entry - 2.0 * atr);
        return {
          triggered: true,
          direction: "SHORT",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Breakout ORB30m bajista en ${ticker} bajo $${roundPrice(
            snap.orbLow
          )} alineado con VWAP ($${roundPrice(snap.vwap)}) y RVOL ${
            snap.rvol
          }x (≥1.5x). SL 1.0·ATR, TP 2.0·ATR.`,
          metrics: {
            ...baseMetrics,
            orbHigh: roundPrice(snap.orbHigh),
            orbLow: roundPrice(snap.orbLow),
          },
        };
      }

      return {
        triggered: false,
        reason: `${ticker} con RVOL ${snap.rvol}x válido, pero precio ($${roundPrice(
          close
        )}) contenido dentro del ORB30m [$${roundPrice(
          snap.orbLow
        )} – $${roundPrice(snap.orbHigh)}].`,
        metrics: {
          ...baseMetrics,
          orbHigh: roundPrice(snap.orbHigh),
          orbLow: roundPrice(snap.orbLow),
        },
      };
    }

    /* ---------------------------------------------------------------------
     * 3. bot_ou_reversion (Ornstein-Uhlenbeck Mean Reversion to VWAP)
     * Solo si ADX(14) < 22 y ER(14) < 0.30.
     * LONG si Z <= -2.0 con vela de rechazo; SHORT si Z >= +2.0 con vela de rechazo.
     * TP en VWAP (Z=0), SL en 1.5 * ATR14.
     * --------------------------------------------------------------------- */
    case "bot_ou_reversion": {
      if (snap.adx14 >= 22 || snap.er14 >= 0.3) {
        return {
          triggered: false,
          reason: `${ticker} descartado por filtro de régimen tendencial: ADX=${snap.adx14} (req <22) y ER=${snap.er14} (req <0.30). No se opera reversión contra tendencia.`,
          metrics: baseMetrics,
        };
      }

      if (
        snap.zScoreVwap <= -2.0 &&
        isBullishRejectionCandle(snap.lastCandle) &&
        snap.vwap > entry + 0.25 * atr
      ) {
        const sl = roundPrice(entry - 1.5 * atr);
        const tp = roundPrice(snap.vwap);
        return {
          triggered: true,
          direction: "LONG",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Sobreventa extrema O-U en ${ticker}: Z-Score=${snap.zScoreVwap} (≤-2.0) en régimen estacionario (ADX ${snap.adx14}, ER ${snap.er14}) con vela de rechazo alcista. Objetivo equilibrio VWAP ($${tp}).`,
          metrics: baseMetrics,
        };
      }

      if (
        snap.zScoreVwap >= 2.0 &&
        isBearishRejectionCandle(snap.lastCandle) &&
        snap.vwap < entry - 0.25 * atr
      ) {
        const sl = roundPrice(entry + 1.5 * atr);
        const tp = roundPrice(snap.vwap);
        return {
          triggered: true,
          direction: "SHORT",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Sobrecompra extrema O-U en ${ticker}: Z-Score=+${snap.zScoreVwap} (≥+2.0) en régimen estacionario (ADX ${snap.adx14}, ER ${snap.er14}) con vela de rechazo bajista. Objetivo equilibrio VWAP ($${tp}).`,
          metrics: baseMetrics,
        };
      }

      return {
        triggered: false,
        reason: `${ticker} en régimen lateral válido (ADX ${snap.adx14}, ER ${snap.er14}), pero desviación Z=${snap.zScoreVwap} no alcanza extremo |Z| ≥ 2.0 con rechazo.`,
        metrics: baseMetrics,
      };
    }

    /* ---------------------------------------------------------------------
     * 4. bot_er_triple_barrier (Keltner EMA20 ± 2*ATR14 + ER14 >= 0.35)
     * Triple Barrera: SL = 1.2 * ATR14, TP = 2.4 * ATR14, Time Stop = +4h.
     * --------------------------------------------------------------------- */
    case "bot_er_triple_barrier": {
      if (snap.er14 < 0.35) {
        return {
          triggered: false,
          reason: `${ticker}: Eficiencia de Kaufman baja (ER=${snap.er14} < 0.35 requerido). Flujo demasiado ruidoso para breakout Keltner.`,
          metrics: {
            ...baseMetrics,
            keltnerUpper: roundPrice(snap.keltnerUpper),
            keltnerLower: roundPrice(snap.keltnerLower),
          },
        };
      }

      if (close > snap.keltnerUpper) {
        const sl = roundPrice(entry - 1.2 * atr);
        const tp = roundPrice(entry + 2.4 * atr);
        return {
          triggered: true,
          direction: "LONG",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Ruptura Keltner Superior ($${roundPrice(
            snap.keltnerUpper
          )}) en ${ticker} confirmada por alta eficiencia direccional ER=${
            snap.er14
          } (≥0.35). Triple Barrera: SL 1.2·ATR, TP 2.4·ATR, TimeStop +4h.`,
          metrics: {
            ...baseMetrics,
            keltnerUpper: roundPrice(snap.keltnerUpper),
            keltnerLower: roundPrice(snap.keltnerLower),
          },
        };
      }

      if (close < snap.keltnerLower) {
        const sl = roundPrice(entry + 1.2 * atr);
        const tp = roundPrice(entry - 2.4 * atr);
        return {
          triggered: true,
          direction: "SHORT",
          entryPrice: entry,
          stopLoss: sl,
          takeProfit: tp,
          timeStopAt: computePositionTimeStop(botId, assetClass, now),
          reason: `Ruptura Keltner Inferior ($${roundPrice(
            snap.keltnerLower
          )}) en ${ticker} confirmada por eficiencia direccional ER=${
            snap.er14
          } (≥0.35). Triple Barrera: SL 1.2·ATR, TP 2.4·ATR, TimeStop +4h.`,
          metrics: {
            ...baseMetrics,
            keltnerUpper: roundPrice(snap.keltnerUpper),
            keltnerLower: roundPrice(snap.keltnerLower),
          },
        };
      }

      return {
        triggered: false,
        reason: `${ticker} con eficiencia ER=${snap.er14}, pero cierre ($${roundPrice(
          close
        )}) dentro del Canal Keltner [$${roundPrice(
          snap.keltnerLower
        )} – $${roundPrice(snap.keltnerUpper)}].`,
        metrics: {
          ...baseMetrics,
          keltnerUpper: roundPrice(snap.keltnerUpper),
          keltnerLower: roundPrice(snap.keltnerLower),
        },
      };
    }
  }
}

/**
 * Calcula actualización dinámica de Trailing Stop para bot_noise_momentum:
 * - En LONG: la frontera dinámica es max(UpperNoise, VWAP) cuando el precio avanza,
 *   o min(UpperNoise, VWAP) como soporte crítico de invalidación de momentum.
 */
export function evaluateNoiseMomentumTrailing(
  pos: ArenaPositionRow,
  snap: FullAssetQuantSnapshot
): { hitTrailing: boolean; updatedStopLoss: number } {
  const close = snap.lastCandle.close;

  if (pos.direction === "LONG") {
    const trailingBand = roundPrice(Math.max(snap.vwap, snap.upperNoise) - 0.1 * snap.atr14);
    const tightenedStop = Math.max(pos.stop_loss, Math.min(trailingBand, snap.price - 0.2 * snap.atr14));
    // Si el cierre cayó por debajo tanto de UpperNoise como de VWAP, se invalida el momentum intradía
    const lostNoiseAndVwap = close < snap.upperNoise && close < snap.vwap;
    const hitStop = snap.price <= pos.stop_loss || lostNoiseAndVwap;
    return {
      hitTrailing: hitStop && snap.price > pos.stop_loss,
      updatedStopLoss: tightenedStop > pos.stop_loss ? roundPrice(tightenedStop) : pos.stop_loss,
    };
  } else {
    const trailingBand = roundPrice(Math.min(snap.vwap, snap.lowerNoise) + 0.1 * snap.atr14);
    const tightenedStop = Math.min(pos.stop_loss, Math.max(trailingBand, snap.price + 0.2 * snap.atr14));
    const lostNoiseAndVwap = close > snap.lowerNoise && close > snap.vwap;
    const hitStop = snap.price >= pos.stop_loss || lostNoiseAndVwap;
    return {
      hitTrailing: hitStop && snap.price < pos.stop_loss,
      updatedStopLoss: tightenedStop < pos.stop_loss ? roundPrice(tightenedStop) : pos.stop_loss,
    };
  }
}
