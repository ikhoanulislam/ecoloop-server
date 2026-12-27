import { z } from "zod";

const objectId = z.string()
  .regex(/^[a-fA-F0-9]{24}$/)
  .transform(value => value.toLowerCase());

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

    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  }, "Invalid calendar date")
  .refine(
    value => value >= bangladeshToday(),
    "Collection date cannot be in the past"
  );

const noteSchema = z.string()
  .trim()
  .max(500)
  .default("");

export const scheduleRequestSchema = z.object({
  scheduledDate: dateSchema,

  scheduledTime: z.enum([
    "09:00-12:00",
    "12:00-15:00",
    "15:00-18:00"
  ]),

  note: noteSchema
}).strict();

const collectionItemSchema = z.object({
  categoryId: objectId,

  actualWeight: z.number()
    .finite()
    .min(0)
    .max(1000)
}).strict();

export const collectRequestSchema = z.object({

  items: z.array(collectionItemSchema)
    .min(1)
    .max(50)
    .refine(
      items => new Set(
        items.map(item => item.categoryId)
      ).size === items.length,
      "Duplicate material categories"
    )
    .refine(
      items => items.some(item => item.actualWeight > 0),
      "At least one material must have positive weight"
    ),

  note: noteSchema

}).strict();

export const awaitPaymentSchema = z.object({
  note: noteSchema
}).strict();
