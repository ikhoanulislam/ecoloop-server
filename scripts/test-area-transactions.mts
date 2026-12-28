import assert from "node:assert/strict";

import mongoose from "mongoose";

import { MongoMemoryReplSet } from "mongodb-memory-server";

import { ServiceArea } from "../src/modules/areas/area.model.js";

import { WasteRequest } from "../src/modules/requests/request.model.js";

import { lockServiceArea } from "../src/modules/areas/area-reference.service.js";

import { getAreaDependencies } from "../src/modules/areas/area-dependency.service.js";

import { removeServiceArea } from "../src/modules/areas/area-removal.service.js";

const DB_NAME = "ecoloop_area_transaction_test";

let replica: MongoMemoryReplSet | undefined;

let passed = 0;

function pass(message: string) {

  passed++;

  console.log(`[PASS] ${message}`);

}

async function createArea() {

  return ServiceArea.create({

    name: `Area-${new mongoose.Types.ObjectId()}`,

    city: "Khulna",

    description: "Isolated service area test fixture",

    active: true

  });

}

async function createPickup(areaId: string) {

  const session = await mongoose.startSession();

  try {

    return await session.withTransaction(async () => {

      const area = await lockServiceArea(

        areaId,

        session

      );

      if (!area) {

        throw new Error("Area unavailable");

      }

      const id = new mongoose.Types.ObjectId();

      const [request] = await WasteRequest.create([{

        _id: id,

        requestNumber: `ECO-${id}`,

        customerId: "test-customer",

        customerName: "Test Customer",

        items: [{

          categoryId: new mongoose.Types.ObjectId(),

          categoryName: "Plastic",

          estimatedWeight: 10,

          pricePerKg: 15

        }],

        areaId: area._id,

        areaName: area.name,

        city: area.city,

        address: "Isolated test address",

        preferredDate: "2027-01-01",

        preferredTime: "09:00-12:00",

        estimatedFee: 150,

        status: "REQUESTED",

        paymentStatus: "UNPAID",

        processingStatus: "PENDING"

      }], { session });

      assert.ok(request);

      return request;

    });

  } finally {

    await session.endSession();

  }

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

  await ServiceArea.init();

  await WasteRequest.init();

  pass("Isolated database initialized");

  // TEST 1: Unused area removal

  const unused = await createArea();

  const unusedResult = await removeServiceArea(

    String(unused._id)

  );

  assert.equal(unusedResult?.action, "deactivated");

  assert.equal(unusedResult?.totalRequests, 0);

  assert.equal(

    unusedResult?.permanentDeletionEnabled,

    false

  );

  assert.equal(

    (await ServiceArea.findById(unused._id))?.active,

    false

  );

  pass("Unused area safely deactivated");

  // TEST 2: Existing pickup history

  const used = await createArea();

  const request = await createPickup(String(used._id));

  const usedResult = await removeServiceArea(

    String(used._id)

  );

  assert.equal(usedResult?.action, "deactivated");

  assert.equal(usedResult?.hasHistoricalRecords, true);

  assert.equal(usedResult?.totalRequests, 1);

  const preserved = await WasteRequest.findById(

    request._id

  );

  assert.ok(preserved);

  assert.equal(String(preserved.areaId), String(used._id));

  assert.equal(preserved.areaName, used.name);

  assert.equal(preserved.estimatedFee, 150);

  pass("Historical pickup records preserved");

  // TEST 3: Dependency statistics

  const statsArea = await createArea();

  const statuses = [

    "REQUESTED",

    "APPROVED",

    "SCHEDULED",

    "COMPLETED",

    "CANCELLED",

    "REJECTED"

  ] as const;

  for (const status of statuses) {

    const pickup = await createPickup(

      String(statsArea._id)

    );

    // Direct fixture update for statistics testing.

    await WasteRequest.updateOne(

      { _id: pickup._id },

      { $set: { status } }

    );

  }

  const stats = await getAreaDependencies(

    String(statsArea._id)

  );

  assert.equal(stats.totalRequests, 6);

  assert.equal(stats.outstandingRequests, 3);

  assert.equal(stats.completedRequests, 1);

  assert.equal(stats.cancelledRequests, 1);

  assert.equal(stats.rejectedRequests, 1);

  assert.equal(stats.hasHistoricalRecords, true);

  assert.equal(stats.canPermanentlyDelete, false);

  pass("Dependency statistics accurate");

  // TEST 4: Inactive area protection

  await assert.rejects(

    createPickup(String(used._id)),

    /Area unavailable/

  );

  assert.equal(

    await WasteRequest.countDocuments({

      areaId: used._id

    }),

    1

  );

  pass("Inactive area rejects new pickup");

  // TEST 5: Reactivation

  await ServiceArea.updateOne(

    { _id: used._id },

    { $set: { active: true } }

  );

  await createPickup(String(used._id));

  assert.equal(

    await WasteRequest.countDocuments({

      areaId: used._id

    }),

    2

  );

  pass("Reactivated area accepts new pickup");

  // TEST 6: Invalid ID

  await assert.rejects(

    removeServiceArea("invalid-id"),

    /Invalid service area ID/

  );

  pass("Invalid area ID rejected");

  // TEST 7: Missing area

  const missing = await removeServiceArea(

    String(new mongoose.Types.ObjectId())

  );

  assert.equal(missing, null);

  pass("Missing area handled correctly");

  // TEST 8: Rollback

  const rollbackArea = await createArea();

  const before = await ServiceArea.findById(

    rollbackArea._id

  ).select("+referenceVersion").lean();

  const session = await mongoose.startSession();

  try {

    await assert.rejects(

      session.withTransaction(async () => {

        const locked = await lockServiceArea(

          String(rollbackArea._id),

          session

        );

        assert.ok(locked);

        await ServiceArea.updateOne(

          { _id: rollbackArea._id },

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

  const after = await ServiceArea.findById(

    rollbackArea._id

  ).select("+referenceVersion").lean();

  assert.equal(after?.active, true);

  assert.equal(

    after?.referenceVersion,

    before?.referenceVersion

  );

  pass("Failed transaction rolls back area writes");

  // TEST 9: Concurrent pickup and removal

  let pickupWins = 0;

  let removalWins = 0;

  for (let round = 0; round < 20; round++) {

    const area = await createArea();

    const id = String(area._id);

    const operations = round % 2 === 0

      ? [createPickup(id), removeServiceArea(id)]

      : [removeServiceArea(id), createPickup(id)];

    const results = await Promise.allSettled(operations);

    const pickup = results[round % 2 === 0 ? 0 : 1];

    const removal = results[round % 2 === 0 ? 1 : 0];

    assert.equal(removal.status, "fulfilled");

    const finalArea = await ServiceArea.findById(area._id);

    assert.ok(finalArea);

    assert.equal(finalArea.active, false);

    const count = await WasteRequest.countDocuments({

      areaId: area._id

    });

    if (pickup.status === "fulfilled") {

      pickupWins++;

      assert.equal(count, 1);

    } else {

      removalWins++;

      assert.match(

        String(pickup.reason),

        /Area unavailable/

      );

      assert.equal(count, 0);

    }

  }

  pass("20 concurrent pickup/removal rounds");

  console.log({ pickupWins, removalWins });

  console.log(`\nALL ${passed} AREA TEST CHECKS PASSED`);

}

try {

  await run();

} catch (error) {

  console.error("AREA TRANSACTION TEST FAILED", error);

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
