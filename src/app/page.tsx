"use client";

import React, { useState, useMemo, useCallback } from "react";
import {
  INITIAL_JOURNAL_ENTRIES,
  INITIAL_LEAGUE_POSITIONS,
  PRESET_SCENARIOS,
  PresetScenario,
} from "@/data/mockScenarios";
import { runQuantitativeAudit } from "@/lib/quantEngine";
import {
  DisciplineOutcome,
  JournalEntry,
  LeaguePosition,
  LiveQuotePayload,
  TradeAuditResult,
  TradeIdeaInputData,
} from "@/types/trade";
import { AppTab, Header } from "@/components/layout/Header";
import {
  OnboardingBanner,
  FooterDisclaimer,
} from "@/components/layout/LegalDisclaimer";
import { TradeIdeaInput } from "@/components/audit/TradeIdeaInput";
import { ContextDangerBar } from "@/components/audit/ContextDangerBar";
import { HeroVerdictCard } from "@/components/audit/HeroVerdictCard";
import { TradingViewBentoCard } from "@/components/audit/TradingViewBentoCard";
import { TrendAlignmentCard } from "@/components/audit/TrendAlignmentCard";
import { LiquidityLevelsCard } from "@/components/audit/LiquidityLevelsCard";
import { AsymmetryRRCard } from "@/components/audit/AsymmetryRRCard";
import { DevilsAdvocateCard } from "@/components/audit/DevilsAdvocateCard";
import { PositionSizerCard } from "@/components/audit/PositionSizerCard";
import { DisciplineJournal } from "@/components/journal/DisciplineJournal";
import {
  calculatePositionPnlEur,
  INITIAL_WEEKLY_CAPITAL_EUR,
  WeeklyLeague,
} from "@/components/league/WeeklyLeague";

const STRATEGY_HUMAN: Record<TradeIdeaInputData["strategyMode"], string> = {
  SWING_INTRADAY: "Swing / Intradía",
  OVERNIGHT_1DTE: "1DTE Overnight Reglas",
  BREAKOUT_ACCEPTANCE: "Breakout & Aceptación",
  MEAN_REVERSION: "Reversión a la Media",
};

