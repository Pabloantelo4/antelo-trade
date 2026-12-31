import { NextResponse } from "next/server";
import { runBotAnteloCycle } from "@/lib/botAnteloEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  // Si CRON_SECRET está definido en producción (Vercel / GitHub Actions), exigimos Bearer token exacto
  if (!cronSecret) return true;

  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${cronSecret}`;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: "No autorizado. Header Authorization: Bearer <CRON_SECRET> inválido." },
      { status: 401 }
    );
  }

  try {
    const summary = await runBotAnteloCycle();
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: "Fallo ejecutando el ciclo autónomo de Bot Antelo.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
