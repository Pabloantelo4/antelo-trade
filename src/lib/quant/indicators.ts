import { ArenaAssetClass, QuantCandle } from "@/types/arena";
import { getNyDateAndMinutes, getUtcDateKey } from "@/lib/quant/marketData";

/**
 * Clave de sesión diaria para una vela:
 * - CRYPTO: reinicia a las 00:00 UTC (clave YYYY-MM-DD UTC).
 * - EQUITY: reinicia a las 09:30 America/New_York (clave YYYY-MM-DD NY para velas >= 09:30 NY).
 */
export function getCandleSessionKey(
  candle: QuantCandle,
  assetClass: ArenaAssetClass
): string | null {
  const dt = new Date(candle.timestampMs);
  if (assetClass === "CRYPTO") {
    return getUtcDateKey(dt);
  }
  const { nyDateKey, nyMinutes } = getNyDateAndMinutes(dt);
  // Filtrar solo velas dentro del horario regular US 09:30–16:00 NY
  if (nyMinutes < 570 || nyMinutes >= 960) return null;
  return nyDateKey;
}

/**
 * 1. Exponential Moving Average — EMA(period)
 */
export function calcEMASeries(values: number[], period = 20): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const result: number[] = new Array(values.length);

  const seedLen = Math.min(period, values.length);
  let sum = 0;
  for (let i = 0; i < seedLen; i++) {
    sum += values[i];
    result[i] = sum / (i + 1);
  }

  let prevEma = result[seedLen - 1];
  for (let i = seedLen; i < values.length; i++) {
    prevEma = values[i] * k + prevEma * (1 - k);
    result[i] = prevEma;
  }

  return result;
}

/**
 * 2. Average True Range — ATR(14) con suavizado de Wilder
 */
export function calcATRSeries(candles: QuantCandle[], period = 14): number[] {
  if (candles.length === 0) return [];
  const tr: number[] = new Array(candles.length);

  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const prevC = candles[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
  }

  const atr: number[] = new Array(candles.length);
  let runningSum = 0;
  const seed = Math.min(period, candles.length);

  for (let i = 0; i < seed; i++) {
    runningSum += tr[i];
    atr[i] = runningSum / (i + 1);
  }

  let prevAtr = atr[seed - 1];
  for (let i = seed; i < candles.length; i++) {
    prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
    atr[i] = prevAtr;
  }

  return atr;
}

/**
 * 3. Average Directional Index — ADX(14) de Wilder
 */
export function calcADX(
  candles: QuantCandle[],
  period = 14
): { adx: number; plusDI: number; minusDI: number } {
  if (candles.length < period + 2) {
    return { adx: 20, plusDI: 20, minusDI: 20 };
  }

  const len = candles.length;
  const tr = new Array<number>(len).fill(0);
  const plusDM = new Array<number>(len).fill(0);
  const minusDM = new Array<number>(len).fill(0);

  for (let i = 1; i < len; i++) {
    const upMove = candles[i].high - candles[i - 1].high;
    const downMove = candles[i - 1].low - candles[i].low;

    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0;

    tr[i] = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
  }

  let smoothTR = 0;
  let smoothPlusDM = 0;
  let smoothMinusDM = 0;

  for (let i = 1; i <= period; i++) {
    smoothTR += tr[i];
    smoothPlusDM += plusDM[i];
    smoothMinusDM += minusDM[i];
  }

  const dxValues: number[] = [];
  let lastPlusDI = 0;
  let lastMinusDI = 0;

  for (let i = period; i < len; i++) {
    if (i > period) {
      smoothTR = smoothTR - smoothTR / period + tr[i];
      smoothPlusDM = smoothPlusDM - smoothPlusDM / period + plusDM[i];
      smoothMinusDM = smoothMinusDM - smoothMinusDM / period + minusDM[i];
    }

    const pDI = smoothTR > 0 ? (100 * smoothPlusDM) / smoothTR : 0;
    const mDI = smoothTR > 0 ? (100 * smoothMinusDM) / smoothTR : 0;
    const diSum = pDI + mDI;
    const dx = diSum > 0 ? (100 * Math.abs(pDI - mDI)) / diSum : 0;

    dxValues.push(dx);
    lastPlusDI = pDI;
    lastMinusDI = mDI;
  }

  if (dxValues.length === 0) {
    return { adx: 20, plusDI: lastPlusDI, minusDI: lastMinusDI };
  }

  const adxSeedLen = Math.min(period, dxValues.length);
  let adx =
    dxValues.slice(0, adxSeedLen).reduce((a, b) => a + b, 0) / adxSeedLen;

  for (let i = adxSeedLen; i < dxValues.length; i++) {
    adx = (adx * (period - 1) + dxValues[i]) / period;
  }

  return {
    adx: Number(adx.toFixed(2)),
    plusDI: Number(lastPlusDI.toFixed(2)),
    minusDI: Number(lastMinusDI.toFixed(2)),
  };
}

