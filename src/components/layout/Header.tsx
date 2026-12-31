"use client";

import React from "react";
import {
  Shield,
  Award,
  BookOpen,
  LayoutGrid,
  Sparkles,
  Trophy,
} from "lucide-react";
import { PRESET_SCENARIOS, PresetScenario } from "@/data/mockScenarios";
import { InfoPopover } from "@/components/ui/InfoPopover";

export type AppTab = "audit" | "journal" | "league";

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activePresetId: string | null;
  onSelectPreset: (preset: PresetScenario) => void;
  disciplineScore: number;
  journalCount: number;
  leagueReturnPct: number;
}

export function Header({
  activeTab,
  onTabChange,
  activePresetId,
  onSelectPreset,
  disciplineScore,
  journalCount,
  leagueReturnPct,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0B0E]/85 backdrop-blur-2xl">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Marca Antelo Trade */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/12 bg-gradient-to-b from-white/[0.14] to-white/[0.04] shadow-inner">
              <Shield className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight text-[#F5F5F7]">
                  Antelo Trade
                </span>
                <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-widest text-[#A1A1AA]">
                  Risk Copilot
                </span>
              </div>
              <p className="text-[13px] text-[#A1A1AA]">
                Auditoría cuantitativa anti-sesgo y preservación de capital
              </p>
            </div>
          </div>

          {/* Selector Central de Vista + Índice de Disciplina */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#16161A] px-3.5 py-1.5">
              <Award className="h-4 w-4 text-emerald-300" />
              <span className="text-[13px] text-[#A1A1AA]">Disciplina:</span>
              <span className="font-mono text-[13px] font-semibold tabular-nums text-emerald-300">
                {disciplineScore}%
              </span>
              <InfoPopover termKey="discipline_index" align="right" />
            </div>

            <nav
              aria-label="Vistas principales"
              className="inline-flex flex-wrap rounded-2xl border border-white/[0.09] bg-[#141418] p-1"
            >
              <button
                type="button"
                onClick={() => onTabChange("audit")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                  activeTab === "audit"
                    ? "bg-white/[0.14] text-[#F5F5F7] shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Auditoría Bento</span>
              </button>

              <button
                type="button"
                onClick={() => onTabChange("journal")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                  activeTab === "journal"
                    ? "bg-white/[0.14] text-[#F5F5F7] shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Diario de Disciplina</span>
                <span className="ml-0.5 rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#F5F5F7]">
                  {journalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onTabChange("league")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                  activeTab === "league"
                    ? "bg-white/[0.14] text-[#F5F5F7] shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                }`}
              >
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                <span>Liga Semanal</span>
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    leagueReturnPct >= 0
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {leagueReturnPct >= 0 ? "+" : ""}
                  {leagueReturnPct.toFixed(2)}%
                </span>
              </button>
            </nav>
          </div>
        </div>

        {/* Barra de Casos Precargados Interactivos */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA]">
            <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" />
            Casos precargados:
          </span>
          {PRESET_SCENARIOS.map((preset) => {
            const isSelected = activePresetId === preset.id && activeTab === "audit";
            const dotColor =
              preset.tone === "emerald"
                ? "bg-emerald-400"
                : preset.tone === "amber"
                ? "bg-amber-400"
                : "bg-rose-400";

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`group inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[13px] transition-all ${
                  isSelected
                    ? "border-white/25 bg-white/[0.12] text-[#F5F5F7] shadow-sm"
                    : "border-white/[0.08] bg-[#16161A]/80 text-[#A1A1AA] hover:border-white/20 hover:bg-white/[0.06] hover:text-[#F5F5F7]"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                <span className="font-medium">{preset.shortTitle}</span>
                <span className="hidden sm:inline text-xs text-[#A1A1AA]">
                  · {preset.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
