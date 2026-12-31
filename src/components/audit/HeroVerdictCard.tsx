"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  ShieldX,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  BookmarkCheck,
  AlertTriangle,
  Trophy,
} from "lucide-react";
import { DisciplineOutcome, TradeAuditResult } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { ScoreGauge } from "@/components/ui/ScoreGauge";

interface HeroVerdictCardProps {
  audit: TradeAuditResult;
  onLogDiscipline: (outcome: DisciplineOutcome, label: string) => void;
  onSimulateInLeague: (forceDespiteVeto?: boolean) => void;
  recentlyLoggedId: string | null;
  leagueRiskPct: number;
}

export function HeroVerdictCard({
  audit,
  onLogDiscipline,
  onSimulateInLeague,
  recentlyLoggedId,
  leagueRiskPct,
}: HeroVerdictCardProps) {
  const [showReasoning, setShowReasoning] = useState(false);
  const [showVetoWarning, setShowVetoWarning] = useState(false);
  const isLogged = recentlyLoggedId === audit.id;

  const hasActiveVeto =
    audit.verdict === "NO OPERAR (NO TRADE)" ||
    audit.contextFilters.some((f) => f.vetoActive);

  const pillStyles = {
    emerald: {
      bg: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
      dot: "bg-emerald-400",
      icon: CheckCircle2,
    },
    amber: {
      bg: "border-amber-400/35 bg-amber-500/15 text-amber-200",
      dot: "bg-amber-400",
      icon: Clock,
    },
    coral: {
      bg: "border-rose-400/35 bg-rose-500/15 text-rose-200",
      dot: "bg-rose-400",
      icon: ShieldX,
    },
  }[audit.verdictTone];

  const VerdictIcon = pillStyles.icon;

  const handleLeagueClick = () => {
    if (hasActiveVeto) {
      setShowVetoWarning(true);
      return;
    }
    onSimulateInLeague(false);
  };

  return (
    <BentoCard accentTone={audit.verdictTone} className="overflow-hidden">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        {/* Izquierda: Medidor Circular estilo Apple Watch */}
        <div className="flex items-center gap-5">
          <ScoreGauge
            grade={audit.grade}
            score={audit.score}
            tone={audit.verdictTone}
          />

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {audit.input.ticker} · {audit.input.timeframe}
              </span>
              <span className="text-zinc-600">•</span>
              <span className="font-mono text-[13px] tabular-nums text-[#F5F5F7]">
                Cotización $
                {audit.input.currentPrice.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>

            {/* Píldora Semáforo con los 4 estados exactos */}
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide ${pillStyles.bg}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${pillStyles.dot} animate-pulse`}
              />
              <VerdictIcon className="h-3.5 w-3.5" />
              <span>{audit.verdict}</span>
            </div>

            <p className="max-w-xl text-sm leading-relaxed text-[#F5F5F7]">
              {audit.headlineSummary}
            </p>
          </div>
        </div>

        {/* Derecha: Acciones de Razonamiento, Liga Semanal y Diario */}
        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
          <button
            type="button"
            onClick={handleLeagueClick}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-[13px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
          >
            <Trophy className="h-4 w-4 text-amber-300" />
            <span>Simular en Liga Semanal</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReasoning((p) => !p)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-[13px] font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.12]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-emerald-300" />
            <span>¿Por qué esta nota?</span>
            {showReasoning ? (
              <ChevronUp className="h-3.5 w-3.5 text-[#A1A1AA]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[#A1A1AA]" />
            )}
          </button>

          {isLogged ? (
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
              <BookmarkCheck className="h-3.5 w-3.5" />
              Registrado en Diario de Disciplina
            </span>
          ) : audit.verdict === "NO OPERAR (NO TRADE)" ? (
            <button
              type="button"
              onClick={() =>
                onLogDiscipline("RESPECTED_NO_TRADE", "Respeté el NO TRADE")
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span>Respetar NO TRADE (+Disciplina)</span>
            </button>
          ) : audit.verdict === "ESPERAR CONFIRMACIÓN (WAIT)" ? (
            <button
              type="button"
              onClick={() =>
                onLogDiscipline(
                  "WAITED_CONFIRMATION",
                  "Esperé confirmación sin FOMO"
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span>Comprometer Espera (+Disciplina)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onLogDiscipline(
                  "EXECUTED_BY_PLAN",
                  "Ejecuté con Stop y Tamaño Exacto"
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span>Registrar Ejecución Disciplinada</span>
            </button>
          )}
        </div>
      </div>

      {/* Advertencia de Veto antes de abrir posición en Liga Semanal */}
      <AnimatePresence>
        {showVetoWarning && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mt-4 rounded-2xl border border-rose-400/45 bg-rose-950/40 p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
              <div className="flex-1 space-y-2">
                <h4 className="text-sm font-semibold text-[#F5F5F7]">
                  Advertencia de Riesgo — Veto Cuantitativo Activo
                </h4>
                <p className="text-[13px] leading-relaxed text-[#E4E4E7]">
                  Antelo Trade ha calificado esta idea como{" "}
                  <strong className="text-rose-300">{audit.verdict}</strong>.
                  Abrirla en tu cartera de 1.000,00 € arriesgará un{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {leagueRiskPct.toFixed(2)}%
                  </span>{" "}
                  de tu balance semanal y registrará una penalización en tu
                  Índice de Disciplina. ¿Deseas abrirla igualmente?
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowVetoWarning(false)}
                    className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Cancelar y Proteger Capital (Recomendado)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowVetoWarning(false);
                      onSimulateInLeague(true);
                    }}
                    className="rounded-xl border border-rose-400/35 bg-rose-500/20 px-3.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                  >
                    Abrir Posición Asumiendo el Veto
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cuadro Destacado Obligatorio para WAIT o NO TRADE */}
      {audit.verdict === "ESPERAR CONFIRMACIÓN (WAIT)" &&
        audit.triggerCondition && (
          <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/[0.09] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Clock className="h-4 w-4 shrink-0" />
              <span>Condición de Disparo — Qué debe pasar antes de entrar</span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#F5F5F7]">
              {audit.triggerCondition}
            </p>
          </div>
        )}

      {audit.verdict === "NO OPERAR (NO TRADE)" && audit.vetoReason && (
        <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/[0.1] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Motivo de Veto Cuantitativo — Preservación de Capital</span>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#F5F5F7]">
            {audit.vetoReason}
          </p>
        </div>
      )}

      {(audit.verdict === "COMPRAR / LONG" ||
        audit.verdict === "VENDER / SHORT") &&
        audit.triggerCondition && (
          <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.07] px-4 py-3">
            <p className="text-[13px] leading-relaxed text-[#F5F5F7]">
              <strong className="font-semibold text-emerald-300">
                Protocolo de Ejecución:
              </strong>{" "}
              {audit.triggerCondition}
            </p>
          </div>
        )}

      {/* Desplegable Pedagógico "¿Por qué esta nota?" */}
      <AnimatePresence>
        {showReasoning && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24 }}
            className="overflow-hidden"
          >
            <div className="mt-4 border-t border-white/[0.08] pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#F5F5F7]">
                  Auditoría Paso a Paso (Base neutral 50 pts → {audit.score}/100)
                </span>
                <span className="text-xs text-[#A1A1AA]">
                  Cero Caja Negra · Ponderación objetiva
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {audit.scoreBreakdown.map((factor) => {
                  const badgeColor =
                    factor.impact > 0
                      ? "text-emerald-300 bg-emerald-500/10 border-emerald-400/20"
                      : factor.impact < -8
                      ? "text-rose-300 bg-rose-500/10 border-rose-400/20"
                      : "text-amber-300 bg-amber-500/10 border-amber-400/20";

                  return (
                    <div
                      key={factor.id}
                      className="rounded-xl border border-white/[0.07] bg-black/25 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-[#F5F5F7]">
                          {factor.label}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${badgeColor}`}
                        >
                          {factor.impact > 0
                            ? `+${factor.impact}`
                            : factor.impact}{" "}
                          pts
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#A1A1AA]">
                        {factor.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </BentoCard>
  );
}
