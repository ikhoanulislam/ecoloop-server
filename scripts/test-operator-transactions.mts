import assert from "node:assert/strict";

import mongoose from "mongoose";

import { MongoMemoryReplSet } from "mongodb-memory-server";

const DB_NAME = "ecoloop_operator_transaction_test";

let replica: MongoMemoryReplSet | undefined;

let passed = 0;

function pass(message: string) {

  passed++;

  console.log(`[PASS] ${message}`);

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

  // Override environment before importing application services.

  process.env.NODE_ENV = "test";

  process.env.MONGODB_URI = replica.getUri();

  process.env.MONGODB_DB_NAME = DB_NAME;

  const {

    lockOperator,

    withOperatorTransaction,

    OperatorTransactionError

  } = await import(

    "../src/modules/operators/operator-transaction.service.js"

  );

  const { changeOperatorStatus } = await import(

    "../src/modules/operators/operator-status.service.js"

  );

  const { WasteRequest } = await import(

    "../src/modules/requests/request.model.js"

  );

  await mongoose.connect(replica.getUri(), {

    dbName: DB_NAME,

    serverSelectionTimeoutMS: 15000

  });

  assert.equal(mongoose.connection.name, DB_NAME);

  const db = mongoose.connection.db;

  assert.ok(db);

  const users = db.collection("user");

  await users.insertOne({

    name: "Initialization fixture",

    role: "customer"

  });

  await WasteRequest.init();

  pass("Isolated database and actual models initialized");

  async function createOperator(

    role = "operator",

    active = true

  ) {

    const id = new mongoose.Types.ObjectId();

    await users.insertOne({

      _id: id,

      name: "Test Operator",

      email: `${id}@example.test`,

      role,

      active,

      assignmentVersion: 0,

      createdAt: new Date(),

      updatedAt: new Date()

    });

    return id;

  }

  async function createRequest() {

    const id = new mongoose.Types.ObjectId();

    return WasteRequest.create({

      _id: id,

      requestNumber: `ECO-${id.toHexString()}`,

      customerId: "test-customer",

      customerName: "Test Customer",

      items: [{

        categoryId: new mongoose.Types.ObjectId(),

        categoryName: "Plastic",

        estimatedWeight: 10,

        pricePerKg: 15

      }],

      areaId: new mongoose.Types.ObjectId(),

      areaName: "Boyra",

      city: "Khulna",

      address: "Isolated test address",

      preferredDate: "2027-01-01",

      preferredTime: "09:00-12:00",

      estimatedFee: 150,

      status: "REQUESTED",

      paymentStatus: "UNPAID",

      processingStatus: "PENDING"

    });

  }

  async function assign(

    requestId: mongoose.Types.ObjectId,

    operatorId: mongoose.Types.ObjectId

  ) {

    return withOperatorTransaction(async session => {

      const operator = await lockOperator(

        operatorId.toHexString(),

        session

      );

      const updated = await WasteRequest.findOneAndUpdate(

        {

          _id: requestId,

          status: "REQUESTED",

          paymentStatus: "UNPAID",

          collectedAt: null

        },

        {

          $set: {

            operatorId: String(operator._id),

            operatorName: String(operator.name),

            status: "APPROVED"

          }

        },

        {

          session,

          new: true,

          runValidators: true

        }

      );

      if (!updated) {

        throw new OperatorTransactionError(

          409,

          "Request unavailable"

        );

      }

      return updated;

    });

  }

  function conflict(error: unknown) {

    return (

      error instanceof OperatorTransactionError &&

      error.status === 409

    );

  }

  // TEST 1: Unused operator

  const unused = await createOperator();

  await changeOperatorStatus(String(unused), false);

  assert.equal(

    (await users.findOne({ _id: unused }))?.active,

    false

  );

  pass("Unused operator deactivated");

  // TEST 2: Inactive operator assignment rejected

  const blockedRequest = await createRequest();

  await assert.rejects(

    assign(blockedRequest._id, unused),

    conflict

  );

  assert.equal(

    (await WasteRequest.findById(blockedRequest._id))?.status,

    "REQUESTED"

  );

  pass("Inactive operator cannot receive assignment");

  // TEST 3: Reactivation

  await changeOperatorStatus(String(unused), true);

  assert.equal(

    (await users.findOne({ _id: unused }))?.active,

    true

  );

  pass("Operator reactivation succeeds");

  // TEST 4: Outstanding assignment protection

  await assign(blockedRequest._id, unused);

  await assert.rejects(

    changeOperatorStatus(String(unused), false),

    conflict

  );

  assert.equal(

    (await users.findOne({ _id: unused }))?.active,

    true

  );

  pass("Outstanding assignment blocks deactivation");

  // TEST 5: Completed history preservation

  // Direct fixture transition, not a payment/recycling test.

  await WasteRequest.updateOne(

    { _id: blockedRequest._id },

    {

      $set: {

        status: "COMPLETED",

        paymentStatus: "PAID",

        processingStatus: "PROCESSED",

        completedAt: new Date()

      }

    }

  );

  await changeOperatorStatus(String(unused), false);

  assert.ok(

    await WasteRequest.exists({

      _id: blockedRequest._id,

      operatorId: String(unused),

      status: "COMPLETED"

    })

  );

  pass("Completed history preserved after deactivation");

  // TEST 6: Role protection

  const customer = await createOperator("customer");

  await assert.rejects(

    changeOperatorStatus(String(customer), false),

    error =>

      error instanceof OperatorTransactionError &&

      error.status === 404

  );

  assert.equal(

    (await users.findOne({ _id: customer }))?.active,

    true

  );

  pass("Customer account protected");

  // TEST 7: Transaction rollback

  const rollbackOperator = await createOperator();

  const rollbackRequest = await createRequest();

  await assert.rejects(

    withOperatorTransaction(async session => {

      await lockOperator(

        String(rollbackOperator),

        session

      );

      await WasteRequest.updateOne(

        { _id: rollbackRequest._id },

        {

          $set: {

            operatorId: String(rollbackOperator),

            status: "APPROVED"

          }

        },

        { session }

      );

      throw new Error("Intentional rollback");

    }),

    /Intentional rollback/

  );

  const rolledBackUser = await users.findOne({

    _id: rollbackOperator

  });

  assert.equal(rolledBackUser?.assignmentVersion, 0);

  const rolledBackRequest = await WasteRequest.findById(

    rollbackRequest._id

  );

  assert.equal(rolledBackRequest?.operatorId, null);

  assert.equal(rolledBackRequest?.status, "REQUESTED");

  pass("Failed assignment rolls back all writes");

  // TEST 8: Concurrent assignment and deactivation

  let assignmentWins = 0;

  let deactivationWins = 0;

  for (let round = 0; round < 20; round++) {

    const operatorId = await createOperator();

    const request = await createRequest();

    const [assignment, deactivation] =

      await Promise.allSettled([

        assign(request._id, operatorId),

        changeOperatorStatus(String(operatorId), false)

      ]);

    const operator = await users.findOne({

      _id: operatorId

    });

    const saved = await WasteRequest.findById(

      request._id

    );

    assert.ok(operator);

    assert.ok(saved);

    if (assignment.status === "fulfilled") {

      assignmentWins++;

      assert.equal(deactivation.status, "rejected");

      if (deactivation.status === "rejected") {

        assert.ok(conflict(deactivation.reason));

      }

      assert.equal(operator.active, true);

      assert.equal(saved.operatorId, String(operatorId));

      assert.equal(saved.status, "APPROVED");

    } else {

      deactivationWins++;

      assert.ok(conflict(assignment.reason));

      assert.equal(deactivation.status, "fulfilled");

      assert.equal(operator.active, false);

      assert.equal(saved.operatorId, null);

      assert.equal(saved.status, "REQUESTED");

    }

  }

  pass("20 concurrent assignment/deactivation rounds");

  console.log({

    assignmentWins,

    deactivationWins

  });

  console.log(

    `\nALL ${passed} OPERATOR TEST CHECKS PASSED`

  );

}

try {

  await run();

} catch (error) {

  console.error("OPERATOR TRANSACTION TEST FAILED", error);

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
