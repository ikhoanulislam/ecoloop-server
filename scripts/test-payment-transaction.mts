import "dotenv/config";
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

    const session = await mongoose.startSession();

    try {

      await session.withTransaction(async () => {

        await Payment.findOne({})
          .session(session)
          .lean();

      });

      console.log("PASS: MongoDB transaction executed");
      console.log("TRANSACTION CAPABILITY VERIFIED");

    } finally {
      await session.endSession();
    }

  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(
    "Transaction verification failed:",
    error instanceof Error ? error.name : "UnknownError"
  );
  process.exitCode = 1;
});
