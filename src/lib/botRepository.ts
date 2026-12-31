import {
  BotDashboardPayload,
  BotLogAction,
  BotLogRow,
  BotStateRow,
  BotTradeRow,
  BotTradeStatus,
} from "@/types/trade";
import {
  getSupabaseAdminClient,
  getSupabaseClient,
  isSupabaseAdminConfigured,
  isSupabaseReadConfigured,
} from "@/lib/supabase";

interface LocalBotStore {
  state: BotStateRow;
  trades: BotTradeRow[];
  logs: BotLogRow[];
}

declare global {
  // eslint-disable-next-line no-var
  var __anteloBotStore: LocalBotStore | undefined;
}

function formatPgError(
  context: string,
  err: { code?: string; message?: string; details?: string | null; hint?: string | null } | null
): string {
  if (!err) return `${context}: Error desconocido en Supabase`;
  const parts = [
    `[${context}]`,
    err.code ? `(code ${err.code})` : "",
    err.message || "Error Supabase",
    err.hint ? `— Hint: ${err.hint}` : "",
  ].filter(Boolean);
  return parts.join(" ");
}

function getLocalStore(): LocalBotStore {
  if (!globalThis.__anteloBotStore) {
    const nowIso = new Date().toISOString();
    globalThis.__anteloBotStore = {
      state: {
        id: 1,
        balance_eur: 1034.5,
        initial_capital_eur: 1000.0,
        last_run_at: nowIso,
        discipline_count: 6,
      },
      trades: [
        {
          id: "bot-seed-1",
          ticker: "SPY",
          direction: "LONG",
          entry_price: 593.2,
          stop_loss: 589.4,
          take_profit: 602.7,
          size_eur: 10.0,
          status: "CLOSED_TP",
          pnl_eur: 25.0,
          grade: "A",
          opened_at: new Date(Date.now() - 86400_000).toISOString(),
          closed_at: new Date(Date.now() - 43200_000).toISOString(),
        },
        {
          id: "bot-seed-2",
          ticker: "QQQ",
          direction: "LONG",
          entry_price: 517.8,
          stop_loss: 513.5,
          take_profit: 526.8,
          size_eur: 10.25,
          status: "CLOSED_TP",
          pnl_eur: 9.5,
          grade: "B",
          opened_at: new Date(Date.now() - 36000_000).toISOString(),
          closed_at: new Date(Date.now() - 14400_000).toISOString(),
        },
      ],
      logs: [
        {
          id: "log-seed-1",
          ticker: "BTC-USD",
          action: "SKIP",
          message:
            "Descarte disciplinado: impulso detectado pero R:R proyectado (1:1.45) es inferior al umbral mínimo 1:2.0.",
          created_at: new Date(Date.now() - 5400_000).toISOString(),
        },
        {
          id: "log-seed-2",
          ticker: "QQQ",
          action: "CLOSE",
          message:
            "Cierre disciplinado en objetivo parcial (+9,50 €). Balance actualizado a 1.034,50 €.",
          created_at: new Date(Date.now() - 14400_000).toISOString(),
        },
        {
          id: "log-seed-3",
          ticker: "SPY",
          action: "CLOSE",
          message:
            "Take Profit alcanzado en SPY (+25,00 € · +2.5R). Ejecución 100% sistemática.",
          created_at: new Date(Date.now() - 43200_000).toISOString(),
        },
      ],
    };
  }
  return globalThis.__anteloBotStore;
}

