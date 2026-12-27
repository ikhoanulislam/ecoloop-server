import { z } from "zod";

export const createOperatorSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: z.string().trim().email()
    .transform(value => value.toLowerCase()),

  password: z.string().min(12).max(128)
}).strict();

export const operatorQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),

  page: z.coerce.number()
    .int().min(1).default(1),

  limit: z.coerce.number()
    .int().min(1).max(100).default(10),

  sort: z.enum([
    "newest",
    "oldest",
    "name"
  ]).default("newest")
});

export const operatorStatusSchema = z.object({
  active: z.boolean()
}).strict();