/**
 * 4. Session VWAP (reiniciado a las 00:00 UTC en cripto y 09:30 NY en equities)
 */
export function calcSessionVWAPSeries(
  candles: QuantCandle[],
  assetClass: ArenaAssetClass
): number[] {
  const vwapSeries: number[] = new Array(candles.length);
  let currentSession: string | null = null;
  let cumPV = 0;
  let cumVol = 0;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const sKey = getCandleSessionKey(c, assetClass);

    if (sKey && sKey !== currentSession) {
      currentSession = sKey;
      cumPV = 0;
      cumVol = 0;
    }

    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    cumPV += typicalPrice * vol;
    cumVol += vol;

    vwapSeries[i] = cumVol > 0 ? cumPV / cumVol : typicalPrice;
  }

  return vwapSeries;
}

/**
 * 5. Kaufman Efficiency Ratio — ER(14)
 */
export function calcKaufmanER(closes: number[], period = 14): number {
  if (closes.length <= period) return 0;
  const endIdx = closes.length - 1;
  const startIdx = endIdx - period;

  const netChange = Math.abs(closes[endIdx] - closes[startIdx]);
  let sumAbsSteps = 0;
  for (let i = startIdx + 1; i <= endIdx; i++) {
    sumAbsSteps += Math.abs(closes[i] - closes[i - 1]);
  }

  if (sumAbsSteps <= 0) return 0;
  return Number((netChange / sumAbsSteps).toFixed(4));
}

/**
 * 6. Rolling Z-Score respecto al VWAP (ventana 20)
 * Medido sobre la desviación cuadrática media respecto al equilibrio Z = 0 (VWAP),
 * de modo que Z = 0 coincide exactamente con Precio == VWAP.
 */
export function calcRollingZScoreVsVWAP(
  closes: number[],
  vwapSeries: number[],
  window = 20
): number {
  const len = Math.min(closes.length, vwapSeries.length);
  if (len < 5) return 0;

  const start = Math.max(0, len - window);
  const count = len - start;
  let sumSq = 0;

  for (let i = start; i < len; i++) {
    const diff = closes[i] - vwapSeries[i];
    sumSq += diff * diff;
  }

  const rmsDeviation = Math.sqrt(sumSq / count);
  if (rmsDeviation <= 1e-8) return 0;

  const currentSpread = closes[len - 1] - vwapSeries[len - 1];
  return Number((currentSpread / rmsDeviation).toFixed(3));
}

/**
 * 7. Keltner Channels (EMA20 ± 2 * ATR14)
 */
export function calcKeltnerChannels(
  ema20Series: number[],
  atr14Series: number[],
  multiplier = 2.0
): { upper: number; middle: number; lower: number } {
  const idx = Math.min(ema20Series.length, atr14Series.length) - 1;
  if (idx < 0) return { upper: 0, middle: 0, lower: 0 };

  const middle = ema20Series[idx];
  const atr = atr14Series[idx];
  return {
    upper: middle + multiplier * atr,
    middle,
    lower: middle - multiplier * atr,
  };
}

/**
 * Agrupa velas por sesión diaria manteniendo orden cronológico.
 */
