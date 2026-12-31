"use client";

import React from "react";
import { motion } from "framer-motion";
import { TradeGrade } from "@/types/trade";

interface ScoreGaugeProps {
  grade: TradeGrade;
  score: number;
  tone: "emerald" | "amber" | "coral";
}

export function ScoreGauge({ grade, score, tone }: ScoreGaugeProps) {
  const size = 126;
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * 0.76;
  const dashOffset =
    arcLength - (arcLength * Math.min(100, Math.max(0, score))) / 100;

  const palette = {
    emerald: {
      stroke: "#34D399",
      glow: "drop-shadow(0 0 12px rgba(52, 211, 153, 0.45))",
      gradeText: "text-emerald-300",
    },
    amber: {
      stroke: "#FBBF24",
      glow: "drop-shadow(0 0 12px rgba(251, 191, 36, 0.4))",
      gradeText: "text-amber-300",
    },
    coral: {
      stroke: "#FB7185",
      glow: "drop-shadow(0 0 12px rgba(251, 113, 133, 0.45))",
      gradeText: "text-rose-300",
    },
  }[tone];

  return (
    <div className="relative flex shrink-0 flex-col items-center justify-center">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="rotate-[133deg]"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.09)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          <motion.circle
            key={`${grade}-${score}`}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            initial={{ strokeDashoffset: arcLength }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            strokeLinecap="round"
            style={{ filter: palette.glow }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium uppercase tracking-[0.15em] text-[#A1A1AA]">
            Grado
          </span>
          <motion.span
            key={grade}
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className={`text-4xl font-bold tracking-tight ${palette.gradeText}`}
          >
            {grade}
          </motion.span>
          <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
            {score}/100
          </span>
        </div>
      </div>
    </div>
  );
}
