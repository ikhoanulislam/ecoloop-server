import { z } from "zod";

export const createCenterSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(500),
  contact: z.string().trim().max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  active: z.boolean().optional()
}).strict();

export const updateCenterSchema = createCenterSchema
  .partial()
  .refine(
    value => Object.keys(value).length > 0,
    "Provide at least one field"
  );

export const centerQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10)
}).strict();
