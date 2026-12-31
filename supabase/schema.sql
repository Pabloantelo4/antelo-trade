-- =========================================================================
-- ANTELO TRADE — ESQUEMA SUPABASE PARA BOT ANTELO 24/7
-- Copia y pega este script completo en el SQL Editor de tu proyecto Supabase
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabla de estado global de Bot Antelo (Memoria de cartera semanal)
CREATE TABLE IF NOT EXISTS public.bot_state (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  balance_eur NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
  initial_capital_eur NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
  last_run_at TIMESTAMPTZ DEFAULT NOW(),
  discipline_count INTEGER NOT NULL DEFAULT 0
);

INSERT INTO public.bot_state (id, balance_eur, initial_capital_eur, last_run_at, discipline_count)
VALUES (1, 1000.00, 1000.00, NOW(), 0)
ON CONFLICT (id) DO NOTHING;

-- 2. Tabla de operaciones ejecutadas por Bot Antelo
CREATE TABLE IF NOT EXISTS public.bot_trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticker TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
  entry_price NUMERIC(16, 4) NOT NULL,
  stop_loss NUMERIC(16, 4) NOT NULL,
  take_profit NUMERIC(16, 4) NOT NULL,
  size_eur NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED_TP', 'CLOSED_SL')),
  pnl_eur NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  grade TEXT NOT NULL DEFAULT 'A' CHECK (grade IN ('A', 'B', 'C', 'D')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_bot_trades_status ON public.bot_trades (status);
CREATE INDEX IF NOT EXISTS idx_bot_trades_opened_at ON public.bot_trades (opened_at DESC);

-- 3. Tabla de bitácora / feed en vivo de decisiones cuantitativas
CREATE TABLE IF NOT EXISTS public.bot_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticker TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('OPEN', 'CLOSE', 'SKIP')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bot_logs_created_at ON public.bot_logs (created_at DESC);

-- =========================================================================
-- PERMISOS EXPLÍCITOS DE ROLES (OBLIGATORIO EN PROYECTOS SUPABASE CON sb_*)
-- Sin estos GRANT, PostgREST devuelve código 42501 (permission denied).
-- =========================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON TABLE public.bot_state, public.bot_trades, public.bot_logs
  TO anon, authenticated;

GRANT ALL PRIVILEGES ON TABLE public.bot_state, public.bot_trades, public.bot_logs
  TO service_role;

-- =========================================================================
-- SEGURIDAD (Row Level Security)
-- =========================================================================
ALTER TABLE public.bot_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read bot_state" ON public.bot_state;
CREATE POLICY "Public read bot_state"
  ON public.bot_state FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read bot_trades" ON public.bot_trades;
CREATE POLICY "Public read bot_trades"
  ON public.bot_trades FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read bot_logs" ON public.bot_logs;
CREATE POLICY "Public read bot_logs"
  ON public.bot_logs FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Service role full access bot_state" ON public.bot_state;
CREATE POLICY "Service role full access bot_state"
  ON public.bot_state FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access bot_trades" ON public.bot_trades;
CREATE POLICY "Service role full access bot_trades"
  ON public.bot_trades FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access bot_logs" ON public.bot_logs;
CREATE POLICY "Service role full access bot_logs"
  ON public.bot_logs FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
