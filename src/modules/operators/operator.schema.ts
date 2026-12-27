import { z } from "zod";

const phoneSchema = z.string().trim()
  .min(7).max(20)
  .regex(/^\+?[0-9 ()-]+$/, "Invalid phone number")
  .refine(value => value.replace(/\D/g, "").length >= 7,
    "Invalid phone number");

export const createOperatorSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: z.string().trim().email()
    .transform(value => value.toLowerCase()),

  phone: phoneSchema, password: z.string().min(12).max(128)
}).strict();

export const operatorQuerySchema = z.object({
  status: z.enum(["all", "active", "inactive"]).default("all"),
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


export const updateOperatorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema
}).partial().strict().refine(
  data => Object.keys(data).length > 0,
  "At least one field is required"
);
