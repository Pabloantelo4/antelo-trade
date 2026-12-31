export interface EducationalTerm {
  key: string;
  title: string;
  shortTag: string;
  plainDefinition: string;
  whyItProtectsCapital: string;
  proRule: string;
}

export const EDUCATIONAL_TERMS: Record<string, EducationalTerm> = {
  rr_ratio: {
    key: "rr_ratio",
    title: "Asimetría Riesgo / Beneficio (R:R)",
    shortTag: "Matemática de Supervivencia",
    plainDefinition:
      "Mide cuántos dólares o euros potenciales puedes ganar por cada unidad que pones en riesgo si salta tu Stop Loss. Un R:R de 1:2.8 significa arriesgar 1 € para buscar 2,80 €.",
    whyItProtectsCapital:
      "Con un R:R de 1:2.5 solo necesitas acertar el 29% de tus operaciones para no perder dinero. Con un R:R inferior a 1:1, incluso acertando el 55% de las veces puedes vaciar tu cuenta tras comisiones y deslizamiento.",
    proRule: "Exige mínimo 1.8R en setups tendenciales y ≥ 2.2R en rupturas.",
  },
  htf_ltf: {
    key: "htf_ltf",
    title: "Alineación Multi-Timeframe (HTF vs. LTF)",
    shortTag: "Estructura Fractal",
    plainDefinition:
      "Compara la dirección institucional de marco temporal alto (HTF: Diario / 1H) con el gatillo táctico de marco bajo (LTF: 15M / 5M).",
    whyItProtectsCapital:
      "Operar en 5M en contra de una tendencia diaria dominante es ponerse delante de un tren institucional: la mayoría de rupturas contrarias fallan y terminan como barridos de liquidez.",
    proRule: "HTF dicta el sesgo direccional; LTF solo afina el punto exacto de entrada.",
  },
  liquidity_pools: {
    key: "liquidity_pools",
    title: "Zonas de Liquidez (EQH / EQL)",
    shortTag: "Microestructura",
    plainDefinition:
      "Máximos iguales (EQH) o mínimos iguales (EQL) donde miles de traders minoristas colocan sus órdenes de Stop Loss o entradas de ruptura obvias.",
    whyItProtectsCapital:
      "Los algoritmos institucionales necesitan contrapartida: suelen barrer esos niveles obvios antes de iniciar el movimiento real. Poner tu Stop justo detrás de mínimos iguales te convierte en la liquidez.",
    proRule: "Espera el barrido + recuperación (aceptación), nunca compres la mecha inicial.",
  },
  expected_move: {
    key: "expected_move",
    title: "Movimiento Esperado (Expected Move 1σ)",
    shortTag: "Volatilidad Implícita",
    plainDefinition:
      "Es el rango estadístico (1 desviación estándar, ~68% de probabilidad) que el mercado de opciones descuenta para el activo en la sesión o ventana overnight.",
    whyItProtectsCapital:
      "Si un activo ya consumió el 90% de su Expected Move diario y compras buscando otro +2%, estás apostando por un evento estadísticamente extremo (cola <16%) con altísimo riesgo de reversión.",
    proRule: "Evita perseguir el precio cuando ya se ha consumido >80% del rango esperado.",
  },
  invalidation: {
    key: "invalidation",
    title: "Punto de Invalidación Estructural",
    shortTag: "Control de Sesgo",
    plainDefinition:
      "El nivel exacto de precio donde tu hipótesis técnica deja de ser cierta objetivamente, independientemente de cuánto dinero quieras arriesgar.",
    whyItProtectsCapital:
      "Evita mover el Stop Loss por esperanza ('ya volverá'). Si la tesis estructural muere, salir rápido convierte un desastre potencial en un coste operativo controlado.",
    proRule: "Define primero la invalidación en el gráfico y después ajusta el número de acciones.",
  },
  vix_regime: {
    key: "vix_regime",
    title: "Régimen de Volatilidad / VIX",
    shortTag: "Filtro de Entorno",
    plainDefinition:
      "Mide la volatilidad implícita del S&P 500. Valores <18 indican mercado ordenado; 18-24 exigen cautela; >24 reflejan estrés, spreads amplios y mechas erráticas.",
    whyItProtectsCapital:
      "En regímenes de VIX alto, los Stops técnicos normales saltan por ruido antes de que el precio vaya a tu favor. Requiere reducir tamaño a la mitad o vetar setups ajustados.",
    proRule: "Con VIX > 24, reduce riesgo por operación al 0.25%-0.50% o permanece en liquidez.",
  },
  macro_risk: {
    key: "macro_risk",
    title: "Riesgo Binario Macro / Earnings",
    shortTag: "Veto de Capital",
    plainDefinition:
      "Publicaciones de alto impacto (CPI, FOMC, NFP o Resultados trimestrales) que provocan saltos instantáneos de precio sin liquidez intermedia.",
    whyItProtectsCapital:
      "Durante un anuncio binario tu Stop Loss NO está garantizado: un salto (slippage) puede ejecutarte un 3% o 8% peor de lo planeado, destruyendo semanas de gestión disciplinada.",
    proRule: "Abrir posición justo antes de CPI/FOMC no es trading cuantitativo, es azar.",
  },
  gap_overnight: {
    key: "gap_overnight",
    title: "Riesgo de Gap / 1DTE Overnight",
    shortTag: "Exposición Fuera de Hora",
    plainDefinition:
      "Riesgo de que el activo abra al día siguiente lejos del cierre previo por noticias nocturnas o flujos en futuros, saltándose tu orden de Stop Loss.",
    whyItProtectsCapital:
      "En estrategias 1DTE o cierres overnight, la única defensa real contra un gap adverso es el dimensionamiento conservador de la posición y operar solo a favor de flujo institucional.",
    proRule: "Nunca mantengas exposición overnight con riesgo estructural dudoso o eventos en Asia/Europa.",
  },
  discipline_index: {
    key: "discipline_index",
    title: "Índice de Disciplina Antelo",
    shortTag: "Psicología Cuantitativa",
    plainDefinition:
      "Porcentaje de decisiones donde ejecutaste tu plan de gestión de riesgo, incluyendo las veces que respetaste un 'NO TRADE' o esperaste confirmación ('WAIT').",
    whyItProtectsCapital:
      "Un buen trade puede perder dinero por probabilidad, pero una mala decisión indisciplinada destruye tu esperanza matemática a largo plazo. No operar un setup Grado D es una victoria financiera.",
    proRule: "Mide tu éxito semanal por ejecución de reglas (≥85%), no por el P&L de un día aislado.",
  },
};
