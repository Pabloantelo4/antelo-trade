"use client";

import React, { useEffect, useRef } from "react";
import { TradeIdeaInputData } from "@/types/trade";

interface TradingViewWidgetProps {
  ticker: string;
  timeframe: TradeIdeaInputData["timeframe"];
  fullscreen?: boolean;
}

export function normalizeTradingViewSymbol(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!clean) return "AMEX:SPY";

  if (clean.includes(":")) return clean;

  const cryptoMap: Record<string, string> = {
    BTC: "COINBASE:BTCUSD",
    BTCUSD: "COINBASE:BTCUSD",
    "BTC-USD": "COINBASE:BTCUSD",
    ETH: "COINBASE:ETHUSD",
    ETHUSD: "COINBASE:ETHUSD",
    "ETH-USD": "COINBASE:ETHUSD",
    SOL: "COINBASE:SOLUSD",
    SOLUSD: "COINBASE:SOLUSD",
    "SOL-USD": "COINBASE:SOLUSD",
    XRP: "COINBASE:XRPUSD",
    XRPUSD: "COINBASE:XRPUSD",
    "XRP-USD": "COINBASE:XRPUSD",
  };

  if (cryptoMap[clean]) return cryptoMap[clean];

  if (clean.endsWith("-USD")) {
    const base = clean.replace("-USD", "");
    return `COINBASE:${base}USD`;
  }

  return clean;
}

function mapInterval(tf: TradeIdeaInputData["timeframe"]): string {
  switch (tf) {
    case "5M":
      return "5";
    case "15M":
      return "15";
    case "1H":
      return "60";
    case "4H":
      return "240";
    case "1D":
      return "D";
    default:
      return "15";
  }
}

export function TradingViewWidget({
  ticker,
  timeframe,
  fullscreen = false,
}: TradingViewWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tvSymbol = normalizeTradingViewSymbol(ticker);
  const tvInterval = mapInterval(timeframe);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = "";

    const widgetInner = document.createElement("div");
    widgetInner.className = "tradingview-widget-container__widget";
    widgetInner.style.height = "100%";
    widgetInner.style.width = "100%";
    container.appendChild(widgetInner);

    const script = document.createElement("script");
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      width: "100%",
      height: "100%",
      symbol: tvSymbol,
      interval: tvInterval,
      timezone: "Europe/Madrid",
      theme: "dark",
      style: "1",
      locale: "es",
      backgroundColor: "rgba(14, 14, 19, 1)",
      gridColor: "rgba(255, 255, 255, 0.04)",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: true,
      withdateranges: true,
      save_image: false,
      calendar: false,
      hide_volume: false,
      support_host: "https://www.tradingview.com",
    });

    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [tvSymbol, tvInterval, fullscreen]);

  return (
    <div
      className={`w-full rounded-2xl border border-white/[0.08] bg-[#0E0E13] ${
        fullscreen ? "h-[80vh]" : "h-[520px]"
      }`}
    >
      <div
        ref={containerRef}
        className="tradingview-widget-container"
        style={{ height: "100%", width: "100%" }}
      />
    </div>
  );
}
