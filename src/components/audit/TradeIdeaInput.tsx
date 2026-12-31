"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  SlidersHorizontal,
  Upload,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Image as ImageIcon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  AlertCircle,
  Crosshair,
} from "lucide-react";
import {
  LiveQuotePayload,
  StrategyMode,
  TradeIdeaInputData,
  TrendState,
} from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";

interface TradeIdeaInputProps {
  value: TradeIdeaInputData;
  onAuditSubmit: (updated: TradeIdeaInputData) => void;
  onLiveQuoteReceived: (quote: LiveQuotePayload) => void;
  isAuditing?: boolean;
}

const STRATEGY_LABELS: { value: StrategyMode; label: string; tag: string }[] = [
  {
    value: "SWING_INTRADAY",
    label: "Swing / Intradía General",
    tag: "Estructura + Liquidez",
  },
  {
    value: "OVERNIGHT_1DTE",
    label: "Por Reglas (1DTE Overnight)",
    tag: "Cierre → Apertura",
  },
  {
    value: "BREAKOUT_ACCEPTANCE",
    label: "Ruptura con Aceptación",
    tag: "Anti-Fakeout",
  },
  {
    value: "MEAN_REVERSION",
    label: "Reversión a la Media (VWAP)",
    tag: "Extremos 2σ",
  },
];

function roundSmart(price: number): number {
  if (price >= 1000) return Number(price.toFixed(1));
  if (price >= 10) return Number(price.toFixed(2));
  return Number(price.toFixed(4));
}

