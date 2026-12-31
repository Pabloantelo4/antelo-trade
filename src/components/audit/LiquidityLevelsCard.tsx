"use client";

import React from "react";
import { Layers } from "lucide-react";
import { KeyLevelItem, TradeAuditResult } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { InfoPopover } from "@/components/ui/InfoPopover";

interface LiquidityLevelsCardProps {
  audit: TradeAuditResult;
}

export function LiquidityLevelsCard({ audit }: LiquidityLevelsCardProps) {
  const { levelsAndLiquidity } = audit;

  const badgeForType = (type: KeyLevelItem["type"]) => {
    switch (type) {
      case "TARGET":
        return "border-emerald-400/30 bg-emerald-500/12 text-emerald-300";
      case "STOP":
        return "border-rose-400/30 bg-rose-500/12 text-rose-300";
      case "ENTRY":
        return "border-white/25 bg-white/10 text-[#F5F5F7]";
      case "LIQUIDITY_EQH":
      case "LIQUIDITY_EQL":
        return "border-amber-400/30 bg-amber-500/12 text-amber-300";
      default:
        return "border-white/10 bg-white/5 text-[#E4E4E7]";
    }
  };

  const tagTextForType = (type: KeyLevelItem["type"]) => {
    switch (type) {
      case "TARGET":
        return "TP";
      case "STOP":
        return "SL";
      case "ENTRY":
        return "Entrada";
      case "LIQUIDITY_EQH":
        return "Liquidez EQH";
      case "LIQUIDITY_EQL":
        return "Liquidez EQL";
      default:
        return "Nivel";
    }
  };

  return (
    <BentoCard delay={0.08} className="flex h-full flex-col justify-between space-y-4">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-[#A1A1AA]" />
            <h3 className="text-sm font-semibold text-[#F5F5F7]">
              Mapa de Niveles y Liquidez
            </h3>
            <InfoPopover termKey="liquidity_pools" />
          </div>

          <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-xs font-medium text-[#F5F5F7]">
            {levelsAndLiquidity.marketRegime}
          </span>
        </div>

        {/* Lista limpia de TP, Liquidez (EQH/EQL), Entrada y SL */}
        <div className="space-y-2.5">
          {levelsAndLiquidity.levels.map((lvl) => (
            <div
              key={lvl.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${badgeForType(
                      lvl.type
                    )}`}
                  >
                    {tagTextForType(lvl.type)}
                  </span>
                  <span className="truncate text-[13px] font-medium text-[#F5F5F7]">
                    {lvl.label}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-[#A1A1AA]">
                  {lvl.note}
                </p>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#F5F5F7]">
                $
                {lvl.price.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="border-t border-white/[0.06] pt-3 text-[13px] leading-relaxed text-[#A1A1AA]">
        {levelsAndLiquidity.liquiditySummary}
      </p>
    </BentoCard>
  );
}
