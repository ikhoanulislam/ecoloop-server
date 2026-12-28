import { z } from "zod";

const objectId = z.string()
  .regex(/^[a-fA-F0-9]{24}$/)
  .transform(value => value.toLowerCase());

const weight = z.number()
  .finite()
  .min(0)
  .max(1000);

export const processRecyclingSchema = z.object({
  materials: z.array(
    z.object({
      categoryId: objectId,
      recycledWeight: weight,
      reusedWeight: weight,
      disposedWeight: weight
    }).strict()
  ).min(1).max(50),

  centerId: objectId.optional(),

  notes: z.string()
    .trim()
    .max(1000)
    .default("")
}).strict().superRefine((data, ctx) => {
  const ids = data.materials.map(
    item => item.categoryId
  );

  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: "custom",
      path: ["materials"],
      message: "Duplicate material categories are not allowed"
    });
  }
});

export type ProcessRecyclingInput =
  z.infer<typeof processRecyclingSchema>;
