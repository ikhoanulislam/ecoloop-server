import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { RecyclingCenter } from "../src/modules/recycling-centers/recycling-center.model.js";
import { RecyclingRecord } from "../src/modules/recycling/recycling.model.js";
import { WasteRequest } from "../src/modules/requests/request.model.js";
import { Payment } from "../src/modules/payments/payment.model.js";

import { lockRecyclingCenter } from "../src/modules/recycling-centers/center-reference.service.js";
import { removeRecyclingCenter } from "../src/modules/recycling-centers/center-removal.service.js";
import { getCenterPerformance } from "../src/modules/recycling-centers/center-performance.service.js";
import { completeRecycling } from "../src/modules/recycling/recycling.service.js";

const DB_NAME = "ecoloop_center_transaction_test";

const OPERATOR_ID = String(new mongoose.Types.ObjectId());
const CUSTOMER_ID = String(new mongoose.Types.ObjectId());

let replica: MongoMemoryReplSet | undefined;
let passed = 0;

function pass(message: string) {
  passed++;
  console.log(`[PASS] ${message}`);
}

async function createCenter() {

  return RecyclingCenter.create({

    name: `Center-${new mongoose.Types.ObjectId()}`,
    city: "Khulna",
    address: "Isolated test facility",
    contact: "",
    description: "Integration test fixture",
    active: true

  });

}

async function createPaidRequest(weight = 10) {

  const id = new mongoose.Types.ObjectId();
  const categoryId = new mongoose.Types.ObjectId();
  const fee = weight * 15;
  const now = new Date();

  const request = await WasteRequest.create({

    _id: id,
    requestNumber: `ECO-${id}`,

    customerId: CUSTOMER_ID,
    customerName: "Test Customer",

    operatorId: OPERATOR_ID,
    operatorName: "Test Operator",

    items: [{

      categoryId,
      categoryName: "Plastic",
      estimatedWeight: weight,
      actualWeight: weight,
      pricePerKg: 15

    }],

    areaId: new mongoose.Types.ObjectId(),
    areaName: "Test Area",
    city: "Khulna",
    address: "Isolated pickup address",

    preferredDate: "2027-01-01",
    preferredTime: "09:00-12:00",

    estimatedFee: fee,
    finalFee: fee,

    status: "PAID",
    paymentStatus: "PAID",
    processingStatus: "PENDING",

    collectedAt: now,
    paidAt: now

  });

  await Payment.create({

    requestId: request._id,
    requestNumber: request.requestNumber,
    customerId: CUSTOMER_ID,

    amountMinor: Math.round(fee * 100),
    currency: "bdt",

    provider: "STRIPE",
    status: "PAID",

    idempotencyKey: `test-${id}`,
    stripeSessionId: `cs_test_${id}`,
    stripePaymentIntentId: `pi_test_${id}`,

    paidAt: now

  });

  return {

    requestId: String(request._id),
    categoryId: String(categoryId),
    weight

  };

}

type Fixture = Awaited<ReturnType<typeof createPaidRequest>>;

async function processPickup(
  fixture: Fixture,
  centerId?: string,
  recovery = 0.9
) {

  const recycled = fixture.weight * recovery;

  return completeRecycling(

    fixture.requestId,
    OPERATOR_ID,

    {

      ...(centerId ? { centerId } : {}),

      materials: [{

        categoryId: fixture.categoryId,
        recycledWeight: recycled,
        reusedWeight: 0,
        disposedWeight: fixture.weight - recycled

      }],

      notes: "Isolated integration test"

    }

  );

}

async function assertPending(fixture: Fixture) {

  const request = await WasteRequest.findById(
    fixture.requestId
  ).lean();

  assert.equal(request?.status, "PAID");
  assert.equal(request?.processingStatus, "PENDING");

  assert.equal(

    await RecyclingRecord.countDocuments({
      requestId: fixture.requestId
    }),

    0

  );

}

