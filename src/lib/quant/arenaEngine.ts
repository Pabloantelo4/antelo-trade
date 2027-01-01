import {
  ArenaAssetClass,
  ArenaBotId,
  ArenaDashboardPayload,
  ArenaDirection,
  ArenaPositionRow,
  QuantCandle,
} from "@/types/arena";
import {
  ARENA_UNIVERSE,
  CRYPTO_UNIVERSE,
  EQUITY_UNIVERSE,
  fetchAllArenaMarketData,
  FIFTEEN_MIN_MS,
  getMarketClock,
} from "@/lib/quant/marketData";
import {
  computeAssetQuantSnapshot,
  FullAssetQuantSnapshot,
} from "@/lib/quant/indicators";
import {
  evaluateBotStrategy,
  evaluateNoiseMomentumTrailing,
} from "@/lib/quant/arenaStrategies";
import {
  closeArenaPositionStrict,
  getOrCreateBenchmarkAnchorPricesStrict,
  insertArenaLogStrict,
  insertArenaPositionIdempotent,
  loadArenaState,
  recordEquitySnapshotsThrottled,
  saveBotRowStrict,
  updateOpenPositionStopLossStrict,
} from "@/lib/quant/arenaRepository";

// Costes round-trip (comisión + slippage real): 0.10% cripto, 0.03% equities
const ROUND_TRIP_COST_RATE = {
  CRYPTO: 0.001, // 0.10%
  EQUITY: 0.0003, // 0.03%
} as const;

const ACTIVE_BOT_IDS: Exclude<ArenaBotId, "bot_benchmark_hold">[] = [
  "bot_noise_momentum",
  "bot_orb_rvol",
  "bot_ou_reversion",
  "bot_er_triple_barrier",
];

export interface ArenaCycleResult {
  executedAt: string;
  closedCount: number;
  openedCount: number;
  killSwitchCount: number;
  snapshotsInserted: number;
  warnings: string[];
  dashboard: ArenaDashboardPayload;
}

/**
 * Evalúa las velas cerradas de 15m posteriores a la apertura de la posición:
 * - En LONG: si low <= SL y high >= TP en la misma vela, asume siempre el peor escenario (cierre en SL).
 * - En SHORT: si high >= SL y low <= TP en la misma vela, asume siempre cierre en SL.
 * - Si solo toca uno, cierra al precio exacto de SL o TP.
 */
function inspectClosedCandlesForExit(
  pos: ArenaPositionRow,
  closedCandles: QuantCandle[]
): {
  triggered: boolean;
  exitPrice: number;
  closeReason: string;
  fallbackReason: "TP" | "SL";
} | null {
  const openedAtMs = new Date(pos.opened_at).getTime();
  if (Number.isNaN(openedAtMs) || closedCandles.length === 0) return null;

  // Incluimos velas cerradas cuya ventana ocurrió tras la apertura (con 2m de margen para aperturas al inicio de vela del cron)
  const postOpenBars = closedCandles.filter(
    (c) =>
      c.timestampMs + FIFTEEN_MIN_MS > openedAtMs &&
      openedAtMs <= c.timestampMs + 2 * 60 * 1000
  );

  // Siempre inspeccionamos al menos la última vela cerrada si su inicio es >= openedAtMs
  const lastClosed = closedCandles[closedCandles.length - 1];
  if (
    postOpenBars.length === 0 &&
    lastClosed &&
    lastClosed.timestampMs >= openedAtMs
  ) {
    postOpenBars.push(lastClosed);
  }

  const isLong = pos.direction === "LONG";

  for (const bar of postOpenBars) {
    if (isLong) {
      const hitSL = bar.low <= pos.stop_loss;
      const hitTP = bar.high >= pos.take_profit;

      if (hitSL && hitTP) {
        return {
          triggered: true,
          exitPrice: pos.stop_loss,
          closeReason: "SL_WORST_CASE_BAR",
          fallbackReason: "SL",
        };
      }
      if (hitSL) {
        return {
          triggered: true,
          exitPrice: pos.stop_loss,
          closeReason: "SL",
          fallbackReason: "SL",
        };
      }
      if (hitTP) {
        return {
          triggered: true,
          exitPrice: pos.take_profit,
          closeReason: "TP",
          fallbackReason: "TP",
        };
      }
    } else {
      const hitSL = bar.high >= pos.stop_loss;
      const hitTP = bar.low <= pos.take_profit;

      if (hitSL && hitTP) {
        return {
          triggered: true,
          exitPrice: pos.stop_loss,
          closeReason: "SL_WORST_CASE_BAR",
          fallbackReason: "SL",
        };
      }
      if (hitSL) {
        return {
          triggered: true,
          exitPrice: pos.stop_loss,
          closeReason: "SL",
          fallbackReason: "SL",
        };
      }
      if (hitTP) {
        return {
          triggered: true,
          exitPrice: pos.take_profit,
          closeReason: "TP",
          fallbackReason: "TP",
        };
      }
    }
  }

  return null;
}