export function groupCandlesBySession(
  candles: QuantCandle[],
  assetClass: ArenaAssetClass
): { sessionKey: string; bars: QuantCandle[] }[] {
  const groups: { sessionKey: string; bars: QuantCandle[] }[] = [];
  const indexByKey = new Map<string, number>();

  for (const c of candles) {
    const key = getCandleSessionKey(c, assetClass);
    if (!key) continue;
    const existingIdx = indexByKey.get(key);
    if (existingIdx === undefined) {
      indexByKey.set(key, groups.length);
      groups.push({ sessionKey: key, bars: [c] });
    } else {
      groups[existingIdx].bars.push(c);
    }
  }

  return groups;
}

/**
 * 8. Noise Area Boundaries (Zarattini, Aziz & Barbon 2024)
 * Basadas en el movimiento porcentual absoluto medio desde la apertura
 * a la misma altura intradía (barIndex) en las sesiones previas disponibles.
 */
export function calcNoiseAreaBoundaries(
  candles: QuantCandle[],
  assetClass: ArenaAssetClass,
  fallbackAtr: number
): {
  sessionOpen: number;
  upperNoise: number;
  lowerNoise: number;
  sigmaOpenPct: number;
  sessionBarIndex: number;
} {
  const sessions = groupCandlesBySession(candles, assetClass);
  const lastPrice = candles[candles.length - 1]?.close || 1;

  if (sessions.length === 0) {
    return {
      sessionOpen: lastPrice,
      upperNoise: lastPrice + fallbackAtr,
      lowerNoise: lastPrice - fallbackAtr,
      sigmaOpenPct: (fallbackAtr / lastPrice) * 100,
      sessionBarIndex: 0,
    };
  }

  const currentSession = sessions[sessions.length - 1];
  const priorSessions = sessions.slice(0, -1);
  const sessionOpen = currentSession.bars[0].open;
  const barIdx = currentSession.bars.length - 1;

  const absMoves: number[] = [];
  for (const s of priorSessions) {
    if (s.bars.length === 0) continue;
    const refIdx = Math.min(barIdx, s.bars.length - 1);
    const openPx = s.bars[0].open;
    const closeAtRef = s.bars[refIdx].close;
    if (openPx > 0) {
      absMoves.push(Math.abs(closeAtRef / openPx - 1));
    }
  }

  // Si hay pocas sesiones previas, combinar con un piso estructural basado en ATR14
  const minMoveFloor = Math.max(0.0025, (fallbackAtr * 0.85) / sessionOpen);
  const avgAbsMove =
    absMoves.length > 0
      ? Math.max(
          minMoveFloor,
          absMoves.reduce((a, b) => a + b, 0) / absMoves.length
        )
      : Math.max(minMoveFloor, (fallbackAtr * 1.1) / sessionOpen);

  return {
    sessionOpen,
    upperNoise: sessionOpen * (1 + avgAbsMove),
    lowerNoise: sessionOpen * (1 - avgAbsMove),
    sigmaOpenPct: Number((avgAbsMove * 100).toFixed(3)),
    sessionBarIndex: barIdx,
  };
}

/**
 * 9. Opening Range (primeros 30m = 2 velas de 15m) y RVOL (volumen rango inicial vs media)
 */
