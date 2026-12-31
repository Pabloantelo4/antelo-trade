"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Award,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Flame,
  PlusCircle,
} from "lucide-react";
import {
  DisciplineOutcome,
  JournalEntry,
  TradeAuditResult,
  TradeGrade,
} from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { InfoPopover } from "@/components/ui/InfoPopover";

interface DisciplineJournalProps {
  entries: JournalEntry[];
  currentAudit: TradeAuditResult;
  onAddEntry: (outcome: DisciplineOutcome, label: string) => void;
}

export function DisciplineJournal({
  entries,
  currentAudit,
  onAddEntry,
}: DisciplineJournalProps) {
  const [gradeFilter, setGradeFilter] = useState<"ALL" | TradeGrade>("ALL");

  const disciplinedCount = entries.filter((e) => e.followedPlan).length;
  const disciplineScore =
    entries.length > 0
      ? Math.round((disciplinedCount / entries.length) * 100)
      : 100;

  const noTradesRespected = entries.filter(
    (e) =>
      e.outcomeType === "RESPECTED_NO_TRADE" ||
      e.outcomeType === "WAITED_CONFIRMATION"
  ).length;

  const filteredEntries =
    gradeFilter === "ALL"
      ? entries
      : entries.filter((e) => e.grade === gradeFilter);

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
      {/* Cabecera Bento de Métricas Psicológicas y Disciplina */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <BentoCard
          accentTone="emerald"
          className="flex items-center justify-between"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-medium text-[#A1A1AA]">
                Índice de Disciplina Antelo
              </span>
              <InfoPopover termKey="discipline_index" align="left" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold tabular-nums text-emerald-300">
                {disciplineScore}%
              </span>
              <span className="text-xs text-[#A1A1AA]">
                ({disciplinedCount}/{entries.length} reglas cumplidas)
              </span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#A1A1AA]">
              Premia ejecutar tu plan y respetar vetos, no la suerte de un
              resultado aislado.
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/10">
            <Award className="h-7 w-7 text-emerald-300" />
          </div>
        </BentoCard>

        <BentoCard className="flex items-center justify-between">
          <div>
            <span className="text-[13px] font-medium text-[#A1A1AA]">
              Capital Salvado por Paciencia
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold tabular-nums text-[#F5F5F7]">
                {noTradesRespected}
              </span>
              <span className="text-[13px] text-emerald-300">
                trampas evitadas
              </span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#A1A1AA]">
              Operaciones NO TRADE o WAIT respetadas sin caer en
              sobre-operativa.
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.05]">
            <ShieldCheck className="h-7 w-7 text-[#F5F5F7]" />
          </div>
        </BentoCard>

        {/* Registro Rápido de la Auditoría Actual */}
        <BentoCard className="flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Registrar Decisión Actual · {currentAudit.input.ticker} (Grado{" "}
              {currentAudit.grade})
            </span>
            <p className="mt-1 text-[13px] leading-relaxed text-[#E4E4E7]">
              ¿Cómo actuaste frente al veredicto{" "}
              <strong className="text-[#F5F5F7]">{currentAudit.verdict}</strong>
              ?
            </p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onAddEntry(
                  currentAudit.verdict === "NO OPERAR (NO TRADE)"
                    ? "RESPECTED_NO_TRADE"
                    : currentAudit.verdict === "ESPERAR CONFIRMACIÓN (WAIT)"
                    ? "WAITED_CONFIRMATION"
                    : "EXECUTED_BY_PLAN",
                  currentAudit.verdict === "NO OPERAR (NO TRADE)"
                    ? "Respeté el NO TRADE"
                    : currentAudit.verdict === "ESPERAR CONFIRMACIÓN (WAIT)"
                    ? "Esperé Confirmación"
                    : "Ejecuté según Plan"
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Seguí Reglas (+)
            </button>
            <button
              type="button"
              onClick={() =>
                onAddEntry("FOMO_VIOLATION", "Entré por FOMO / Impulso")
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20"
            >
              <Flame className="h-3.5 w-3.5" />
              Violé Filtro (-)
            </button>
          </div>
        </BentoCard>
      </div>

      {/* Historial de Ideas Auditadas */}
      <BentoCard>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F7]">
              Historial de Auditorías y Hábitos Operativos
            </h2>
            <p className="text-[13px] text-[#A1A1AA]">
              Inspirado en TradeZella & Edgewonk: refuerza el proceso por encima
              del impulso
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-black/30 p-1">
            {(["ALL", "A", "B", "C", "D"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGradeFilter(g)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-all ${
                  gradeFilter === g
                    ? "bg-white/15 text-[#F5F5F7]"
                    : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                }`}
              >
                {g === "ALL" ? "Todas" : `Grado ${g}`}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {filteredEntries.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.07] bg-black/25 p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3.5">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border font-mono text-base font-bold ${gradeBadge(
                    item.grade
                  )}`}
                >
                  {item.grade}
                </span>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#F5F5F7]">
                      {item.ticker}
                    </span>
                    <span className="text-[13px] text-[#A1A1AA]">
                      · {item.strategyLabel}
                    </span>
                    <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 font-mono text-xs tabular-nums text-[#F5F5F7]">
                      R:R 1:{item.rrRatio.toFixed(2)}
                    </span>
                    <span className="text-xs text-[#A1A1AA]">{item.date}</span>
                  </div>

                  <p className="mt-1 text-[13px] leading-relaxed text-[#A1A1AA]">
                    Veredicto Antelo:{" "}
                    <span className="font-medium text-[#F5F5F7]">
                      {item.verdict}
                    </span>{" "}
                    — {item.capitalSavedOrRiskedNote}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    item.followedPlan
                      ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-400/30 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  {item.followedPlan ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  {item.userDecisionLabel}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </BentoCard>
    </div>
  );
}
