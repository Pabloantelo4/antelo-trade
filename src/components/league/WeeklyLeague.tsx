"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Trophy,
  Play,
  Pause,
  RefreshCw,
  Database,
  Terminal,
  ArrowUpRight,
  ArrowDownRight,
  ShieldAlert,
  BookOpen,
  Clock,
  Activity,
  FlaskConical,
  Wallet,
  Download,
  AlertTriangle,
} from "lucide-react";
import {
  ArenaBotId,
  ArenaBotRow,
  ArenaDashboardPayload,
  ArenaLogAction,
  ArenaPositionRow,
} from "@/types/arena";
import { LeaguePosition, TradeGrade } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { EquityCurveChart } from "@/components/league/EquityCurveChart";

export const INITIAL_WEEKLY_CAPITAL_EUR = 1000;

interface WeeklyLeagueProps {
  positions: LeaguePosition[];
  disciplineScore: number;
  onUpdateSimulatedPrice: (id: string, newPrice: number) => void;
  onClosePosition: (
    id: string,
    exitPrice: number,
    reason: "TP Alcanzado" | "SL Ejecutado" | "Cierre Manual"
  ) => void;
}

export function calculatePositionPnlEur(pos: LeaguePosition): number {
  const refPrice =
    pos.status === "CLOSED" && typeof pos.exitPrice === "number"
      ? pos.exitPrice
      : pos.simulatedPrice;
  const diff =
    pos.direction === "LONG"
      ? refPrice - pos.entryPrice
      : pos.entryPrice - refPrice;
  return Number((diff * pos.units).toFixed(2));
}