async function run() {

  replica = await MongoMemoryReplSet.create({

    replSet: {
      count: 1,
      storageEngine: "wiredTiger"
    },

    instanceOpts: [{
      ip: "127.0.0.1"
    }]

  });

  await mongoose.connect(replica.getUri(), {

    dbName: DB_NAME,
    serverSelectionTimeoutMS: 15000

  });

  assert.equal(mongoose.connection.name, DB_NAME);

  await RecyclingCenter.init();
  await WasteRequest.init();
  await Payment.init();
  await RecyclingRecord.init();

  pass("Isolated database initialized");

  // TEST 1: Empty center statistics

  const empty = await createCenter();

  const emptyStats = await getCenterPerformance(
    String(empty._id)
  );

  assert.equal(emptyStats.processedRequests, 0);
  assert.equal(emptyStats.totalCollected, 0);
  assert.equal(emptyStats.recoveryRate, 0);
  assert.equal(emptyStats.hasHistoricalRecords, false);

  pass("Empty center statistics");

  // TEST 2: Actual recycling completion

  const center = await createCenter();
  const centerId = String(center._id);

  const first = await createPaidRequest(10);

  const result = await processPickup(first, centerId, 0.9);

  assert.ok(result);
  assert.equal(result.request.status, "COMPLETED");
  assert.equal(result.request.processingStatus, "PROCESSED");
  assert.equal(String(result.recycling.centerId), centerId);
  assert.equal(result.recycling.centerName, center.name);

  pass("Actual recycling completion");

  // TEST 3: Weighted recovery calculation

  const second = await createPaidRequest(90);

  await processPickup(second, centerId, 0.5);

  const stats = await getCenterPerformance(centerId);

  assert.equal(stats.processedRequests, 2);
  assert.equal(stats.totalCollected, 100);
  assert.equal(stats.totalRecycled, 54);
  assert.equal(stats.totalDisposed, 46);
  assert.equal(stats.totalRecovered, 54);

  assert.ok(
    Math.abs(stats.recoveryRate - 54) < 0.000001
  );

  pass("Weighted recovery rate is 54 percent");

  // TEST 4: Historical record protection

  const removal = await removeRecyclingCenter(centerId);

  assert.equal(removal?.action, "deactivated");
  assert.equal(removal?.processedRequests, 2);
  assert.equal(removal?.hasHistoricalRecords, true);

  assert.equal(

    await RecyclingRecord.countDocuments({
      centerId
    }),

    2

  );

  assert.equal(

    (await RecyclingCenter.findById(centerId))?.active,

    false

  );

  pass("Historical recycling records preserved");

  // TEST 5: Inactive center rejection

  const inactive = await createPaidRequest();

  await assert.rejects(

    processPickup(inactive, centerId),

    /Select an active recycling center/

  );

  await assertPending(inactive);

  pass("Inactive center rejects processing");

  // TEST 6: Optional center

  const optional = await createPaidRequest();

  const optionalResult = await processPickup(optional);

  assert.ok(optionalResult);
  assert.equal(optionalResult.recycling.centerId, null);
  assert.equal(optionalResult.request.status, "COMPLETED");

  pass("Recycling without optional center");

  // TEST 7: Duplicate processing

  await assert.rejects(

    processPickup(first, centerId),

    /not eligible|already been processed/

  );

  assert.equal(

    await RecyclingRecord.countDocuments({
      requestId: first.requestId
    }),

    1

  );

  pass("Duplicate recycling prevented");

  // TEST 8: Invalid balance rolls back center lock

  const rollbackCenter = await createCenter();
  const rollback = await createPaidRequest();

  const before = await RecyclingCenter.findById(
    rollbackCenter._id
  ).select("+referenceVersion").lean();

  // 9 + 0 + 5 = 14 kg, but collected weight is 10 kg.

  await assert.rejects(

    completeRecycling(

      rollback.requestId,
      OPERATOR_ID,

      {

        centerId: String(rollbackCenter._id),

        materials: [{

          categoryId: rollback.categoryId,
          recycledWeight: 9,
          reusedWeight: 0,
          disposedWeight: 5

        }],

        notes: ""

      }

    )

  );

  const after = await RecyclingCenter.findById(
    rollbackCenter._id
  ).select("+referenceVersion").lean();

  assert.equal(
    after?.referenceVersion,
    before?.referenceVersion
  );

  await assertPending(rollback);

  pass("Invalid material balance rolls back transaction");

  // TEST 9: Unused center removal

  const unused = await removeRecyclingCenter(
    String(empty._id)
  );

  assert.equal(unused?.action, "deactivated");
  assert.equal(unused?.processedRequests, 0);
  assert.equal(unused?.permanentDeletionEnabled, false);

  pass("Unused center respects safety gate");

  // TEST 10: Reactivation

  await RecyclingCenter.updateOne(

    { _id: centerId },

    { $set: { active: true } }

  );

  const restored = await processPickup(inactive, centerId);

  assert.equal(restored?.request.status, "COMPLETED");

  pass("Reactivated center accepts recycling");

  // TEST 11: Explicit transaction rollback

  const session = await mongoose.startSession();

  try {

    await assert.rejects(

      session.withTransaction(async () => {

        const locked = await lockRecyclingCenter(
          centerId,
          session
        );

        assert.ok(locked);

        await RecyclingCenter.updateOne(

          { _id: centerId },

          { $set: { active: false } },

          { session }

        );

        throw new Error("Intentional rollback");

      }),

      /Intentional rollback/

    );

  } finally {

    await session.endSession();

  }

  assert.equal(

    (await RecyclingCenter.findById(centerId))?.active,

    true

  );

  pass("Explicit transaction rollback");

  // TEST 12: Concurrent processing and removal

  let processingWins = 0;
  let removalWins = 0;

  for (let round = 0; round < 20; round++) {

    const concurrentCenter = await createCenter();

    const id = String(concurrentCenter._id);

    const fixture = await createPaidRequest();

    const operations = round % 2 === 0

      ? [
          processPickup(fixture, id),
          removeRecyclingCenter(id)
        ]

      : [
          removeRecyclingCenter(id),
          processPickup(fixture, id)
        ];

    const results = await Promise.allSettled(operations);

    const processing = results[round % 2 === 0 ? 0 : 1];

    const removing = results[round % 2 === 0 ? 1 : 0];

    assert.equal(removing.status, "fulfilled");

    const finalCenter = await RecyclingCenter.findById(id);

    assert.ok(finalCenter);
    assert.equal(finalCenter.active, false);

    if (processing.status === "fulfilled") {

      processingWins++;

      assert.ok(processing.value);

      assert.equal(

        await RecyclingRecord.countDocuments({
          requestId: fixture.requestId,
          centerId: id
        }),

        1

      );

      assert.equal(

        (await WasteRequest.findById(
          fixture.requestId
        ))?.status,

        "COMPLETED"

      );

      if (removing.status === "fulfilled") {
        assert.equal(removing.value?.processedRequests, 1);
      }

    } else {

      removalWins++;

      assert.match(
        String(processing.reason),
        /Select an active recycling center/
      );

      await assertPending(fixture);

      if (removing.status === "fulfilled") {
        assert.equal(removing.value?.processedRequests, 0);
      }

    }

  }

  pass("20 concurrent processing/removal rounds");

  console.log({ processingWins, removalWins });

  console.log(`\nALL ${passed} CENTER TEST CHECKS PASSED`);

}

try {

  await run();

} catch (error) {

  console.error("CENTER TRANSACTION TEST FAILED", error);

  process.exitCode = 1;

} finally {

  try {

    await mongoose.disconnect();

  } finally {

    if (replica) {
      await replica.stop();
    }

  }

}

