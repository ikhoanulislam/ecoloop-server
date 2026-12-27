import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

import {
  generateEcoAIReply
} from "./ai.service.js";

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI requests. Try again shortly.",
  },
});

const chatSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().trim().min(1).max(6000),
    })
  ).min(1).max(12),
}).superRefine((data, context) => {
  const last = data.messages.at(-1);

  if (last?.role !== "user") {
    context.addIssue({
      code: "custom",
      message: "Last message must be from the user.",
      path: ["messages"],
    });
  }

  for (const message of data.messages) {
    if (
      message.role === "user" &&
      message.content.length > 1000
    ) {
      context.addIssue({
        code: "custom",
        message: "User message exceeds the limit.",
        path: ["messages"],
      });
    }
  }

  const totalLength = data.messages.reduce(
    (sum, message) => sum + message.content.length,
    0
  );

  if (totalLength > 18000) {
    context.addIssue({
      code: "custom",
      message: "Conversation exceeds the limit.",
      path: ["messages"],
    });
  }
});

router.post("/chat", aiLimiter, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid chat request.",
    });
  }

  try {
    const reply = await generateEcoAIReply(
      parsed.data.messages
    );

    return res.json({
      success: true,
      reply,
    });

  } catch (error) {

    console.error(
      "EcoAI request failed:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return res.status(503).json({
      success: false,
      message: "EcoAI is temporarily unavailable.",
    });
  }
});

export default router;

