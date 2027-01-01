import {
  ArenaBotId,
  ArenaBotRow,
  ArenaEquitySnapshotRow,
  ArenaLogAction,
  ArenaLogRow,
  ArenaPositionRow,
} from "@/types/arena";
import {
  ARENA_BOT_DEFINITIONS,
  createInitialBotRow,
} from "@/lib/quant/arenaStrategies";
import { getUtcDateKey } from "@/lib/quant/marketData";
import {
  getSupabaseAdminClient,
  getSupabaseClient,
  isSupabaseAdminConfigured,
  isSupabaseReadConfigured,
} from "@/lib/supabase";

const SNAPSHOT_MIN_INTERVAL_MS = 10 * 60 * 1000; // 10 minutos entre snapshots por bot

function formatSupabaseError(
  table: string,
  err: { code?: string; message?: string; hint?: string | null } | null
): string {
  if (!err) return `[${table}] Error desconocido en Supabase`;
  return [
    `[${table}]`,
    err.code ? `(code ${err.code})` : "",
    err.message || "Error PostgREST",
    err.hint ? `— Hint: ${err.hint}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function normalizeBotRow(raw: Record<string, unknown>): ArenaBotRow {
  return {
    bot_id: String(raw.bot_id) as ArenaBotId,
    name: String(raw.name || ""),
    methodology: String(raw.methodology || ""),
    paper_reference: String(raw.paper_reference || ""),
    is_benchmark: Boolean(raw.is_benchmark),
    is_paused: Boolean(raw.is_paused ?? false),
    initial_balance: Number(raw.initial_balance ?? 1000),
    balance: Number(raw.balance ?? 1000),
    peak_balance: Number(raw.peak_balance ?? 1000),
    max_drawdown_pct: Number(raw.max_drawdown_pct ?? 0),
    daily_pnl: Number(raw.daily_pnl ?? 0),
    daily_pnl_date: String(
      raw.daily_pnl_date || getUtcDateKey(new Date())
    ).slice(0, 10),
    trades_count: Number(raw.trades_count ?? 0),
    wins_count: Number(raw.wins_count ?? 0),
    gross_profit: Number(raw.gross_profit ?? 0),
    gross_loss: Number(raw.gross_loss ?? 0),
    total_fees: Number(raw.total_fees ?? 0),
    updated_at: String(raw.updated_at || new Date().toISOString()),
  };
}

function normalizePositionRow(raw: Record<string, unknown>): ArenaPositionRow {
  return {
    id: String(raw.id),
    bot_id: String(raw.bot_id) as ArenaBotId,
    ticker: String(raw.ticker),
    asset_class: String(raw.asset_class) as ArenaPositionRow["asset_class"],
    direction: String(raw.direction) as ArenaPositionRow["direction"],
    entry_price: Number(raw.entry_price),
    stop_loss: Number(raw.stop_loss),
    take_profit: Number(raw.take_profit),
    units: Number(raw.units),
    risk_amount: Number(raw.risk_amount),
    time_stop_at: String(raw.time_stop_at),
    status: String(raw.status) as ArenaPositionRow["status"],
    close_reason: raw.close_reason ? String(raw.close_reason) : null,
    close_price:
      raw.close_price !== null && raw.close_price !== undefined
        ? Number(raw.close_price)
        : null,
    gross_pnl: Number(raw.gross_pnl ?? 0),
    fees_paid: Number(raw.fees_paid ?? 0),
    net_pnl: Number(raw.net_pnl ?? 0),
    r_multiple: Number(raw.r_multiple ?? 0),
    opened_at: String(raw.opened_at),
    closed_at: raw.closed_at ? String(raw.closed_at) : null,
  };
}

function normalizeSnapshotRow(
  raw: Record<string, unknown>
): ArenaEquitySnapshotRow {
  return {
    id: String(raw.id),
    bot_id: String(raw.bot_id) as ArenaBotId,
    equity: Number(raw.equity ?? 1000),
    drawdown_pct: Number(raw.drawdown_pct ?? 0),
    recorded_at: String(raw.recorded_at),
  };
}

/**
 * Carga el estado completo de la Arena desde Supabase (con reporte honesto de errores).
 */
export async function loadArenaState(): Promise<{
  usingSupabase: boolean;
  supabaseError: string | null;
  bots: ArenaBotRow[];
  openPositions: ArenaPositionRow[];
  recentClosedPositions: ArenaPositionRow[];
  allPositions: ArenaPositionRow[];
  logs: ArenaLogRow[];
  equitySnapshots: ArenaEquitySnapshotRow[];
}> {
  const client = getSupabaseAdminClient() || getSupabaseClient();
  const todayUtc = getUtcDateKey(new Date());

  if (!client || !isSupabaseReadConfigured()) {
    return {
      usingSupabase: false,
      supabaseError:
        "Variables de entorno de Supabase no configuradas (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
      bots: [],
      openPositions: [],
      recentClosedPositions: [],
      allPositions: [],
      logs: [],
      equitySnapshots: [],
    };
  }

  try {
    const [botsRes, positionsRes, logsRes, snapshotsRes] = await Promise.all([
      client.from("arena_bots").select("*"),
      client
        .from("arena_positions")
        .select("*")
        .order("opened_at", { ascending: false })
        .limit(500),
      client
        .from("arena_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(80),
      client
        .from("arena_equity_snapshots")
        .select("*")
        .order("recorded_at", { ascending: true })
        .limit(600),
    ]);

    if (botsRes.error) {
      const msg = formatSupabaseError("arena_bots", botsRes.error);
      console.error("[Arena Supabase Error] arena_bots:", botsRes.error);
      throw new Error(msg);
    }
    if (positionsRes.error) {
      const msg = formatSupabaseError("arena_positions", positionsRes.error);
      console.error(
        "[Arena Supabase Error] arena_positions:",
        positionsRes.error
      );
      throw new Error(msg);
    }
    if (logsRes.error) {
      const msg = formatSupabaseError("arena_logs", logsRes.error);
      console.error("[Arena Supabase Error] arena_logs:", logsRes.error);
      throw new Error(msg);
    }
    if (snapshotsRes.error) {
      console.error(
        "[Arena Supabase Warning] arena_equity_snapshots:",
        snapshotsRes.error
      );
    }

    let bots = (botsRes.data || []).map((r) =>
      normalizeBotRow(r as Record<string, unknown>)
    );

    const existingIds = new Set(bots.map((b) => b.bot_id));
    const missingDefs = ARENA_BOT_DEFINITIONS.filter(
      (d) => !existingIds.has(d.bot_id)
    );

    if (missingDefs.length > 0 && isSupabaseAdminConfigured()) {
      const admin = getSupabaseAdminClient();
      const rowsToSeed = missingDefs.map((d) =>
        createInitialBotRow(d, todayUtc)
      );
      const seedRes = await admin
        ?.from("arena_bots")
        .upsert(rowsToSeed, { onConflict: "bot_id" })
        .select("*");

      if (seedRes?.error) {
        console.error(
          "[Arena Supabase Error] Sembrando arena_bots:",
          seedRes.error
        );
        throw new Error(formatSupabaseError("arena_bots(seed)", seedRes.error));
      } else if (seedRes?.data) {
        bots = [
          ...bots,
          ...seedRes.data.map((r) =>
            normalizeBotRow(r as Record<string, unknown>)
          ),
        ];
      }
    }

    const allPositions = (positionsRes.data || []).map((r) =>
      normalizePositionRow(r as Record<string, unknown>)
    );
    const openPositions = allPositions.filter((p) => p.status === "OPEN");
    const closedAll = allPositions.filter((p) => p.status === "CLOSED");
    const recentClosedPositions = closedAll
      .slice()
      .sort((a, b) =>
        String(b.closed_at || "").localeCompare(String(a.closed_at || ""))
      )
      .slice(0, 40);

    // Calcular Expectancy (R) real por bot = media de r_multiple de sus trades cerrados
    const rMultiplesByBot = new Map<ArenaBotId, number[]>();
    for (const pos of closedAll) {
      const arr = rMultiplesByBot.get(pos.bot_id) || [];
      arr.push(pos.r_multiple);
      rMultiplesByBot.set(pos.bot_id, arr);
    }

    bots = bots.map((b) => {
      const rList = rMultiplesByBot.get(b.bot_id) || [];
      const expectancyR =
        !b.is_benchmark && rList.length > 0
          ? Number(
              (rList.reduce((acc, v) => acc + v, 0) / rList.length).toFixed(3)
            )
          : null;
      return {
        ...b,
        expectancy_r: expectancyR,
      };
    });

    const equitySnapshots = (snapshotsRes.data || []).map((r) =>
      normalizeSnapshotRow(r as Record<string, unknown>)
    );

    return {
      usingSupabase: true,
      supabaseError: snapshotsRes.error
        ? formatSupabaseError("arena_equity_snapshots", snapshotsRes.error)
        : null,
      bots,
      openPositions,
      recentClosedPositions,
      allPositions,
      logs: (logsRes.data || []) as ArenaLogRow[],
      equitySnapshots,
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Error crítico leyendo las tablas arena_* en Supabase";
    return {
      usingSupabase: false,
      supabaseError: msg,
      bots: [],
      openPositions: [],
      recentClosedPositions: [],
      allPositions: [],
      logs: [],
      equitySnapshots: [],
    };
  }
}

export async function saveBotRowStrict(bot: ArenaBotRow): Promise<void> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY no disponible para actualizar arena_bots."
    );
  }

  const updatedAt = new Date().toISOString();
  const { error } = await admin
    .from("arena_bots")
    .update({
      balance: bot.balance,
      peak_balance: bot.peak_balance,
      max_drawdown_pct: bot.max_drawdown_pct,
      daily_pnl: bot.daily_pnl,
      daily_pnl_date: bot.daily_pnl_date,
      trades_count: bot.trades_count,
      wins_count: bot.wins_count,
      gross_profit: bot.gross_profit,
      gross_loss: bot.gross_loss,
      total_fees: bot.total_fees,
      is_paused: bot.is_paused,
      updated_at: updatedAt,
    })
    .eq("bot_id", bot.bot_id);

  if (error) {
    console.error(`[Arena Supabase Error] saveBotRow(${bot.bot_id}):`, error);
    throw new Error(formatSupabaseError("arena_bots(update)", error));
  }
}

export async function toggleBotPausedState(
  botId: ArenaBotId,
  nextPaused?: boolean
): Promise<{ bot_id: ArenaBotId; is_paused: boolean }> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY no configurada en el servidor."
    );
  }

  const currentRes = await admin
    .from("arena_bots")
    .select("bot_id, is_benchmark, is_paused")
    .eq("bot_id", botId)
    .maybeSingle();

  if (currentRes.error || !currentRes.data) {
    throw new Error(
      formatSupabaseError("arena_bots(select)", currentRes.error) ||
        `El bot ${botId} no existe en arena_bots.`
    );
  }

  if (currentRes.data.is_benchmark) {
    throw new Error("El Benchmark pasivo no se puede pausar.");
  }

  const targetState =
    typeof nextPaused === "boolean" ? nextPaused : !currentRes.data.is_paused;

  const updateRes = await admin
    .from("arena_bots")
    .update({
      is_paused: targetState,
      updated_at: new Date().toISOString(),
    })
    .eq("bot_id", botId);

  if (updateRes.error) {
    throw new Error(formatSupabaseError("arena_bots(toggle)", updateRes.error));
  }

  return { bot_id: botId, is_paused: targetState };
}

export async function updateOpenPositionStopLossStrict(
  positionId: string,
  newStopLoss: number
): Promise<void> {
  const admin = getSupabaseAdminClient();
  if (!admin) return;

  const { error } = await admin
    .from("arena_positions")
    .update({ stop_loss: newStopLoss })
    .eq("id", positionId);

  if (error) {
    console.error(
      "[Arena Supabase Error] updateOpenPositionStopLoss:",
      error
    );
    throw new Error(
      formatSupabaseError("arena_positions(update_sl)", error)
    );
  }
}

export async function closeArenaPositionStrict(
  positionId: string,
  patch: {
    close_reason: string;
    fallback_reason: "TP" | "SL";
    close_price: number;
    gross_pnl: number;
    fees_paid: number;
    net_pnl: number;
    r_multiple: number;
  }
): Promise<void> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY no configurada.");
  }

  const closedAt = new Date().toISOString();
  const res = await admin
    .from("arena_positions")
    .update({
      status: "CLOSED",
      close_reason: patch.close_reason,
      close_price: patch.close_price,
      gross_pnl: patch.gross_pnl,
      fees_paid: patch.fees_paid,
      net_pnl: patch.net_pnl,
      r_multiple: patch.r_multiple,
      closed_at: closedAt,
    })
    .eq("id", positionId)
    .eq("status", "OPEN");

  if (res.error && res.error.code === "23514") {
    const retry = await admin
      .from("arena_positions")
      .update({
        status: "CLOSED",
        close_reason: patch.fallback_reason,
        close_price: patch.close_price,
        gross_pnl: patch.gross_pnl,
        fees_paid: patch.fees_paid,
        net_pnl: patch.net_pnl,
        r_multiple: patch.r_multiple,
        closed_at: closedAt,
      })
      .eq("id", positionId)
      .eq("status", "OPEN");

    if (retry.error) {
      throw new Error(formatSupabaseError("arena_positions(close)", retry.error));
    }
  } else if (res.error) {
    console.error("[Arena Supabase Error] closeArenaPosition:", res.error);
    throw new Error(formatSupabaseError("arena_positions(close)", res.error));
  }
}

/**
 * Inserta nueva posición abierta manejando de forma idempotente y segura
 * cualquier colisión concurrente con idx_unique_open_bot_ticker (código 23505).
 */
export async function insertArenaPositionIdempotent(
  pos: Omit<
    ArenaPositionRow,
    | "id"
    | "status"
    | "close_reason"
    | "close_price"
    | "gross_pnl"
    | "fees_paid"
    | "net_pnl"
    | "r_multiple"
    | "opened_at"
    | "closed_at"
  >
): Promise<{ inserted: boolean; duplicateSkipped: boolean }> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY no configurada.");
  }

  const openedAt = new Date().toISOString();
  const { error } = await admin.from("arena_positions").insert({
    ...pos,
    status: "OPEN",
    gross_pnl: 0,
    fees_paid: 0,
    net_pnl: 0,
    r_multiple: 0,
    opened_at: openedAt,
  });

  if (error) {
    // 23505 = unique_violation (idx_unique_open_bot_ticker por ejecución concurrente)
    if (error.code === "23505") {
      console.warn(
        `[Arena Idempotency] Colisión 23505 evitada para ${pos.bot_id} en ${pos.ticker} (posición ya abierta).`
      );
      return { inserted: false, duplicateSkipped: true };
    }

    console.error("[Arena Supabase Error] insertArenaPosition:", error);
    throw new Error(formatSupabaseError("arena_positions(insert)", error));
  }

  return { inserted: true, duplicateSkipped: false };
}

export async function insertArenaLogStrict(entry: {
  bot_id: ArenaBotId;
  ticker: string;
  action: ArenaLogAction;
  reason: string;
  metrics?: Record<string, unknown> | null;
}): Promise<void> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY no configurada.");
  }

  const { error } = await admin.from("arena_logs").insert({
    bot_id: entry.bot_id,
    ticker: entry.ticker,
    action: entry.action,
    reason: entry.reason,
    metrics: entry.metrics ?? null,
    created_at: new Date().toISOString(),
  });

  if (error) {
    console.error("[Arena Supabase Error] insertArenaLog:", error);
    throw new Error(formatSupabaseError("arena_logs(insert)", error));
  }
}

export async function getOrCreateBenchmarkAnchorPricesStrict(
  currentPrices: Record<string, number>
): Promise<Record<string, number>> {
  const admin = getSupabaseAdminClient() || getSupabaseClient();
  if (!admin) return currentPrices;

  const { data, error } = await admin
    .from("arena_logs")
    .select("metrics")
    .eq("bot_id", "bot_benchmark_hold")
    .eq("ticker", "BASKET")
    .order("created_at", { ascending: true })
    .limit(1);

  if (error) {
    console.error("[Arena Supabase Error] benchmark anchor read:", error);
    throw new Error(formatSupabaseError("arena_logs(anchor)", error));
  }

  const existingPrices = (
    data?.[0]?.metrics as { anchorPrices?: Record<string, number> } | null
  )?.anchorPrices;

  if (existingPrices && Object.keys(existingPrices).length >= 3) {
    return { ...currentPrices, ...existingPrices };
  }

  if (Object.keys(currentPrices).length >= 3 && isSupabaseAdminConfigured()) {
    await insertArenaLogStrict({
      bot_id: "bot_benchmark_hold",
      ticker: "BASKET",
      action: "SKIP",
      reason:
        "Inicialización de precios base para Benchmark Cesta Equiponderada 1/N (sin costes de rotación activa).",
      metrics: { anchorPrices: currentPrices },
    });
  }

  return currentPrices;
}

/**
 * Registra snapshots de Curva de Equity en `arena_equity_snapshots` para todos los bots,
 * respetando un throttle mínimo de 10 minutos por bot para evitar spam al forzar escaneos.
 */
export async function recordEquitySnapshotsThrottled(
  snapshotsToCandidate: {
    bot_id: ArenaBotId;
    equity: number;
    drawdown_pct: number;
  }[],
  existingSnapshots: ArenaEquitySnapshotRow[],
  now = new Date()
): Promise<number> {
  const admin = getSupabaseAdminClient();
  if (!admin || snapshotsToCandidate.length === 0) return 0;

  // Buscar el último timestamp registrado por cada bot
  const lastTimeByBot = new Map<ArenaBotId, number>();
  for (const snap of existingSnapshots) {
    const t = new Date(snap.recorded_at).getTime();
    if (!Number.isNaN(t)) {
      const prev = lastTimeByBot.get(snap.bot_id) || 0;
      if (t > prev) lastTimeByBot.set(snap.bot_id, t);
    }
  }

  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const rowsToInsert = snapshotsToCandidate
    .filter((item) => {
      const lastMs = lastTimeByBot.get(item.bot_id);
      if (!lastMs) return true;
      return nowMs - lastMs >= SNAPSHOT_MIN_INTERVAL_MS;
    })
    .map((item) => ({
      bot_id: item.bot_id,
      equity: item.equity,
      drawdown_pct: item.drawdown_pct,
      recorded_at: nowIso,
    }));

  if (rowsToInsert.length === 0) return 0;

  const { error } = await admin
    .from("arena_equity_snapshots")
    .insert(rowsToInsert);

  if (error) {
    console.error(
      "[Arena Supabase Error] recordEquitySnapshotsThrottled:",
      error
    );
    throw new Error(
      formatSupabaseError("arena_equity_snapshots(insert)", error)
    );
  }

  return rowsToInsert.length;
}
