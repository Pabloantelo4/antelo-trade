"use client";

import React, { useMemo, useState } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import {
  ArenaBotId,
  ArenaBotRow,
  ArenaEquitySnapshotRow,
} from "@/types/arena";
import { BentoCard } from "@/components/ui/BentoCard";

interface EquityCurveChartProps {
  snapshots: ArenaEquitySnapshotRow[];
  bots: ArenaBotRow[];
  selectedBot: "ALL" | ArenaBotId;
}

const BOT_STYLE: Record<
  ArenaBotId,
  { label: string; color: string; dashed?: boolean }
> = {
  bot_noise_momentum: {
    label: "Noise Momentum",
    color: "#34D399", // Esmeralda
  },
  bot_orb_rvol: {
    label: "ORB 30m + RVOL",
    color: "#38BDF8", // Sky Blue
  },
  bot_ou_reversion: {
    label: "O-U VWAP",
    color: "#A78BFA", // Violeta
  },
  bot_er_triple_barrier: {
    label: "ER + Triple Barrier",
    color: "#FBBF24", // Ámbar
  },
  bot_benchmark_hold: {
    label: "Benchmark Cesta 1/N",
    color: "#E4E4E7", // Blanco / Zinc punteado
    dashed: true,
  },
};

const ORDERED_BOTS: ArenaBotId[] = [
  "bot_noise_momentum",
  "bot_orb_rvol",
  "bot_ou_reversion",
  "bot_er_triple_barrier",
  "bot_benchmark_hold",
];

interface TimeSlice {
  timestampLabel: string;
  isoTime: string;
  values: Partial<Record<ArenaBotId, { equity: number; drawdown_pct: number }>>;
}

