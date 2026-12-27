import assert from "node:assert/strict";

import {
  toMinorUnits,
  fromMinorUnits
} from "../src/modules/payments/payment.constants.js";

import {
  checkoutSchema,
  paymentQuerySchema
} from "../src/modules/payments/payment.schema.js";

import {
  Payment
} from "../src/modules/payments/payment.model.js";

let passed = 0;

function test(name: string, run: () => void) {
  run();
  passed++;
  console.log("PASS:", name);
}

const requestId = "6b31268f50c6fe617cb2d2bc";

test("BDT 126.50 conversion", () => {
  assert.equal(toMinorUnits(126.50), 12650);
});

test("Minor units to BDT", () => {
  assert.equal(fromMinorUnits(12650), 126.50);
});

test("Zero amount conversion", () => {
  assert.equal(toMinorUnits(0), 0);
});

test("Negative amount rejected", () => {
  assert.throws(() => toMinorUnits(-1));
});

test("NaN rejected", () => {
  assert.throws(() => toMinorUnits(NaN));
});

test("Infinity rejected", () => {
  assert.throws(() => toMinorUnits(Infinity));
});

test("Excess currency precision rejected", () => {
  assert.throws(() => toMinorUnits(10.123));
});

test("Unsafe amount rejected", () => {
  assert.throws(() => toMinorUnits(Number.MAX_SAFE_INTEGER));
});

test("Valid checkout request", () => {
  assert.equal(
    checkoutSchema.safeParse({ requestId }).success,
    true
  );
});

test("Invalid request ID rejected", () => {
  assert.equal(
    checkoutSchema.safeParse({ requestId: "invalid" }).success,
    false
  );
});

test("Injected amount rejected", () => {
  assert.equal(
    checkoutSchema.safeParse({
      requestId,
      amount: 1
    }).success,
    false
  );
});

test("Injected currency rejected", () => {
  assert.equal(
    checkoutSchema.safeParse({
      requestId,
      currency: "usd"
    }).success,
    false
  );
});

test("Injected customer ID rejected", () => {
  assert.equal(
    checkoutSchema.safeParse({
      requestId,
      customerId: "another-customer"
    }).success,
    false
  );
});

test("Injected payment status rejected", () => {
  assert.equal(
    checkoutSchema.safeParse({
      requestId,
      status: "PAID"
    }).success,
    false
  );
});

test("Default payment pagination", () => {
  const result = paymentQuerySchema.parse({});
  assert.equal(result.page, 1);
  assert.equal(result.limit, 10);
});

test("Excess pagination rejected", () => {
  assert.equal(
    paymentQuerySchema.safeParse({ limit: 1000 }).success,
    false
  );
});

test("Invalid payment status rejected", () => {
  assert.equal(
    paymentQuerySchema.safeParse({ status: "FAKE" }).success,
    false
  );
});

test("Valid payment document", () => {
  const payment = new Payment({
    requestId,
    requestNumber: "ECO-TEST",
    customerId: "customer-test",
    amountMinor: 12650,
    provider: "STRIPE",
    idempotencyKey: "test-key"
  });

  assert.equal(payment.validateSync(), undefined);
});

test("Fractional minor units rejected", () => {
  const payment = new Payment({
    requestId,
    requestNumber: "ECO-TEST",
    customerId: "customer-test",
    amountMinor: 12.5,
    provider: "STRIPE",
    idempotencyKey: "test-key"
  });

  assert.ok(payment.validateSync()?.errors.amountMinor);
});

test("Unique active payment index declared", () => {
  assert.ok(
    Payment.schema.indexes().some(
      ([, options]) =>
        options.name === "one_active_payment_per_request" &&
        options.unique === true
    )
  );
});

test("Unique paid payment index declared", () => {
  assert.ok(
    Payment.schema.indexes().some(
      ([, options]) =>
        options.name === "one_paid_payment_per_request" &&
        options.unique === true
    )
  );
});

console.log(`ALL ${passed} PAYMENT VALIDATION TESTS PASSED`);
