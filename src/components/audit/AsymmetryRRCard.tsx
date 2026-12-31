"use client";

import React from "react";
import { motion } from "framer-motion";
import { Scale, Gauge } from "lucide-react";
import { TradeAuditResult } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { InfoPopover } from "@/components/ui/InfoPopover";

interface AsymmetryRRCardProps {
  asymmetry: TradeAuditResult["asymmetry"];
}

export function AsymmetryRRCard({ asymmetry }: AsymmetryRRCardProps) {
  const totalSpan = Math.max(
    0.0001,
    asymmetry.riskPerUnit + asymmetry.rewardPerUnit
  );
  const riskWidthPct = Math.max(
    14,
    Math.min(78, Math.round((asymmetry.riskPerUnit / totalSpan) * 100))
  );
  const rewardWidthPct = 100 - riskWidthPct;

  const timingStyle =
    asymmetry.entryTiming === "ÓPTIMA"
      ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
      : asymmetry.entryTiming === "TEMPRANA"
      ? "border-amber-400/30 bg-amber-500/15 text-amber-300"
      : "border-rose-400/30 bg-rose-500/15 text-rose-300";

  const emBarPct = Math.min(
    100,
    Math.max(4, asymmetry.expectedMoveConsumedPct)
  );
  const emColor =
    asymmetry.expectedMoveConsumedPct < 65
      ? "bg-emerald-400"
      : asymmetry.expectedMoveConsumedPct < 85
      ? "bg-amber-400"
      : "bg-rose-400";

  return (
    <BentoCard delay={0.1} className="space-y-5">
      {/* Cabecera R:R */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Scale className="h-4 w-4 text-[#A1A1AA]" />
          <h3 className="text-sm font-semibold text-[#F5F5F7]">
            Evaluación del Setup y Asimetría
          </h3>
          <InfoPopover termKey="rr_ratio" />
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-xs text-[#E4E4E7]">
            {asymmetry.setupStyle}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${timingStyle}`}
          >
            Entrada {asymmetry.entryTiming}
          </span>
        </div>
      </div>

      {/* KPIs principales R:R */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-white/[0.07] bg-black/25 p-3">
          <span className="block text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            Ratio R:R
          </span>
          <span
            className={`mt-0.5 block font-mono text-xl font-bold tabular-nums ${
              asymmetry.rrRatio >= 2
                ? "text-emerald-300"
                : asymmetry.rrRatio >= 1.4
                ? "text-amber-300"
                : "text-rose-300"
            }`}
          >
            1 : {asymmetry.rrRatio.toFixed(2)}
          </span>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-black/25 p-3">
          <span className="block text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            Acierto Mín.
          </span>
          <span className="mt-0.5 block font-mono text-xl font-semibold tabular-nums text-[#F5F5F7]">
            {asymmetry.minWinRateBreakeven}%
          </span>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-black/25 p-3">
          <span className="block text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            Riesgo / Unid.
          </span>
          <span className="mt-0.5 block font-mono text-xl font-semibold tabular-nums text-rose-300">
            -${asymmetry.riskPerUnit.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Barra Horizontal Interactiva Stop Loss vs Take Profit */}
      <div>
        <div className="mb-1.5 flex items-center justify-between font-mono text-xs tabular-nums">
          <span className="text-rose-300">
            Stop Loss: -{asymmetry.riskPct}% (-1.0R)
          </span>
          <span className="text-[#A1A1AA]">Entrada</span>
          <span className="text-emerald-300">
            Take Profit: +{asymmetry.rewardPct}% (+{asymmetry.rrRatio}R)
          </span>
        </div>

        <div className="relative flex h-4 w-full overflow-hidden rounded-full border border-white/12 bg-black/40 p-0.5">
          <motion.div
            key={`risk-${riskWidthPct}`}
            initial={{ width: "50%" }}
            animate={{ width: `${riskWidthPct}%` }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-start rounded-l-full bg-gradient-to-r from-rose-500/80 to-rose-400/50 pl-2 font-mono text-[10px] font-semibold text-rose-50"
          >
            -1R
          </motion.div>

          <div className="z-10 w-1 shrink-0 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />

          <motion.div
            key={`reward-${rewardWidthPct}`}
            initial={{ width: "50%" }}
            animate={{ width: `${rewardWidthPct}%` }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-end rounded-r-full bg-gradient-to-r from-emerald-400/50 to-emerald-500/85 pr-2 font-mono text-[10px] font-semibold text-emerald-50"
          >
            +{asymmetry.rrRatio}R
          </motion.div>
        </div>

        <p className="mt-2.5 text-[13px] leading-relaxed text-[#A1A1AA]">
          {asymmetry.timingExplanation}
        </p>
      </div>

      {/* Medidor de Movimiento Esperado (Expected Move 1σ) */}
      <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Gauge className="h-4 w-4 text-[#A1A1AA]" />
            <span className="text-[13px] font-semibold text-[#F5F5F7]">
              Movimiento Esperado (Expected Move 1σ)
            </span>
            <InfoPopover termKey="expected_move" />
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-[#F5F5F7]">
            {asymmetry.expectedMoveConsumedPct}% consumido
          </span>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.1]">
          <motion.div
            key={`em-${emBarPct}`}
            initial={{ width: 0 }}
            animate={{ width: `${emBarPct}%` }}
            transition={{ duration: 0.65, ease: "easeOut" }}
            className={`h-full rounded-full ${emColor}`}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
          <span>
            Rango 1σ sesión:{" "}
            <strong className="font-mono text-[#F5F5F7] tabular-nums">
              ±${asymmetry.expectedMoveDollar.toFixed(2)}
            </strong>
          </span>
          <span>
            Recorrido libre est.:{" "}
            <strong className="font-mono text-[#F5F5F7] tabular-nums">
              ${asymmetry.remainingExpectedMoveDollar.toFixed(2)}
            </strong>
          </span>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#A1A1AA]">
          {asymmetry.expectedMoveVerdict}
        </p>
      </div>
    </BentoCard>
  );
}
