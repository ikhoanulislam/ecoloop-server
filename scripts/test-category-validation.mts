import assert from "node:assert/strict";

import {
  createCategorySchema,
  updateCategorySchema
} from "../src/modules/categories/category.schema.js";

const created = createCategorySchema.parse({
  name: "Plastic Waste",
  slug: "plastic-waste",
  description: "Recyclable plastic materials",
  pricePerKg: 15,
  image: "https://example.com/plastic.webp"
});

assert.equal(created.active, true);
assert.deepEqual(created.examples, []);

console.log("PASS: Create defaults");

const updated = updateCategorySchema.parse({
  pricePerKg: 20
});

assert.deepEqual(updated, {
  pricePerKg: 20
});

console.log("PASS: Partial update preserves other fields");

assert.deepEqual(
  updateCategorySchema.parse({ active: false }),
  { active: false }
);

console.log("PASS: Category deactivation");

assert.equal(
  updateCategorySchema.safeParse({}).success,
  false
);

console.log("PASS: Empty update rejected");

assert.equal(
  updateCategorySchema.safeParse({
    pricePerKg: -10
  }).success,
  false
);

console.log("PASS: Negative price rejected");

assert.equal(
  updateCategorySchema.safeParse({
    image: "invalid-url"
  }).success,
  false
);

console.log("PASS: Invalid image URL rejected");

assert.equal(
  updateCategorySchema.safeParse({
    unknownField: true
  }).success,
  false
);

console.log("PASS: Unknown fields rejected");

console.log("\nALL CATEGORY VALIDATION TESTS PASSED");