/**
 * Devuelve la instantánea actual de la Arena Cuantitativa para la pestaña Liga Semanal.
 */
export async function fetchArenaDashboardData(): Promise<ArenaDashboardPayload> {
  const now = new Date();
  const state = await loadArenaState();

  const livePrices: Record<string, number> = {};
  for (const pos of state.openPositions) {
    livePrices[pos.ticker] = pos.entry_price;
  }

  const sortedBots = [...state.bots].sort((a, b) => {
    const retA =
      ((a.balance - a.initial_balance) / Math.max(1, a.initial_balance)) * 100;
    const retB =
      ((b.balance - b.initial_balance) / Math.max(1, b.initial_balance)) * 100;
    return retB - retA;
  });

  return {
    storageMode: state.usingSupabase ? "SUPABASE_CLOUD" : "LOCAL_MEMORY",
    supabaseError: state.supabaseError,
    marketClock: getMarketClock(now, true),
    bots: sortedBots,
    openPositions: state.openPositions,
    recentClosedPositions: state.recentClosedPositions,
    allPositions: state.allPositions,
    logs: state.logs,
    equitySnapshots: state.equitySnapshots,
    livePrices,
  };
}

/**
 * Ejecuta el ciclo autónomo completo de 15m de la Arena Cuantitativa con realismo institucional.
 */
