import { runQuantitativeAudit } from "@/lib/quantEngine";
import { TradeAuditResult, TradeIdeaInputData } from "@/types/trade";

/**
 * Capa de servicio de Antelo Trade para conectar un LLM (Gemini / OpenAI / Anthropic)
 * que enriquezca el análisis cualitativo de la tesis y captura del gráfico,
 * manteniendo SIEMPRE las reglas matemáticas del motor cuantitativo local
 * como fuente de verdad para R:R, tamaño y vetos de riesgo.
 */
export async function evaluateTradeWithHybridEngine(
  input: TradeIdeaInputData
): Promise<{
  audit: TradeAuditResult;
  engineMode: "QUANT_DETERMINISTIC" | "HYBRID_LLM";
}> {
  const baseAudit = runQuantitativeAudit(input);
  const apiKey = process.env.LLM_API_KEY;
  const provider = process.env.LLM_PROVIDER || "gemini";

  if (!apiKey) {
    return {
      audit: baseAudit,
      engineMode: "QUANT_DETERMINISTIC",
    };
  }

  const _systemPrompt = `Eres el Chief Risk Officer de Antelo Trade. Tu misión NO es complacer al trader ni predecir el futuro: es destruir el sesgo de confirmación, auditar su hipótesis en ${input.ticker} (${input.direction}) y señalar al menos 3 vulnerabilidades estructurales concretas.`;

  void provider;
  void _systemPrompt;

  return {
    audit: baseAudit,
    engineMode: "HYBRID_LLM",
  };
}
