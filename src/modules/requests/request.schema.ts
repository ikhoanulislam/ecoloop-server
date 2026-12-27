import { z } from "zod";
import { REQUEST_STATUSES } from "./request.constants.js";

const objectId = z.string().regex(
  /^[a-fA-F0-9]{24}$/,
  "Invalid record ID"
);

function bangladeshToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => {

    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );

  }, "Invalid calendar date")
  .refine(
    value => value >= bangladeshToday(),
    "Pickup date cannot be in the past"
  );

const itemSchema = z.object({
  categoryId: objectId.transform(value => value.toLowerCase()),
  imageUploadId: objectId.transform(value => value.toLowerCase()).optional(),

  estimatedWeight: z.number()
    .finite()
    .min(0.1)
    .max(1000),

  description: z.string()
    .trim()
    .max(1000)
    .default("")
}).strict();

export const createRequestSchema = z.object({

  items: z.array(itemSchema)
    .min(1)
    .max(50)
    .refine(
      items => new Set(
        items.map(item => item.categoryId)
      ).size === items.length,
      "Duplicate waste categories are not allowed"
    ),

  areaId: objectId,

  address: z.string()
    .trim()
    .min(10)
    .max(500),

  preferredDate: dateSchema,

  preferredTime: z.enum([
    "09:00-12:00",
    "12:00-15:00",
    "15:00-18:00"
  ]),

  description: z.string()
    .trim()
    .max(1000)
    .default("")

}).strict();

export const requestQuerySchema = z.object({

  search: z.string()
    .trim()
    .max(100)
    .default(""),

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
    ...REQUEST_STATUSES
  ]).default("all"),

  sort: z.enum([
    "newest",
    "oldest",
    "fee-high",
    "fee-low"
  ]).default("newest")

});

export const cancelRequestSchema = z.object({
  reason: z.string()
    .trim()
    .max(500)
    .default("")
}).strict();



