import assert from "node:assert/strict";

import {
  calculateFee,
  canTransition
} from "../src/modules/requests/request.constants.js";

import {
  createRequestSchema,
  requestQuerySchema
} from "../src/modules/requests/request.schema.js";

const valid = {
  items: [
    {
      categoryId: "6b310898f5dd627d1200ee54",
      estimatedWeight: 5
    }
  ],
  areaId: "6b310898f5dd627d1200ee55",
  address: "Example road and collection address",
  preferredDate: "2099-12-31",
  preferredTime: "09:00-12:00"
};

assert.equal(createRequestSchema.safeParse(valid).success, true);

assert.equal(createRequestSchema.safeParse({
  ...valid, items: []
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, items: [valid.items[0], valid.items[0]]
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, items: [{
    ...valid.items[0], estimatedWeight: -5
  }]
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, areaId: "invalid"
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, preferredDate: "2020-01-01"
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, preferredDate: "2099-02-30"
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, estimatedFee: 1
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, status: "PAID"
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, customerId: "another-user"
}).success, false);

assert.equal(createRequestSchema.safeParse({
  ...valid, paymentStatus: "PAID"
}).success, false);

assert.equal(calculateFee([
  { weight: 5, pricePerKg: 15 },
  { weight: 3, pricePerKg: 10 },
  { weight: 2, pricePerKg: 20 }
]), 145);

assert.throws(() => calculateFee([
  { weight: -1, pricePerKg: 15 }
]));

assert.equal(canTransition("REQUESTED", "APPROVED"), true);
assert.equal(canTransition("REQUESTED", "PAID"), false);
assert.equal(canTransition("SCHEDULED", "CANCELLED"), true);
assert.equal(canTransition("COLLECTED", "CANCELLED"), false);
assert.equal(canTransition("COMPLETED", "REQUESTED"), false);
assert.equal(canTransition("PAID", "COMPLETED"), true);

assert.equal(requestQuerySchema.safeParse({
  status: "INVALID"
}).success, false);

console.log("ALL 20 REQUEST BUSINESS RULE TESTS PASSED");


