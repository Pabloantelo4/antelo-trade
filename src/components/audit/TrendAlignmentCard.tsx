"use client";

import React from "react";
import { TrendingUp, TrendingDown, Minus, GitCompare } from "lucide-react";
import { TradeAuditResult, TrendState } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { InfoPopover } from "@/components/ui/InfoPopover";

interface TrendAlignmentCardProps {
  alignment: TradeAuditResult["trendAlignment"];
}

function TrendPill({ state }: { state: TrendState }) {
  if (state === "BULLISH") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
        <TrendingUp className="h-3.5 w-3.5" />
        Alcista (HH/HL)
      </span>
    );
  }
  if (state === "BEARISH") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-300">
        <TrendingDown className="h-3.5 w-3.5" />
        Bajista (LH/LL)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
      <Minus className="h-3.5 w-3.5" />
      Compresión / Rango
    </span>
  );
}

export function TrendAlignmentCard({ alignment }: TrendAlignmentCardProps) {
  const statusStyles =
    alignment.alignmentTone === "emerald"
      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
      : alignment.alignmentTone === "amber"
      ? "border-amber-400/35 bg-amber-500/15 text-amber-300"
      : "border-rose-400/35 bg-rose-500/15 text-rose-300";

  return (
    <BentoCard delay={0.05} className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <GitCompare className="h-4 w-4 text-[#A1A1AA]" />
            <h3 className="text-sm font-semibold text-[#F5F5F7]">
              Alineación HTF vs. LTF
            </h3>
            <InfoPopover termKey="htf_ltf" />
          </div>

          <span
            className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${statusStyles}`}
          >
            {alignment.statusBadge}
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-black/25 px-3.5 py-3">
            <div>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Temporalidad Alta (HTF)
              </span>
              <span className="text-[13px] font-medium text-[#F5F5F7]">
                {alignment.htfLabel}
              </span>
            </div>
            <TrendPill state={alignment.htfState} />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-black/25 px-3.5 py-3">
            <div>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Temporalidad Baja (LTF)
              </span>
              <span className="text-[13px] font-medium text-[#F5F5F7]">
                {alignment.ltfLabel}
              </span>
            </div>
            <TrendPill state={alignment.ltfState} />
          </div>
        </div>
      </div>

      <p className="mt-4 text-[13px] leading-relaxed text-[#A1A1AA]">
        {alignment.commentary}
      </p>
    </BentoCard>
  );
}