export async function fetchBotDashboardData(): Promise<BotDashboardPayload> {
  const supabase = getSupabaseAdminClient() || getSupabaseClient();
  let supabaseErrorMsg: string | null = null;

  if (supabase && isSupabaseReadConfigured()) {
    try {
      const [stateRes, tradesRes, logsRes] = await Promise.all([
        supabase.from("bot_state").select("*").eq("id", 1).maybeSingle(),
        supabase
          .from("bot_trades")
          .select("*")
          .order("opened_at", { ascending: false })
          .limit(30),
        supabase
          .from("bot_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      if (stateRes.error) {
        supabaseErrorMsg = formatPgError("bot_state", stateRes.error);
        console.error("[Supabase Error] fetchBotDashboardData -> bot_state:", stateRes.error);
      } else if (tradesRes.error) {
        supabaseErrorMsg = formatPgError("bot_trades", tradesRes.error);
        console.error("[Supabase Error] fetchBotDashboardData -> bot_trades:", tradesRes.error);
      } else if (logsRes.error) {
        supabaseErrorMsg = formatPgError("bot_logs", logsRes.error);
        console.error("[Supabase Error] fetchBotDashboardData -> bot_logs:", logsRes.error);
      } else {
        let stateRow = stateRes.data;
        if (!stateRow && isSupabaseAdminConfigured()) {
          const admin = getSupabaseAdminClient();
          const seed = {
            id: 1,
            balance_eur: 1000.0,
            initial_capital_eur: 1000.0,
            last_run_at: new Date().toISOString(),
            discipline_count: 0,
          };
          const seedRes = await admin?.from("bot_state").upsert(seed).select("*").maybeSingle();
          if (seedRes?.error) {
            console.error("[Supabase Error] No se pudo crear fila inicial en bot_state:", seedRes.error);
          } else if (seedRes?.data) {
            stateRow = seedRes.data;
          }
        }

        const state: BotStateRow = stateRow
          ? {
              id: 1,
              balance_eur: Number(stateRow.balance_eur),
              initial_capital_eur: Number(stateRow.initial_capital_eur),
              last_run_at: stateRow.last_run_at,
              discipline_count: Number(stateRow.discipline_count || 0),
            }
          : {
              id: 1,
              balance_eur: 1000.0,
              initial_capital_eur: 1000.0,
              last_run_at: null,
              discipline_count: 0,
            };

        const allTrades: BotTradeRow[] = (tradesRes.data || []).map((t) => ({
          ...t,
          entry_price: Number(t.entry_price),
          stop_loss: Number(t.stop_loss),
          take_profit: Number(t.take_profit),
          size_eur: Number(t.size_eur),
          pnl_eur: Number(t.pnl_eur || 0),
        }));

        const openTrades = allTrades.filter((t) => t.status === "OPEN");
        const closedTradesCount = allTrades.filter(
          (t) => t.status !== "OPEN"
        ).length;

        return {
          storageMode: "SUPABASE_CLOUD",
          supabaseError: null,
          state,
          openTrades,
          closedTradesCount,
          totalTradesCount: allTrades.length,
          logs: (logsRes.data || []) as BotLogRow[],
        };
      }
    } catch (err) {
      supabaseErrorMsg =
        err instanceof Error ? err.message : "Excepción conectando con Supabase";
      console.error("[Supabase Exception] fetchBotDashboardData:", err);
    }
  } else {
    console.warn(
      "[Supabase Info] Variables NEXT_PUBLIC_SUPABASE_URL o claves no detectadas en process.env. Usando Memoria Local."
    );
  }

  const local = getLocalStore();
  const openTrades = local.trades.filter((t) => t.status === "OPEN");
  const closedTradesCount = local.trades.filter(
    (t) => t.status !== "OPEN"
  ).length;

  return {
    storageMode: "LOCAL_MEMORY",
    supabaseError: supabaseErrorMsg,
    state: local.state,
    openTrades,
    closedTradesCount,
    totalTradesCount: local.trades.length,
    logs: local.logs.slice(0, 20),
  };
}

export async function getBotStateAndOpenTrades(): Promise<{
  state: BotStateRow;
  openTrades: BotTradeRow[];
  usingSupabase: boolean;
}> {
  const admin = getSupabaseAdminClient();
  if (admin && isSupabaseAdminConfigured()) {
    const [stateRes, openRes] = await Promise.all([
      admin.from("bot_state").select("*").eq("id", 1).maybeSingle(),
      admin.from("bot_trades").select("*").eq("status", "OPEN"),
    ]);

    if (stateRes.error || openRes.error) {
      console.error(
        "[Supabase Error] getBotStateAndOpenTrades falló:",
        stateRes.error || openRes.error
      );
    } else {
      let stateRow = stateRes.data;
      if (!stateRow) {
        const seed = {
          id: 1,
          balance_eur: 1000.0,
          initial_capital_eur: 1000.0,
          last_run_at: new Date().toISOString(),
          discipline_count: 0,
        };
        const upsertRes = await admin.from("bot_state").upsert(seed);
        if (upsertRes.error) {
          console.error("[Supabase Error] upsert bot_state seed:", upsertRes.error);
        }
        stateRow = seed;
      }

      return {
        usingSupabase: true,
        state: {
          id: 1,
          balance_eur: Number(stateRow.balance_eur),
          initial_capital_eur: Number(stateRow.initial_capital_eur),
          last_run_at: stateRow.last_run_at,
          discipline_count: Number(stateRow.discipline_count || 0),
        },
        openTrades: (openRes.data || []).map((t) => ({
          ...t,
          entry_price: Number(t.entry_price),
          stop_loss: Number(t.stop_loss),
          take_profit: Number(t.take_profit),
          size_eur: Number(t.size_eur),
          pnl_eur: Number(t.pnl_eur || 0),
        })),
      };
    }
  }

  const local = getLocalStore();
  return {
    usingSupabase: false,
    state: { ...local.state },
    openTrades: local.trades.filter((t) => t.status === "OPEN"),
  };
}

export async function updateBotStateRecord(
  patch: Partial<Omit<BotStateRow, "id">>,
  usingSupabase: boolean
): Promise<void> {
  if (usingSupabase) {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { error } = await admin.from("bot_state").update(patch).eq("id", 1);
      if (error) {
        console.error("[Supabase Error] updateBotStateRecord:", error);
      }
      return;
    }
  }

  const local = getLocalStore();
  local.state = {
    ...local.state,
    ...patch,
  };
}

export async function closeBotTradeRecord(
  tradeId: string,
  status: Extract<BotTradeStatus, "CLOSED_TP" | "CLOSED_SL">,
  pnlEur: number,
  usingSupabase: boolean
): Promise<void> {
  const closedAt = new Date().toISOString();
  if (usingSupabase) {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { error } = await admin
        .from("bot_trades")
        .update({ status, pnl_eur: pnlEur, closed_at: closedAt })
        .eq("id", tradeId);
      if (error) {
        console.error("[Supabase Error] closeBotTradeRecord:", error);
      }
      return;
    }
  }

  const local = getLocalStore();
  local.trades = local.trades.map((t) =>
    t.id === tradeId
      ? { ...t, status, pnl_eur: pnlEur, closed_at: closedAt }
      : t
  );
}

