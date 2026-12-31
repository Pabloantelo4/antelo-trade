"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { CandlestickChart, Maximize2, Minimize2 } from "lucide-react";
import { TradeAuditResult } from "@/types/trade";
import { BentoCard } from "@/components/ui/BentoCard";
import {
  normalizeTradingViewSymbol,
  TradingViewWidget,
} from "@/components/audit/TradingViewWidget";

interface TradingViewBentoCardProps {
  audit: TradeAuditResult;
}

export function TradingViewBentoCard({ audit }: TradingViewBentoCardProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const { ticker, timeframe, entryPrice, stopLoss, takeProfit, direction } =
    audit.input;
  const tvSymbol = normalizeTradingViewSymbol(ticker);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setIsFullscreen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  return (
    <>
      <BentoCard delay={0.04} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05]">
              <CandlestickChart className="h-4 w-4 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#F5F5F7]">
                  Terminal Gráfica en Vivo · {tvSymbol}
                </h3>
                <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 font-mono text-xs text-[#E4E4E7]">
                  {timeframe}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-[#A1A1AA]">
                <span>
                  Plan {direction}: Entrada{" "}
                  <strong className="text-[#F5F5F7]">
                    ${entryPrice.toFixed(2)}
                  </strong>
                </span>
                <span className="text-rose-300">
                  SL ${stopLoss.toFixed(2)}
                </span>
                <span className="text-emerald-300">
                  TP ${takeProfit.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-white/[0.12]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-emerald-300" />
            <span>Pantalla completa</span>
          </button>
        </div>

        <TradingViewWidget
          ticker={ticker}
          timeframe={timeframe}
          fullscreen={false}
        />
      </BentoCard>

      {/* Modal Pantalla Completa con contenedor h-[80vh] sin overflow que recorte */}
      {mounted &&
        isFullscreen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md">
            <div className="w-full max-w-[1600px] rounded-2xl border border-white/15 bg-[#121217] p-4 shadow-2xl">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <CandlestickChart className="h-5 w-5 text-emerald-300" />
                  <div>
                    <h3 className="text-base font-semibold text-[#F5F5F7]">
                      Antelo Trade · Terminal {tvSymbol} ({timeframe})
                    </h3>
                    <p className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                      Entrada ${entryPrice.toFixed(2)} · Stop Loss $
                      {stopLoss.toFixed(2)} · Take Profit $
                      {takeProfit.toFixed(2)} (Pulsa ESC para salir)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-[#F5F5F7] hover:bg-white/20"
                >
                  <Minimize2 className="h-4 w-4" />
                  <span>Salir de pantalla completa</span>
                </button>
              </div>

              <TradingViewWidget
                ticker={ticker}
                timeframe={timeframe}
                fullscreen={true}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
