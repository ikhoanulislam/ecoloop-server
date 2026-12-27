import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum([
    "development",
    "production",
    "test"
  ]).default("development"),

  PORT: z.coerce.number()
    .int()
    .min(1)
    .max(65535)
    .default(5000),

  CLIENT_URL: z.string()
    .url()
    .default("http://localhost:3000"),

  MONGODB_URI: z.string()
    .trim()
    .min(1)
    .refine(
      value =>
        value.startsWith("mongodb://") ||
        value.startsWith("mongodb+srv://"),
      "Invalid MongoDB URI"
    ),

  MONGODB_DB_NAME: z.string()
    .trim()
    .min(1)
    .default("ecoloop"),

  GEMINI_API_KEY: z.string()
    .optional(),

  GEMINI_MODEL: z.string()
    .optional()
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:");

  for (const issue of result.error.issues) {
    console.error(issue.path.join("."), issue.message);
  }

  throw new Error("Environment validation failed");
}

export const env = result.data;