export function EquityCurveChart({
  snapshots,
  bots,
  selectedBot,
}: EquityCurveChartProps) {
  const [viewMode, setViewMode] = useState<"EQUITY" | "DRAWDOWN">("EQUITY");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Agrupamos snapshots por ventana de minuto / ciclo cronológico y aseguramos punto base inicial 1.000 €
  const slices = useMemo<TimeSlice[]>(() => {
    const bucketMap = new Map<string, TimeSlice>();

    const sortedSnaps = [...snapshots].sort((a, b) =>
      a.recorded_at.localeCompare(b.recorded_at)
    );

    for (const s of sortedSnaps) {
      // Agrupar por minuto ISO (YYYY-MM-DDTHH:MM) ya que los 5 bots se insertan en el mismo ciclo
      const minuteKey = s.recorded_at.slice(0, 16);
      let slice = bucketMap.get(minuteKey);
      if (!slice) {
        const dt = new Date(s.recorded_at);
        slice = {
          isoTime: s.recorded_at,
          timestampLabel: dt.toLocaleString("es-ES", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          }),
          values: {},
        };
        bucketMap.set(minuteKey, slice);
      }
      slice.values[s.bot_id] = {
        equity: s.equity,
        drawdown_pct: s.drawdown_pct,
      };
    }

    const list = Array.from(bucketMap.values());

    // Punto origen inicial en 1.000,00 € / 0.00% DD si hay < 2 snapshots para trazar trayectoria limpia desde t0
    const originValues: TimeSlice["values"] = {};
    for (const id of ORDERED_BOTS) {
      const botObj = bots.find((b) => b.bot_id === id);
      originValues[id] = {
        equity: botObj?.initial_balance ?? 1000,
        drawdown_pct: 0,
      };
    }

    if (list.length === 0) {
      const liveValues: TimeSlice["values"] = {};
      for (const id of ORDERED_BOTS) {
        const botObj = bots.find((b) => b.bot_id === id);
        liveValues[id] = {
          equity: botObj?.balance ?? 1000,
          drawdown_pct: botObj?.max_drawdown_pct ?? 0,
        };
      }
      return [
        {
          isoTime: "origin",
          timestampLabel: "Inicio (Base)",
          values: originValues,
        },
        {
          isoTime: "now",
          timestampLabel: "Actual",
          values: liveValues,
        },
      ];
    }

    if (list.length === 1) {
      return [
        {
          isoTime: "origin",
          timestampLabel: "Inicio (Base)",
          values: originValues,
        },
        ...list,
      ];
    }

    // Forward-fill en caso de que algún minuto intermedio no tuviese registro de un bot concreto
    const lastSeen: Partial<
      Record<ArenaBotId, { equity: number; drawdown_pct: number }>
    > = { ...originValues };
    for (const item of list) {
      for (const id of ORDERED_BOTS) {
        if (item.values[id]) {
          lastSeen[id] = item.values[id];
        } else if (lastSeen[id]) {
          item.values[id] = lastSeen[id];
        }
      }
    }

    return list;
  }, [snapshots, bots]);

  // Dimensiones SVG
  const width = 920;
  const height = 270;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { minVal, maxVal, yTicks } = useMemo(() => {
    const allNums: number[] = [];
    for (const sl of slices) {
      for (const id of ORDERED_BOTS) {
        const v = sl.values[id];
        if (!v) continue;
        allNums.push(viewMode === "EQUITY" ? v.equity : -Math.abs(v.drawdown_pct));
      }
    }

    if (viewMode === "EQUITY") {
      allNums.push(1000);
      let lo = Math.min(...allNums);
      let hi = Math.max(...allNums);
      if (hi - lo < 6) {
        lo -= 5;
        hi += 5;
      } else {
        const pad = (hi - lo) * 0.12;
        lo -= pad;
        hi += pad;
      }
      const step = (hi - lo) / 4;
      return {
        minVal: lo,
        maxVal: hi,
        yTicks: [lo, lo + step, lo + step * 2, lo + step * 3, hi],
      };
    } else {
      allNums.push(0);
      const lo = Math.min(-1.0, Math.min(...allNums) * 1.15);
      const hi = 0.05;
      const step = (hi - lo) / 4;
      return {
        minVal: lo,
        maxVal: hi,
        yTicks: [lo, lo + step, lo + step * 2, lo + step * 3, 0],
      };
    }
  }, [slices, viewMode]);

  const toX = (idx: number) => {
    if (slices.length <= 1) return padLeft;
    return padLeft + (idx / (slices.length - 1)) * plotW;
  };

  const toY = (val: number) => {
    const span = Math.max(1e-6, maxVal - minVal);
    const ratio = (val - minVal) / span;
    return padTop + plotH - ratio * plotH;
  };

  const activeSlice =
    hoverIdx !== null && slices[hoverIdx]
      ? slices[hoverIdx]
      : slices[slices.length - 1];

  return (
    <BentoCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-[#F5F5F7]">
            Curva Comparativa de Rendimiento vs. Benchmark 1/N
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            Evolución real desde{" "}
            <code className="font-mono">arena_equity_snapshots</code> (incluye
            balance + PnL flotante mark-to-market)
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/12 bg-[#101015] p-1">
          <button
            type="button"
            onClick={() => setViewMode("EQUITY")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
              viewMode === "EQUITY"
                ? "bg-white/15 text-[#F5F5F7]"
                : "text-[#A1A1AA] hover:text-[#F5F5F7]"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
            <span>Equity (€)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("DRAWDOWN")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
              viewMode === "DRAWDOWN"
                ? "bg-white/15 text-[#F5F5F7]"
                : "text-[#A1A1AA] hover:text-[#F5F5F7]"
            }`}
          >
            <TrendingDown className="h-3.5 w-3.5 text-rose-300" />
            <span>Drawdown (%)</span>
          </button>
        </div>
      </div>

      {/* Leyenda con valores del punto seleccionado / actual */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#101015] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {ORDERED_BOTS.map((id) => {
            const st = BOT_STYLE[id];
            const valObj = activeSlice?.values[id];
            const dimmed =
              selectedBot !== "ALL" &&
              selectedBot !== id &&
              id !== "bot_benchmark_hold";

            const formatted = valObj
              ? viewMode === "EQUITY"
                ? `${valObj.equity.toLocaleString("es-ES", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} €`
                : `-${Math.abs(valObj.drawdown_pct).toFixed(2)}%`
              : "—";

            return (
              <div
                key={id}
                className={`flex items-center gap-1.5 transition-opacity ${
                  dimmed ? "opacity-40" : "opacity-100"
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: st.dashed ? "transparent" : st.color,
                    border: st.dashed ? `2px dashed ${st.color}` : "none",
                  }}
                />
                <span className="text-[#A1A1AA]">{st.label}:</span>
                <span className="font-mono font-semibold tabular-nums text-[#F5F5F7]">
                  {formatted}
                </span>
              </div>
            );
          })}
        </div>

        <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
          {activeSlice?.timestampLabel}
        </span>
      </div>

      {/* Lienzo SVG Interactivo */}
      <div className="w-full overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#0D0D12] p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[260px] w-full min-w-[620px] select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const clamped = Math.max(padLeft, Math.min(width - padRight, relX));
            const ratio = (clamped - padLeft) / Math.max(1, plotW);
            const idx = Math.round(ratio * (slices.length - 1));
            setHoverIdx(Math.max(0, Math.min(slices.length - 1, idx)));
          }}
        >
          {/* Líneas horizontales de guía y etiquetas Y */}
          {yTicks.map((tick, i) => {
            const y = toY(tick);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#A1A1AA"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {viewMode === "EQUITY"
                    ? `${tick.toFixed(0)}€`
                    : `${tick.toFixed(2)}%`}
                </text>
              </g>
            );
          })}

          {/* Línea de referencia 1.000 € en modo Equity */}
          {viewMode === "EQUITY" && minVal <= 1000 && maxVal >= 1000 && (
            <line
              x1={padLeft}
              y1={toY(1000)}
              x2={width - padRight}
              y2={toY(1000)}
              stroke="rgba(255,255,255,0.18)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          {/* Series de cada bot + línea punteada del Benchmark */}
          {ORDERED_BOTS.map((botId) => {
            const st = BOT_STYLE[botId];
            const isFocused =
              selectedBot === "ALL" ||
              selectedBot === botId ||
              botId === "bot_benchmark_hold";

            const pts: string[] = [];
            slices.forEach((sl, idx) => {
              const v = sl.values[botId];
              if (!v) return;
              const num =
                viewMode === "EQUITY" ? v.equity : -Math.abs(v.drawdown_pct);
              pts.push(`${toX(idx).toFixed(1)},${toY(num).toFixed(1)}`);
            });

            if (pts.length === 0) return null;

            return (
              <g
                key={botId}
                opacity={isFocused ? 1 : 0.22}
                className="transition-opacity duration-200"
              >
                <polyline
                  fill="none"
                  stroke={st.color}
                  strokeWidth={
                    selectedBot === botId ? 2.8 : st.dashed ? 2.0 : 2.2
                  }
                  strokeDasharray={st.dashed ? "6 4" : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts.join(" ")}
                />
              </g>
            );
          })}

          {/* Crosshair vertical interactivo */}
          {hoverIdx !== null && slices[hoverIdx] && (
            <g>
              <line
                x1={toX(hoverIdx)}
                y1={padTop}
                x2={toX(hoverIdx)}
                y2={height - padBottom}
                stroke="rgba(255,255,255,0.3)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              {ORDERED_BOTS.map((botId) => {
                const v = slices[hoverIdx].values[botId];
                if (!v) return null;
                const num =
                  viewMode === "EQUITY" ? v.equity : -Math.abs(v.drawdown_pct);
                return (
                  <circle
                    key={botId}
                    cx={toX(hoverIdx)}
                    cy={toY(num)}
                    r={3.5}
                    fill={BOT_STYLE[botId].color}
                    stroke="#0D0D12"
                    strokeWidth={1.5}
                  />
                );
              })}
            </g>
          )}

          {/* Etiquetas eje X (Inicio, Medio, Último) */}
          {[0, Math.floor((slices.length - 1) / 2), slices.length - 1]
            .filter((v, idx, arr) => arr.indexOf(v) === idx && slices[v])
            .map((idx) => (
              <text
                key={idx}
                x={toX(idx)}
                y={height - 10}
                textAnchor={
                  idx === 0
                    ? "start"
                    : idx === slices.length - 1
                    ? "end"
                    : "middle"
                }
                fill="#A1A1AA"
                fontSize="10.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {slices[idx].timestampLabel}
              </text>
            ))}
        </svg>
      </div>
    </BentoCard>
  );
}
