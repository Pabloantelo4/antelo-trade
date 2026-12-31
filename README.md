# Antelo Trade — Copiloto Cuantitativo y Bot Antelo 24/7

**Antelo Trade** combina auditoría cuantitativa de riesgo estilo Apple HIG, cotizaciones reales vía **Yahoo Finance** + **TradingView**, y el motor autónomo **Bot Antelo 🤖** preparado para operar su cartera virtual de `1.000,00 €` 24/7 en la nube con **Supabase + Vercel + GitHub Actions**.

## Despliegue 24/7 en 3 pasos

1. **Supabase**: Crea un proyecto gratuito en Supabase, abre el **SQL Editor** y ejecuta el contenido completo de `supabase/schema.sql`.
2. **Vercel**: Importa el repositorio en Vercel y añade las variables de `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`).
3. **GitHub Actions**: En tu repositorio de GitHub ve a *Settings → Secrets and variables → Actions* y crea dos secretos:
   - `APP_URL`: URL de tu app en Vercel (ej. `https://antelo-trade.vercel.app`)
   - `CRON_SECRET`: El mismo secreto configurado en Vercel.

El workflow `.github/workflows/bot-antelo.yml` despertará automáticamente `/api/cron/bot-antelo` cada 15 minutos.
