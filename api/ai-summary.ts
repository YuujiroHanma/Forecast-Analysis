import { generateAiSummary, AISummaryPayload } from "./_aiSummary.js";

interface ServerlessRequest {
  method?: string;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as AISummaryPayload;
    if (!body || !body.totals) {
      return res.status(400).json({ error: "Invalid forecast summary payload." });
    }

    const parsed = await generateAiSummary(body);
    return res.status(200).json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate AI insights.";
    const statusCode = message.includes("GEMINI_API_KEY") ? 400 : 500;
    console.error("AI Summary generation failed:", err);
    return res.status(statusCode).json({ error: message });
  }
}