export function calcOpeningRangeAndRVOL(
  candles: QuantCandle[],
  assetClass: ArenaAssetClass
): {
  orbReady: boolean;
  orbHigh: number;
  orbLow: number;
  orbRange: number;
  rvol: number;
  barsInSession: number;
} {
  const sessions = groupCandlesBySession(candles, assetClass);
  if (sessions.length === 0) {
    return {
      orbReady: false,
      orbHigh: 0,
      orbLow: 0,
      orbRange: 0,
      rvol: 0,
      barsInSession: 0,
    };
  }

  const current = sessions[sessions.length - 1];
  const barsInSession = current.bars.length;

  if (barsInSession < 3) {
    // Las primeras 2 velas de 15m (30m) aún no han cerrado completas con vela posterior de ruptura
    return {
      orbReady: false,
      orbHigh: current.bars[0]?.high || 0,
      orbLow: current.bars[0]?.low || 0,
      orbRange: 0,
      rvol: 1,
      barsInSession,
    };
  }

  const b0 = current.bars[0];
  const b1 = current.bars[1];
  const orbHigh = Math.max(b0.high, b1.high);
  const orbLow = Math.min(b0.low, b1.low);
  const orbRange = orbHigh - orbLow;
  const currentOrbVol = b0.volume + b1.volume;

  const priorSessions = sessions
    .slice(0, -1)
    .filter((s) => s.bars.length >= 2 && s.bars[0].volume + s.bars[1].volume > 0);

  let baselineOrbVol = 0;
  if (priorSessions.length >= 2) {
    const sumPrior = priorSessions.reduce(
      (acc, s) => acc + s.bars[0].volume + s.bars[1].volume,
      0
    );
    baselineOrbVol = sumPrior / priorSessions.length;
  } else {
    // Fallback: comparar contra el volumen medio de cualquier par de velas de 15m recientes
    const recentVols = candles
      .slice(-40)
      .map((c) => c.volume)
      .filter((v) => v > 0);
    const meanSingleBarVol =
      recentVols.length > 0
        ? recentVols.reduce((a, b) => a + b, 0) / recentVols.length
        : currentOrbVol / 2;
    baselineOrbVol = meanSingleBarVol * 2;
  }

  const rvol =
    baselineOrbVol > 0
      ? Number((currentOrbVol / baselineOrbVol).toFixed(2))
      : 1.0;

  return {
    orbReady: true,
    orbHigh,
    orbLow,
    orbRange,
    rvol,
    barsInSession,
  };
}

export interface FullAssetQuantSnapshot {
  price: number;
  prevClose: number;
  lastCandle: QuantCandle;
  ema20: number;
  atr14: number;
  adx14: number;
  plusDI: number;
  minusDI: number;
  vwap: number;
  er14: number;
  zScoreVwap: number;
  keltnerUpper: number;
  keltnerMiddle: number;
  keltnerLower: number;
  upperNoise: number;
  lowerNoise: number;
  sigmaOpenPct: number;
  sessionBarIndex: number;
  orbReady: boolean;
  orbHigh: number;
  orbLow: number;
  orbRange: number;
  rvol: number;
}

export function computeAssetQuantSnapshot(
  candles: QuantCandle[],
  assetClass: ArenaAssetClass,
  spotPrice?: number
): FullAssetQuantSnapshot | null {
  if (candles.length < 20) return null;

  // Evaluamos indicadores sobre velas consolidadas; la última vela refleja el cierre/precio actual
  const closes = candles.map((c) => c.close);
  const ema20Series = calcEMASeries(closes, 20);
  const atr14Series = calcATRSeries(candles, 14);
  const vwapSeries = calcSessionVWAPSeries(candles, assetClass);
  const { adx, plusDI, minusDI } = calcADX(candles, 14);
  const er14 = calcKaufmanER(closes, 14);
  const zScoreVwap = calcRollingZScoreVsVWAP(closes, vwapSeries, 20);
  const keltner = calcKeltnerChannels(ema20Series, atr14Series, 2.0);
  const atr14 = atr14Series[atr14Series.length - 1];
  const noise = calcNoiseAreaBoundaries(candles, assetClass, atr14);
  const orb = calcOpeningRangeAndRVOL(candles, assetClass);

  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];

  return {
    price: spotPrice ?? lastCandle.close,
    prevClose: prevCandle.close,
    lastCandle,
    ema20: ema20Series[ema20Series.length - 1],
    atr14,
    adx14: adx,
    plusDI,
    minusDI,
    vwap: vwapSeries[vwapSeries.length - 1],
    er14,
    zScoreVwap,
    keltnerUpper: keltner.upper,
    keltnerMiddle: keltner.middle,
    keltnerLower: keltner.lower,
    upperNoise: noise.upperNoise,
    lowerNoise: noise.lowerNoise,
    sigmaOpenPct: noise.sigmaOpenPct,
    sessionBarIndex: noise.sessionBarIndex,
    orbReady: orb.orbReady,
    orbHigh: orb.orbHigh,
    orbLow: orb.orbLow,
    orbRange: orb.orbRange,
    rvol: orb.rvol,
  };
}
