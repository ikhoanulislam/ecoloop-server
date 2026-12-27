import assert from "node:assert/strict";
import { createRequestSchema } from "../src/modules/requests/request.schema.js";

const categoryId = "6b310898f5dd627d1200ee54";
const uploadId = "6b311b889357e37ca37b24b2";

const date = new Date(Date.now() + 86400000)
  .toISOString()
  .slice(0, 10);

const base = {
  items: [{
    categoryId,
    estimatedWeight: 5,
    description: "Plastic bottles"
  }],
  areaId: "6b311b889357e37ca37b24b2",
  address: "Sonadanga, Khulna, Bangladesh",
  preferredDate: date,
  preferredTime: "09:00-12:00",
  description: ""
};

assert.equal(
  createRequestSchema.safeParse(base).success,
  true
);

assert.equal(
  createRequestSchema.safeParse({
    ...base,
    items: [{
      ...base.items[0],
      imageUploadId: uploadId
    }]
  }).success,
  true
);

assert.equal(
  createRequestSchema.safeParse({
    ...base,
    items: [{
      ...base.items[0],
      imageUploadId: "invalid-id"
    }]
  }).success,
  false
);

assert.equal(
  createRequestSchema.safeParse({
    ...base,
    items: [{
      ...base.items[0],
      image: "https://example.com/image.jpg"
    }]
  }).success,
  false
);

assert.equal(
  createRequestSchema.safeParse({
    ...base,
    items: [{
      ...base.items[0],
      imageUploadId: uploadId,
      customerId: "another-customer"
    }]
  }).success,
  false
);

console.log("ALL 5 IMAGE ATTACHMENT VALIDATION TESTS PASSED");
