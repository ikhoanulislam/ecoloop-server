import assert from "node:assert/strict";
import { Types } from "mongoose";

import { RecyclingCenter } from "../src/modules/recycling-centers/recycling-center.model.js";
import { RecyclingRecord } from "../src/modules/recycling/recycling.model.js";

const center = new RecyclingCenter({
  name: "Test Recovery Center",
  city: "Khulna",
  address: "Test address"
});

await center.validate();

assert.equal(center.active, true);

await assert.rejects(
  new RecyclingCenter({ name: "" }).validate()
);

const data = {
  requestId: new Types.ObjectId(),
  requestNumber: "ECO-TEST",
  operatorId: "test-operator",
  customerId: "test-customer",

  materials: [{
    categoryId: new Types.ObjectId(),
    categoryName: "Paper",
    collectedWeight: 40,
    recycledWeight: 30,
    reusedWeight: 6,
    disposedWeight: 4
  }],

  totalCollected: 40,
  totalRecycled: 30,
  totalReused: 6,
  totalDisposed: 4,
  recoveryRate: 90
};

await new RecyclingRecord(data).validate();

await assert.rejects(
  new RecyclingRecord({
    ...data,
    recoveryRate: 101
  }).validate()
);

await assert.rejects(
  new RecyclingRecord({
    ...data,
    totalDisposed: -1
  }).validate()
);

await assert.rejects(
  new RecyclingRecord({
    ...data,
    materials: []
  }).validate()
);

await assert.rejects(
  new RecyclingRecord({
    ...data,
    materials: [{
      ...data.materials[0],
      recycledWeight: -5
    }]
  }).validate()
);

console.log("ALL RECYCLING MODEL TESTS PASSED");
