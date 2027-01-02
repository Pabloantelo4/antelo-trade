import { NextResponse } from "next/server";
import { runQuantitativeArenaCycle } from "@/lib/quant/arenaEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true;

  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${cronSecret}`;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No autorizado. Header Authorization: Bearer <CRON_SECRET> inválido.",
      },
      { status: 401 }
    );
  }

  try {
    const result = await runQuantitativeArenaCycle();
    return NextResponse.json({
      ok: true,
      timestamp: result.executedAt,
      opened: result.openedCount,
      closed: result.closedCount,
      snapshots: result.snapshotsInserted,
      errors: result.warnings.length,
    });
  } catch (error) {
    console.error("[Cron /api/cron/bot-antelo Error]:", error);
    return NextResponse.json(
      {
        ok: false,
        timestamp: new Date().toISOString(),
        error: (
          error instanceof Error
            ? error.message
            : "Fallo ejecutando el ciclo de la Arena Cuantitativa."
        ).slice(0, 240),
      },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
