import express from "express";
import path from "path";
import { generateAiSummary } from "./api/_aiSummary";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // API Routes
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.post("/api/ai-summary", async (req, res) => {
    try {
      if (!req.body || !req.body.totals) {
        return res.status(400).json({ error: "Invalid forecast summary payload." });
      }
      const parsed = await generateAiSummary(req.body);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to generate AI insights.";
      const statusCode = message.includes("GEMINI_API_KEY") ? 400 : 500;
      console.error("AI Summary generation failed:", err);
      res.status(statusCode).json({ error: message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Waterflow Analysis App server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
