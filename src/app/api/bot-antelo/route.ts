import { NextResponse } from "next/server";
import { fetchBotDashboardData } from "@/lib/botRepository";
import { runBotAnteloCycle } from "@/lib/botAnteloEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/bot-antelo
 * Devuelve el estado actual de Bot Antelo, sus operaciones abiertas y bitácora bot_logs
 * para renderizar en tiempo real en la pestaña Liga Semanal.
 */
export async function GET() {
  try {
    const payload = await fetchBotDashboardData();
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      {
        error: "No se pudo obtener el estado de Bot Antelo.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/bot-antelo
 * Disparador manual desde el botón "Forzar escaneo del Bot ahora" en Liga Semanal
 * para probar el motor en local o bajo demanda sin esperar los 15 minutos del cron.
 */
export async function POST() {
  try {
    const summary = await runBotAnteloCycle();
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: "Error durante el escaneo manual de Bot Antelo.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
