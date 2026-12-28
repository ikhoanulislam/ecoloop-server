import type {
  ProcessRecyclingInput
} from "./recycling.schema.js";

type CollectedMaterial = {
  categoryId: string;
  categoryName: string;
  actualWeight?: number;
};

const EPSILON = 0.000001;

export class RecyclingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecyclingValidationError";
  }
}

function validWeight(value: unknown): value is number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1000;
}

export function calculateRecycling(
  collected: CollectedMaterial[],
  input: ProcessRecyclingInput["materials"]
) {
  if (
    collected.length < 1 ||
    collected.length > 50 ||
    input.length !== collected.length
  ) {
    throw new RecyclingValidationError(
      "Provide processing information for every collected category"
    );
  }

  const collectedIds = collected.map(
    item => item.categoryId.toLowerCase()
  );

  if (new Set(collectedIds).size !== collectedIds.length) {
    throw new RecyclingValidationError(
      "Collected categories must be unique"
    );
  }

  const submitted = new Map(
    input.map(item => [
      item.categoryId.toLowerCase(),
      item
    ])
  );

  if (submitted.size !== input.length) {
    throw new RecyclingValidationError(
      "Duplicate material categories"
    );
  }

  const materials = collected.map(item => {
    const actual = item.actualWeight;

    if (!validWeight(actual)) {
      throw new RecyclingValidationError(
        "Invalid actual collected weight"
      );
    }

    const entry = submitted.get(
      item.categoryId.toLowerCase()
    );

    if (!entry) {
      throw new RecyclingValidationError(
        `Missing category: ${item.categoryName}`
      );
    }

    const values = [
      entry.recycledWeight,
      entry.reusedWeight,
      entry.disposedWeight
    ];

    if (values.some(value => !validWeight(value))) {
      throw new RecyclingValidationError(
        `Invalid weight for ${item.categoryName}`
      );
    }

    const processed = values.reduce(
      (sum, value) => sum + value,
      0
    );

    if (
      Math.abs(processed - actual) > EPSILON ||
      (actual === 0 && processed !== 0)
    ) {
      throw new RecyclingValidationError(
        `Material balance mismatch for ${item.categoryName}`
      );
    }

    return {
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      collectedWeight: actual,
      recycledWeight: entry.recycledWeight,
      reusedWeight: entry.reusedWeight,
      disposedWeight: entry.disposedWeight
    };
  });

  const totals = materials.reduce(
    (sum, item) => ({
      totalCollected:
        sum.totalCollected + item.collectedWeight,

      totalRecycled:
        sum.totalRecycled + item.recycledWeight,

      totalReused:
        sum.totalReused + item.reusedWeight,

      totalDisposed:
        sum.totalDisposed + item.disposedWeight
    }),
    {
      totalCollected: 0,
      totalRecycled: 0,
      totalReused: 0,
      totalDisposed: 0
    }
  );

  if (totals.totalCollected <= 0) {
    throw new RecyclingValidationError(
      "Collected weight must be positive"
    );
  }

  const recoveryRate = Math.min(
    100,
    Number(
      (
        (totals.totalRecycled + totals.totalReused) /
        totals.totalCollected * 100
      ).toFixed(2)
    )
  );

  return {
    materials,
    ...totals,
    recoveryRate
  };
}
