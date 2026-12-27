import { z } from "zod";

const operatorId = z.string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid operator ID")
  .transform(value => value.toLowerCase());

const note = z.string()
  .trim()
  .max(500)
  .default("");

export const approveRequestSchema = z.object({
  operatorId,
  note
}).strict();

export const rejectRequestSchema = z.object({
  reason: z.string()
    .trim()
    .min(5, "Enter a rejection reason")
    .max(500)
}).strict();

export const reassignRequestSchema = z.object({
  operatorId,
  reason: z.string()
    .trim()
    .min(5, "Enter a reassignment reason")
    .max(500)
}).strict();
