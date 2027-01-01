import { NextResponse } from "next/server";
import {
  fetchArenaDashboardData,
  runQuantitativeArenaCycle,
} from "@/lib/quant/arenaEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/bot-antelo
 * Devuelve clasificación real de arena_bots, snapshots de equity, posiciones y bitácora.
 * Si falla Supabase devuelve estado de error honesto (500/503).
 */
export async function GET() {
  try {
    const payload = await fetchArenaDashboardData();
    if (payload.storageMode !== "SUPABASE_CLOUD" || payload.supabaseError) {
      return NextResponse.json(
        {
          ...payload,
          ok: false,
          error:
            payload.supabaseError ||
            "Conexión a Supabase no disponible en el servidor.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true, ...payload });
  } catch (error) {
    console.error("[GET /api/bot-antelo Error]:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "No se pudo obtener el estado de la Arena Cuantitativa.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/bot-antelo
 * Disparador manual conectado al botón "Forzar escaneo ahora".
 */
export async function POST() {
  try {
    const summary = await runQuantitativeArenaCycle();
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("[POST /api/bot-antelo Error]:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Error ejecutando el escaneo de la Arena Cuantitativa.",
      },
      { status: 503 }
    );
  }
}
