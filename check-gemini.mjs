import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const key = process.env.GEMINI_API_KEY;

if (!key) {
  console.error("GEMINI_API_KEY is missing.");
  process.exit(1);
}

try {
  const ai = new GoogleGenAI({ apiKey: key });

  const models = await ai.models.list();

  console.log("\n=== AVAILABLE GEMINI MODELS ===\n");

  for await (const model of models) {
    if (model.supportedActions?.includes("generateContent")) {
      console.log(model.name);
    }
  }

  console.log("\nMODEL LIST CHECK PASSED");

} catch (error) {
  console.error("Status:", error.status ?? "Unknown");
  console.error("Error:", error.message);
  process.exitCode = 1;
}
