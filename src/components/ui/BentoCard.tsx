"use client";

import React from "react";
import { motion } from "framer-motion";

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  accentTone?: "none" | "emerald" | "amber" | "coral";
  delay?: number;
}

export function BentoCard({
  children,
  className = "",
  accentTone = "none",
  delay = 0,
}: BentoCardProps) {
  const accentStyles = {
    none: "border-white/[0.08]",
    emerald: "border-emerald-400/20 shadow-[0_18px_45px_-18px_rgba(16,185,129,0.18)]",
    amber: "border-amber-400/20 shadow-[0_18px_45px_-18px_rgba(245,158,11,0.16)]",
    coral: "border-rose-400/25 shadow-[0_18px_45px_-18px_rgba(244,63,94,0.2)]",
  }[accentTone];

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`bento-surface relative rounded-[22px] p-5 sm:p-6 ${accentStyles} ${className}`}
    >
      {children}
    </motion.section>
  );
}
