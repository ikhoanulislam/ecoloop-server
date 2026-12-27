import { z } from "zod";

export const checkoutSchema = z.object({

  requestId: z.string()
    .regex(/^[a-fA-F0-9]{24}$/)
    .transform(value => value.toLowerCase())

}).strict();

export const paymentQuerySchema = z.object({

  page: z.coerce.number()
    .int()
    .min(1)
    .max(10000)
    .default(1),

  limit: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(10),

  status: z.enum([
    "all",
    "CREATING",
    "PENDING",
    "PAID",
    "FAILED",
    "EXPIRED"
  ]).default("all")

}).strict();