export async function runQuantitativeArenaCycle(): Promise<ArenaCycleResult> {
  const now = new Date();
  const executedAt = now.toISOString();

  const [{ seriesMap, staleOrFailedAssets, marketClock }, arenaState] =
    await Promise.all([fetchAllArenaMarketData(now), loadArenaState()]);

  // Feedback honesto: si falla la lectura/conexión en Supabase, abortar con error real
  if (!arenaState.usingSupabase) {
    throw new Error(
      arenaState.supabaseError ||
        "Error crítico de conexión o permisos en Supabase."
    );
  }

  // Verificar que exista al menos 1 activo válido y fresco (no obsoleto) para operar
  const freshActiveCount = Array.from(seriesMap.values()).filter(
    (s) =>
      (s.assetClass === "CRYPTO" && !s.isStale) ||
      (s.assetClass === "EQUITY" && (!marketClock.isUsRegularMarketOpen || !s.isStale))
  ).length;

  const freshCryptoCount = CRYPTO_UNIVERSE.filter((sym) => {
    const s = seriesMap.get(sym);
    return Boolean(s && !s.isStale);
  }).length;

  if (seriesMap.size === 0 || (freshCryptoCount === 0 && !marketClock.isUsRegularMarketOpen) || freshActiveCount === 0) {
    throw new Error(
      "Fallo crítico de mercado: todas las fuentes activas de precios (Coinbase y Yahoo Finance) fallaron o superaron los 25 minutos de antigüedad."
    );
  }

  const warnings: string[] = [];

  // Registrar en arena_logs cualquier activo con datos obsoletos (>25m) o fallo de API cuando debía estar activo
  for (const issue of staleOrFailedAssets) {
    const shouldBeActive =
      issue.assetClass === "CRYPTO" || marketClock.isUsRegularMarketOpen;
    if (shouldBeActive) {
      warnings.push(issue.reason);
      await insertArenaLogStrict({
        bot_id: "bot_benchmark_hold",
        ticker: issue.ticker,
        action: "SKIP",
        reason: `[ALERTA STALE DATA / API] Evaluación abortada en ${issue.ticker}: ${issue.reason}`,
        metrics: { staleOrFailed: true, assetClass: issue.assetClass },
      });
    }
  }

  const botMap = new Map(arenaState.bots.map((b) => [b.bot_id, { ...b }]));

  // Calcular snapshots cuantitativos usando las velas CERRADAS de 15m para señales limpias, y precio actual para ejecución
  const snapshotMap = new Map<string, FullAssetQuantSnapshot>();
  const livePrices: Record<string, number> = {};

  for (const sym of ARENA_UNIVERSE) {
    const series = seriesMap.get(sym);
    if (!series) continue;
    livePrices[sym] = series.currentPrice;

    if (series.isStale) continue;

    const barsForSignal =
      series.closedCandles.length >= 20 ? series.closedCandles : series.candles;
    const snap = computeAssetQuantSnapshot(
      barsForSignal,
      series.assetClass,
      series.currentPrice
    );
    if (snap) {
      snapshotMap.set(sym, snap);
    }
  }

  // Reinicio diario de daily_pnl si cambió la fecha UTC
  for (const bot of Array.from(botMap.values())) {
    if (bot.daily_pnl_date !== marketClock.utcDateKey) {
      bot.daily_pnl = 0;
      bot.daily_pnl_date = marketClock.utcDateKey;
      await saveBotRowStrict(bot);
    }
  }

  let closedCount = 0;
  let openedCount = 0;
  let killSwitchCount = 0;

  // =========================================================================
  // PASO A & B: Revisar posiciones OPEN (incluso si el bot está is_paused)
  // =========================================================================
  const stillOpenByBot = new Map<ArenaBotId, ArenaPositionRow[]>();
  for (const id of ACTIVE_BOT_IDS) {
    stillOpenByBot.set(id, []);
  }

  for (const pos of arenaState.openPositions) {
    const bot = botMap.get(pos.bot_id);
    const series = seriesMap.get(pos.ticker);
    const snap = snapshotMap.get(pos.ticker);

    // Si el activo está congelado/stale o falló la API, no operamos con precios congelados
    if (!bot || !series || series.isStale) {
      const arr = stillOpenByBot.get(pos.bot_id) || [];
      arr.push(pos);
      stillOpenByBot.set(pos.bot_id, arr);
      continue;
    }

    const spot = series.currentPrice;
    const isLong = pos.direction === "LONG";

    let shouldClose = false;
    let closeReason = "";
    let fallbackReason: "TP" | "SL" = "SL";
    let exitPrice = spot;

    // 1) Revisión prioritaria por High/Low de velas cerradas de 15m desde la apertura
    const barTouch = inspectClosedCandlesForExit(pos, series.closedCandles);
    if (barTouch && barTouch.triggered) {
      shouldClose = true;
      closeReason = barTouch.closeReason;
      fallbackReason = barTouch.fallbackReason;
      exitPrice = barTouch.exitPrice;
    }
    // 2) Verificación del precio spot actual contra SL exacto o TP exacto
    else if (
      (isLong && spot <= pos.stop_loss) ||
      (!isLong && spot >= pos.stop_loss)
    ) {
      shouldClose = true;
      closeReason = "SL";
      fallbackReason = "SL";
      exitPrice = pos.stop_loss;
    } else if (
      (isLong && spot >= pos.take_profit) ||
      (!isLong && spot <= pos.take_profit)
    ) {
      shouldClose = true;
      closeReason = "TP";
      fallbackReason = "TP";
      exitPrice = pos.take_profit;
    }
    // 3) Trailing Stop dinámico para bot_noise_momentum
    else if (pos.bot_id === "bot_noise_momentum" && snap) {
      const trail = evaluateNoiseMomentumTrailing(pos, snap);
      if (trail.hitTrailing) {
        shouldClose = true;
        closeReason = "TRAILING_STOP";
        fallbackReason =
          (isLong && spot >= pos.entry_price) ||
          (!isLong && spot <= pos.entry_price)
            ? "TP"
            : "SL";
        exitPrice = spot;
      } else if (trail.updatedStopLoss !== pos.stop_loss) {
        pos.stop_loss = trail.updatedStopLoss;
        await updateOpenPositionStopLossStrict(pos.id, trail.updatedStopLoss);
      }
    }

    // 4) Barrera de tiempo (time_stop_at)
    if (!shouldClose && pos.time_stop_at) {
      const deadlineMs = new Date(pos.time_stop_at).getTime();
      if (!Number.isNaN(deadlineMs) && now.getTime() >= deadlineMs) {
        shouldClose = true;
        closeReason = "TIME_STOP";
        fallbackReason =
          (isLong && spot >= pos.entry_price) ||
          (!isLong && spot <= pos.entry_price)
            ? "TP"
            : "SL";
        exitPrice = spot;
      }
    }

    // 5) Liquidación automática de Equities US a las 15:45 NY para evitar gaps overnight
    if (
      !shouldClose &&
      pos.asset_class === "EQUITY" &&
      marketClock.shouldFlattenUsEquities
    ) {
      shouldClose = true;
      closeReason = "US_SESSION_CLOSE_1545";
      fallbackReason =
        (isLong && spot >= pos.entry_price) ||
        (!isLong && spot <= pos.entry_price)
          ? "TP"
          : "SL";
      exitPrice = spot;
    }

    if (shouldClose) {
      const rawDiff = isLong
        ? exitPrice - pos.entry_price
        : pos.entry_price - exitPrice;
      const grossPnl = Number((rawDiff * pos.units).toFixed(4));

      const feeRate = ROUND_TRIP_COST_RATE[pos.asset_class] ?? 0.001;
      const avgNotional = ((pos.entry_price + exitPrice) / 2) * pos.units;
      const feesPaid = Number((avgNotional * feeRate).toFixed(4));

      const netPnl = Number((grossPnl - feesPaid).toFixed(4));
      const rMultiple =
        pos.risk_amount > 0
          ? Number((netPnl / pos.risk_amount).toFixed(3))
          : 0;

      await closeArenaPositionStrict(pos.id, {
        close_reason: closeReason,
        fallback_reason: fallbackReason,
        close_price: exitPrice,
        gross_pnl: Number(grossPnl.toFixed(2)),
        fees_paid: Number(feesPaid.toFixed(2)),
        net_pnl: Number(netPnl.toFixed(2)),
        r_multiple: rMultiple,
      });

      bot.balance = Number((bot.balance + netPnl).toFixed(2));
      bot.peak_balance = Number(
        Math.max(bot.peak_balance, bot.balance).toFixed(2)
      );
      const currentDdPct =
        bot.peak_balance > 0
          ? ((bot.peak_balance - bot.balance) / bot.peak_balance) * 100
          : 0;
      bot.max_drawdown_pct = Number(
        Math.max(bot.max_drawdown_pct, currentDdPct).toFixed(2)
      );
      bot.daily_pnl = Number((bot.daily_pnl + netPnl).toFixed(2));
      bot.trades_count += 1;
      if (netPnl > 0) {
        bot.wins_count += 1;
        bot.gross_profit = Number((bot.gross_profit + netPnl).toFixed(2));
      } else {
        bot.gross_loss = Number(
          (bot.gross_loss + Math.abs(netPnl)).toFixed(2)
        );
      }
      bot.total_fees = Number((bot.total_fees + feesPaid).toFixed(2));

      await saveBotRowStrict(bot);

      await insertArenaLogStrict({
        bot_id: pos.bot_id,
        ticker: pos.ticker,
        action: "CLOSE",
        reason: `Cierre (${closeReason}) ${pos.direction} ${
          pos.ticker
        } a $${exitPrice.toFixed(2)} · Bruto ${
          grossPnl >= 0 ? "+" : ""
        }${grossPnl.toFixed(2)} € · Costes -${feesPaid.toFixed(
          2
        )} € · Neto ${netPnl >= 0 ? "+" : ""}${netPnl.toFixed(2)} € (${
          rMultiple >= 0 ? "+" : ""
        }${rMultiple.toFixed(2)}R).`,
        metrics: {
          closeReason,
          entryPrice: pos.entry_price,
          closePrice: exitPrice,
          grossPnl: Number(grossPnl.toFixed(2)),
          feesPaid: Number(feesPaid.toFixed(2)),
          netPnl: Number(netPnl.toFixed(2)),
          rMultiple,
        },
      });

      closedCount += 1;
    } else {
      const arr = stillOpenByBot.get(pos.bot_id) || [];
      arr.push(pos);
      stillOpenByBot.set(pos.bot_id, arr);
    }
  }

  // =========================================================================
  // PASO C & D: Respeto a is_paused, Kill Switch (-2%), Correlación y Entradas
  // =========================================================================
  const tradeableCandidates: string[] = [
    ...CRYPTO_UNIVERSE,
    ...(marketClock.isUsNewEntryAllowed ? EQUITY_UNIVERSE : []),
  ].filter((sym) => {
    const s = seriesMap.get(sym);
    return Boolean(s && !s.isStale);
  });

  for (const botId of ACTIVE_BOT_IDS) {
    const bot = botMap.get(botId);
    if (!bot) continue;

    // Respetar is_paused: ya gestionamos cierres arriba, pero NO abrimos nuevas posiciones
    if (bot.is_paused) {
      continue;
    }

    // Kill Switch diario: daily_pnl <= -2% de initial_balance
    const killThreshold = -0.02 * bot.initial_balance;
    if (bot.daily_pnl <= killThreshold) {
      killSwitchCount += 1;
      await insertArenaLogStrict({
        bot_id: botId,
        ticker: "PORTFOLIO",
        action: "KILL_SWITCH",
        reason: `Kill Switch diario activado (${bot.daily_pnl.toFixed(
          2
        )} € ≤ límite -2.0% = ${killThreshold.toFixed(
          2
        )} €). Operaciones nuevas bloqueadas hoy.`,
        metrics: {
          dailyPnl: bot.daily_pnl,
          killThreshold,
          balance: bot.balance,
        },
      });
      continue;
    }

    const currentOpen = stillOpenByBot.get(botId) || [];
    let freeSlots = Math.max(0, 2 - currentOpen.length);
    if (freeSlots === 0) continue;

    const heldTickers = new Set(currentOpen.map((p) => p.ticker));
    // Registro de exposición direccional por clase de activo (máx 1 posición en la misma dirección por CRYPTO o EQUITY)
    const heldExposureKeys = new Set<string>(
      currentOpen.map((p) => `${p.asset_class}:${p.direction}`)
    );

    let openedForThisBot = 0;
    let firstSkipDiagnostic: {
      ticker: string;
      reason: string;
      metrics: Record<string, unknown>;
    } | null = null;

    for (const ticker of tradeableCandidates) {
      if (freeSlots <= 0) break;
      if (heldTickers.has(ticker)) continue;

      const series = seriesMap.get(ticker);
      const snap = snapshotMap.get(ticker);
      if (!series || !snap || series.isStale) continue;

      const decision = evaluateBotStrategy(
        botId,
        ticker,
        series.assetClass,
        snap,
        now
      );

      if (
        decision.triggered &&
        decision.direction &&
        decision.entryPrice &&
        decision.stopLoss &&
        decision.takeProfit &&
        decision.timeStopAt
      ) {
        // Control de exposición correlacionada: máximo 1 posición simultánea en misma dirección y clase de activo
        const exposureKey = `${series.assetClass}:${decision.direction}`;
        if (heldExposureKeys.has(exposureKey)) {
          if (!firstSkipDiagnostic) {
            firstSkipDiagnostic = {
              ticker,
              reason: `Señal ${decision.direction} en ${ticker} bloqueada por límite de correlación: el bot ya mantiene una posición ${decision.direction} abierta en ${series.assetClass}.`,
              metrics: {
                ...decision.metrics,
                correlationBlocked: true,
                assetClass: series.assetClass,
              },
            };
          }
          continue;
        }

        // Volatility Targeting: risk_amount = 1% del balance, tope nocional <= 50% del balance
        const targetRiskEur = bot.balance * 0.01;
        const stopDist = Math.abs(decision.entryPrice - decision.stopLoss);
        if (stopDist <= 0) continue;

        const uncappedUnits = targetRiskEur / stopDist;
        const maxNotional = bot.balance * 0.5;
        const uncappedNotional = uncappedUnits * decision.entryPrice;
        const effectiveNotional = Math.min(uncappedNotional, maxNotional);

        const units = Number(
          (effectiveNotional / decision.entryPrice).toFixed(6)
        );
        const actualRiskAmount = Number((units * stopDist).toFixed(2));

        if (units <= 0 || actualRiskAmount <= 0) continue;

        const insertRes = await insertArenaPositionIdempotent({
          bot_id: botId,
          ticker,
          asset_class: series.assetClass,
          direction: decision.direction,
          entry_price: decision.entryPrice,
          stop_loss: decision.stopLoss,
          take_profit: decision.takeProfit,
          units,
          risk_amount: actualRiskAmount,
          time_stop_at: decision.timeStopAt,
        });

        if (insertRes.inserted) {
          await insertArenaLogStrict({
            bot_id: botId,
            ticker,
            action: "OPEN",
            reason: `${decision.reason} [Nocional ${effectiveNotional.toFixed(
              2
            )} € · Riesgo ${actualRiskAmount.toFixed(2)} €]`,
            metrics: {
              ...decision.metrics,
              units,
              notionalEur: Number(effectiveNotional.toFixed(2)),
              riskAmountEur: actualRiskAmount,
            },
          });

          const syntheticOpenPos: ArenaPositionRow = {
            id: `temp-${Date.now()}`,
            bot_id: botId,
            ticker,
            asset_class: series.assetClass,
            direction: decision.direction,
            entry_price: decision.entryPrice,
            stop_loss: decision.stopLoss,
            take_profit: decision.takeProfit,
            units,
            risk_amount: actualRiskAmount,
            time_stop_at: decision.timeStopAt,
            status: "OPEN",
            close_reason: null,
            close_price: null,
            gross_pnl: 0,
            fees_paid: 0,
            net_pnl: 0,
            r_multiple: 0,
            opened_at: executedAt,
            closed_at: null,
          };

          currentOpen.push(syntheticOpenPos);
          stillOpenByBot.set(botId, currentOpen);
          heldTickers.add(ticker);
          heldExposureKeys.add(exposureKey);
          freeSlots -= 1;
          openedForThisBot += 1;
          openedCount += 1;
        }
      } else if (!firstSkipDiagnostic) {
        firstSkipDiagnostic = {
          ticker,
          reason: decision.reason,
          metrics: decision.metrics,
        };
      }
    }

    if (openedForThisBot === 0 && firstSkipDiagnostic) {
      const usMarketNote = !marketClock.isUsNewEntryAllowed
        ? ` [Equities US cerrados: ${
            marketClock.usClosedReason || marketClock.nyTimeFormatted + " NY"
          }]`
        : "";
      await insertArenaLogStrict({
        bot_id: botId,
        ticker: firstSkipDiagnostic.ticker,
        action: "SKIP",
        reason: `${firstSkipDiagnostic.reason}${usMarketNote}`,
        metrics: firstSkipDiagnostic.metrics,
      });
    }
  }

  // =========================================================================
  // PASO E: Actualizar Benchmark Pasivo Equiponderado (bot_benchmark_hold)
  // =========================================================================
  const benchmarkBot = botMap.get("bot_benchmark_hold");
  if (benchmarkBot && Object.keys(livePrices).length >= 3) {
    const anchorPrices = await getOrCreateBenchmarkAnchorPricesStrict(
      livePrices
    );

    const basketReturns: number[] = [];
    for (const sym of ARENA_UNIVERSE) {
      const cur = livePrices[sym];
      const base = anchorPrices[sym];
      if (typeof cur === "number" && typeof base === "number" && base > 0) {
        basketReturns.push((cur - base) / base);
      }
    }

    if (basketReturns.length > 0) {
      const equalWeightReturn =
        basketReturns.reduce((a, b) => a + b, 0) / basketReturns.length;
      const prevBalance = benchmarkBot.balance;
      const newBalance = Number(
        (benchmarkBot.initial_balance * (1 + equalWeightReturn)).toFixed(2)
      );

      benchmarkBot.balance = newBalance;
      benchmarkBot.peak_balance = Number(
        Math.max(benchmarkBot.peak_balance, newBalance).toFixed(2)
      );
      const ddPct =
        benchmarkBot.peak_balance > 0
          ? ((benchmarkBot.peak_balance - newBalance) /
              benchmarkBot.peak_balance) *
            100
          : 0;
      benchmarkBot.max_drawdown_pct = Number(
        Math.max(benchmarkBot.max_drawdown_pct, ddPct).toFixed(2)
      );
      benchmarkBot.daily_pnl = Number(
        (benchmarkBot.daily_pnl + (newBalance - prevBalance)).toFixed(2)
      );

      await saveBotRowStrict(benchmarkBot);
    }
  }

  // =========================================================================
  // PASO F: Registro de Curva de Equity (arena_equity_snapshots con throttle 10m)
  // Equity = balance + PnL flotante de posiciones abiertas actuales
  // =========================================================================
  const snapshotCandidates: {
    bot_id: ArenaBotId;
    equity: number;
    drawdown_pct: number;
  }[] = [];

  for (const bot of Array.from(botMap.values())) {
    const openList = bot.is_benchmark
      ? []
      : stillOpenByBot.get(bot.bot_id) || [];

    let floatingPnl = 0;
    for (const p of openList) {
      const px = livePrices[p.ticker] ?? p.entry_price;
      const diff =
        p.direction === "LONG" ? px - p.entry_price : p.entry_price - px;
      floatingPnl += diff * p.units;
    }

    const totalEquity = Number((bot.balance + floatingPnl).toFixed(2));
    const effectivePeak = Math.max(bot.peak_balance, totalEquity);
    const currentDrawdownPct =
      effectivePeak > 0
        ? Number(
            (((effectivePeak - totalEquity) / effectivePeak) * 100).toFixed(2)
          )
        : 0;

    snapshotCandidates.push({
      bot_id: bot.bot_id,
      equity: totalEquity,
      drawdown_pct: Math.max(0, currentDrawdownPct),
    });
  }

  const snapshotsInserted = await recordEquitySnapshotsThrottled(
    snapshotCandidates,
    arenaState.equitySnapshots,
    now
  );

  const freshDashboard = await fetchArenaDashboardData();
  freshDashboard.marketClock = marketClock;
  freshDashboard.livePrices = livePrices;

  return {
    executedAt,
    closedCount,
    openedCount,
    killSwitchCount,
    snapshotsInserted,
    warnings,
    dashboard: freshDashboard,
  };
}
