import { z } from "zod";

const areaFields = {
  name: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(1000),
  active: z.boolean()
};

export const createAreaSchema = z.object({
  ...areaFields,
  active: areaFields.active.default(true)
}).strict();

export const updateAreaSchema = z
  .object(areaFields)
  .partial()
  .strict()
  .refine(
    data => Object.keys(data).length > 0,
    "At least one field is required"
  );

export const areaQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),

  page: z.coerce.number()
    .int().min(1).max(10000).default(1),

  limit: z.coerce.number()
    .int().min(1).max(100).default(12),

  status: z.enum([
    "all",
    "active",
    "inactive"
  ]).default("all"),

  sort: z.enum([
    "newest",
    "name",
    "city"
  ]).default("newest")
});
