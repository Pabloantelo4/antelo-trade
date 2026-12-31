import { NextResponse } from "next/server";
import { evaluateTradeWithHybridEngine } from "@/lib/services/llmAuditService";
import { TradeIdeaInputData } from "@/types/trade";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TradeIdeaInputData;

    if (!body || !body.ticker || !body.entryPrice || !body.stopLoss || !body.takeProfit) {
      return NextResponse.json(
        { error: "Faltan parámetros obligatorios (activo, entrada, stop loss o take profit)." },
        { status: 400 }
      );
    }

    const result = await evaluateTradeWithHybridEngine(body);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error: "Error procesando la auditoría cuantitativa.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
