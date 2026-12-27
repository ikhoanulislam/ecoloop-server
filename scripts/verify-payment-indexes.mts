import "dotenv/config";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import {
  Payment
} from "../src/modules/payments/payment.model.js";

async function main() {

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME;

  if (!uri || !dbName) {
    throw new Error("Database configuration unavailable");
  }

  try {

    await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 10000
    });

    console.log("PASS: MongoDB connected");

    await Payment.createIndexes();

    const indexes = await Payment.collection.indexes();

    const required = [
      "one_active_payment_per_request",
      "one_paid_payment_per_request",
      "one_active_or_paid_payment_per_request",
      "idempotencyKey_1",
      "stripeSessionId_1",
      "stripePaymentIntentId_1"
    ];

    for (const name of required) {

      const index = indexes.find(
        item => item.name === name
      );

      assert.ok(index, `Missing index: ${name}`);

      assert.equal(
        index.unique,
        true,
        `Index is not unique: ${name}`
      );

      console.log("PASS:", name);
    }

    const combined = indexes.find(
      item =>
        item.name === "one_active_or_paid_payment_per_request"
    );

    assert.deepEqual(
      combined?.partialFilterExpression,
      {
        status: {
          $in: ["CREATING", "PENDING", "PAID"]
        }
      }
    );

    console.log("PASS: Combined payment index filter");
    console.log("PAYMENT DATABASE INDEXES VERIFIED");

  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(
    "Index verification failed:",
    error instanceof Error ? error.name : "Unknown error"
  );

  process.exitCode = 1;
});
