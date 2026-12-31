"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Info, ShieldCheck, X } from "lucide-react";
import { EDUCATIONAL_TERMS } from "@/data/educationalTerms";

interface InfoPopoverProps {
  termKey: string;
  align?: "left" | "right" | "center";
}

export function InfoPopover({ termKey, align = "center" }: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const term = EDUCATIONAL_TERMS[termKey];

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const popoverWidth = 340;
    const popoverEstHeight = 290;
    const margin = 12;

    let left = rect.left + rect.width / 2 - popoverWidth / 2;
    if (align === "left") {
      left = rect.left;
    } else if (align === "right") {
      left = rect.right - popoverWidth;
    }

    // Evitar desbordes laterales en pantalla
    left = Math.max(
      margin,
      Math.min(left, window.innerWidth - popoverWidth - margin)
    );

    // Si no cabe debajo, abrir encima del botón
    let top = rect.bottom + 10;
    if (top + popoverEstHeight > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - popoverEstHeight - 10);
    }

    setCoords({ top, left });
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, updatePosition]);

  if (!term) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={`Explicación de ${term.title}`}
        title={`¿Qué es ${term.title}?`}
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
          open
            ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
            : "border-white/15 bg-white/[0.06] text-[#A1A1AA] hover:border-white/30 hover:bg-white/[0.12] hover:text-[#F5F5F7]"
        }`}
      >
        <Info className="h-3 w-3" />
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={term.title}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: 340,
            }}
            className="z-50 rounded-2xl border border-white/15 bg-[#16161B] p-4 text-left shadow-2xl ring-1 ring-black/60"
          >
            <div className="mb-2.5 flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded-full border border-white/10 bg-[#22222A] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                  {term.shortTag}
                </span>
                <h4 className="mt-1.5 text-sm font-semibold leading-snug text-[#F5F5F7]">
                  {term.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1 text-[#A1A1AA] hover:bg-white/10 hover:text-[#F5F5F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-[13px] leading-relaxed text-[#E4E4E7]">
              {term.plainDefinition}
            </p>

            <div className="mt-3 rounded-xl border border-emerald-400/25 bg-[#13231E] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Por qué protege tu cuenta</span>
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-[#E4E4E7]">
                {term.whyItProtectsCapital}
              </p>
            </div>

            <div className="mt-3 border-t border-white/10 pt-2.5 text-xs leading-relaxed text-[#A1A1AA]">
              <span className="font-semibold text-[#F5F5F7]">
                Regla Antelo:
              </span>{" "}
              {term.proRule}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
