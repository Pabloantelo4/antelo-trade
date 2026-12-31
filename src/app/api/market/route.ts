import { NextResponse } from "next/server";
import { fetchMarketSnapshot } from "@/lib/services/marketDataService";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ticker = searchParams.get("ticker") || "SPY";

  const snapshot = await fetchMarketSnapshot(ticker);
  return NextResponse.json(snapshot);
}
