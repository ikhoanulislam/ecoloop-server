import "dotenv/config";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { RecyclingCenter } from "../src/modules/recycling-centers/recycling-center.model.js";
import { RecyclingRecord } from "../src/modules/recycling/recycling.model.js";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME;

assert.ok(uri, "MongoDB URI missing");
assert.ok(dbName, "MongoDB database name missing");

try {
  await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 10000
  });

  console.log("MongoDB connected");

  await RecyclingCenter.createIndexes();
  await RecyclingRecord.createIndexes();

  const centerIndexes =
    await RecyclingCenter.collection.indexes();

  const recordIndexes =
    await RecyclingRecord.collection.indexes();

  const uniqueRequestIndex = recordIndexes.find(
    index => index.name === "requestId_1"
  );

  assert.ok(uniqueRequestIndex, "Request index missing");

  assert.equal(
    uniqueRequestIndex.unique,
    true,
    "Request index must be unique"
  );

  assert.deepEqual(
    uniqueRequestIndex.key,
    { requestId: 1 }
  );

  assert.ok(
    centerIndexes.some(
      index => index.name === "active_1_city_1_name_1"
    ),
    "Active center index missing"
  );

  console.log("\nCENTER INDEXES");

  console.table(centerIndexes.map(index => ({
    name: index.name,
    unique: index.unique ?? false
  })));

  console.log("\nRECYCLING RECORD INDEXES");

  console.table(recordIndexes.map(index => ({
    name: index.name,
    unique: index.unique ?? false
  })));

  console.log("RECYCLING INDEX VERIFICATION PASSED");

} finally {
  await mongoose.disconnect();
}
