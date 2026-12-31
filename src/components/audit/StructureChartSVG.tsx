"use client";

import React from "react";
import { TradeAuditResult } from "@/types/trade";

interface StructureChartSVGProps {
  audit: TradeAuditResult;
}

export function StructureChartSVG({ audit }: StructureChartSVGProps) {
  const { syntheticCandles, input, levelsAndLiquidity } = audit;
  const width = 560;
  const height = 205;
  const padLeft = 12;
  const padRight = 84;
  const padY = 18;

  const allPrices = [
    ...syntheticCandles.flatMap((c) => [c.high, c.low]),
    input.entryPrice,
    input.stopLoss,
    input.takeProfit,
    ...levelsAndLiquidity.levels.map((l) => l.price),
  ];

  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const range = Math.max(maxPrice - minPrice, input.currentPrice * 0.005);

  const toY = (price: number) => {
    const ratio = (price - minPrice) / range;
    return height - padY - ratio * (height - padY * 2);
  };

  const plotWidth = width - padLeft - padRight;
  const stepX = plotWidth / syntheticCandles.length;

  const yEntry = toY(input.entryPrice);
  const yStop = toY(input.stopLoss);
  const yTarget = toY(input.takeProfit);

  const rewardTop = Math.min(yEntry, yTarget);
  const rewardHeight = Math.abs(yTarget - yEntry);
  const riskTop = Math.min(yEntry, yStop);
  const riskHeight = Math.abs(yStop - yEntry);

  const fmt = (n: number) =>
    n >= 1000 ? n.toFixed(0) : n.toFixed(2);

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E0E13] p-2.5">
      <div className="mb-1.5 flex items-center justify-between px-1 text-[10px] text-zinc-500">
        <span className="font-medium text-zinc-400">
          Mapa Visual de Estructura · {input.ticker} ({input.timeframe})
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Zona TP
          </span>
          <span className="inline-flex items-center gap-1 text-rose-300">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" /> Zona Riesgo SL
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-44 w-full select-none"
        role="img"
        aria-label={`Gráfico estructural de niveles para ${input.ticker}`}
      >
        {/* Caja sombreada de Beneficio (TP) */}
        <rect
          x={padLeft}
          y={rewardTop}
          width={plotWidth}
          height={Math.max(2, rewardHeight)}
          fill="rgba(16, 185, 129, 0.08)"
        />

        {/* Caja sombreada de Riesgo (SL) */}
        <rect
          x={padLeft}
          y={riskTop}
          width={plotWidth}
          height={Math.max(2, riskHeight)}
          fill="rgba(244, 63, 94, 0.09)"
        />

        {/* Línea Take Profit */}
        <line
          x1={padLeft}
          y1={yTarget}
          x2={width - padRight}
          y2={yTarget}
          stroke="#34D399"
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
        <rect
          x={width - padRight + 4}
          y={yTarget - 9}
          width={76}
          height={18}
          rx={5}
          fill="rgba(16, 185, 129, 0.18)"
        />
        <text
          x={width - padRight + 10}
          y={yTarget + 3.5}
          fill="#6EE7B7"
          fontSize="10"
          fontFamily="monospace"
        >
          TP {fmt(input.takeProfit)}
        </text>

        {/* Línea Entrada */}
        <line
          x1={padLeft}
          y1={yEntry}
          x2={width - padRight}
          y2={yEntry}
          stroke="#E4E4E7"
          strokeWidth={1.2}
        />
        <rect
          x={width - padRight + 4}
          y={yEntry - 9}
          width={76}
          height={18}
          rx={5}
          fill="rgba(255, 255, 255, 0.12)"
        />
        <text
          x={width - padRight + 10}
          y={yEntry + 3.5}
          fill="#F4F4F5"
          fontSize="10"
          fontFamily="monospace"
        >
          IN {fmt(input.entryPrice)}
        </text>

        {/* Línea Stop Loss */}
        <line
          x1={padLeft}
          y1={yStop}
          x2={width - padRight}
          y2={yStop}
          stroke="#FB7185"
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
        <rect
          x={width - padRight + 4}
          y={yStop - 9}
          width={76}
          height={18}
          rx={5}
          fill="rgba(244, 63, 94, 0.2)"
        />
        <text
          x={width - padRight + 10}
          y={yStop + 3.5}
          fill="#FDA4AF"
          fontSize="10"
          fontFamily="monospace"
        >
          SL {fmt(input.stopLoss)}
        </text>

        {/* Velas Sintéticas */}
        {syntheticCandles.map((candle, idx) => {
          const cx = padLeft + idx * stepX + stepX * 0.5;
          const bullish = candle.close >= candle.open;
          const color = bullish ? "#34D399" : "#FB7185";
          const yHigh = toY(candle.high);
          const yLow = toY(candle.low);
          const yOpen = toY(candle.open);
          const yClose = toY(candle.close);
          const bodyTop = Math.min(yOpen, yClose);
          const bodyH = Math.max(2.2, Math.abs(yClose - yOpen));

          return (
            <g key={candle.time}>
              <line
                x1={cx}
                y1={yHigh}
                x2={cx}
                y2={yLow}
                stroke={color}
                strokeOpacity={0.65}
                strokeWidth={1.2}
              />
              <rect
                x={cx - Math.max(2.5, stepX * 0.28)}
                y={bodyTop}
                width={Math.max(5, stepX * 0.56)}
                height={bodyH}
                rx={1.5}
                fill={color}
                fillOpacity={bullish ? 0.88 : 0.82}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
