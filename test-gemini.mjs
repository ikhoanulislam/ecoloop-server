import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

try {

  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  if (!process.env.GEMINI_MODEL) {
    throw new Error("GEMINI_MODEL is missing");
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
  });

  console.log("Model:", process.env.GEMINI_MODEL);

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL,
    contents: "Explain plastic recycling in two sentences."
  });

  console.log("GEMINI TEST PASSED");
  console.log(response.text);

} catch (error) {

  console.error("GEMINI TEST FAILED");
  console.error("Status:", error.status);
  console.error("Message:", error.message);

  process.exitCode = 1;

}