export default function AnteloTradeHomePage() {
  const defaultScenario = PRESET_SCENARIOS[0];

  const [activeTab, setActiveTab] = useState<AppTab>("audit");
  const [activePresetId, setActivePresetId] = useState<string | null>(
    defaultScenario.id
  );
  const [ideaInput, setIdeaInput] = useState<TradeIdeaInputData>(
    defaultScenario.data
  );
  const [auditResult, setAuditResult] = useState<TradeAuditResult>(() =>
    runQuantitativeAudit(defaultScenario.data)
  );
  const [isAuditing, setIsAuditing] = useState(false);
  const [liveSyncTime, setLiveSyncTime] = useState<string | null>(null);

  const [riskPercent, setRiskPercent] = useState<number>(1.0);

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(
    INITIAL_JOURNAL_ENTRIES
  );
  const [recentlyLoggedId, setRecentlyLoggedId] = useState<string | null>(null);

  const [leaguePositions, setLeaguePositions] = useState<LeaguePosition[]>(
    INITIAL_LEAGUE_POSITIONS
  );

  const disciplineScore = useMemo(() => {
    if (journalEntries.length === 0) return 100;
    const ok = journalEntries.filter((e) => e.followedPlan).length;
    return Math.round((ok / journalEntries.length) * 100);
  }, [journalEntries]);

  const leagueStats = useMemo(() => {
    const totalPnlEur = leaguePositions.reduce(
      (acc, pos) => acc + calculatePositionPnlEur(pos),
      0
    );
    const currentBalance = INITIAL_WEEKLY_CAPITAL_EUR + totalPnlEur;
    const returnPct = Number(
      ((totalPnlEur / INITIAL_WEEKLY_CAPITAL_EUR) * 100).toFixed(2)
    );
    return { currentBalance, returnPct };
  }, [leaguePositions]);

  const handleSelectPreset = (preset: PresetScenario) => {
    setActivePresetId(preset.id);
    setLiveSyncTime(null);
    setIdeaInput(preset.data);
    setAuditResult(runQuantitativeAudit(preset.data));
    setActiveTab("audit");
  };

  const handleLiveQuoteReceived = useCallback((quote: LiveQuotePayload) => {
    const dt = new Date(quote.updatedAt);
    const hhmm = dt.toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setLiveSyncTime(hhmm);
    setActivePresetId(null);

    setIdeaInput((prev) => {
      const updated: TradeIdeaInputData = {
        ...prev,
        ticker: quote.symbol,
        currentPrice: quote.price,
        vixValue: quote.vix,
      };
      setAuditResult(runQuantitativeAudit(updated));
      return updated;
    });
  }, []);

  const handleAuditSubmit = async (updatedInput: TradeIdeaInputData) => {
    setIsAuditing(true);
    setIdeaInput(updatedInput);
    setActivePresetId(null);

    try {
      const response = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...updatedInput,
          id: `custom-${Date.now()}`,
        }),
      });

      if (response.ok) {
        const payload = await response.json();
        if (payload?.audit) {
          setAuditResult(payload.audit);
          setIsAuditing(false);
          return;
        }
      }
    } catch {
      // Fallback directo al motor determinista en cliente
    }

    setAuditResult(
      runQuantitativeAudit({
        ...updatedInput,
        id: `custom-${Date.now()}`,
      })
    );
    setIsAuditing(false);
  };

  const handleLogDiscipline = (outcome: DisciplineOutcome, label: string) => {
    const followedPlan = outcome !== "FOMO_VIOLATION";
    const note =
      outcome === "RESPECTED_NO_TRADE"
        ? "Capital preservado al respetar el veto cuantitativo (-1.0R ahorrado)"
        : outcome === "WAITED_CONFIRMATION"
        ? "Paciencia táctica aplicada: sin persecución antes del gatillo"
        : outcome === "EXECUTED_BY_PLAN"
        ? `Ejecución limpia con Stop en $${auditResult.input.stopLoss.toFixed(2)}`
        : "Entrada impulsiva ignorando advertencias del Abogado del Diablo";

    const newEntry: JournalEntry = {
      id: `j-${Date.now()}`,
      date: "Ahora mismo",
      ticker: auditResult.input.ticker,
      strategyLabel: STRATEGY_HUMAN[auditResult.input.strategyMode],
      grade: auditResult.grade,
      verdict: auditResult.verdict,
      rrRatio: auditResult.asymmetry.rrRatio,
      userDecisionLabel: label,
      outcomeType: outcome,
      followedPlan,
      capitalSavedOrRiskedNote: note,
    };

    setJournalEntries((prev) => [newEntry, ...prev]);
    setRecentlyLoggedId(auditResult.id);
  };

  const handleSimulateInLeague = (forcedDespiteVeto = false) => {
    const { ticker, direction, entryPrice, stopLoss, takeProfit, currentPrice } =
      auditResult.input;

    const stopDist = Math.max(0.01, Math.abs(entryPrice - stopLoss));
    const maxRiskEur = Number(
      ((leagueStats.currentBalance * riskPercent) / 100).toFixed(2)
    );
    const rawUnits = maxRiskEur / stopDist;
    const units =
      entryPrice >= 1000
        ? Number(Math.max(0.0005, rawUnits).toFixed(4))
        : Number(Math.max(0.1, rawUnits).toFixed(2));

    const nowLabel = new Date().toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const newPos: LeaguePosition = {
      id: `lp-${Date.now()}`,
      openedAt: `Hoy · ${nowLabel}`,
      ticker,
      direction,
      grade: auditResult.grade,
      hadVetoWarning: forcedDespiteVeto,
      units,
      entryPrice,
      stopLoss,
      takeProfit,
      simulatedPrice: currentPrice || entryPrice,
      status: "OPEN",
      riskAmountEur: maxRiskEur,
    };

    setLeaguePositions((prev) => [newPos, ...prev]);

    if (forcedDespiteVeto) {
      handleLogDiscipline(
        "FOMO_VIOLATION",
        "Abrí en Liga ignorando Veto NO TRADE"
      );
    }

    setActiveTab("league");
  };

  const handleUpdateSimulatedPrice = (id: string, newPrice: number) => {
    setLeaguePositions((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, simulatedPrice: Number(newPrice.toFixed(2)) }
          : p
      )
    );
  };

  const handleCloseLeaguePosition = (
    id: string,
    exitPrice: number,
    reason: "TP Alcanzado" | "SL Ejecutado" | "Cierre Manual"
  ) => {
    const hhmm = new Date().toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setLeaguePositions((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              status: "CLOSED",
              exitPrice: Number(exitPrice.toFixed(2)),
              simulatedPrice: Number(exitPrice.toFixed(2)),
              closeReason: reason,
              closedAt: `Hoy · ${hhmm}`,
            }
          : p
      )
    );
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        disciplineScore={disciplineScore}
        journalCount={journalEntries.length}
        leagueReturnPct={leagueStats.returnPct}
      />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-6 sm:px-6 lg:px-8">
        <OnboardingBanner />

        {activeTab === "audit" ? (
          <div className="space-y-5">
            {/* Semáforo Compacto de Peligro / Contexto Macro & VIX */}
            <ContextDangerBar
              filters={auditResult.contextFilters}
              liveSyncTime={liveSyncTime}
            />

            {/* Layout Principal Bento Grid */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              {/* Columna Izquierda: Entrada de Idea + Calculadora */}
              <div className="space-y-5 lg:col-span-4">
                <TradeIdeaInput
                  value={ideaInput}
                  onAuditSubmit={handleAuditSubmit}
                  onLiveQuoteReceived={handleLiveQuoteReceived}
                  isAuditing={isAuditing}
                />
                <PositionSizerCard
                  audit={auditResult}
                  riskPercent={riskPercent}
                  onRiskPercentChange={setRiskPercent}
                />
              </div>

              {/* Columna Derecha: Dashboard Bento de Auditoría */}
              <div className="space-y-5 lg:col-span-8">
                {/* 1. Veredicto Principal */}
                <HeroVerdictCard
                  audit={auditResult}
                  onLogDiscipline={handleLogDiscipline}
                  onSimulateInLeague={handleSimulateInLeague}
                  recentlyLoggedId={recentlyLoggedId}
                  leagueRiskPct={riskPercent}
                />

                {/* 2. Tarjeta Bento Dedicada de Ancho Completo (2 cols) para TradingView Grande (≥500px + Fullscreen) */}
                <TradingViewBentoCard audit={auditResult} />

                {/* 3. Alineación HTF/LTF + Asimetría R:R y Expected Move */}
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                  <div className="xl:col-span-5">
                    <TrendAlignmentCard
                      alignment={auditResult.trendAlignment}
                    />
                  </div>
                  <div className="xl:col-span-7">
                    <AsymmetryRRCard asymmetry={auditResult.asymmetry} />
                  </div>
                </div>

                {/* 4. Mapa Limpio de Niveles (TP, Liquidez, Entrada, SL) + Abogado del Diablo */}
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                  <div className="xl:col-span-6">
                    <LiquidityLevelsCard audit={auditResult} />
                  </div>
                  <div className="xl:col-span-6">
                    <DevilsAdvocateCard
                      devilsAdvocate={auditResult.devilsAdvocate}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === "journal" ? (
          <DisciplineJournal
            entries={journalEntries}
            currentAudit={auditResult}
            onAddEntry={handleLogDiscipline}
          />
        ) : (
          <WeeklyLeague
            positions={leaguePositions}
            disciplineScore={disciplineScore}
            onUpdateSimulatedPrice={handleUpdateSimulatedPrice}
            onClosePosition={handleCloseLeaguePosition}
          />
        )}
      </main>

      <FooterDisclaimer />
    </div>
  );
}
