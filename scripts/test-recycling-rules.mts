import assert from "node:assert/strict";

import {
  processRecyclingSchema
} from "../src/modules/recycling/recycling.schema.js";

import {
  calculateRecycling
} from "../src/modules/recycling/recycling.rules.js";

const paper = "507f1f77bcf86cd799439011";
const metal = "507f1f77bcf86cd799439012";

const collected = [
  {
    categoryId: paper,
    categoryName: "Paper",
    actualWeight: 28
  },
  {
    categoryId: metal,
    categoryName: "Metal",
    actualWeight: 12
  }
];

const materials = [
  {
    categoryId: paper,
    recycledWeight: 20,
    reusedWeight: 4,
    disposedWeight: 4
  },
  {
    categoryId: metal,
    recycledWeight: 10,
    reusedWeight: 2,
    disposedWeight: 0
  }
];

let passed = 0;

function test(name: string, run: () => void) {
  run();
  passed++;
  console.log(`PASS: ${name}`);
}

test("Valid material balance", () => {
  const result = calculateRecycling(
    collected,
    materials
  );

  assert.equal(result.totalCollected, 40);
  assert.equal(result.totalRecycled, 30);
  assert.equal(result.totalReused, 6);
  assert.equal(result.totalDisposed, 4);
  assert.equal(result.recoveryRate, 90);
});

test("Valid processing payload", () => {
  assert.ok(
    processRecyclingSchema.safeParse({
      materials
    }).success
  );
});

test("Overweight processing rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      { ...materials[0], recycledWeight: 21 },
      materials[1]
    ]
  ));
});

test("Underweight processing rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      { ...materials[0], recycledWeight: 19 },
      materials[1]
    ]
  ));
});

test("Missing category rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [materials[0]]
  ));
});

test("Duplicate category rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [materials[0], materials[0]]
  ));
});

test("Unknown category rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      {
        ...materials[0],
        categoryId: "507f1f77bcf86cd799439099"
      },
      materials[1]
    ]
  ));
});

test("Negative weight rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      { ...materials[0], recycledWeight: -1 },
      materials[1]
    ]
  ));
});

test("NaN weight rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      { ...materials[0], recycledWeight: NaN },
      materials[1]
    ]
  ));
});

test("Infinite weight rejected", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      { ...materials[0], recycledWeight: Infinity },
      materials[1]
    ]
  ));
});

test("Missing actual weight rejected", () => {
  assert.throws(() => calculateRecycling(
    [
      { ...collected[0], actualWeight: undefined },
      collected[1]
    ],
    materials
  ));
});

test("Invalid center ID rejected", () => {
  assert.ok(
    !processRecyclingSchema.safeParse({
      materials,
      centerId: "invalid-center"
    }).success
  );
});

test("Duplicate payload category rejected", () => {
  assert.ok(
    !processRecyclingSchema.safeParse({
      materials: [materials[0], materials[0]]
    }).success
  );
});

test("Client-supplied recovery rate rejected", () => {
  assert.ok(
    !processRecyclingSchema.safeParse({
      materials,
      recoveryRate: 100
    }).success
  );
});

test("Client-supplied payment status rejected", () => {
  assert.ok(
    !processRecyclingSchema.safeParse({
      materials,
      paymentStatus: "PAID"
    }).success
  );
});

test("Decimal weight balance", () => {
  const result = calculateRecycling(
    [{
      categoryId: paper,
      categoryName: "Paper",
      actualWeight: 0.3
    }],
    [{
      categoryId: paper,
      recycledWeight: 0.1,
      reusedWeight: 0.2,
      disposedWeight: 0
    }]
  );

  assert.equal(result.recoveryRate, 100);
});

test("Zero total rejected", () => {
  assert.throws(() => calculateRecycling(
    [{
      categoryId: paper,
      categoryName: "Paper",
      actualWeight: 0
    }],
    [{
      categoryId: paper,
      recycledWeight: 0,
      reusedWeight: 0,
      disposedWeight: 0
    }]
  ));
});

test("All disposed gives zero recovery", () => {
  const result = calculateRecycling(
    collected,
    [
      {
        categoryId: paper,
        recycledWeight: 0,
        reusedWeight: 0,
        disposedWeight: 28
      },
      {
        categoryId: metal,
        recycledWeight: 0,
        reusedWeight: 0,
        disposedWeight: 12
      }
    ]
  );

  assert.equal(result.recoveryRate, 0);
});

test("Category mismatch despite correct grand total", () => {
  assert.throws(() => calculateRecycling(
    collected,
    [
      { ...materials[0], recycledWeight: 21 },
      { ...materials[1], recycledWeight: 9 }
    ]
  ));
});

console.log(`ALL ${passed} RECYCLING RULE TESTS PASSED`);
