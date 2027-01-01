-- =========================================================================
-- ANTELO TRADE — ESQUEMA SUPABASE: ARENA CUANTITATIVA DE DAYTRADING 24/7
-- Tablas reales: arena_bots, arena_positions, arena_logs, arena_equity_snapshots
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Clasificación y estado acumulado de los 4 Bots Cuantitativos + 1 Benchmark
CREATE TABLE IF NOT EXISTS public.arena_bots (
  bot_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  methodology TEXT NOT NULL,
  paper_reference TEXT NOT NULL,
  is_benchmark BOOLEAN NOT NULL DEFAULT FALSE,
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  initial_balance NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
  balance NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
  peak_balance NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
  max_drawdown_pct NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
  daily_pnl NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  daily_pnl_date DATE NOT NULL DEFAULT CURRENT_DATE,
  trades_count INTEGER NOT NULL DEFAULT 0,
  wins_count INTEGER NOT NULL DEFAULT 0,
  gross_profit NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  gross_loss NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_fees NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Posiciones abiertas y cerradas con Triple Barrera y costes reales
CREATE TABLE IF NOT EXISTS public.arena_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id TEXT NOT NULL REFERENCES public.arena_bots(bot_id) ON DELETE CASCADE,
  ticker TEXT NOT NULL,
  asset_class TEXT NOT NULL CHECK (asset_class IN ('CRYPTO', 'EQUITY')),
  direction TEXT NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
  entry_price NUMERIC(16, 4) NOT NULL,
  stop_loss NUMERIC(16, 4) NOT NULL,
  take_profit NUMERIC(16, 4) NOT NULL,
  units NUMERIC(18, 6) NOT NULL,
  risk_amount NUMERIC(12, 2) NOT NULL,
  time_stop_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  close_reason TEXT,
  close_price NUMERIC(16, 4),
  gross_pnl NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  fees_paid NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  net_pnl NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  r_multiple NUMERIC(8, 3) NOT NULL DEFAULT 0.000,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_arena_positions_status ON public.arena_positions (status);
CREATE INDEX IF NOT EXISTS idx_arena_positions_bot ON public.arena_positions (bot_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_open_bot_ticker
  ON public.arena_positions (bot_id, ticker)
  WHERE (status = 'OPEN');

-- 3. Bitácora cuantitativa en tiempo real (OPEN / CLOSE / SKIP / KILL_SWITCH)
CREATE TABLE IF NOT EXISTS public.arena_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id TEXT NOT NULL REFERENCES public.arena_bots(bot_id) ON DELETE CASCADE,
  ticker TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  metrics JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_arena_logs_created_at ON public.arena_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_arena_logs_bot ON public.arena_logs (bot_id);

-- 4. Curva de Equity y Drawdown histórico por bot
CREATE TABLE IF NOT EXISTS public.arena_equity_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id TEXT NOT NULL REFERENCES public.arena_bots(bot_id) ON DELETE CASCADE,
  equity NUMERIC(12, 2) NOT NULL,
  drawdown_pct NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_arena_snapshots_recorded_at
  ON public.arena_equity_snapshots (recorded_at ASC);

-- Permisos de roles y RLS
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON TABLE
  public.arena_bots,
  public.arena_positions,
  public.arena_logs,
  public.arena_equity_snapshots
TO anon, authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.arena_bots,
  public.arena_positions,
  public.arena_logs,
  public.arena_equity_snapshots
TO service_role;

ALTER TABLE public.arena_bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arena_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arena_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arena_equity_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read arena_bots" ON public.arena_bots;
CREATE POLICY "Public read arena_bots" ON public.arena_bots FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read arena_positions" ON public.arena_positions;
CREATE POLICY "Public read arena_positions" ON public.arena_positions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read arena_logs" ON public.arena_logs;
CREATE POLICY "Public read arena_logs" ON public.arena_logs FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read arena_equity_snapshots" ON public.arena_equity_snapshots;
CREATE POLICY "Public read arena_equity_snapshots" ON public.arena_equity_snapshots FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Service role full arena_bots" ON public.arena_bots;
CREATE POLICY "Service role full arena_bots" ON public.arena_bots FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full arena_positions" ON public.arena_positions;
CREATE POLICY "Service role full arena_positions" ON public.arena_positions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full arena_logs" ON public.arena_logs;
CREATE POLICY "Service role full arena_logs" ON public.arena_logs FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full arena_equity_snapshots" ON public.arena_equity_snapshots;
CREATE POLICY "Service role full arena_equity_snapshots" ON public.arena_equity_snapshots FOR ALL TO service_role USING (true) WITH CHECK (true);
