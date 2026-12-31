"use client";

import React from "react";
import { Activity, CalendarClock, MoonStar, AlertOctagon } from "lucide-react";
import { ContextFilterStatus } from "@/types/trade";
import { InfoPopover } from "@/components/ui/InfoPopover";

interface ContextDangerBarProps {
  filters: ContextFilterStatus[];
  liveSyncTime?: string | null;
}

export function ContextDangerBar({
  filters,
  liveSyncTime,
}: ContextDangerBarProps) {
  const getIcon = (id: ContextFilterStatus["id"]) => {
    switch (id) {
      case "vix":
        return Activity;
      case "macro":
        return CalendarClock;
      case "gap":
        return MoonStar;
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {filters.map((item) => {
        const Icon = getIcon(item.id);
        const styles =
          item.status === "SAFE"
            ? {
                dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]",
                card: "border-white/[0.08]",
              }
            : item.status === "CAUTION"
            ? {
                dot: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]",
                card: "border-amber-400/20",
              }
            : {
                dot: "bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.75)]",
                card: "border-rose-400/25 bg-rose-950/[0.14]",
              };

        return (
          <div
            key={item.id}
            className={`bento-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 ${styles.card}`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05]">
                <Icon className="h-4 w-4 text-[#F5F5F7]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-[#A1A1AA]">
                    {item.title}
                  </span>
                  <InfoPopover termKey={item.termKey} align="left" />
                  {item.id === "vix" && liveSyncTime && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.2 text-[10px] font-semibold text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Live
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${styles.dot}`}
                  />
                  <span className="truncate font-mono text-[13px] font-semibold tabular-nums text-[#F5F5F7]">
                    {item.valueLabel}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-[#A1A1AA]">
                  {item.detail}
                </p>
              </div>
            </div>

            {item.vetoActive && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                <AlertOctagon className="h-3.5 w-3.5" />
                Veto
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
