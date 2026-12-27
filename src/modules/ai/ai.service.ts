import { GoogleGenAI } from "@google/genai";
import { ECO_AI_SYSTEM_PROMPT } from "./ai.prompt.js";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export async function generateEcoAIReply(
  messages: Message[]
): Promise<string> {

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new Error("AI_CONFIGURATION_MISSING");
  }

  const ai = new GoogleGenAI({ apiKey });

  const contents = messages.map(message => ({
    role: message.role === "assistant"
      ? "model"
      : "user",
    parts: [
      { text: message.content }
    ],
  }));

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: ECO_AI_SYSTEM_PROMPT,
      temperature: 0.4,
      maxOutputTokens: 1024,
    },
  });

  const reply = response.text?.trim();

  if (!reply) {
    throw new Error("AI_EMPTY_RESPONSE");
  }

  return reply;
}