export function TradeIdeaInput({
  value,
  onAuditSubmit,
  onLiveQuoteReceived,
  isAuditing = false,
}: TradeIdeaInputProps) {
  const [draft, setDraft] = useState<TradeIdeaInputData>(value);
  const [showContextControls, setShowContextControls] = useState(false);
  const [chartPreviewUrl, setChartPreviewUrl] = useState<string | null>(null);

  const [isSyncingQuote, setIsSyncingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [liveBadgeText, setLiveBadgeText] = useState<string | null>(null);
  const [liveChangePct, setLiveChangePct] = useState<number | null>(null);

  const userTypedTickerRef = useRef(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const syncTickerQuote = useCallback(
    async (tickerToFetch: string) => {
      const clean = tickerToFetch.trim();
      if (!clean || clean.length < 1) return;

      setIsSyncingQuote(true);
      setQuoteError(null);

      try {
        const res = await fetch(
          `/api/quote?ticker=${encodeURIComponent(clean)}`,
          { cache: "no-store" }
        );
        const data = await res.json();

        if (!res.ok) {
          setQuoteError(
            data?.error || `No se pudo sincronizar el ticker "${clean}".`
          );
          setIsSyncingQuote(false);
          return;
        }

        const quote = data as LiveQuotePayload;
        const dt = new Date(quote.updatedAt);
        const hhmm = dt.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        });

        setLiveBadgeText(`Live · ${hhmm}`);
        setLiveChangePct(quote.changePercent);

        setDraft((prev) => ({
          ...prev,
          ticker: quote.symbol,
          currentPrice: quote.price,
          vixValue: quote.vix,
        }));

        onLiveQuoteReceived(quote);
      } catch {
        setQuoteError(
          "Sin conexión con Yahoo Finance en este momento. Puedes editar el precio manualmente."
        );
      } finally {
        setIsSyncingQuote(false);
      }
    },
    [onLiveQuoteReceived]
  );

  // Debounce de 600ms al cambiar de ticker
  useEffect(() => {
    if (!userTypedTickerRef.current) return;
    const trimmed = draft.ticker.trim();
    if (!trimmed) return;

    const timer = setTimeout(() => {
      userTypedTickerRef.current = false;
      void syncTickerQuote(trimmed);
    }, 600);

    return () => clearTimeout(timer);
  }, [draft.ticker, syncTickerQuote]);

  const handleNumberChange = (field: keyof TradeIdeaInputData, raw: string) => {
    const parsed = parseFloat(raw);
    setDraft((prev) => ({
      ...prev,
      [field]: Number.isNaN(parsed) ? 0 : parsed,
    }));
  };

  // Auto-ajuste de niveles al precio Live (Entrada = Live, SL = ±1%, TP = ±2.5%)
  const handleAutoAdjustToLivePrice = () => {
    const base = draft.currentPrice;
    if (!base || base <= 0) return;

    const isLong = draft.direction === "LONG";
    const newEntry = roundSmart(base);
    const newSL = roundSmart(isLong ? base * 0.99 : base * 1.01);
    const newTP = roundSmart(isLong ? base * 1.025 : base * 0.975);

    const updated: TradeIdeaInputData = {
      ...draft,
      entryPrice: newEntry,
      stopLoss: newSL,
      takeProfit: newTP,
      overnightHold:
        draft.strategyMode === "OVERNIGHT_1DTE" ? true : draft.overnightHold,
    };

    setDraft(updated);
    onAuditSubmit(updated);
  };

  const priceDiffersFromEntry =
    draft.currentPrice > 0 &&
    Math.abs(draft.currentPrice - draft.entryPrice) / draft.currentPrice >
      0.0005;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setChartPreviewUrl(url);
    setDraft((prev) => ({ ...prev, chartImageName: file.name }));
  };

  const liveRisk = Math.abs(draft.entryPrice - draft.stopLoss);
  const liveReward = Math.abs(draft.takeProfit - draft.entryPrice);
  const liveRR = liveRisk > 0 ? (liveReward / liveRisk).toFixed(2) : "0.00";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAuditSubmit({
      ...draft,
      overnightHold:
        draft.strategyMode === "OVERNIGHT_1DTE" ? true : draft.overnightHold,
    });
  };

  return (
    <BentoCard className="flex flex-col justify-between">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Cabecera del Panel */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#A1A1AA]">
              Hipótesis Operativa
            </span>
            <h2 className="text-base font-semibold tracking-tight text-[#F5F5F7]">
              Entrada de Idea de Trading
            </h2>
          </div>
          <span className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 font-mono text-xs tabular-nums text-[#F5F5F7]">
            R:R 1:{liveRR}
          </span>
        </div>

        {/* Activo + Botón Sincronizar Precio + Dirección + Timeframe */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#A1A1AA]">
              Activo / Ticker
            </label>

            <div className="flex items-center gap-2">
              {liveBadgeText && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{liveBadgeText}</span>
                  {typeof liveChangePct === "number" && (
                    <span className="font-mono tabular-nums">
                      ({liveChangePct >= 0 ? "+" : ""}
                      {liveChangePct}%)
                    </span>
                  )}
                </span>
              )}

              <button
                type="button"
                onClick={() => void syncTickerQuote(draft.ticker)}
                disabled={isSyncingQuote || !draft.ticker.trim()}
                title="Sincronizar precio y VIX en tiempo real desde Yahoo Finance"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.1] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 text-emerald-300 ${
                    isSyncingQuote ? "animate-spin" : ""
                  }`}
                />
                <span>
                  {isSyncingQuote ? "Sincronizando..." : "Sincronizar precio"}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-5">
              <input
                type="text"
                value={draft.ticker}
                onChange={(e) => {
                  userTypedTickerRef.current = true;
                  setDraft((p) => ({
                    ...p,
                    ticker: e.target.value.toUpperCase(),
                  }));
                }}
                placeholder="SPY, NVDA, BTC..."
                className="w-full rounded-xl border border-white/12 bg-[#101014] px-3 py-2 font-mono text-sm font-semibold uppercase text-[#F5F5F7] focus:border-emerald-400/50 focus:outline-none"
              />
            </div>

            <div className="col-span-4">
              <div className="grid grid-cols-2 rounded-xl border border-white/12 bg-[#101014] p-0.5">
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, direction: "LONG" }))}
                  className={`flex items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-xs font-semibold transition-all ${
                    draft.direction === "LONG"
                      ? "border border-emerald-400/35 bg-emerald-500/20 text-emerald-300"
                      : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                  }`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Long
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({ ...p, direction: "SHORT" }))
                  }
                  className={`flex items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-xs font-semibold transition-all ${
                    draft.direction === "SHORT"
                      ? "border border-rose-400/35 bg-rose-500/20 text-rose-300"
                      : "text-[#A1A1AA] hover:text-[#F5F5F7]"
                  }`}
                >
                  <ArrowDownRight className="h-3.5 w-3.5" />
                  Short
                </button>
              </div>
            </div>

            <div className="col-span-3">
              <select
                aria-label="Timeframe"
                value={draft.timeframe}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    timeframe: e.target
                      .value as TradeIdeaInputData["timeframe"],
                  }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#101014] px-2.5 py-2 font-mono text-xs font-medium text-[#F5F5F7] focus:border-emerald-400/50 focus:outline-none"
              >
                <option value="5M">5M</option>
                <option value="15M">15M</option>
                <option value="1H">1H</option>
                <option value="4H">4H</option>
                <option value="1D">1D</option>
              </select>
            </div>
          </div>

          {quoteError && (
            <div className="flex items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-300" />
              <span>{quoteError}</span>
            </div>
          )}
        </div>

        {/* Selector de Estrategia / Modo */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A1A1AA]">
            Modo / Estrategia de Reglas
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {STRATEGY_LABELS.map((mode) => {
              const active = draft.strategyMode === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      strategyMode: mode.value,
                      overnightHold: mode.value === "OVERNIGHT_1DTE",
                    }))
                  }
                  className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all ${
                    active
                      ? "border-white/25 bg-white/[0.1] text-[#F5F5F7]"
                      : "border-white/[0.07] bg-[#101014]/80 text-[#A1A1AA] hover:border-white/15 hover:text-[#F5F5F7]"
                  }`}
                >
                  <span className="text-[13px] font-medium leading-snug">
                    {mode.label}
                  </span>
                  <span className="mt-0.5 text-xs text-[#A1A1AA]">
                    {mode.tag}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Precio Actual + Niveles Clave + Botón Auto-ajuste al Precio Live */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-[#A1A1AA]">
                Precio Actual
              </label>
              <input
                type="number"
                step="any"
                value={draft.currentPrice}
                onChange={(e) =>
                  handleNumberChange("currentPrice", e.target.value)
                }
                className="w-full rounded-xl border border-white/12 bg-[#101014] px-2.5 py-2 font-mono text-[13px] tabular-nums text-[#F5F5F7] focus:border-white/35 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#F5F5F7]">
                Entrada
              </label>
              <input
                type="number"
                step="any"
                value={draft.entryPrice}
                onChange={(e) =>
                  handleNumberChange("entryPrice", e.target.value)
                }
                className="w-full rounded-xl border border-white/15 bg-[#101014] px-2.5 py-2 font-mono text-[13px] font-semibold tabular-nums text-[#F5F5F7] focus:border-white/40 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-rose-300">
                Stop Loss
              </label>
              <input
                type="number"
                step="any"
                value={draft.stopLoss}
                onChange={(e) => handleNumberChange("stopLoss", e.target.value)}
                className="w-full rounded-xl border border-rose-400/30 bg-rose-950/25 px-2.5 py-2 font-mono text-[13px] font-semibold tabular-nums text-rose-200 focus:border-rose-400/55 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-emerald-300">
                Take Profit
              </label>
              <input
                type="number"
                step="any"
                value={draft.takeProfit}
                onChange={(e) =>
                  handleNumberChange("takeProfit", e.target.value)
                }
                className="w-full rounded-xl border border-emerald-400/30 bg-emerald-950/25 px-2.5 py-2 font-mono text-[13px] font-semibold tabular-nums text-emerald-200 focus:border-emerald-400/55 focus:outline-none"
              />
            </div>
          </div>

          {priceDiffersFromEntry && (
            <button
              type="button"
              onClick={handleAutoAdjustToLivePrice}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-200 transition-all hover:bg-emerald-500/20"
            >
              <Crosshair className="h-3.5 w-3.5 text-emerald-300" />
              <span>
                Ajustar niveles al precio Live (${draft.currentPrice}) · SL{" "}
                {draft.direction === "LONG" ? "-1%" : "+1%"} / TP{" "}
                {draft.direction === "LONG" ? "+2.5%" : "-2.5%"}
              </span>
            </button>
          )}
        </div>

        {/* Contexto / Tesis del Trader */}
        <div>
          <label className="mb-1 block text-xs font-medium text-[#A1A1AA]">
            Contexto / Tesis (¿Qué estructura objetiva estás viendo?)
          </label>
          <textarea
            rows={3}
            value={draft.thesis}
            onChange={(e) => setDraft((p) => ({ ...p, thesis: e.target.value }))}
            placeholder="Describe soporte/resistencia, barrido de liquidez, aceptación sobre VWAP..."
            className="w-full resize-none rounded-xl border border-white/12 bg-[#101014] p-3 text-[13px] leading-relaxed text-[#F5F5F7] placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
          />
        </div>

        {/* Parámetros de Estructura y Entorno */}
        <div className="rounded-xl border border-white/[0.08] bg-[#111116]">
          <button
            type="button"
            onClick={() => setShowContextControls((prev) => !prev)}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] font-medium text-[#E4E4E7] hover:text-[#F5F5F7]"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#A1A1AA]" />
              Lectura Multi-Timeframe, VIX y Eventos
            </span>
            {showContextControls ? (
              <ChevronUp className="h-4 w-4 text-[#A1A1AA]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#A1A1AA]" />
            )}
          </button>

          {showContextControls && (
            <div className="grid grid-cols-2 gap-3 border-t border-white/[0.07] p-3.5 text-xs">
              <div>
                <label className="mb-1 block text-xs text-[#A1A1AA]">
                  Tendencia HTF (Diario/1H)
                </label>
                <select
                  value={draft.htfTrend}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      htfTrend: e.target.value as TrendState,
                    }))
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#18181F] px-2.5 py-1.5 text-[13px] text-[#F5F5F7]"
                >
                  <option value="BULLISH">Alcista (HH / HL)</option>
                  <option value="BEARISH">Bajista (LH / LL)</option>
                  <option value="RANGE">Rango / Lateral</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#A1A1AA]">
                  Tendencia LTF (15M/5M)
                </label>
                <select
                  value={draft.ltfTrend}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      ltfTrend: e.target.value as TrendState,
                    }))
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#18181F] px-2.5 py-1.5 text-[13px] text-[#F5F5F7]"
                >
                  <option value="BULLISH">Alcista Confirmada</option>
                  <option value="RANGE">En Compresión / Retroceso</option>
                  <option value="BEARISH">Bajista Confirmada</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#A1A1AA]">
                  Nivel VIX Actual
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={draft.vixValue}
                  onChange={(e) =>
                    handleNumberChange("vixValue", e.target.value)
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#18181F] px-2.5 py-1.5 font-mono text-[13px] tabular-nums text-[#F5F5F7]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#A1A1AA]">
                  Riesgo Evento Macro
                </label>
                <select
                  value={draft.macroEventRisk}
                  onChange={(e) => {
                    const val = e.target
                      .value as TradeIdeaInputData["macroEventRisk"];
                    const labelMap = {
                      NONE: "Sin eventos > 48h",
                      MODERATE: "Subasta / Discurso Fed",
                      HIGH_BINARY: "CPI / FOMC / Earnings < 2h",
                    };
                    setDraft((p) => ({
                      ...p,
                      macroEventRisk: val,
                      macroEventLabel: labelMap[val],
                    }));
                  }}
                  className="w-full rounded-lg border border-white/12 bg-[#18181F] px-2.5 py-1.5 text-[13px] text-[#F5F5F7]"
                >
                  <option value="NONE">Despejado</option>
                  <option value="MODERATE">Moderado</option>
                  <option value="HIGH_BINARY">
                    Binario Crítico (CPI/FOMC)
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#A1A1AA]">
                  Expected Move 1σ (%)
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={draft.expectedMovePct}
                  onChange={(e) =>
                    handleNumberChange("expectedMovePct", e.target.value)
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#18181F] px-2.5 py-1.5 font-mono text-[13px] tabular-nums text-[#F5F5F7]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#A1A1AA]">
                  Ya movido hoy (%)
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={draft.alreadyMovedPct}
                  onChange={(e) =>
                    handleNumberChange("alreadyMovedPct", e.target.value)
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#18181F] px-2.5 py-1.5 font-mono text-[13px] tabular-nums text-[#F5F5F7]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Subida Opcional de Captura del Gráfico */}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-3.5 py-2.5 transition-colors hover:border-white/25 hover:bg-white/[0.04]">
          <div className="flex items-center gap-2.5 min-w-0">
            {chartPreviewUrl ? (
              <img
                src={chartPreviewUrl}
                alt="Vista previa captura"
                className="h-8 w-11 rounded-md border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
                <ImageIcon className="h-4 w-4 text-[#A1A1AA]" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-[#F5F5F7]">
                {draft.chartImageName
                  ? `Gráfico adjunto: ${draft.chartImageName}`
                  : "Adjuntar captura del gráfico (opcional)"}
              </p>
              <p className="text-xs text-[#A1A1AA]">
                PNG/JPG · Preparado para Vision LLM
              </p>
            </div>
          </div>
          {draft.chartImageName ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <Upload className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
          )}
          <input
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />
        </label>

        {/* Botón Principal de Auditoría */}
        <button
          type="submit"
          disabled={isAuditing}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F5F5F7] px-4 py-3 text-[13px] font-semibold text-zinc-950 shadow-md transition-all hover:bg-white active:scale-[0.99] disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4 text-zinc-900" />
          <span>
            {isAuditing
              ? "Ejecutando Filtro Anti-Sesgo..."
              : "Auditar Idea Sin Sesgo"}
          </span>
        </button>
      </form>
    </BentoCard>
  );
}