function formatEur(val: number): string {
  return val.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const BOT_SHORT_NAMES: Record<ArenaBotId, string> = {
  bot_noise_momentum: "Noise Momentum",
  bot_orb_rvol: "ORB 30m + RVOL",
  bot_ou_reversion: "O-U VWAP Reversion",
  bot_er_triple_barrier: "ER + Triple Barrier",
  bot_benchmark_hold: "Benchmark 1/N Hold",
};

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadPositionsCsv(
  rows: ArenaPositionRow[],
  filterLabel: string
): void {
  const headers = [
    "bot_id",
    "ticker",
    "asset_class",
    "direction",
    "entry_price",
    "close_price",
    "stop_loss",
    "take_profit",
    "units",
    "gross_pnl",
    "fees_paid",
    "net_pnl",
    "r_multiple",
    "close_reason",
    "opened_at",
    "closed_at",
  ];

  const lines = [
    headers.join(","),
    ...rows.map((p) =>
      [
        p.bot_id,
        p.ticker,
        p.asset_class,
        p.direction,
        p.entry_price,
        p.close_price ?? "",
        p.stop_loss,
        p.take_profit,
        p.units,
        p.gross_pnl,
        p.fees_paid,
        p.net_pnl,
        p.r_multiple,
        p.close_reason ?? "",
        p.opened_at,
        p.closed_at ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  const blob = new Blob([lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `antelo-arena-trades-${filterLabel.toLowerCase()}-${dateTag}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function WeeklyLeague({
  positions,
  onUpdateSimulatedPrice,
  onClosePosition,
}: WeeklyLeagueProps) {
  const [arena, setArena] = useState<ArenaDashboardPayload | null>(null);
  const [selectedBotFilter, setSelectedBotFilter] = useState<"ALL" | ArenaBotId>(
    "ALL"
  );
  const [positionTab, setPositionTab] = useState<"OPEN" | "CLOSED">("OPEN");
  const [isScanning, setIsScanning] = useState(false);
  const [togglingBotId, setTogglingBotId] = useState<ArenaBotId | null>(null);
  const [bannerStatus, setBannerStatus] = useState<{
    tone: "success" | "warning" | "error";
    message: string;
  } | null>(null);

  const loadArena = useCallback(async () => {
    try {
      const res = await fetch("/api/bot-antelo", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok || data?.ok === false) {
        if (data?.bots) setArena(data as ArenaDashboardPayload);
        setBannerStatus({
          tone: "error",
          message:
            data?.error ||
            "Error leyendo el estado de la Arena Cuantitativa en Supabase.",
        });
        return;
      }

      setArena(data as ArenaDashboardPayload);
    } catch {
      setBannerStatus({
        tone: "error",
        message:
          "No se pudo conectar con /api/bot-antelo. Verifica el servidor y tu conexión.",
      });
    }
  }, []);

  useEffect(() => {
    void loadArena();
    const timer = setInterval(() => {
      void loadArena();
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadArena]);

  const handleForceScan = async () => {
    setIsScanning(true);
    setBannerStatus(null);
    try {
      const res = await fetch("/api/bot-antelo", {
        method: "POST",
        cache: "no-store",
      });
      const json = await res.json();

      if (!res.ok || json?.ok === false) {
        setBannerStatus({
          tone: "error",
          message:
            json?.error ||
            "Fallo en el ciclo cuantitativo: error en Supabase o fuentes de precios.",
        });
        return;
      }

      if (json?.dashboard) {
        setArena(json.dashboard as ArenaDashboardPayload);
      }

      const warnings: string[] = Array.isArray(json?.warnings)
        ? json.warnings
        : [];
      const baseSummary = `Ciclo ejecutado (${new Date(
        json.executedAt
      ).toLocaleTimeString("es-ES")}): ${
        json.openedCount
      } nuevas entradas, ${json.closedCount} cierres${
        json.snapshotsInserted > 0
          ? `, ${json.snapshotsInserted} snapshots de equity registrados`
          : ""
      }${
        json.killSwitchCount > 0
          ? `, ${json.killSwitchCount} bots en Kill Switch (-2%)`
          : ""
      }.`;

      if (warnings.length > 0) {
        setBannerStatus({
          tone: "warning",
          message: `${baseSummary} Avisos Stale/API: ${warnings.join(" | ")}`,
        });
      } else {
        setBannerStatus({
          tone: "success",
          message: baseSummary,
        });
      }
    } catch {
      setBannerStatus({
        tone: "error",
        message:
          "Fallo de red ejecutando POST /api/bot-antelo. No se pudieron actualizar datos.",
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleTogglePauseBot = async (
    e: React.MouseEvent,
    bot: ArenaBotRow
  ) => {
    e.stopPropagation();
    if (bot.is_benchmark) return;

    setTogglingBotId(bot.bot_id);
    try {
      const res = await fetch("/api/arena/toggle-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bot_id: bot.bot_id,
          is_paused: !bot.is_paused,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json?.ok) {
        setBannerStatus({
          tone: "error",
          message:
            json?.error || `No se pudo cambiar el estado de pausa de ${bot.name}.`,
        });
        return;
      }

      setArena((prev) =>
        prev
          ? {
              ...prev,
              bots: prev.bots.map((b) =>
                b.bot_id === bot.bot_id
                  ? { ...b, is_paused: Boolean(json.is_paused) }
                  : b
              ),
            }
          : prev
      );

      setBannerStatus({
        tone: json.is_paused ? "warning" : "success",
        message: json.is_paused
          ? `${bot.name} pausado: seguirá cerrando posiciones abiertas (SL/TP/Time Stop), pero no abrirá nuevas.`
          : `${bot.name} reanudado para nuevas entradas cuantitativas.`,
      });
    } catch {
      setBannerStatus({
        tone: "error",
        message: "Error de red al invocar /api/arena/toggle-bot.",
      });
    } finally {
      setTogglingBotId(null);
    }
  };

  const bots: ArenaBotRow[] = arena?.bots || [];
  const filteredOpenPositions = (arena?.openPositions || []).filter(
    (p) => selectedBotFilter === "ALL" || p.bot_id === selectedBotFilter
  );
  const filteredClosedPositions = (arena?.recentClosedPositions || []).filter(
    (p) => selectedBotFilter === "ALL" || p.bot_id === selectedBotFilter
  );
  const exportablePositions = (arena?.allPositions || []).filter(
    (p) => selectedBotFilter === "ALL" || p.bot_id === selectedBotFilter
  );
  const filteredLogs = (arena?.logs || []).filter(
    (l) => selectedBotFilter === "ALL" || l.bot_id === selectedBotFilter
  );

  const logActionBadge = (action: ArenaLogAction | string) => {
    switch (action) {
      case "OPEN":
        return "border-emerald-400/35 bg-emerald-500/15 text-emerald-300";
      case "CLOSE":
        return "border-sky-400/35 bg-sky-500/15 text-sky-300";
      case "KILL_SWITCH":
        return "border-rose-400/45 bg-rose-500/20 text-rose-200";
      default:
        return "border-amber-400/30 bg-amber-500/12 text-amber-300";
    }
  };

  const computeProfitFactor = (bot: ArenaBotRow): string => {
    if (bot.is_benchmark) return "—";
    const absLoss = Math.abs(bot.gross_loss);
    if (absLoss === 0) {
      return bot.gross_profit > 0 ? "∞" : "—";
    }
    return (bot.gross_profit / absLoss).toFixed(2);
  };

  const formatExpectancy = (bot: ArenaBotRow): { text: string; tone: string } => {
    if (bot.is_benchmark || bot.expectancy_r === null || bot.expectancy_r === undefined) {
      return { text: "—", tone: "text-[#A1A1AA]" };
    }
    const val = bot.expectancy_r;
    return {
      text: `${val >= 0 ? "+" : ""}${val.toFixed(2)}R`,
      tone: val > 0 ? "text-emerald-300" : val < 0 ? "text-rose-300" : "text-[#E4E4E7]",
    };
  };

  const userOpen = positions.filter((p) => p.status === "OPEN");
  const userClosed = positions.filter((p) => p.status === "CLOSED");
  const userTotalPnl = positions.reduce(
    (acc, p) => acc + calculatePositionPnlEur(p),
    0
  );

  const gradeBadge = (g: TradeGrade) => {
    switch (g) {
      case "A":
        return "border-emerald-400/35 bg-emerald-500/15 text-emerald-300";
      case "B":
        return "border-amber-400/35 bg-amber-500/15 text-amber-300";
      case "C":
        return "border-orange-400/35 bg-orange-500/15 text-orange-300";
      case "D":
        return "border-rose-400/35 bg-rose-500/15 text-rose-300";
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera Institucional de la Arena Cuantitativa */}
      <BentoCard className="space-y-4 border-white/12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <Activity className="h-3 w-3" />
                Cripto 24/7: Coinbase Exchange (15m · Stale ≤ 25m)
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  arena?.marketClock.isUsRegularMarketOpen
                    ? "border-emerald-400/30 bg-emerald-500/12 text-emerald-300"
                    : arena?.marketClock.holidayName
                    ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
                    : "border-white/12 bg-white/[0.05] text-[#A1A1AA]"
                }`}
              >
                <Clock className="h-3 w-3" />
                Equities US:{" "}
                {arena?.marketClock.isUsRegularMarketOpen
                  ? `ABIERTO (${arena.marketClock.nyTimeFormatted} NY · Cierre 15:45)`
                  : `CERRADO · ${
                      arena?.marketClock.usClosedReason ||
                      `${arena?.marketClock.nyTimeFormatted || "--:--"} NY`
                    }`}
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  arena?.storageMode === "SUPABASE_CLOUD" && !arena?.supabaseError
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-400/35 bg-rose-500/15 text-rose-200"
                }`}
              >
                <Database className="h-3 w-3" />
                {arena?.storageMode === "SUPABASE_CLOUD" && !arena?.supabaseError
                  ? "Supabase Cloud 24/7"
                  : "Error Conexión Supabase"}
              </span>
            </div>

            <h1 className="text-lg font-semibold tracking-tight text-[#F5F5F7]">
              Arena Cuantitativa de Daytrading · Ejecución Auditada
            </h1>
            <p className="text-[13px] leading-relaxed text-[#A1A1AA]">
              Evaluación por <strong className="text-[#E4E4E7]">High/Low de vela cerrada</strong>{" "}
              (peor escenario ante ambigüedad SL/TP), filtro de correlación (máx{" "}
              <span className="font-mono text-[#E4E4E7]">1</span> posición por
              dirección y clase de activo), costes reales (
              <span className="font-mono text-[#E4E4E7]">0.10%</span> cripto /{" "}
              <span className="font-mono text-[#E4E4E7]">0.03%</span> equities)
              y Kill Switch diario (<span className="font-mono">-2.0%</span>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                downloadPositionsCsv(
                  exportablePositions,
                  selectedBotFilter === "ALL" ? "todos" : selectedBotFilter
                )
              }
              disabled={exportablePositions.length === 0}
              title="Descargar CSV auditable de operaciones"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-[#F5F5F7] transition-all hover:bg-white/[0.12] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5 text-[#E4E4E7]" />
              <span>Exportar Trades (CSV)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleForceScan()}
              disabled={isScanning}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-[13px] font-semibold text-emerald-200 shadow-sm transition-all hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {isScanning ? (
                <RefreshCw className="h-4 w-4 animate-spin text-emerald-300" />
              ) : (
                <Play className="h-4 w-4 text-emerald-300" />
              )}
              <span>
                {isScanning
                  ? "Auditando Velas 15m..."
                  : "Forzar escaneo ahora"}
              </span>
            </button>
          </div>
        </div>

        {/* Banner honesto de estado (Rojo error / Ámbar advertencia / Verde éxito) */}
        {bannerStatus && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] ${
              bannerStatus.tone === "error"
                ? "border-rose-400/40 bg-rose-950/45 text-rose-200"
                : bannerStatus.tone === "warning"
                ? "border-amber-400/40 bg-amber-950/35 text-amber-200"
                : "border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
            }`}
          >
            {bannerStatus.tone !== "success" && (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{bannerStatus.message}</span>
          </div>
        )}
      </BentoCard>

      {/* Gráfico Comparativo de Curva de Equity / Drawdown vs Benchmark */}
      <EquityCurveChart
        snapshots={arena?.equitySnapshots || []}
        bots={bots}
        selectedBot={selectedBotFilter}
      />

      {/* Tabla Oficial de arena_bots con Expectancy (R) y Pausar/Reanudar */}
      <BentoCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15">
              <Trophy className="h-4 w-4 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F7]">
                Clasificación Cuantitativa ·{" "}
                <code className="font-mono text-sm">arena_bots</code>
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Haz clic en cualquier fila para filtrar curva, posiciones, logs
                y exportación CSV
              </p>
            </div>
          </div>

          <span className="text-xs text-[#A1A1AA]">
            Capital base:{" "}
            <strong className="font-mono text-[#F5F5F7]">1.000,00 €</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1140px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <th className="py-3 pl-2 pr-2">#</th>
                <th className="px-3 py-3">Bot & Referencia Académica</th>
                <th className="px-2.5 py-3 text-right">Balance Neto</th>
                <th className="px-2.5 py-3 text-right">Rentab.</th>
                <th className="px-2.5 py-3 text-center">Trades</th>
                <th className="px-2.5 py-3 text-right">Win Rate</th>
                <th className="px-2.5 py-3 text-right">Expectancy (R)</th>
                <th className="px-2.5 py-3 text-right">Profit Factor</th>
                <th className="px-2.5 py-3 text-right">Max DD</th>
                <th className="px-2.5 py-3 text-right">Comisiones</th>
                <th className="px-2.5 py-3 text-right">Validez</th>
                <th className="py-3 pl-2.5 pr-2 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[13px]">
              {bots.map((bot, idx) => {
                const rank = idx + 1;
                const netReturnPct =
                  ((bot.balance - bot.initial_balance) /
                    Math.max(1, bot.initial_balance)) *
                  100;
                const winRate =
                  bot.trades_count > 0
                    ? ((bot.wins_count / bot.trades_count) * 100).toFixed(1)
                    : "0.0";
                const pf = computeProfitFactor(bot);
                const exp = formatExpectancy(bot);
                const killSwitchActive =
                  !bot.is_benchmark &&
                  bot.daily_pnl <= -0.02 * bot.initial_balance;
                const isSelected = selectedBotFilter === bot.bot_id;
                const isStatValid = bot.trades_count >= 50;
                const isToggling = togglingBotId === bot.bot_id;

                return (
                  <tr
                    key={bot.bot_id}
                    onClick={() =>
                      setSelectedBotFilter((prev) =>
                        prev === bot.bot_id ? "ALL" : bot.bot_id
                      )
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-emerald-500/[0.12]"
                        : bot.is_paused
                        ? "bg-amber-950/[0.12] opacity-85 hover:opacity-100"
                        : bot.is_benchmark
                        ? "bg-white/[0.025] hover:bg-white/[0.05]"
                        : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <td className="py-3.5 pl-2 pr-2 font-mono text-xs font-bold tabular-nums text-[#A1A1AA]">
                      #{rank}
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#F5F5F7]">
                          {bot.name}
                        </span>
                        {bot.is_benchmark && (
                          <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                            Benchmark 1/N
                          </span>
                        )}
                        {bot.is_paused && (
                          <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                            Pausado
                          </span>
                        )}
                        {killSwitchActive && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-200">
                            <ShieldAlert className="h-3 w-3" />
                            Kill Switch -2%
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#E4E4E7]">
                        {bot.methodology}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                        <BookOpen className="h-3 w-3 shrink-0" />
                        <span>{bot.paper_reference}</span>
                      </p>
                    </td>

                    <td className="px-2.5 py-3.5 text-right font-mono font-bold tabular-nums text-[#F5F5F7]">
                      {formatEur(bot.balance)} €
                    </td>

                    <td className="px-2.5 py-3.5 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={
                          netReturnPct >= 0
                            ? "text-emerald-300"
                            : "text-rose-300"
                        }
                      >
                        {netReturnPct >= 0 ? "+" : ""}
                        {netReturnPct.toFixed(2)}%
                      </span>
                    </td>

                    <td className="px-2.5 py-3.5 text-center font-mono tabular-nums text-[#E4E4E7]">
                      {bot.is_benchmark ? "Pasivo" : bot.trades_count}
                    </td>

                    <td className="px-2.5 py-3.5 text-right font-mono tabular-nums text-[#E4E4E7]">
                      {bot.is_benchmark ? "—" : `${winRate}%`}
                    </td>

                    <td
                      className={`px-2.5 py-3.5 text-right font-mono font-semibold tabular-nums ${exp.tone}`}
                    >
                      {exp.text}
                    </td>

                    <td className="px-2.5 py-3.5 text-right font-mono font-semibold tabular-nums text-[#F5F5F7]">
                      {pf}
                    </td>

                    <td className="px-2.5 py-3.5 text-right font-mono tabular-nums text-rose-300">
                      -{bot.max_drawdown_pct.toFixed(2)}%
                    </td>

                    <td className="px-2.5 py-3.5 text-right font-mono tabular-nums text-[#A1A1AA]">
                      {formatEur(bot.total_fees)} €
                    </td>

                    <td className="px-2.5 py-3.5 text-right">
                      {bot.is_benchmark ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-[#E4E4E7]">
                          Referencia
                        </span>
                      ) : isStatValid ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Válido
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                          <FlaskConical className="h-3 w-3" />
                          Muestra &lt; 50 trades
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 pl-2.5 pr-2 text-right">
                      {bot.is_benchmark ? (
                        <span className="text-xs text-[#A1A1AA]">—</span>
                      ) : (
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={(e) => void handleTogglePauseBot(e, bot)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all disabled:opacity-50 ${
                            bot.is_paused
                              ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                              : "border-white/15 bg-white/[0.06] text-[#E4E4E7] hover:bg-white/[0.12]"
                          }`}
                        >
                          {isToggling ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : bot.is_paused ? (
                            <Play className="h-3 w-3 text-emerald-300" />
                          ) : (
                            <Pause className="h-3 w-3 text-amber-300" />
                          )}
                          <span>{bot.is_paused ? "Reanudar" : "Pausar"}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </BentoCard>

      {/* Selector de Filtro por Bot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-[#141419] p-1.5">
          <button
            type="button"
            onClick={() => setSelectedBotFilter("ALL")}
            className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
              selectedBotFilter === "ALL"
                ? "bg-white/15 text-[#F5F5F7] shadow-sm"
                : "text-[#A1A1AA] hover:text-[#F5F5F7]"
            }`}
          >
            Todos los Bots
          </button>
          {(Object.keys(BOT_SHORT_NAMES) as ArenaBotId[]).map((botId) => (
            <button
              key={botId}
              type="button"
              onClick={() => setSelectedBotFilter(botId)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
                selectedBotFilter === botId
                  ? "border border-emerald-400/30 bg-emerald-500/20 text-emerald-200"
                  : "text-[#A1A1AA] hover:text-[#F5F5F7]"
              }`}
            >
              {BOT_SHORT_NAMES[botId]}
            </button>
          ))}
        </div>
      </div>

      {/* Paneles Inferiores Filtrados: Posiciones (arena_positions) + Feed (arena_logs) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
        <div className="xl:col-span-6">
          <BentoCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
              <div>
                <h3 className="text-base font-semibold text-[#F5F5F7]">
                  Posiciones de la Arena (
                  <code className="font-mono text-xs">arena_positions</code>)
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  Filtro:{" "}
                  <strong className="text-[#F5F5F7]">
                    {selectedBotFilter === "ALL"
                      ? "Todos los algoritmos"
                      : BOT_SHORT_NAMES[selectedBotFilter]}
                  </strong>
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-white/10 bg-black/30 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPositionTab("OPEN")}
                  className={`rounded-lg px-2.5 py-1 font-medium ${
                    positionTab === "OPEN"
                      ? "bg-white/15 text-[#F5F5F7]"
                      : "text-[#A1A1AA]"
                  }`}
                >
                  Abiertas ({filteredOpenPositions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPositionTab("CLOSED")}
                  className={`rounded-lg px-2.5 py-1 font-medium ${
                    positionTab === "CLOSED"
                      ? "bg-white/15 text-[#F5F5F7]"
                      : "text-[#A1A1AA]"
                  }`}
                >
                  Cerradas ({filteredClosedPositions.length})
                </button>
              </div>
            </div>

            {positionTab === "OPEN" ? (
              filteredOpenPositions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 p-6 text-center text-[13px] text-[#A1A1AA]">
                  No hay posiciones abiertas para el filtro actual.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOpenPositions.map((pos) => (
                    <div
                      key={pos.id}
                      className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#101016] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg border border-white/12 bg-white/[0.06] px-2 py-0.5 text-xs font-semibold text-[#F5F5F7]">
                            {BOT_SHORT_NAMES[pos.bot_id] || pos.bot_id}
                          </span>
                          <span className="font-mono text-sm font-bold text-[#F5F5F7]">
                            {pos.ticker}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              pos.direction === "LONG"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {pos.direction === "LONG" ? (
                              <ArrowUpRight className="h-3 w-3" />
                            ) : (
                              <ArrowDownRight className="h-3 w-3" />
                            )}
                            {pos.direction}
                          </span>
                          <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                            {pos.asset_class}
                          </span>
                        </div>

                        <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                          Riesgo 1R: {formatEur(pos.risk_amount)} €
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.06] bg-black/30 p-2.5 font-mono text-xs tabular-nums">
                        <div>
                          <span className="block text-[10px] text-[#A1A1AA]">
                            Entrada
                          </span>
                          <span className="font-semibold text-[#F5F5F7]">
                            ${pos.entry_price}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-rose-300">
                            Stop Loss
                          </span>
                          <span className="font-semibold text-rose-200">
                            ${pos.stop_loss}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-emerald-300">
                            Take Profit
                          </span>
                          <span className="font-semibold text-emerald-200">
                            ${pos.take_profit}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                        <span>Unidades: {pos.units}</span>
                        <span>
                          Time Stop:{" "}
                          {new Date(pos.time_stop_at).toLocaleTimeString(
                            "es-ES",
                            { hour: "2-digit", minute: "2-digit" }
                          )}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : filteredClosedPositions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 p-6 text-center text-[13px] text-[#A1A1AA]">
                Aún no hay operaciones cerradas registradas para este filtro.
              </div>
            ) : (
              <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
                {filteredClosedPositions.map((pos) => (
                  <div
                    key={pos.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#101016] p-3.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[#F5F5F7]">
                          {BOT_SHORT_NAMES[pos.bot_id] || pos.bot_id}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#F5F5F7]">
                          {pos.ticker} ({pos.direction})
                        </span>
                        <span className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                          {pos.close_reason || "CLOSED"}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs tabular-nums text-[#A1A1AA]">
                        ${pos.entry_price} → ${pos.close_price} · Costes -
                        {formatEur(pos.fees_paid)} €
                      </p>
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <span
                        className={`block text-sm font-bold ${
                          pos.net_pnl >= 0
                            ? "text-emerald-300"
                            : "text-rose-300"
                        }`}
                      >
                        {pos.net_pnl >= 0 ? "+" : ""}
                        {formatEur(pos.net_pnl)} €
                      </span>
                      <span className="text-[11px] text-[#A1A1AA]">
                        {pos.r_multiple >= 0 ? "+" : ""}
                        {pos.r_multiple.toFixed(2)}R
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </BentoCard>
        </div>

        {/* Derecha: Feed Cuantitativo en Vivo de arena_logs */}
        <div className="xl:col-span-6">
          <BentoCard className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-emerald-300" />
                <div>
                  <h3 className="text-base font-semibold text-[#F5F5F7]">
                    Bitácora de Decisiones (
                    <code className="font-mono text-xs">arena_logs</code>)
                  </h3>
                  <p className="text-xs text-[#A1A1AA]">
                    Trazabilidad de entradas, cierres High/Low, correlación y
                    Stale Data
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-[#A1A1AA]">
                {filteredLogs.length} eventos
              </span>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 p-6 text-center text-[13px] text-[#A1A1AA]">
                Sin registros para este filtro en{" "}
                <code className="font-mono">arena_logs</code>.
              </div>
            ) : (
              <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="space-y-1.5 rounded-xl border border-white/[0.06] bg-[#101016] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${logActionBadge(
                            log.action
                          )}`}
                        >
                          {log.action}
                        </span>
                        <span className="text-xs font-semibold text-[#F5F5F7]">
                          {BOT_SHORT_NAMES[log.bot_id] || log.bot_id}
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-300">
                          {log.ticker}
                        </span>
                      </div>

                      <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                        {new Date(log.created_at).toLocaleString("es-ES", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>

                    <p className="text-[13px] leading-relaxed text-[#E4E4E7]">
                      {log.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </BentoCard>
        </div>
      </div>

      {/* Sandbox Manual del Usuario desde Auditoría Bento */}
      {positions.length > 0 && (
        <BentoCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-amber-300" />
              <h3 className="text-base font-semibold text-[#F5F5F7]">
                Mis Simulaciones Manuales desde Auditoría ({positions.length})
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#F5F5F7]">
              Balance Personal:{" "}
              {formatEur(INITIAL_WEEKLY_CAPITAL_EUR + userTotalPnl)} € (
              {userTotalPnl >= 0 ? "+" : ""}
              {formatEur(userTotalPnl)} €)
            </span>
          </div>

          <div className="space-y-3">
            {userOpen.map((pos) => {
              const pnl = calculatePositionPnlEur(pos);
              const minSlider = Number(
                (
                  Math.min(pos.stopLoss, pos.takeProfit, pos.entryPrice) * 0.985
                ).toFixed(2)
              );
              const maxSlider = Number(
                (
                  Math.max(pos.stopLoss, pos.takeProfit, pos.entryPrice) * 1.015
                ).toFixed(2)
              );

              return (
                <div
                  key={pos.id}
                  className="space-y-3 rounded-2xl border border-white/[0.08] bg-black/25 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-xs font-bold ${gradeBadge(
                          pos.grade
                        )}`}
                      >
                        {pos.grade}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#F5F5F7]">
                        {pos.ticker} · {pos.direction} ({pos.units} unid.)
                      </span>
                    </div>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        pnl >= 0 ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {pnl >= 0 ? "+" : ""}
                      {formatEur(pnl)} €
                    </span>
                  </div>

                  <input
                    type="range"
                    min={minSlider}
                    max={maxSlider}
                    step={(maxSlider - minSlider) / 200}
                    value={pos.simulatedPrice}
                    onChange={(e) =>
                      onUpdateSimulatedPrice(pos.id, parseFloat(e.target.value))
                    }
                    className="w-full"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onClosePosition(pos.id, pos.takeProfit, "TP Alcanzado")
                      }
                      className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200"
                    >
                      Cerrar en TP (${pos.takeProfit})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onClosePosition(pos.id, pos.stopLoss, "SL Ejecutado")
                      }
                      className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-200"
                    >
                      Cerrar en SL (${pos.stopLoss})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onClosePosition(
                          pos.id,
                          pos.simulatedPrice,
                          "Cierre Manual"
                        )
                      }
                      className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1 text-xs text-[#F5F5F7]"
                    >
                      Cerrar a ${pos.simulatedPrice}
                    </button>
                  </div>
                </div>
              );
            })}

            {userClosed.map((pos) => {
              const pnl = calculatePositionPnlEur(pos);
              return (
                <div
                  key={pos.id}
                  className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/20 px-3.5 py-2 text-xs"
                >
                  <span className="font-mono text-[#E4E4E7]">
                    {pos.ticker} ({pos.closeReason}) · ${pos.entryPrice} → $
                    {pos.exitPrice}
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      pnl >= 0 ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {pnl >= 0 ? "+" : ""}
                    {formatEur(pnl)} €
                  </span>
                </div>
              );
            })}
          </div>
        </BentoCard>
      )}
    </div>
  );
}
