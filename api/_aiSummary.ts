import { GoogleGenAI } from "@google/genai";

export interface AISummaryPayload {
  language?: string;
  monthLabels?: [string, string, string, string, string];
  totals: {
    aug: number;
    sep: number;
    oct: number;
    nov: number;
    dec: number;
  };
  topDrivers: Record<string, unknown>;
  activeCount: number;
  grandTotal: number;
}

export interface AISummaryResult {
  summary: string;
  keyTakeaways: string[];
  risks: string[];
  recommendations: string[];
}

export async function generateAiSummary(payload: AISummaryPayload): Promise<AISummaryResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in your hosting Environment Variables (e.g. Vercel Project Settings -> Environment Variables)."
    );
  }

  const { language, totals, topDrivers, activeCount, grandTotal } = payload;
  const labels =
    Array.isArray(payload.monthLabels) && payload.monthLabels.length === 5
      ? payload.monthLabels
      : ["AUG-2026", "SEP-2026", "OCT-2026", "NOV-2026", "DEC-2026"];

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const isBg = language === "bg";
  const prompt = `You are an expert Senior Supply Chain & Demand Planning Analyst. Analyze the following 5-month forecast dataset (${labels[0]} to ${labels[4]}) with a focus on Month-over-Month Waterflow / Waterfall variance analysis.

Summary Metrics:
- Total 5-Month Demand Volume: ${grandTotal} units
- Active Part Numbers: ${activeCount}
- Monthly Breakdown:
  - ${labels[0]}: ${totals.aug}
  - ${labels[1]}: ${totals.sep}
  - ${labels[2]}: ${totals.oct}
  - ${labels[3]}: ${totals.nov}
  - ${labels[4]}: ${totals.dec}

Key Month-over-Month Drivers:
${JSON.stringify(topDrivers, null, 2)}

Instructions:
Respond strictly in ${isBg ? "Bulgarian (Български)" : "English"}.
Return a valid JSON object matching the required schema with:
- summary: High level executive narrative of the waterflow demand evolution (2-3 sentences)
- keyTakeaways: 3 bullet points highlighting main trends
- risks: 2 key risks such as peak month capacity, component shortages, or phase-out inventory obsolescence
- recommendations: 3 practical recommendations for procurement and production planning`;

  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    input: prompt,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          keyTakeaways: {
            type: "array",
            items: { type: "string" },
          },
          risks: {
            type: "array",
            items: { type: "string" },
          },
          recommendations: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["summary", "keyTakeaways", "risks", "recommendations"],
      },
    },
  });

  const jsonText = interaction.output_text?.trim() || "{}";
  return JSON.parse(jsonText) as AISummaryResult;
}
