import {
  CandlePoint,
  ContextFilterStatus,
  EntryTiming,
  KeyLevelItem,
  ScoreFactor,
  SetupStyle,
  TradeAuditResult,
  TradeGrade,
  TradeIdeaInputData,
  TrendState,
  VerdictAction,
} from "@/types/trade";

function formatPrice(val: number): string {
  if (val >= 1000) {
    return `$${val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${val.toFixed(2)}`;
}

const TREND_LABEL_ES: Record<TrendState, string> = {
  BULLISH: "Alcista",
  BEARISH: "Bajista",
  RANGE: "Rango / Compresión",
};

function generateSyntheticCandles(input: TradeIdeaInputData): CandlePoint[] {
  const { currentPrice, entryPrice, stopLoss, direction } = input;
  const risk = Math.max(Math.abs(entryPrice - stopLoss), currentPrice * 0.006);
  const candles: CandlePoint[] = [];
  const total = 22;

  const startOffset = direction === "LONG" ? -risk * 1.45 : risk * 1.45;
  let prevClose = currentPrice + startOffset;

  const labels = [
    "09:30", "09:45", "10:00", "10:15", "10:30", "10:45",
    "11:00", "11:15", "11:30", "11:45", "12:00", "12:15",
    "12:30", "12:45", "13:00", "13:15", "13:30", "13:45",
    "14:00", "14:15", "14:30", "Ahora",
  ];

  for (let i = 0; i < total; i++) {
    const progress = (i + 1) / total;
    const wave =
      Math.sin(i * 0.85) * risk * 0.34 + Math.cos(i * 1.4) * risk * 0.16;
    const targetTrack = currentPrice + startOffset * (1 - progress);
    const close =
      i === total - 1
        ? currentPrice
        : Number((targetTrack + wave * (1 - progress * 0.4)).toFixed(2));
    const open = Number(prevClose.toFixed(2));
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const wickSeed = ((i * 7 + 3) % 5) * 0.09 + 0.12;
    const high = Number((bodyMax + risk * wickSeed).toFixed(2));
    const low = Number((bodyMin - risk * (wickSeed * 0.85)).toFixed(2));

    candles.push({
      time: labels[i] || `T-${total - i}`,
      open,
      high,
      low,
      close,
    });
    prevClose = close;
  }

  return candles;
}

export function runQuantitativeAudit(
  input: TradeIdeaInputData
): TradeAuditResult {
  const {
    ticker,
    direction,
    timeframe,
    currentPrice,
    entryPrice,
    stopLoss,
    takeProfit,
    strategyMode,
    htfTrend,
    ltfTrend,
    vixValue,
    macroEventRisk,
    macroEventLabel,
    overnightHold,
    expectedMovePct,
    alreadyMovedPct,
  } = input;

  const isLong = direction === "LONG";

  // 1. Validación geométrica estricta de niveles
  const validGeometry = isLong
    ? stopLoss < entryPrice && takeProfit > entryPrice
    : stopLoss > entryPrice && takeProfit < entryPrice;

  const rawRisk = Math.abs(entryPrice - stopLoss);
  const rawReward = Math.abs(takeProfit - entryPrice);
  const safeRisk = rawRisk > 0 ? rawRisk : currentPrice * 0.01;
  const rrRatio = validGeometry ? Number((rawReward / safeRisk).toFixed(2)) : 0;
  const riskPct = Number(((safeRisk / Math.max(0.0001, entryPrice)) * 100).toFixed(2));
  const rewardPct = Number(((rawReward / Math.max(0.0001, entryPrice)) * 100).toFixed(2));
  const minWinRateBreakeven =
    rrRatio > 0 ? Math.round((1 / (1 + rrRatio)) * 100) : 100;

  // 2. Movimiento Esperado (1-sigma)
  const expectedMoveDollar = Number(
    (currentPrice * (expectedMovePct / 100)).toFixed(2)
  );
  const alreadyMovedDollar = Number(
    (currentPrice * (alreadyMovedPct / 100)).toFixed(2)
  );
  const remainingExpectedMoveDollar = Number(
    Math.max(0, expectedMoveDollar - alreadyMovedDollar).toFixed(2)
  );
  const expectedMoveConsumedPct = Math.min(
    135,
    Math.round((alreadyMovedPct / Math.max(0.15, expectedMovePct)) * 100)
  );
  const targetDistanceFromCurrent = Math.abs(takeProfit - currentPrice);
  const effectiveRemaining = Math.max(
    remainingExpectedMoveDollar,
    expectedMoveDollar * 0.15
  );
  const targetVsExpectedMoveRatio = Number(
    (targetDistanceFromCurrent / Math.max(0.01, effectiveRemaining)).toFixed(2)
  );

  // 3. Alineación Multi-Timeframe (HTF vs LTF objetiva + confluencia con dirección)
  const timeframesCoincide = htfTrend === ltfTrend;
  const alignmentTone: "emerald" | "amber" | "coral" = timeframesCoincide
    ? "emerald"
    : htfTrend === "RANGE" || ltfTrend === "RANGE"
    ? "amber"
    : "coral";

  const desiredTrend: TrendState = isLong ? "BULLISH" : "BEARISH";
  const htfMatchesDirection = htfTrend === desiredTrend;
  const ltfMatchesDirection = ltfTrend === desiredTrend;
  const htfOpposesDirection =
    (isLong && htfTrend === "BEARISH") || (!isLong && htfTrend === "BULLISH");
  const fullDirectionalConfluence = htfMatchesDirection && ltfMatchesDirection;

  const htfMap: Record<TradeIdeaInputData["timeframe"], string> = {
    "5M": "1H / Diario",
    "15M": "4H / Diario",
    "1H": "Diario / Semanal",
    "4H": "Diario / Semanal",
    "1D": "Semanal / Mensual",
  };
  const ltfMap: Record<TradeIdeaInputData["timeframe"], string> = {
    "5M": "5M / 1M",
    "15M": "15M / 5M",
    "1H": "1H / 15M",
    "4H": "4H / 1H",
    "1D": "Diario / 4H",
  };

  // 4. Puntuación cuantitativa paso a paso (Base 50 -> Rango 0..100)
  const factors: ScoreFactor[] = [];
  let totalScore = 50;

  // Factor A: Asimetría R:R
  if (!validGeometry) {
    factors.push({
      id: "rr",
      label: "Geometría y Asimetría R:R",
      impact: -40,
      maxPoints: 25,
      explanation:
        "Niveles incoherentes con la dirección seleccionada (Stop Loss o Take Profit invertidos respecto a la entrada).",
      status: "NEGATIVE",
    });
    totalScore -= 40;
  } else if (rrRatio >= 2.4) {
    factors.push({
      id: "rr",
      label: "Asimetría Riesgo / Beneficio",
      impact: +22,
      maxPoints: 25,
      explanation: `Ratio excelente de 1:${rrRatio}. Solo exige un ${minWinRateBreakeven}% de acierto histórico para cubrir riesgo.`,
      status: "POSITIVE",
    });
    totalScore += 22;
  } else if (rrRatio >= 1.75) {
    factors.push({
      id: "rr",
      label: "Asimetría Riesgo / Beneficio",
      impact: +12,
      maxPoints: 25,
      explanation: `Ratio aceptable de 1:${rrRatio} (breakeven ${minWinRateBreakeven}%), suficiente si hay confluencia estructural.`,
      status: "POSITIVE",
    });
    totalScore += 12;
  } else if (rrRatio >= 1.2) {
    factors.push({
      id: "rr",
      label: "Asimetría Riesgo / Beneficio",
      impact: -10,
      maxPoints: 25,
      explanation: `Ratio comprimido de 1:${rrRatio}. Deja poco margen ante deslizamiento o comisiones.`,
      status: "NEUTRAL",
    });
    totalScore -= 10;
  } else {
    factors.push({
      id: "rr",
      label: "Asimetría Riesgo / Beneficio Negativa",
      impact: -26,
      maxPoints: 25,
      explanation: `Ratio deficiente de 1:${rrRatio}. Arriesgas casi lo mismo o más de lo que aspiras a capturar.`,
      status: "NEGATIVE",
    });
    totalScore -= 26;
  }

  // Factor B: Alineación HTF vs LTF + Dirección propuesta
  if (fullDirectionalConfluence) {
    factors.push({
      id: "mtf",
      label: "Flujo Multi-Timeframe (HTF + LTF)",
      impact: +20,
      maxPoints: 20,
      explanation:
        "Flujo institucional (HTF) y estructura táctica (LTF) están alineados y empujan a favor de tu dirección.",
      status: "POSITIVE",
    });
    totalScore += 20;
  } else if (htfMatchesDirection && !ltfMatchesDirection) {
    factors.push({
      id: "mtf",
      label: "HTF Favorable / LTF en Conflicto",
      impact: +4,
      maxPoints: 20,
      explanation:
        "La tendencia mayor apoya tu tesis, pero la temporalidad baja sigue en compresión o retroceso activo.",
      status: "NEUTRAL",
    });
    totalScore += 4;
  } else if (htfOpposesDirection) {
    factors.push({
      id: "mtf",
      label: "Operación Contra-Tendencia Mayor (HTF)",
      impact: -20,
      maxPoints: 20,
      explanation: timeframesCoincide
        ? `HTF y LTF están alineadas en modo ${TREND_LABEL_ES[htfTrend]}, pero tu orden (${direction}) va directamente en contra de ambas.`
        : "Operar contra la estructura de marco alto multiplica la probabilidad de barrido de liquidez fallido.",
      status: "NEGATIVE",
    });
    totalScore -= 20;
  } else {
    factors.push({
      id: "mtf",
      label: "Régimen Lateral / Rango HTF",
      impact: -6,
      maxPoints: 20,
      explanation:
        "Marco mayor sin tendencia limpia; las rupturas tienden a revertir a la media del rango.",
      status: "NEUTRAL",
    });
    totalScore -= 6;
  }

  // Factor C: Consumo de Expected Move y Timing
  let entryTiming: EntryTiming = "ÓPTIMA";
  if (expectedMoveConsumedPct >= 82) {
    entryTiming = "TARDÍA";
    factors.push({
      id: "em",
      label: "Agotamiento de Expected Move (1σ)",
      impact: -18,
      maxPoints: 15,
      explanation: `El activo ya consumió el ${expectedMoveConsumedPct}% de su rango estadístico esperado hoy. Alta probabilidad de persecución tardía.`,
      status: "NEGATIVE",
    });
    totalScore -= 18;
  } else if (!ltfMatchesDirection && htfMatchesDirection) {
    entryTiming = "TEMPRANA";
    factors.push({
      id: "em",
      label: "Recorrido Disponible vs. Gatillo",
      impact: +4,
      maxPoints: 15,
      explanation: `Queda un ${100 - expectedMoveConsumedPct}% del rango esperado libre, pero la entrada es anticipada antes de confirmación LTF.`,
      status: "NEUTRAL",
    });
    totalScore += 4;
  } else {
    entryTiming = "ÓPTIMA";
    factors.push({
      id: "em",
      label: "Ventana de Recorrido Estadístico",
      impact: +12,
      maxPoints: 15,
      explanation: `Solo se ha consumido el ${expectedMoveConsumedPct}% del Expected Move; amplio margen hacia el objetivo sin extensión extrema.`,
      status: "POSITIVE",
    });
    totalScore += 12;
  }

  // Factor D: Entorno Macro y Volatilidad (VIX)
  if (macroEventRisk === "HIGH_BINARY") {
    factors.push({
      id: "macro",
      label: "Veto por Evento Binario Inminente",
      impact: -28,
      maxPoints: 20,
      explanation: `Evento crítico detectado (${macroEventLabel}). Riesgo severo de salto de precio (slippage) que invalida cualquier Stop técnico.`,
      status: "NEGATIVE",
    });
    totalScore -= 28;
  } else if (vixValue >= 24) {
    factors.push({
      id: "macro",
      label: "Régimen de Alta Volatilidad (VIX > 24)",
      impact: -14,
      maxPoints: 20,
      explanation: `VIX en ${vixValue.toFixed(1)}: expansión de mechas y spreads que penaliza stops ajustados.`,
      status: "NEGATIVE",
    });
    totalScore -= 14;
  } else if (
    macroEventRisk === "MODERATE" ||
    vixValue >= 19 ||
    overnightHold ||
    strategyMode === "OVERNIGHT_1DTE"
  ) {
    const isOvernight = overnightHold || strategyMode === "OVERNIGHT_1DTE";
    factors.push({
      id: "macro",
      label: isOvernight
        ? "Exposición Overnight / 1DTE"
        : "Entorno Macro Moderado",
      impact: isOvernight && htfMatchesDirection && vixValue < 19 ? +4 : -5,
      maxPoints: 20,
      explanation: isOvernight
        ? `Estrategia con riesgo de gap nocturno (VIX ${vixValue.toFixed(1)}). Exige dimensionamiento estricto sin apalancamiento excesivo.`
        : `VIX en ${vixValue.toFixed(1)} con catalizador secundario (${macroEventLabel}). Requiere ejecución paciente.`,
      status:
        isOvernight && htfMatchesDirection && vixValue < 19
          ? "POSITIVE"
          : "NEUTRAL",
    });
    totalScore += isOvernight && htfMatchesDirection && vixValue < 19 ? 4 : -5;
  } else {
    factors.push({
      id: "macro",
      label: "Entorno Macro y Volatilidad Limpios",
      impact: +10,
      maxPoints: 20,
      explanation: `VIX controlado (${vixValue.toFixed(1)}) y calendario sin eventos binarios cercanos.`,
      status: "POSITIVE",
    });
    totalScore += 10;
  }

  totalScore = Math.max(8, Math.min(96, Math.round(totalScore)));

  // 5. Determinación de Nota (A, B, C, D) y Veredicto
  const hasHardVeto =
    !validGeometry ||
    macroEventRisk === "HIGH_BINARY" ||
    rrRatio < 1.15 ||
    (htfOpposesDirection && expectedMoveConsumedPct >= 80);

  let grade: TradeGrade;
  if (hasHardVeto || totalScore < 45) {
    grade = totalScore >= 45 && hasHardVeto ? "C" : "D";
    if (!validGeometry || macroEventRisk === "HIGH_BINARY" || totalScore < 38) {
      grade = "D";
    }
  } else if (totalScore >= 80) {
    grade = "A";
  } else if (totalScore >= 63) {
    grade = "B";
  } else {
    grade = "C";
  }

  const priceNeedsTrigger =
    (isLong && entryPrice > currentPrice * 1.0025) ||
    (!isLong && entryPrice < currentPrice * 0.9975);

  const needsWaitConfirmation =
    !hasHardVeto &&
    grade !== "D" &&
    (!ltfMatchesDirection ||
      priceNeedsTrigger ||
      grade === "C" ||
      (strategyMode === "BREAKOUT_ACCEPTANCE" && !fullDirectionalConfluence));

  let verdict: VerdictAction;
  let verdictTone: "emerald" | "amber" | "coral";

  if (hasHardVeto || grade === "D") {
    verdict = "NO OPERAR (NO TRADE)";
    verdictTone = "coral";
  } else if (needsWaitConfirmation) {
    verdict = "ESPERAR CONFIRMACIÓN (WAIT)";
    verdictTone = "amber";
  } else {
    verdict = isLong ? "COMPRAR / LONG" : "VENDER / SHORT";
    verdictTone = "emerald";
  }

  // 6. Condición de disparo (WAIT) o Razón de Veto (NO TRADE)
  const triggerLevel = formatPrice(entryPrice);
  let triggerCondition: string | undefined;
  let vetoReason: string | undefined;

  if (verdict === "ESPERAR CONFIRMACIÓN (WAIT)") {
    if (isLong) {
      triggerCondition = `Esperar cierre de vela completa de ${timeframe} con aceptación real por encima de ${triggerLevel} (cuerpo cerrado + volumen superior a la media de 20 periodos), seguido de re-testeo limpio sin perder ${formatPrice(entryPrice - safeRisk * 0.25)}. No entrar en la primera mecha.`;
    } else {
      triggerCondition = `Esperar pérdida confirmada y cierre de cuerpo en ${timeframe} por debajo de ${triggerLevel} sin absorción compradora inmediata. Si solo deja mecha inferior y recupera el nivel, abortar entrada.`;
    }
  } else if (verdict === "NO OPERAR (NO TRADE)") {
    if (!validGeometry) {
      vetoReason = `Geometría inválida: en una posición ${direction}, tu Stop Loss (${formatPrice(stopLoss)}) y Take Profit (${formatPrice(takeProfit)}) están invertidos respecto a la entrada (${triggerLevel}).`;
    } else if (macroEventRisk === "HIGH_BINARY") {
      vetoReason = `Veto cuantitativo activo por evento binario inminente (${macroEventLabel}). El riesgo de gap/slippage invalida la protección real del Stop Loss.`;
    } else if (rrRatio < 1.15) {
      vetoReason = `Asimetría negativa (R:R 1:${rrRatio}). Arriesgar ${formatPrice(safeRisk)} por unidad para buscar ${formatPrice(rawReward)} destruye la esperanza matemática de la cuenta.`;
    } else {
      vetoReason = `Confluencia insuficiente (${totalScore}/100): estructura mayor en contra combinada con agotamiento del ${expectedMoveConsumedPct}% del rango esperado diario.`;
    }
  } else {
    triggerCondition = `Ejecución autorizada solo mediante orden limitada en zona ${triggerLevel} respetando tamaño máximo calculado y Stop físico inmediato en ${formatPrice(stopLoss)}.`;
  }

  // 7. Resumen titular pedagógico
  const headlineSummary =
    verdict === "NO OPERAR (NO TRADE)"
      ? `Preservación de capital prioritaria: Antelo Trade detecta asimetría desfavorable o riesgo exógeno no controlable en ${ticker}.`
      : verdict === "ESPERAR CONFIRMACIÓN (WAIT)"
      ? `Tesis direccional con mérito estructural en ${ticker}, pero entrar ahora implica anticiparse sin confirmación de aceptación en ${timeframe}.`
      : `Setup Grado ${grade} con asimetría 1:${rrRatio}, alineación fractal confirmada y riesgo acotado al milímetro en ${ticker}.`;

  // 8. Mapa de Niveles y Liquidez
  const eqhPrice = Number(
    (isLong
      ? Math.max(entryPrice, currentPrice) + rawReward * 0.62
      : stopLoss + safeRisk * 0.18
    ).toFixed(2)
  );
  const eqlPrice = Number(
    (isLong
      ? stopLoss - safeRisk * 0.16
      : Math.min(entryPrice, currentPrice) - rawReward * 0.62
    ).toFixed(2)
  );

  const rawLevels: KeyLevelItem[] = [
    {
      id: "lvl-tp",
      label: isLong
        ? "Objetivo / Resistencia Mayor (TP)"
        : "Stop Estructural Superior",
      price: isLong ? takeProfit : stopLoss,
      type: isLong ? "TARGET" : "STOP",
      note: isLong
        ? `Zona de toma de beneficios (+${rrRatio}R)`
        : "Invalidación inmediata de tesis bajista",
    },
    {
      id: "lvl-eqh",
      label: "Liquidez Compradora (EQH - Máximos Iguales)",
      price: eqhPrice,
      type: "LIQUIDITY_EQH",
      note: isLong
        ? "Imán de liquidez intermedio donde tomar parciales"
        : "Piscina de stops cortos: peligro de barrido previo (short squeeze)",
    },
    {
      id: "lvl-entry",
      label: `Zona Pivote / Entrada Planificada (${direction})`,
      price: entryPrice,
      type: "ENTRY",
      note:
        verdict === "ESPERAR CONFIRMACIÓN (WAIT)"
          ? "Nivel clave que exige aceptación con cierre de cuerpo"
          : "Punto de control de ejecución",
    },
    {
      id: "lvl-eql",
      label: "Liquidez Vendedora (EQL - Mínimos Iguales)",
      price: eqlPrice,
      type: "LIQUIDITY_EQL",
      note: isLong
        ? "Zona de stops minoristas: vigilar barrido rápido (spring)"
        : "Imán de liquidez hacia donde fluye la presión vendedora",
    },
    {
      id: "lvl-sl",
      label: isLong
        ? "Invalidación / Soporte Crítico (SL)"
        : "Objetivo / Soporte Mayor (TP)",
      price: isLong ? stopLoss : takeProfit,
      type: isLong ? "STOP" : "TARGET",
      note: isLong
        ? "Salida obligatoria sin mover el Stop (-1.0R)"
        : `Zona de cierre objetivo (+${rrRatio}R)`,
    },
  ];
  const levels: KeyLevelItem[] = [...rawLevels].sort(
    (a, b) => b.price - a.price
  );

  const marketRegime =
    expectedMoveConsumedPct >= 82
      ? "Extensión sin soporte"
      : fullDirectionalConfluence
      ? "Ruptura con aceptación"
      : "Rango / Compresión";

  // 9. Abogado del Diablo (Mínimo 3 objeciones concretas)
  const devilsRisks: TradeAuditResult["devilsAdvocate"]["risks"] = [];

  if (expectedMoveConsumedPct >= 75 || targetVsExpectedMoveRatio > 1.15) {
    devilsRisks.push({
      id: "da-em",
      title: `Objetivo exige ${targetVsExpectedMoveRatio}x el recorrido estadístico restante`,
      description: `${ticker} ya consumió el ${expectedMoveConsumedPct}% de su Expected Move diario (${formatPrice(expectedMoveDollar)}). Tu Take Profit requiere una expansión fuera de 1 desviación estándar, donde suele aparecer agotamiento institucional.`,
      severity: "HIGH",
    });
  }

  if (!fullDirectionalConfluence) {
    devilsRisks.push({
      id: "da-mtf",
      title: `Fricción direccional entre ${htfMap[timeframe]} y tu entrada en ${timeframe}`,
      description: htfOpposesDirection
        ? `Estás apostando en contra del flujo dominante de marco alto (${TREND_LABEL_ES[htfTrend]}). Históricamente, la mayoría de señales en ${timeframe} contra HTF terminan siendo simple liquidez para el próximo impulso mayor.`
        : `Aunque el marco mayor acompaña, el marco táctico (${TREND_LABEL_ES[ltfTrend]}) aún no confirma la ruptura. Entrar antes del cambio de carácter (CHoCH) te expone a quedar atrapado en mitad de un rango.`,
      severity: htfOpposesDirection ? "HIGH" : "MEDIUM",
    });
  }

  if (overnightHold || strategyMode === "OVERNIGHT_1DTE") {
    devilsRisks.push({
      id: "da-overnight",
      title:
        "Riesgo de Gap Nocturno y Decaimiento Theta (1DTE / Overnight)",
      description:
        "Durante la sesión fuera de horario (ETH), cualquier titular geopolítico o movimiento en rendimientos de bonos puede abrir el activo más allá de tu Stop Loss, generando una pérdida real mayor a -1R.",
      severity: vixValue >= 18 ? "HIGH" : "MEDIUM",
    });
  }

  if (macroEventRisk !== "NONE") {
    devilsRisks.push({
      id: "da-macro",
      title: `Exposición a catalizador exógeno: ${macroEventLabel}`,
      description:
        "Los algoritmos retiran liquidez del libro de órdenes minutos antes del anuncio, ampliando el spread y provocando barridos en ambas direcciones (whipsaw) sin respetar niveles técnicos.",
      severity: macroEventRisk === "HIGH_BINARY" ? "HIGH" : "MEDIUM",
    });
  }

  devilsRisks.push({
    id: "da-liquidity",
    title: isLong
      ? `Trampa de liquidez latente bajo ${formatPrice(stopLoss)}`
      : `Riesgo de Short Squeeze sobre ${formatPrice(stopLoss)}`,
    description: isLong
      ? `Tu Stop Loss está cerca de mínimos visibles donde se agrupan stops minoristas (${formatPrice(eqlPrice)}). Un barrido algorítmico rápido (stop hunt) antes del giro real podría sacarte si el stop no tiene respiro estructural por ATR.`
      : `Existen máximos iguales cercanos (${formatPrice(eqhPrice)}) con liquidez pendiente. Un latigazo alcista para absorber órdenes antes de caer invalidaría entradas prematuras.`,
    severity: riskPct < 0.45 ? "HIGH" : "MEDIUM",
  });

  if (devilsRisks.length < 3) {
    devilsRisks.push({
      id: "da-vix",
      title: `Sensibilidad a cambio brusco en VIX (${vixValue.toFixed(1)}) y correlación de índices`,
      description:
        "Incluso los setups Grado A tienen una tasa de fallo natural del 35%-45% cuando cambia el flujo intradía de delta en opciones 0DTE/1DTE del S&P 500. Asumir certeza invita a sobre-apalancarse.",
      severity: "MEDIUM",
    });
  }

  const exactInvalidation = isLong
    ? `La tesis alcista queda objetivamente muerta si ${ticker} marca aceptación o cierre de vela de ${timeframe} por debajo de ${formatPrice(stopLoss)} (pérdida de estructura de mínimos crecientes). Prohibido ampliar el Stop.`
    : `La tesis bajista queda objetivamente invalidada si ${ticker} recupera y cierra vela de ${timeframe} por encima de ${formatPrice(stopLoss)}, confirmando absorción de oferta.`;

  // 10. Filtros de Contexto ("Semáforo de Peligro")
  const vixStatus: ContextFilterStatus = {
    id: "vix",
    title: "Volatilidad Implícita / VIX",
    valueLabel: `VIX ${vixValue.toFixed(2)}`,
    detail:
      vixValue < 18
        ? "Régimen estable · Stops técnicos fiables"
        : vixValue < 24
        ? "Expansión moderada · Reducir tamaño un 25%"
        : "Estrés elevado · Alto ruido y mechas erráticas",
    status: vixValue < 18 ? "SAFE" : vixValue < 24 ? "CAUTION" : "DANGER",
    vetoActive: vixValue >= 28,
    termKey: "vix_regime",
  };

  const macroStatus: ContextFilterStatus = {
    id: "macro",
    title: "Riesgo Eventos Macro",
    valueLabel: macroEventLabel,
    detail:
      macroEventRisk === "NONE"
        ? "Ventana > 48h despejada de anuncios FOMC/CPI"
        : macroEventRisk === "MODERATE"
        ? "Catalizador secundario · Evitar persecución"
        : "VETO ACTIVO · Riesgo severo de slippage binario",
    status:
      macroEventRisk === "NONE"
        ? "SAFE"
        : macroEventRisk === "MODERATE"
        ? "CAUTION"
        : "DANGER",
    vetoActive: macroEventRisk === "HIGH_BINARY",
    termKey: "macro_risk",
  };

  const isOvernightMode = overnightHold || strategyMode === "OVERNIGHT_1DTE";
  const gapStatus: ContextFilterStatus = {
    id: "gap",
    title: "Riesgo de Gap / Liquidez",
    valueLabel: isOvernightMode
      ? "Exposición Overnight"
      : "Sesión RTH Líquida",
    detail: isOvernightMode
      ? vixValue >= 22
        ? "Peligro alto de gap fuera de hora con VIX alto"
        : "Stop no garantizado en apertura · Máx 0.5%-1% riesgo"
      : "Profundidad de libro óptima · Ejecución intradía",
    status: !isOvernightMode ? "SAFE" : vixValue >= 22 ? "DANGER" : "CAUTION",
    vetoActive: isOvernightMode && vixValue >= 26,
    termKey: "gap_overnight",
  };

  const setupStyle: SetupStyle =
    strategyMode === "MEAN_REVERSION"
      ? "Reversión a la Media"
      : strategyMode === "BREAKOUT_ACCEPTANCE"
      ? "Momentum / Ruptura"
      : "Continuación Estructural";

  // Comentario claro para HTF vs LTF
  const alignmentCommentary = timeframesCoincide
    ? fullDirectionalConfluence
      ? `Sincronía fractal completa: tanto ${htfMap[timeframe]} como ${ltfMap[timeframe]} confirman estructura ${TREND_LABEL_ES[htfTrend].toLowerCase()} a favor de tu idea.`
      : htfTrend === "RANGE"
      ? `Ambos marcos (${htfMap[timeframe]} y ${ltfMap[timeframe]}) coinciden en equilibrio lateral / compresión.`
      : `Ambos marcos coinciden en tendencia ${TREND_LABEL_ES[htfTrend].toLowerCase()}, pero atención: tu dirección elegida (${direction}) opera en contra de ese flujo.`
    : `Divergencia entre marcos: ${htfMap[timeframe]} mantiene sesgo ${TREND_LABEL_ES[htfTrend].toLowerCase()} mientras ${ltfMap[timeframe]} se encuentra en ${TREND_LABEL_ES[ltfTrend].toLowerCase()}.`;

  return {
    id: input.id || `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    input,
    grade,
    score: totalScore,
    verdict,
    verdictTone,
    headlineSummary,
    triggerCondition,
    vetoReason,
    scoreBreakdown: factors,
    trendAlignment: {
      htfLabel: htfMap[timeframe],
      ltfLabel: ltfMap[timeframe],
      htfState: htfTrend,
      ltfState: ltfTrend,
      isAligned: timeframesCoincide,
      alignmentTone,
      statusBadge: timeframesCoincide ? "Alineadas" : "En conflicto",
      commentary: alignmentCommentary,
    },
    levelsAndLiquidity: {
      marketRegime,
      levels,
      liquiditySummary: isLong
        ? `Liquidez descansando sobre ${formatPrice(eqhPrice)} actúa como imán alcista siempre que ${ticker} defienda el pivote ${formatPrice(entryPrice)}.`
        : `Bolsas de stops compradores bajo ${formatPrice(eqlPrice)} favorecen aceleración bajista tras perder ${formatPrice(entryPrice)}.`,
    },
    asymmetry: {
      riskPerUnit: Number(safeRisk.toFixed(2)),
      rewardPerUnit: Number(rawReward.toFixed(2)),
      riskPct,
      rewardPct,
      rrRatio,
      minWinRateBreakeven,
      entryTiming,
      setupStyle,
      timingExplanation:
        entryTiming === "ÓPTIMA"
          ? "Entrada apoyada cerca del nivel de invalidación estructural: maximiza R:R sin perseguir velas expandidas."
          : entryTiming === "TEMPRANA"
          ? "Entrada planteada antes del cierre de confirmación táctica. Paciencia evita falsos arranques."
          : "Precio extendido lejos de su valor medio hoy. Entrar aquí regala ventaja estadística al mercado.",
      expectedMoveDollar,
      remainingExpectedMoveDollar,
      expectedMoveConsumedPct,
      targetVsExpectedMoveRatio,
      expectedMoveVerdict:
        expectedMoveConsumedPct < 65
          ? `Combustible estadístico saludable (${100 - expectedMoveConsumedPct}% del rango 1σ disponible).`
          : expectedMoveConsumedPct < 85
          ? `Rango diario maduro (${expectedMoveConsumedPct}% consumido): exigir toma parcial temprana.`
          : `Alerta de agotamiento (${expectedMoveConsumedPct}% del Expected Move ya recorrido hoy).`,
    },
    devilsAdvocate: {
      risks: devilsRisks.slice(0, 4),
      exactInvalidation,
    },
    contextFilters: [vixStatus, macroStatus, gapStatus],
    syntheticCandles: generateSyntheticCandles(input),
  };
}
