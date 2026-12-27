import assert from "node:assert/strict";

import {
  createOperatorSchema,
  updateOperatorSchema,
  operatorQuerySchema,
  operatorStatusSchema
} from "../src/modules/operators/operator.schema.js";

const valid = {
  name: "Test Operator",
  email: "TEST@example.com",
  phone: "+8801712345678",
  password: "TestPassword123!"
};

assert.equal(
  createOperatorSchema.safeParse(valid).success,
  true
);

assert.equal(
  createOperatorSchema.parse(valid).email,
  "test@example.com"
);

assert.equal(
  createOperatorSchema.safeParse({
    ...valid,
    phone: "invalid"
  }).success,
  false
);

assert.equal(
  createOperatorSchema.safeParse({
    ...valid,
    password: "123"
  }).success,
  false
);

assert.equal(
  createOperatorSchema.safeParse({
    ...valid,
    role: "admin"
  }).success,
  false
);

assert.deepEqual(
  updateOperatorSchema.parse({ name: "Updated Operator" }),
  { name: "Updated Operator" }
);

assert.equal(
  updateOperatorSchema.safeParse({}).success,
  false
);

assert.equal(
  updateOperatorSchema.safeParse({
    role: "admin"
  }).success,
  false
);

assert.equal(
  operatorQuerySchema.parse({ status: "active" }).status,
  "active"
);

assert.equal(
  operatorQuerySchema.safeParse({
    status: "unknown"
  }).success,
  false
);

assert.equal(
  operatorStatusSchema.safeParse({
    active: false
  }).success,
  true
);

console.log("ALL OPERATOR VALIDATION TESTS PASSED");
