import {
  JournalEntry,
  LeaguePosition,
  TradeIdeaInputData,
} from "@/types/trade";

export interface PresetScenario {
  id: string;
  badge: string;
  shortTitle: string;
  subtitle: string;
  tone: "emerald" | "amber" | "coral";
  data: TradeIdeaInputData;
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: "spy-grade-a",
    badge: "Grado A · LONG",
    shortTitle: "SPY · Pullback Institucional",
    subtitle: "Continuación 1DTE / Swing con R:R 1:2.85 y flujo alineado",
    tone: "emerald",
    data: {
      id: "spy-grade-a",
      ticker: "SPY",
      assetName: "SPDR S&P 500 ETF Trust",
      direction: "LONG",
      timeframe: "15M",
      currentPrice: 598.4,
      entryPrice: 598.2,
      stopLoss: 595.4,
      takeProfit: 606.2,
      strategyMode: "OVERNIGHT_1DTE",
      thesis:
        "Recuperación limpia del VWAP anclado semanal tras barrer liquidez matinal en $596.00. Flujo diario alcista con absorción compradora institucional al cierre y estructura de mínimos crecientes en 15M.",
      htfTrend: "BULLISH",
      ltfTrend: "BULLISH",
      vixValue: 14.6,
      macroEventRisk: "NONE",
      macroEventLabel: "Sin eventos > 48h",
      overnightHold: true,
      expectedMovePct: 1.45,
      alreadyMovedPct: 0.42,
    },
  },
  {
    id: "nvda-wait",
    badge: "Grado B · WAIT",
    shortTitle: "NVDA · Ruptura en Compresión",
    subtitle: "Tesis alcista válida pero pendiente de aceptación sobre $138.50",
    tone: "amber",
    data: {
      id: "nvda-wait",
      ticker: "NVDA",
      assetName: "NVIDIA Corporation",
      direction: "LONG",
      timeframe: "15M",
      currentPrice: 137.45,
      entryPrice: 138.5,
      stopLoss: 135.9,
      takeProfit: 144.8,
      strategyMode: "BREAKOUT_ACCEPTANCE",
      thesis:
        "Triángulo ascendente de 4 sesiones bajo resistencia clave de $138.50 (máximos iguales EQH). Busco ruptura alcista hacia $144.80, pero el precio aún cotiza dentro del rango de congestión.",
      htfTrend: "BULLISH",
      ltfTrend: "RANGE",
      vixValue: 17.8,
      macroEventRisk: "MODERATE",
      macroEventLabel: "Subasta Bonos 10Y (19:00)",
      overnightHold: false,
      expectedMovePct: 3.4,
      alreadyMovedPct: 1.15,
    },
  },
  {
    id: "btc-no-trade",
    badge: "Grado D · NO TRADE",
    shortTitle: "BTC · FOMO Pre-CPI Extendido",
    subtitle: "Persecución tardía con 92% del Expected Move agotado + CPI en 1h",
    tone: "coral",
    data: {
      id: "btc-no-trade",
      ticker: "BTC-USD",
      assetName: "Bitcoin Spot / Perp",
      direction: "LONG",
      timeframe: "5M",
      currentPrice: 98450,
      entryPrice: 98500,
      stopLoss: 96100,
      takeProfit: 100400,
      strategyMode: "SWING_INTRADAY",
      thesis:
        "Vela verde grande en 5 minutos acercándose a los $99,000 psicológicos; quiero entrar rápido para no perderme la ruptura de $100k antes del dato de inflación.",
      htfTrend: "RANGE",
      ltfTrend: "BULLISH",
      vixValue: 25.4,
      macroEventRisk: "HIGH_BINARY",
      macroEventLabel: "CPI EE.UU. en 55 min",
      overnightHold: false,
      expectedMovePct: 3.6,
      alreadyMovedPct: 3.32,
    },
  },
];

export const INITIAL_JOURNAL_ENTRIES: JournalEntry[] = [
  {
    id: "j-101",
    date: "Hoy · 08:40",
    ticker: "QQQ",
    strategyLabel: "Breakout & Aceptación",
    grade: "D",
    verdict: "NO OPERAR (NO TRADE)",
    rrRatio: 0.92,
    userDecisionLabel: "Respeté el NO TRADE",
    outcomeType: "RESPECTED_NO_TRADE",
    followedPlan: true,
    capitalSavedOrRiskedNote:
      "Capital protegido: evitado barrido previo a apertura (-1.0R ahorrado)",
  },
  {
    id: "j-102",
    date: "Ayer · 16:15",
    ticker: "SPY",
    strategyLabel: "1DTE Overnight Reglas",
    grade: "A",
    verdict: "COMPRAR / LONG",
    rrRatio: 2.7,
    userDecisionLabel: "Ejecuté con Stop y Tamaño 0.75%",
    outcomeType: "EXECUTED_BY_PLAN",
    followedPlan: true,
    capitalSavedOrRiskedNote:
      "Riesgo acotado exactamente a 10,00 € en simulador · Ejecución sin desviación",
  },
  {
    id: "j-103",
    date: "29 Dic · 15:50",
    ticker: "AAPL",
    strategyLabel: "Swing / Intradía",
    grade: "B",
    verdict: "ESPERAR CONFIRMACIÓN (WAIT)",
    rrRatio: 2.35,
    userDecisionLabel: "Esperé cierre de vela 15M",
    outcomeType: "WAITED_CONFIRMATION",
    followedPlan: true,
    capitalSavedOrRiskedNote:
      "La ruptura nunca confirmó y cayó: esperar evitó una pérdida innecesaria",
  },
  {
    id: "j-104",
    date: "27 Dic · 10:05",
    ticker: "TSLA",
    strategyLabel: "Momentum / Ruptura",
    grade: "C",
    verdict: "ESPERAR CONFIRMACIÓN (WAIT)",
    rrRatio: 1.45,
    userDecisionLabel: "Entré anticipado por FOMO",
    outcomeType: "FOMO_VIOLATION",
    followedPlan: false,
    capitalSavedOrRiskedNote:
      "Violación de filtro: entrada en mecha superior sin cierre de cuerpo",
  },
  {
    id: "j-105",
    date: "26 Dic · 14:20",
    ticker: "MSFT",
    strategyLabel: "Reversión VWAP",
    grade: "A",
    verdict: "VENDER / SHORT",
    rrRatio: 2.6,
    userDecisionLabel: "Ejecuté con Stop y Tamaño 1.0%",
    outcomeType: "EXECUTED_BY_PLAN",
    followedPlan: true,
    capitalSavedOrRiskedNote:
      "Stop estructural respetado al tick sobre máximo de sesión",
  },
];

// Cartera personal del usuario (empieza limpia sin competidores falsos)
export const INITIAL_LEAGUE_POSITIONS: LeaguePosition[] = [];
