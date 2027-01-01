export type ArenaBotId =
  | "bot_noise_momentum"
  | "bot_orb_rvol"
  | "bot_ou_reversion"
  | "bot_er_triple_barrier"
  | "bot_benchmark_hold";

export type ArenaAssetClass = "CRYPTO" | "EQUITY";

export type ArenaDirection = "LONG" | "SHORT";

export type ArenaPositionStatus = "OPEN" | "CLOSED";

export type ArenaLogAction = "OPEN" | "CLOSE" | "SKIP" | "KILL_SWITCH";

export interface QuantCandle {
  timestampMs: number;
  isoTime: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketClockInfo {
  nowIso: string;
  utcDateKey: string; // YYYY-MM-DD en UTC
  nyDateKey: string; // YYYY-MM-DD en America/New_York
  nyTimeFormatted: string; // HH:MM en America/New_York
  nyWeekday: string;
  isUsWeekday: boolean;
  holidayName: string | null;
  usClosedReason: string | null;
  isUsRegularMarketOpen: boolean; // 09:30 <= NY < 16:00 en día hábil no festivo
  isUsNewEntryAllowed: boolean; // 09:30 <= NY < 15:45 en día hábil no festivo
  shouldFlattenUsEquities: boolean; // >= 15:45 NY o fuera de sesión
}

export interface AssetMarketSeries {
  ticker: string;
  assetClass: ArenaAssetClass;
  source: "COINBASE_EXCHANGE" | "YAHOO_FINANCE";
  currentPrice: number;
  candles: QuantCandle[];
  closedCandles: QuantCandle[];
  lastCandleTimestampMs: number;
  dataAgeMinutes: number;
  isStale: boolean;
  staleReason: string | null;
  isTradeableNow: boolean;
  lastBarDateNy?: string;
}

export interface ArenaBotRow {
  bot_id: ArenaBotId;
  name: string;
  methodology: string;
  paper_reference: string;
  is_benchmark: boolean;
  is_paused: boolean;
  initial_balance: number;
  balance: number;
  peak_balance: number;
  max_drawdown_pct: number;
  daily_pnl: number;
  daily_pnl_date: string;
  trades_count: number;
  wins_count: number;
  gross_profit: number;
  gross_loss: number;
  total_fees: number;
  updated_at: string;
  // Métricas calculadas en servidor para la tabla cuantitativa
  expectancy_r?: number | null;
  live_equity?: number;
}

export interface ArenaPositionRow {
  id: string;
  bot_id: ArenaBotId;
  ticker: string;
  asset_class: ArenaAssetClass;
  direction: ArenaDirection;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  units: number;
  risk_amount: number;
  time_stop_at: string;
  status: ArenaPositionStatus;
  close_reason: string | null;
  close_price: number | null;
  gross_pnl: number;
  fees_paid: number;
  net_pnl: number;
  r_multiple: number;
  opened_at: string;
  closed_at: string | null;
}

export interface ArenaLogRow {
  id: string;
  bot_id: ArenaBotId;
  ticker: string;
  action: ArenaLogAction;
  reason: string;
  metrics: Record<string, unknown> | null;
  created_at: string;
}

export interface ArenaEquitySnapshotRow {
  id: string;
  bot_id: ArenaBotId;
  equity: number;
  drawdown_pct: number;
  recorded_at: string;
}

export interface ArenaDashboardPayload {
  storageMode: "SUPABASE_CLOUD" | "LOCAL_MEMORY";
  supabaseError: string | null;
  marketClock: MarketClockInfo;
  bots: ArenaBotRow[];
  openPositions: ArenaPositionRow[];
  recentClosedPositions: ArenaPositionRow[];
  allPositions: ArenaPositionRow[];
  logs: ArenaLogRow[];
  equitySnapshots: ArenaEquitySnapshotRow[];
  livePrices: Record<string, number>;
}
