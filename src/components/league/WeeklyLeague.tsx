"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Trophy,
  Wallet,
  TrendingUp,
  Clock,
  Target,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  CheckCircle2,
  Bot,
  Terminal,
  Play,
  Database,
} from "lucide-react";
import {
  BotDashboardPayload,
  BotLogAction,
  LeaderboardTrader,
  LeaguePosition,
  TradeGrade,
} from "@/types/trade";
import { INITIAL_COMPETITORS } from "@/data/mockScenarios";
import { BentoCard } from "@/components/ui/BentoCard";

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

function getRemainingTimeUntilSundayReset(): string {
  const now = new Date();
  const day = now.getDay();
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  const target = new Date(now);
  target.setDate(now.getDate() + daysUntilSunday);
  target.setHours(23, 59, 59, 999);

  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  return `${days}d ${hours}h ${mins}m`;
}

export function WeeklyLeague({
  positions,
  disciplineScore,
  onUpdateSimulatedPrice,
  onClosePosition,
}: WeeklyLeagueProps) {
  const [countdown, setCountdown] = useState<string>(() =>
    getRemainingTimeUntilSundayReset()
  );
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Estado en vivo de Bot Antelo (leído desde Supabase o fallback local)
  const [botData, setBotData] = useState<BotDashboardPayload | null>(null);
  const [isForcingBotScan, setIsForcingBotScan] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const loadBotStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/bot-antelo", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as BotDashboardPayload;
        setBotData(json);
      }
    } catch {
      // Silencioso en caso de desconexión temporal
    }
  }, []);

  useEffect(() => {
    void loadBotStatus();
    const timer = setInterval(() => {
      setCountdown(getRemainingTimeUntilSundayReset());
      void loadBotStatus();
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadBotStatus]);

  const handleForceBotScan = async () => {
    setIsForcingBotScan(true);
    setScanFeedback(null);
    try {
      const res = await fetch("/api/bot-antelo", {
        method: "POST",
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json?.dashboard) {
        setBotData(json.dashboard as BotDashboardPayload);
        setScanFeedback(
          `Escaneo completado (VIX ${json.vix}): ${json.openedCount} abiertas, ${json.closedCount} cerradas, ${json.skippedCount} descartadas por disciplina.`
        );
      } else {
        setScanFeedback(
          json?.error || "No se pudo completar el escaneo manual."
        );
      }
    } catch {
      setScanFeedback("Error de red al invocar el motor de Bot Antelo.");
    } finally {
      setIsForcingBotScan(false);
    }
  };

  const openPositions = positions.filter((p) => p.status === "OPEN");
  const closedPositions = positions.filter((p) => p.status === "CLOSED");

  const realizedPnlEur = closedPositions.reduce(
    (acc, p) => acc + calculatePositionPnlEur(p),
    0
  );
  const floatingPnlEur = openPositions.reduce(
    (acc, p) => acc + calculatePositionPnlEur(p),
    0
  );

  const totalPnlEur = Number((realizedPnlEur + floatingPnlEur).toFixed(2));
  const currentBalanceEur = Number(
    (INITIAL_WEEKLY_CAPITAL_EUR + totalPnlEur).toFixed(2)
  );
  const weeklyReturnPct = Number(
    ((totalPnlEur / INITIAL_WEEKLY_CAPITAL_EUR) * 100).toFixed(2)
  );

  const winningClosedCount = closedPositions.filter(
    (p) => calculatePositionPnlEur(p) > 0
  ).length;
  const winRatePct =
    closedPositions.length > 0
      ? Math.round((winningClosedCount / closedPositions.length) * 100)
      : 0;

  // Rentabilidad real de Bot Antelo calculada desde bot_state
  const botBalanceEur = botData?.state.balance_eur ?? 1034.5;
  const botInitialEur = botData?.state.initial_capital_eur ?? 1000.0;
  const botReturnPct = Number(
    (((botBalanceEur - botInitialEur) / Math.max(1, botInitialEur)) * 100).toFixed(2)
  );
  const botTradesCount = botData?.totalTradesCount ?? 2;

  // Ranking Semanal Top 10 incluyendo a Tú (Antelo Trader) y a Bot Antelo 🤖
  const leaderboard = useMemo<LeaderboardTrader[]>(() => {
    // Tomamos los primeros 8 competidores simulados + Tú + Bot Antelo = Top 10 exacto
    const others: LeaderboardTrader[] = INITIAL_COMPETITORS.slice(0, 8).map(
      (c) => ({
        ...c,
        balanceEur: Number(
          (
            INITIAL_WEEKLY_CAPITAL_EUR *
            (1 + c.weeklyReturnPct / 100)
          ).toFixed(2)
        ),
      })
    );

    const botRow: LeaderboardTrader = {
      id: "bot-antelo",
      name: "Bot Antelo 🤖",
      handle: "@bot_antelo_24_7",
      isBotAntelo: true,
      weeklyReturnPct: botReturnPct,
      tradesCount: botTradesCount,
      disciplineScore: 100,
      balanceEur: botBalanceEur,
    };

    const currentUserRow: LeaderboardTrader = {
      id: "current-user",
      name: "Tú (Antelo Trader)",
      handle: "@tu_cartera",
      isCurrentUser: true,
      weeklyReturnPct,
      tradesCount: positions.length,
      disciplineScore,
      balanceEur: currentBalanceEur,
    };

    return [...others, botRow, currentUserRow].sort(
      (a, b) => b.weeklyReturnPct - a.weeklyReturnPct
    );
  }, [
    weeklyReturnPct,
    positions.length,
    disciplineScore,
    currentBalanceEur,
    botReturnPct,
    botTradesCount,
    botBalanceEur,
  ]);

  const userRank = leaderboard.findIndex((item) => item.isCurrentUser) + 1;

  const handleSyncLivePriceForPos = async (pos: LeaguePosition) => {
    setSyncingId(pos.id);
    try {
      const res = await fetch(
        `/api/quote?ticker=${encodeURIComponent(pos.ticker)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.price === "number") {
          onUpdateSimulatedPrice(pos.id, data.price);
        }
      }
    } catch {
      // Mantiene precio actual si falla la red
    } finally {
      setSyncingId(null);
    }
  };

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

  const logActionBadge = (action: BotLogAction) => {
    switch (action) {
      case "OPEN":
        return "border-emerald-400/35 bg-emerald-500/15 text-emerald-300";
      case "CLOSE":
        return "border-sky-400/35 bg-sky-500/15 text-sky-300";
      case "SKIP":
        return "border-amber-400/35 bg-amber-500/15 text-amber-300";
    }
  };

  return (
    <div className="space-y-6">
      {/* Tarjetas Resumen: Mi Cartera Semanal */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <BentoCard accentTone={weeklyReturnPct >= 0 ? "emerald" : "coral"}>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Balance Actual</span>
            <Wallet className="h-4 w-4 text-emerald-300" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#F5F5F7]">
            {formatEur(currentBalanceEur)} €
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Capital inicial: <span className="font-mono">1.000,00 €</span>
          </p>
        </BentoCard>

        <BentoCard>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Rentabilidad Semanal</span>
            <TrendingUp className="h-4 w-4 text-[#A1A1AA]" />
          </div>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              weeklyReturnPct >= 0 ? "text-emerald-300" : "text-rose-300"
            }`}
          >
            {weeklyReturnPct >= 0 ? "+" : ""}
            {weeklyReturnPct.toFixed(2)}%
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-[#A1A1AA]">
            PnL Neto: {totalPnlEur >= 0 ? "+" : ""}
            {formatEur(totalPnlEur)} €
          </p>
        </BentoCard>

        <BentoCard>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Operaciones Activas</span>
            <Target className="h-4 w-4 text-[#A1A1AA]" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#F5F5F7]">
            {openPositions.length}
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            {closedPositions.length} cerradas esta semana
          </p>
        </BentoCard>

        <BentoCard>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Win Rate & Posición</span>
            <Trophy className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-[#F5F5F7]">
              {winRatePct}%
            </span>
            <span className="rounded-full border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-200">
              Puesto #{userRank}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            {winningClosedCount}/{closedPositions.length} cierres positivos
          </p>
        </BentoCard>

        <BentoCard>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Reinicio Semanal</span>
            <Clock className="h-4 w-4 text-[#A1A1AA]" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#F5F5F7]">
            {countdown}
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Domingo 23:59 · Reset a 1.000 €
          </p>
        </BentoCard>
      </div>

      {/* Consola en Vivo de Bot Antelo 🤖 (24/7 Cloud Engine) */}
      <BentoCard className="space-y-4 border-emerald-400/20">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/15">
              <Bot className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#F5F5F7]">
                  Actividad en Vivo de Bot Antelo 🤖
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                  100% Disciplina · Riesgo 1%
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] ${
                    botData?.storageMode === "SUPABASE_CLOUD"
                      ? "border-emerald-400/35 bg-emerald-500/15 font-semibold text-emerald-300"
                      : botData?.supabaseError
                      ? "border-rose-400/35 bg-rose-500/15 font-semibold text-rose-200"
                      : "border-white/12 bg-white/[0.05] text-[#A1A1AA]"
                  }`}
                >
                  <Database className="h-3 w-3" />
                  {botData?.storageMode === "SUPABASE_CLOUD"
                    ? "Supabase 24/7 Conectado"
                    : botData?.supabaseError
                    ? "Error Permisos SQL en Supabase"
                    : "Memoria Local (Configura .env para Supabase 24/7)"}
                </span>
              </div>
              <p className="mt-0.5 text-[13px] text-[#A1A1AA]">
                Escaneo autónomo cada 15m sobre{" "}
                <span className="font-mono text-[#E4E4E7]">
                  SPY, QQQ, NVDA, BTC-USD + ^VIX
                </span>{" "}
                · Balance Bot:{" "}
                <strong className="font-mono text-[#F5F5F7]">
                  {formatEur(botBalanceEur)} € ({botReturnPct >= 0 ? "+" : ""}
                  {botReturnPct.toFixed(2)}%)
                </strong>
                {botData?.state.last_run_at && (
                  <span>
                    {" "}
                    · Último ciclo:{" "}
                    {new Date(botData.state.last_run_at).toLocaleTimeString(
                      "es-ES",
                      { hour: "2-digit", minute: "2-digit", second: "2-digit" }
                    )}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleForceBotScan()}
            disabled={isForcingBotScan}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition-all hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {isForcingBotScan ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-300" />
            ) : (
              <Play className="h-3.5 w-3.5 text-emerald-300" />
            )}
            <span>
              {isForcingBotScan
                ? "Escaneando Watchlist Live..."
                : "Forzar escaneo del Bot ahora"}
            </span>
          </button>
        </div>

        {botData?.supabaseError && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 p-3.5 text-xs text-rose-100 space-y-1.5">
            <p className="font-semibold text-rose-300">
              Diagnóstico Supabase detectado en servidor:
            </p>
            <p className="font-mono text-[11px] text-rose-200 break-words">
              {botData.supabaseError}
            </p>
            {botData.supabaseError.includes("42501") && (
              <p className="text-xs text-[#E4E4E7]">
                Solución rápida: ejecuta los permisos <code className="font-mono text-emerald-300">GRANT SELECT / ALL PRIVILEGES</code> añadidos en <code className="font-mono text-emerald-300">supabase/schema.sql</code> dentro del SQL Editor de Supabase y pulsa <strong>Forzar escaneo del Bot ahora</strong>.
              </p>
            )}
          </div>
        )}

        {scanFeedback && (
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            {scanFeedback}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Posiciones Abiertas Reales de Bot Antelo */}
          <div className="space-y-2.5 lg:col-span-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <span>Posiciones Abiertas del Bot</span>
              <span className="font-mono text-[#F5F5F7]">
                {botData?.openTrades.length ?? 0} / 2 máx
              </span>
            </div>

            {!botData || botData.openTrades.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.07] bg-[#0F0F14] p-4 text-[13px] text-[#A1A1AA]">
                Bot Antelo está en liquidez esperando confluencia Grado A/B con
                R:R ≥ 1:2.0. Pulsa{" "}
                <strong className="text-[#F5F5F7]">
                  Forzar escaneo del Bot ahora
                </strong>{" "}
                para auditar el mercado en tiempo real.
              </div>
            ) : (
              <div className="space-y-2">
                {botData.openTrades.map((tr) => (
                  <div
                    key={tr.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0F0F14] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-xs font-bold ${gradeBadge(
                            tr.grade
                          )}`}
                        >
                          {tr.grade}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#F5F5F7]">
                          {tr.ticker}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                            tr.direction === "LONG"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {tr.direction}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-[#A1A1AA]">
                        Riesgo 1%: {formatEur(tr.size_eur)} €
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-[#A1A1AA]">
                      <span>IN ${tr.entry_price}</span>
                      <span className="text-rose-300">SL ${tr.stop_loss}</span>
                      <span className="text-emerald-300">
                        TP ${tr.take_profit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Consola Limpia Estilo Apple con últimos registros de bot_logs */}
          <div className="space-y-2.5 lg:col-span-7">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-emerald-300" />
                Feed Cuantitativo en Vivo (bot_logs)
              </span>
              <span className="font-mono text-[11px] text-[#A1A1AA]">
                {botData?.state.discipline_count ?? 0} decisiones disciplinadas
              </span>
            </div>

            <div className="max-h-60 space-y-2 overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#0D0D12] p-3">
              {(botData?.logs || []).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 rounded-xl border border-white/[0.05] bg-[#14141B] px-3 py-2 text-xs"
                >
                  <span
                    className={`mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${logActionBadge(
                      log.action
                    )}`}
                  >
                    {log.action}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#F5F5F7]">
                        {log.ticker}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                        {new Date(log.created_at).toLocaleTimeString("es-ES", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-[#E4E4E7]">
                      {log.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </BentoCard>

      {/* Layout Principal Liga: Tu Cartera Interactiva (7 cols) + Leaderboard Top 10 (5 cols) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
        <div className="space-y-6 xl:col-span-7">
          <BentoCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
              <div>
                <h2 className="text-base font-semibold text-[#F5F5F7]">
                  Tus Posiciones Abiertas en Cartera
                </h2>
                <p className="text-[13px] text-[#A1A1AA]">
                  Desliza el precio simulado, sincroniza con Yahoo Finance o
                  ejecuta cierre en TP / SL
                </p>
              </div>
              <span className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 font-mono text-xs tabular-nums text-[#F5F5F7]">
                Flotante: {floatingPnlEur >= 0 ? "+" : ""}
                {formatEur(floatingPnlEur)} €
              </span>
            </div>

            {openPositions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 p-6 text-center">
                <p className="text-sm font-medium text-[#F5F5F7]">
                  No tienes operaciones abiertas en este momento
                </p>
                <p className="mt-1 text-[13px] text-[#A1A1AA]">
                  Audita una idea en la pestaña{" "}
                  <strong className="text-[#F5F5F7]">Auditoría Bento</strong> y
                  pulsa{" "}
                  <strong className="text-amber-300">
                    Simular en Liga Semanal
                  </strong>
                  .
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {openPositions.map((pos) => {
                  const pnlEur = calculatePositionPnlEur(pos);
                  const pnlPctOnAccount = (
                    (pnlEur / INITIAL_WEEKLY_CAPITAL_EUR) *
                    100
                  ).toFixed(2);
                  const minSlider = Number(
                    (
                      Math.min(pos.stopLoss, pos.takeProfit, pos.entryPrice) *
                      0.985
                    ).toFixed(2)
                  );
                  const maxSlider = Number(
                    (
                      Math.max(pos.stopLoss, pos.takeProfit, pos.entryPrice) *
                      1.015
                    ).toFixed(2)
                  );

                  return (
                    <div
                      key={pos.id}
                      className="space-y-3.5 rounded-2xl border border-white/[0.09] bg-black/30 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-xl border font-mono text-xs font-bold ${gradeBadge(
                              pos.grade
                            )}`}
                          >
                            {pos.grade}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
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
                              <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                                {pos.units} unid. · {pos.openedAt}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-[#A1A1AA]">
                              <span>Entrada: ${pos.entryPrice.toFixed(2)}</span>
                              <span className="text-rose-300">
                                SL: ${pos.stopLoss.toFixed(2)}
                              </span>
                              <span className="text-emerald-300">
                                TP: ${pos.takeProfit.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <span
                            className={`block font-mono text-lg font-bold tabular-nums ${
                              pnlEur >= 0 ? "text-emerald-300" : "text-rose-300"
                            }`}
                          >
                            {pnlEur >= 0 ? "+" : ""}
                            {formatEur(pnlEur)} €
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                            ({pnlEur >= 0 ? "+" : ""}
                            {pnlPctOnAccount}% cartera)
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/[0.07] bg-[#131319] p-3">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[#A1A1AA]">
                            Simular evolución de precio:{" "}
                            <strong className="font-mono text-[#F5F5F7] tabular-nums">
                              ${pos.simulatedPrice.toFixed(2)}
                            </strong>
                          </span>

                          <button
                            type="button"
                            onClick={() => void handleSyncLivePriceForPos(pos)}
                            disabled={syncingId === pos.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2 py-0.5 text-xs text-[#F5F5F7] hover:bg-white/[0.1]"
                          >
                            <RefreshCw
                              className={`h-3 w-3 text-emerald-300 ${
                                syncingId === pos.id ? "animate-spin" : ""
                              }`}
                            />
                            <span>Cotización Yahoo</span>
                          </button>
                        </div>

                        <input
                          type="range"
                          min={minSlider}
                          max={maxSlider}
                          step={(maxSlider - minSlider) / 200}
                          value={pos.simulatedPrice}
                          onChange={(e) =>
                            onUpdateSimulatedPrice(
                              pos.id,
                              parseFloat(e.target.value)
                            )
                          }
                          className="w-full"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onClosePosition(
                              pos.id,
                              pos.takeProfit,
                              "TP Alcanzado"
                            )
                          }
                          className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
                        >
                          Cerrar en TP (${pos.takeProfit.toFixed(2)})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onClosePosition(
                              pos.id,
                              pos.stopLoss,
                              "SL Ejecutado"
                            )
                          }
                          className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/25"
                        >
                          Cerrar en SL (${pos.stopLoss.toFixed(2)})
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
                          className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.12]"
                        >
                          Cerrar a Precio Actual ($
                          {pos.simulatedPrice.toFixed(2)})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </BentoCard>

          {/* Historial de Operaciones Cerradas */}
          <BentoCard className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-sm font-semibold text-[#F5F5F7]">
                Tus Operaciones Cerradas en la Semana
              </h3>
              <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                Realizado: {realizedPnlEur >= 0 ? "+" : ""}
                {formatEur(realizedPnlEur)} €
              </span>
            </div>

            <div className="space-y-2">
              {closedPositions.map((pos) => {
                const pnl = calculatePositionPnlEur(pos);
                return (
                  <div
                    key={pos.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/25 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-xs font-bold ${gradeBadge(
                          pos.grade
                        )}`}
                      >
                        {pos.grade}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[13px] font-bold text-[#F5F5F7]">
                            {pos.ticker}
                          </span>
                          <span className="text-xs text-[#A1A1AA]">
                            {pos.direction} · {pos.units} unid.
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#E4E4E7]">
                            {pos.closeReason}
                          </span>
                        </div>
                        <p className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                          Entrada ${pos.entryPrice.toFixed(2)} → Salida $
                          {(pos.exitPrice ?? pos.simulatedPrice).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <span
                        className={`text-sm font-bold ${
                          pnl >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {pnl >= 0 ? "+" : ""}
                        {formatEur(pnl)} €
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </BentoCard>
        </div>

        {/* Columna Derecha: Ranking Semanal (Top 10 Leaderboard con Bot Antelo 🤖) */}
        <div className="xl:col-span-5">
          <BentoCard className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15">
                  <Trophy className="h-4 w-4 text-amber-300" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#F5F5F7]">
                    Ranking Semanal · Top 10
                  </h2>
                  <p className="text-xs text-[#A1A1AA]">
                    Todos parten de 1.000,00 € · Incluye a Bot Antelo 🤖 en vivo
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    <th className="py-2.5 pr-2">Pos.</th>
                    <th className="px-2 py-2.5">Trader</th>
                    <th className="px-2 py-2.5 text-right">Rentab.</th>
                    <th className="px-2 py-2.5 text-center">Trades</th>
                    <th className="py-2.5 pl-2 text-right">Disciplina</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-[13px]">
                  {leaderboard.map((trader, index) => {
                    const rank = index + 1;
                    const rankStyle =
                      rank === 1
                        ? "text-amber-300 font-bold"
                        : rank === 2
                        ? "text-zinc-200 font-bold"
                        : rank === 3
                        ? "text-amber-500 font-bold"
                        : "text-[#A1A1AA]";

                    const rowHighlight = trader.isCurrentUser
                      ? "bg-emerald-500/[0.12]"
                      : trader.isBotAntelo
                      ? "bg-sky-500/[0.1]"
                      : "hover:bg-white/[0.03]";

                    return (
                      <tr
                        key={trader.id}
                        className={`transition-colors ${rowHighlight}`}
                      >
                        <td
                          className={`py-3 pl-2 pr-2 font-mono text-xs tabular-nums ${rankStyle} ${
                            trader.isCurrentUser || trader.isBotAntelo
                              ? "rounded-l-xl"
                              : ""
                          }`}
                        >
                          #{rank}
                        </td>

                        <td className="px-2 py-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-medium ${
                                trader.isCurrentUser
                                  ? "font-semibold text-emerald-200"
                                  : trader.isBotAntelo
                                  ? "font-semibold text-sky-200"
                                  : "text-[#F5F5F7]"
                              }`}
                            >
                              {trader.name}
                            </span>
                            {trader.isCurrentUser && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                            )}
                          </div>
                          <span className="block font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                            {formatEur(trader.balanceEur)} €
                          </span>
                        </td>

                        <td className="px-2 py-3 text-right font-mono text-[13px] font-semibold tabular-nums">
                          <span
                            className={
                              trader.weeklyReturnPct >= 0
                                ? "text-emerald-300"
                                : "text-rose-300"
                            }
                          >
                            {trader.weeklyReturnPct >= 0 ? "+" : ""}
                            {trader.weeklyReturnPct.toFixed(2)}%
                          </span>
                        </td>

                        <td className="px-2 py-3 text-center font-mono text-xs tabular-nums text-[#E4E4E7]">
                          {trader.tradesCount}
                        </td>

                        <td
                          className={`py-3 pl-2 pr-2 text-right ${
                            trader.isCurrentUser || trader.isBotAntelo
                              ? "rounded-r-xl"
                              : ""
                          }`}
                        >
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                              trader.disciplineScore >= 85
                                ? "border-emerald-400/30 bg-emerald-500/12 text-emerald-300"
                                : trader.disciplineScore >= 70
                                ? "border-amber-400/30 bg-amber-500/12 text-amber-300"
                                : "border-rose-400/30 bg-rose-500/12 text-rose-300"
                            }`}
                          >
                            <Award className="h-3 w-3" />
                            {trader.disciplineScore}% Disciplina
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </BentoCard>
        </div>
      </div>
    </div>
  );
}
