import assert from "node:assert/strict";

import {
  createCenterSchema,
  updateCenterSchema,
  centerQuerySchema
} from "../src/modules/recycling-centers/recycling-center.schema.js";

const valid = {
  name: "Eco Recovery Center",
  city: "Khulna",
  address: "Test address"
};

const tests: [string, boolean][] = [
  ["Valid center", createCenterSchema.safeParse(valid).success],

  ["Missing name", !createCenterSchema.safeParse({
    ...valid, name: ""
  }).success],

  ["Blank city", !createCenterSchema.safeParse({
    ...valid, city: "   "
  }).success],

  ["Missing address", !createCenterSchema.safeParse({
    ...valid, address: ""
  }).success],

  ["Invalid active status", !createCenterSchema.safeParse({
    ...valid, active: "true"
  }).success],

  ["Unknown field rejected", !createCenterSchema.safeParse({
    ...valid, ownerId: "unauthorized"
  }).success],

  ["Long description rejected", !createCenterSchema.safeParse({
    ...valid, description: "x".repeat(1001)
  }).success],

  ["Deactivate center", updateCenterSchema.safeParse({
    active: false
  }).success],

  ["Update name", updateCenterSchema.safeParse({
    name: "Updated Center"
  }).success],

  ["Empty update rejected", !updateCenterSchema.safeParse({}).success],

  ["Default filters", centerQuerySchema.safeParse({}).success],

  ["Active filter", centerQuerySchema.safeParse({
    status: "active"
  }).success],

  ["Invalid filter", !centerQuerySchema.safeParse({
    status: "invalid"
  }).success],

  ["Invalid page", !centerQuerySchema.safeParse({
    page: "0"
  }).success],

  ["Excessive limit", !centerQuerySchema.safeParse({
    limit: "101"
  }).success]
];

for (const [name, passed] of tests) {
  assert.equal(passed, true, name);
  console.log(`PASS: ${name}`);
}

console.log(`ALL ${tests.length} VALIDATION TESTS PASSED`);
