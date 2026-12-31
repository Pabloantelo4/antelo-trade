"use client";

import React from "react";
import { Ban, Flame } from "lucide-react";
import { TradeAuditResult } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import { InfoPopover } from "@/components/ui/InfoPopover";

interface DevilsAdvocateCardProps {
  devilsAdvocate: TradeAuditResult["devilsAdvocate"];
}

export function DevilsAdvocateCard({
  devilsAdvocate,
}: DevilsAdvocateCardProps) {
  return (
    <BentoCard
      accentTone="coral"
      delay={0.14}
      className="border-rose-400/25 bg-gradient-to-b from-rose-950/[0.18] to-[#15151A]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-400/15 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/15">
            <Flame className="h-4 w-4 text-rose-300" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.15em] text-rose-300">
              Filtro Anti-Sesgo Obligatorio
            </span>
            <h3 className="text-sm font-semibold text-[#F5F5F7]">
              Abogado del Diablo — Por qué NO tomar este trade
            </h3>
          </div>
        </div>
        <span className="rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-200">
          {devilsAdvocate.risks.length} vulnerabilidades
        </span>
      </div>

      {/* Lista de al menos 3 riesgos concretos */}
      <div className="mt-4 space-y-3">
        {devilsAdvocate.risks.map((risk, idx) => (
          <div
            key={risk.id}
            className="rounded-2xl border border-white/[0.08] bg-black/30 p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/20 font-mono text-xs font-bold text-rose-300">
                  {idx + 1}
                </span>
                <h4 className="text-[13px] font-semibold text-[#F5F5F7]">
                  {risk.title}
                </h4>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                  risk.severity === "HIGH"
                    ? "border-rose-400/35 bg-rose-500/15 text-rose-300"
                    : "border-amber-400/35 bg-amber-500/15 text-amber-300"
                }`}
              >
                {risk.severity === "HIGH" ? "Crítico" : "Cautela"}
              </span>
            </div>
            <p className="mt-1.5 pl-7 text-[13px] leading-relaxed text-[#E4E4E7]">
              {risk.description}
            </p>
          </div>
        ))}
      </div>

      {/* Invalidación Exacta */}
      <div className="mt-4 rounded-2xl border border-rose-400/35 bg-rose-500/[0.11] p-4">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-rose-200">
          <Ban className="h-4 w-4 shrink-0 text-rose-300" />
          <span>Invalidación Exacta de la Hipótesis</span>
          <InfoPopover termKey="invalidation" align="left" />
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#F5F5F7]">
          {devilsAdvocate.exactInvalidation}
        </p>
      </div>
    </BentoCard>
  );
}
