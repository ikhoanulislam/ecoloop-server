import assert from "node:assert/strict";

import {
  scheduleRequestSchema,
  collectRequestSchema,
  awaitPaymentSchema
} from "../src/modules/requests/operator-request.schema.js";

import {
  calculateFee,
  canTransition
} from "../src/modules/requests/request.constants.js";

const tomorrow = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).format(new Date(Date.now() + 86400000));

const categoryId = "6b310898f5dd627d1200ee54";

const schedule = {
  scheduledDate: tomorrow,
  scheduledTime: "09:00-12:00"
};

const collection = {
  items: [
    {
      categoryId,
      actualWeight: 5.5
    }
  ]
};

let passed = 0;

function test(name: string, result: boolean) {
  assert.equal(result, true, name);
  passed++;
  console.log(`PASS: ${name}`);
}

test("Valid schedule",
  scheduleRequestSchema.safeParse(schedule).success);

test("Past schedule rejected",
  !scheduleRequestSchema.safeParse({
    ...schedule,
    scheduledDate: "2020-01-01"
  }).success);

test("Invalid calendar date rejected",
  !scheduleRequestSchema.safeParse({
    ...schedule,
    scheduledDate: "2099-02-30"
  }).success);

test("Invalid time slot rejected",
  !scheduleRequestSchema.safeParse({
    ...schedule,
    scheduledTime: "invalid"
  }).success);

test("Injected status rejected",
  !scheduleRequestSchema.safeParse({
    ...schedule,
    status: "COMPLETED"
  }).success);

test("Valid actual collection",
  collectRequestSchema.safeParse(collection).success);

test("Empty collection rejected",
  !collectRequestSchema.safeParse({
    items: []
  }).success);

test("Negative weight rejected",
  !collectRequestSchema.safeParse({
    items: [{ categoryId, actualWeight: -1 }]
  }).success);

test("Excessive weight rejected",
  !collectRequestSchema.safeParse({
    items: [{ categoryId, actualWeight: 1001 }]
  }).success);

test("All-zero collection rejected",
  !collectRequestSchema.safeParse({
    items: [{ categoryId, actualWeight: 0 }]
  }).success);

test("Duplicate categories rejected",
  !collectRequestSchema.safeParse({
    items: [
      { categoryId, actualWeight: 5 },
      { categoryId, actualWeight: 2 }
    ]
  }).success);

test("Injected final fee rejected",
  !collectRequestSchema.safeParse({
    ...collection,
    finalFee: 0
  }).success);

test("Injected operator ID rejected",
  !collectRequestSchema.safeParse({
    ...collection,
    operatorId: categoryId
  }).success);

test("Injected payment status rejected",
  !awaitPaymentSchema.safeParse({
    paymentStatus: "PAID"
  }).success);

test("Valid payment readiness input",
  awaitPaymentSchema.safeParse({}).success);

test("Final fee calculation",
  calculateFee([
    { weight: 5.5, pricePerKg: 15 },
    { weight: 2.2, pricePerKg: 20 }
  ]) === 126.5);

test("Approved to scheduled",
  canTransition("APPROVED", "SCHEDULED"));

test("Scheduled to collected",
  canTransition("SCHEDULED", "COLLECTED"));

test("Collected to awaiting payment",
  canTransition("COLLECTED", "AWAITING_PAYMENT"));

test("Direct scheduled to paid rejected",
  !canTransition("SCHEDULED", "PAID"));

console.log(`ALL ${passed} OPERATOR VALIDATION TESTS PASSED`);
