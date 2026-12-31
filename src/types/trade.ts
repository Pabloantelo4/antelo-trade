export type TradeGrade = "A" | "B" | "C" | "D";

export type VerdictAction =
  | "COMPRAR / LONG"
  | "VENDER / SHORT"
  | "ESPERAR CONFIRMACIÓN (WAIT)"
  | "NO OPERAR (NO TRADE)";

export type TradeDirection = "LONG" | "SHORT";

export type StrategyMode =
  | "SWING_INTRADAY"
  | "OVERNIGHT_1DTE"
  | "BREAKOUT_ACCEPTANCE"
  | "MEAN_REVERSION";

export type TrendState = "BULLISH" | "BEARISH" | "RANGE";

export type RiskLevel = "SAFE" | "CAUTION" | "DANGER";

export type EntryTiming = "TEMPRANA" | "ÓPTIMA" | "TARDÍA";

export type SetupStyle =
  | "Momentum / Ruptura"
  | "Reversión a la Media"
  | "Continuación Estructural";

export interface TradeIdeaInputData {
  id?: string;
  ticker: string;
  assetName?: string;
  direction: TradeDirection;
  timeframe: "5M" | "15M" | "1H" | "4H" | "1D";
  currentPrice: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  strategyMode: StrategyMode;
  thesis: string;
  htfTrend: TrendState;
  ltfTrend: TrendState;
  vixValue: number;
  macroEventRisk: "NONE" | "MODERATE" | "HIGH_BINARY";
  macroEventLabel: string;
  overnightHold: boolean;
  expectedMovePct: number;
  alreadyMovedPct: number;
  chartImageName?: string;
}

export interface KeyLevelItem {
  id: string;
  label: string;
  price: number;
  type:
    | "RESISTANCE"
    | "SUPPORT"
    | "LIQUIDITY_EQH"
    | "LIQUIDITY_EQL"
    | "ENTRY"
    | "STOP"
    | "TARGET";
  note: string;
}

export interface ScoreFactor {
  id: string;
  label: string;
  impact: number;
  maxPoints: number;
  explanation: string;
  status: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
}

export interface ContextFilterStatus {
  id: "vix" | "macro" | "gap";
  title: string;
  valueLabel: string;
  detail: string;
  status: RiskLevel;
  vetoActive: boolean;
  termKey: string;
}

export interface CandlePoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface TradeAuditResult {
  id: string;
  timestamp: string;
  input: TradeIdeaInputData;
  grade: TradeGrade;
  score: number;
  verdict: VerdictAction;
  verdictTone: "emerald" | "amber" | "coral";
  headlineSummary: string;
  triggerCondition?: string;
  vetoReason?: string;
  scoreBreakdown: ScoreFactor[];
  trendAlignment: {
    htfLabel: string;
    ltfLabel: string;
    htfState: TrendState;
    ltfState: TrendState;
    isAligned: boolean;
    alignmentTone: "emerald" | "amber" | "coral";
    statusBadge: "Alineadas" | "En conflicto";
    commentary: string;
  };
  levelsAndLiquidity: {
    marketRegime:
      | "Ruptura con aceptación"
      | "Rango / Compresión"
      | "Extensión sin soporte";
    levels: KeyLevelItem[];
    liquiditySummary: string;
  };
  asymmetry: {
    riskPerUnit: number;
    rewardPerUnit: number;
    riskPct: number;
    rewardPct: number;
    rrRatio: number;
    minWinRateBreakeven: number;
    entryTiming: EntryTiming;
    setupStyle: SetupStyle;
    timingExplanation: string;
    expectedMoveDollar: number;
    remainingExpectedMoveDollar: number;
    expectedMoveConsumedPct: number;
    targetVsExpectedMoveRatio: number;
    expectedMoveVerdict: string;
  };
  devilsAdvocate: {
    risks: {
      id: string;
      title: string;
      description: string;
      severity: "HIGH" | "MEDIUM";
    }[];
    exactInvalidation: string;
  };
  contextFilters: ContextFilterStatus[];
  syntheticCandles: CandlePoint[];
}

export type DisciplineOutcome =
  | "RESPECTED_NO_TRADE"
  | "WAITED_CONFIRMATION"
  | "EXECUTED_BY_PLAN"
  | "FOMO_VIOLATION";

export interface JournalEntry {
  id: string;
  date: string;
  ticker: string;
  strategyLabel: string;
  grade: TradeGrade;
  verdict: VerdictAction;
  rrRatio: number;
  userDecisionLabel: string;
  outcomeType: DisciplineOutcome;
  followedPlan: boolean;
  capitalSavedOrRiskedNote: string;
}

export interface LiveQuotePayload {
  symbol: string;
  price: number;
  changePercent: number;
  vix: number;
  updatedAt: string;
}

export interface LeaguePosition {
  id: string;
  openedAt: string;
  closedAt?: string;
  ticker: string;
  direction: TradeDirection;
  grade: TradeGrade;
  hadVetoWarning?: boolean;
  units: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  simulatedPrice: number;
  exitPrice?: number;
  status: "OPEN" | "CLOSED";
  closeReason?: "TP Alcanzado" | "SL Ejecutado" | "Cierre Manual";
  riskAmountEur: number;
}

export interface LeaderboardTrader {
  id: string;
  name: string;
  handle: string;
  isCurrentUser?: boolean;
  isBotAntelo?: boolean;
  weeklyReturnPct: number;
  tradesCount: number;
  disciplineScore: number;
  balanceEur: number;
}

/* =========================================================
 * SUPABASE / BOT ANTELO 24/7 TYPES
 * ========================================================= */
export interface BotStateRow {
  id: number;
  balance_eur: number;
  initial_capital_eur: number;
  last_run_at: string | null;
  discipline_count: number;
}

export type BotTradeStatus = "OPEN" | "CLOSED_TP" | "CLOSED_SL";

export interface BotTradeRow {
  id: string;
  ticker: string;
  direction: TradeDirection;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  size_eur: number;
  status: BotTradeStatus;
  pnl_eur: number;
  grade: TradeGrade;
  opened_at: string;
  closed_at: string | null;
}

export type BotLogAction = "OPEN" | "CLOSE" | "SKIP";

export interface BotLogRow {
  id: string;
  ticker: string;
  action: BotLogAction;
  message: string;
  created_at: string;
}

export interface BotDashboardPayload {
  storageMode: "SUPABASE_CLOUD" | "LOCAL_MEMORY";
  supabaseError?: string | null;
  state: BotStateRow;
  openTrades: BotTradeRow[];
  closedTradesCount: number;
  totalTradesCount: number;
  logs: BotLogRow[];
}
