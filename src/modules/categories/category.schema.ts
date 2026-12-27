import { z } from "zod";

const imageSchema = z.string().trim().max(2048).refine(
  (value) => {
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  },
  "Image must be a valid HTTPS URL"
);

const categoryFields = {
  name: z.string().trim().min(2).max(100),

  slug: z.string().trim().min(2).max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

  description: z.string().trim().min(10).max(2000),

  examples: z.array(
    z.string().trim().min(1).max(100)
  ).max(20),

  pricePerKg: z.number().finite().min(0).max(100000),

  image: imageSchema,

  active: z.boolean()
};

export const createCategorySchema = z.object({
  ...categoryFields,
  examples: categoryFields.examples.default([]),
  active: categoryFields.active.default(true)
}).strict();

export const updateCategorySchema = z
  .object(categoryFields)
  .partial()
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required"
  );

export const categoryQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),

  page: z.coerce.number().int()
    .min(1).max(10000).default(1),

  limit: z.coerce.number().int()
    .min(1).max(100).default(12),

  sort: z.enum([
    "newest",
    "name",
    "price-low",
    "price-high"
  ]).default("newest"),

  status: z.enum([
    "all",
    "active",
    "inactive"
  ]).default("all")
});
