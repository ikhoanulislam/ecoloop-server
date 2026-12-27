import assert from "node:assert/strict";

import {
  approveRequestSchema,
  rejectRequestSchema,
  reassignRequestSchema
} from "../src/modules/requests/admin-request.schema.js";

const operatorId = "6b310898f5dd627d1200ee54";

assert.equal(
  approveRequestSchema.safeParse({ operatorId }).success,
  true
);

assert.equal(
  approveRequestSchema.safeParse({}).success,
  false
);

assert.equal(
  approveRequestSchema.safeParse({
    operatorId: "invalid"
  }).success,
  false
);

assert.equal(
  approveRequestSchema.safeParse({
    operatorId,
    status: "COMPLETED"
  }).success,
  false
);

assert.equal(
  approveRequestSchema.safeParse({
    operatorId,
    finalFee: 0
  }).success,
  false
);

assert.equal(
  rejectRequestSchema.safeParse({
    reason: "Collection location unavailable"
  }).success,
  true
);

assert.equal(
  rejectRequestSchema.safeParse({
    reason: ""
  }).success,
  false
);

assert.equal(
  reassignRequestSchema.safeParse({
    operatorId,
    reason: "Previous operator unavailable"
  }).success,
  true
);

assert.equal(
  reassignRequestSchema.safeParse({
    operatorId
  }).success,
  false
);

assert.equal(
  reassignRequestSchema.safeParse({
    operatorId,
    reason: "Operator unavailable",
    paymentStatus: "PAID"
  }).success,
  false
);

console.log("ALL 10 ADMIN ACTION VALIDATION TESTS PASSED");
