"use client";

import React, { useState } from "react";
import { ShieldAlert, X } from "lucide-react";

export function OnboardingBanner() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#15151A]/95 px-4 py-3.5 text-[13px] text-[#E4E4E7]">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#F5F5F7]">
            Filosofía Antelo Trade:
          </span>{" "}
          Este copiloto no predice precios ni emite señales mágicas. Evalúa
          matemáticamente tu hipótesis como un{" "}
          <span className="font-medium text-[#F5F5F7]">
            Gestor de Riesgo Cuantitativo
          </span>{" "}
          para combatir el sesgo de confirmación. Herramienta estrictamente
          educativa y de control de riesgo; no constituye asesoramiento
          financiero regulado.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Cerrar aviso de bienvenida"
        className="rounded-lg p-1 text-[#A1A1AA] hover:bg-white/10 hover:text-[#F5F5F7]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function FooterDisclaimer() {
  return (
    <footer className="mt-12 border-t border-white/[0.07] py-6 text-center text-[13px] leading-relaxed text-[#A1A1AA]">
      <div className="mx-auto max-w-4xl px-4">
        <p>
          <strong className="font-semibold text-[#F5F5F7]">
            Aviso Legal y Divulgación de Riesgo — Antelo Trade:
          </strong>{" "}
          Antelo Trade es una plataforma tecnológica de auditoría de estructuras
          de riesgo, cálculo de tamaño de posición, simulación competitiva y
          formación financiera. Ningún veredicto, calificación (A–D) ni métrica
          mostrada constituye recomendación de inversión, oferta ni
          asesoramiento financiero personalizado. Operar renta variable,
          futuros, opciones (incluyendo estrategias 1DTE/0DTE) y criptoactivos
          conlleva un riesgo sustancial de pérdida de capital.
        </p>
      </div>
    </footer>
  );
}
