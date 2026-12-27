import assert from "node:assert/strict";

import {
  createAreaSchema,
  updateAreaSchema,
  areaQuerySchema
} from "../src/modules/areas/area.schema.js";

const valid = {
  name: "Central Service Area",
  city: "Khulna",
  description: "Residential and commercial collection coverage"
};

assert.equal(
  createAreaSchema.safeParse(valid).success,
  true
);

assert.equal(
  createAreaSchema.parse(valid).active,
  true
);

assert.equal(
  createAreaSchema.safeParse({
    ...valid,
    name: ""
  }).success,
  false
);

assert.equal(
  createAreaSchema.safeParse({
    ...valid,
    city: ""
  }).success,
  false
);

assert.equal(
  createAreaSchema.safeParse({
    ...valid,
    description: "Short"
  }).success,
  false
);

assert.deepEqual(
  updateAreaSchema.parse({ active: false }),
  { active: false }
);

assert.deepEqual(
  updateAreaSchema.parse({ name: "Updated Area" }),
  { name: "Updated Area" }
);

assert.equal(
  updateAreaSchema.safeParse({}).success,
  false
);

assert.equal(
  updateAreaSchema.safeParse({
    unknownField: true
  }).success,
  false
);

assert.equal(
  areaQuerySchema.parse({ page: "2" }).page,
  2
);

assert.equal(
  areaQuerySchema.safeParse({ limit: 101 }).success,
  false
);

assert.equal(
  areaQuerySchema.safeParse({
    status: "invalid"
  }).success,
  false
);

console.log("ALL 12 SERVICE AREA VALIDATION TESTS PASSED");
