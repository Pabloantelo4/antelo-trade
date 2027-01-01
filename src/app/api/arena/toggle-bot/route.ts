import { NextResponse } from "next/server";
import { ArenaBotId } from "@/types/arena";
import { toggleBotPausedState } from "@/lib/quant/arenaRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_TOGGLE_BOTS = new Set<ArenaBotId>([
  "bot_noise_momentum",
  "bot_orb_rvol",
  "bot_ou_reversion",
  "bot_er_triple_barrier",
]);

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      bot_id?: ArenaBotId;
      is_paused?: boolean;
    };

    if (!body?.bot_id || !VALID_TOGGLE_BOTS.has(body.bot_id)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Parámetro bot_id inválido o no pausable (el Benchmark pasivo no admite pausa).",
        },
        { status: 400 }
      );
    }

    const updated = await toggleBotPausedState(body.bot_id, body.is_paused);
    return NextResponse.json({
      ok: true,
      ...updated,
    });
  } catch (error) {
    console.error("[POST /api/arena/toggle-bot Error]:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "No se pudo actualizar is_paused en Supabase.",
      },
      { status: 500 }
    );
  }
}
