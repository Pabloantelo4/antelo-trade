"use client";

import React, { useState } from "react";
import { Calculator, AlertCircle, ShieldCheck } from "lucide-react";
import { TradeAuditResult } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";

interface PositionSizerCardProps {
  audit: TradeAuditResult;
  riskPercent: number;
  onRiskPercentChange: (pct: number) => void;
}

const RISK_PRESETS = [0.25, 0.5, 1.0, 2.0];

export function PositionSizerCard({
  audit,
  riskPercent,
  onRiskPercentChange,
}: PositionSizerCardProps) {
  const [accountSize, setAccountSize] = useState<number>(25000);

  const { entryPrice, stopLoss, takeProfit, ticker } = audit.input;
  const stopDistance = Math.abs(entryPrice - stopLoss);
  const rewardDistance = Math.abs(takeProfit - entryPrice);

  const maxDollarRisk = (accountSize * riskPercent) / 100;
  const rawUnits = stopDistance > 0 ? maxDollarRisk / stopDistance : 0;
  const isCrypto = ticker.includes("BTC") || ticker.includes("ETH");
  const exactUnits = isCrypto
    ? Number(rawUnits.toFixed(4))
    : Math.max(0, Math.floor(rawUnits));

  const actualDollarRisk = exactUnits * stopDistance;
  const potentialProfit = exactUnits * rewardDistance;
  const notionalExposure = exactUnits * entryPrice;
  const exposurePctOfAccount =
    accountSize > 0 ? Math.round((notionalExposure / accountSize) * 100) : 0;

  const isBlocked = audit.verdict === "NO OPERAR (NO TRADE)";

  return (
    <BentoCard delay={0.12} className="flex flex-col justify-between space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-emerald-300" />
            <h3 className="text-sm font-semibold text-[#F5F5F7]">
              Calculadora de Tamaño de Posición
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
            Stop Δ ${stopDistance.toFixed(2)}
          </span>
        </div>

        {/* Capital de la Cuenta y % Riesgo */}
        <div className="mt-3.5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A1A1AA]">
              Capital Total de la Cuenta (USD)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-[#A1A1AA]">
                $
              </span>
              <input
                type="number"
                min={100}
                step={500}
                value={accountSize}
                onChange={(e) =>
                  setAccountSize(Math.max(0, parseFloat(e.target.value) || 0))
                }
                className="w-full rounded-xl border border-white/12 bg-[#101014] py-2 pl-7 pr-3 font-mono text-sm font-semibold tabular-nums text-[#F5F5F7] focus:border-emerald-400/50 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[#A1A1AA]">
                Riesgo Máximo por Operación
              </label>
              <span
                className={`font-mono text-[13px] font-semibold tabular-nums ${
                  riskPercent > 1.5 ? "text-rose-300" : "text-emerald-300"
                }`}
              >
                {riskPercent.toFixed(2)}% (${maxDollarRisk.toFixed(0)})
              </span>
            </div>

            <input
              type="range"
              min={0.25}
              max={3.0}
              step={0.25}
              value={riskPercent}
              onChange={(e) => onRiskPercentChange(parseFloat(e.target.value))}
              className="w-full"
            />

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {RISK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onRiskPercentChange(preset)}
                  className={`rounded-lg border py-1.5 font-mono text-xs tabular-nums transition-all ${
                    riskPercent === preset
                      ? "border-white/30 bg-white/15 font-semibold text-[#F5F5F7]"
                      : "border-white/[0.08] bg-black/25 text-[#A1A1AA] hover:text-[#F5F5F7]"
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Resultado Calculado */}
      <div className="space-y-2.5">
        <div
          className={`rounded-2xl border p-3.5 ${
            isBlocked
              ? "border-rose-400/25 bg-rose-950/20"
              : "border-emerald-400/20 bg-emerald-500/[0.08]"
          }`}
        >
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            {isBlocked
              ? "Tamaño Recomendado (Veto Activo)"
              : `Tamaño Máximo Autorizado (${ticker})`}
          </span>

          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <span
              className={`font-mono text-2xl font-bold tabular-nums ${
                isBlocked ? "text-rose-300" : "text-[#F5F5F7]"
              }`}
            >
              {isBlocked
                ? "0 unidades"
                : `${exactUnits} ${isCrypto ? "unid." : "acciones"}`}
            </span>
            {!isBlocked && (
              <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                Exposición: $
                {notionalExposure.toLocaleString("en-US", {
                  maximumFractionDigits: 0,
                })}{" "}
                ({exposurePctOfAccount}%)
              </span>
            )}
          </div>

          {isBlocked && (
            <p className="mt-1 text-xs leading-relaxed text-rose-200/90">
              Cálculo teórico si ignorases el veto: {exactUnits}{" "}
              {isCrypto ? "unidades" : "acciones"} (no recomendado).
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-white/[0.07] bg-black/25 p-2.5">
            <span className="block text-xs text-[#A1A1AA]">
              Pérdida si salta SL
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-rose-300">
              -${actualDollarRisk.toFixed(2)}
            </span>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-black/25 p-2.5">
            <span className="block text-xs text-[#A1A1AA]">Beneficio a TP</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-emerald-300">
              +${potentialProfit.toFixed(2)}
            </span>
          </div>
        </div>

        {riskPercent > 1.5 ? (
          <div className="flex items-center gap-2 text-xs leading-relaxed text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Arriesgar &gt;1.5% por operación acelera el drawdown en rachas
              negativas.
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs leading-relaxed text-[#A1A1AA]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Este % ({riskPercent}%) también dimensiona tus entradas en la Liga
              Semanal.
            </span>
          </div>
        )}
      </div>
    </BentoCard>
  );
}