export async function insertBotTradeRecord(
  newTrade: Omit<BotTradeRow, "id" | "opened_at" | "closed_at" | "pnl_eur">,
  usingSupabase: boolean
): Promise<void> {
  const openedAt = new Date().toISOString();
  if (usingSupabase) {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { error } = await admin.from("bot_trades").insert({
        ...newTrade,
        pnl_eur: 0,
        opened_at: openedAt,
      });
      if (error) {
        console.error("[Supabase Error] insertBotTradeRecord:", error);
      }
      return;
    }
  }

  const local = getLocalStore();
  local.trades.unshift({
    ...newTrade,
    id: `local-tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    pnl_eur: 0,
    opened_at: openedAt,
    closed_at: null,
  });
}

export async function insertBotLogRecord(
  ticker: string,
  action: BotLogAction,
  message: string,
  usingSupabase: boolean
): Promise<void> {
  const createdAt = new Date().toISOString();
  if (usingSupabase) {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { error } = await admin.from("bot_logs").insert({
        ticker,
        action,
        message,
        created_at: createdAt,
      });
      if (error) {
        console.error("[Supabase Error] insertBotLogRecord:", error);
      }
      return;
    }
  }

  const local = getLocalStore();
  local.logs.unshift({
    id: `local-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ticker,
    action,
    message,
    created_at: createdAt,
  });
  if (local.logs.length > 40) {
    local.logs = local.logs.slice(0, 40);
  }
}
