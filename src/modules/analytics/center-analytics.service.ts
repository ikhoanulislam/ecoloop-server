import {
  RecyclingCenter,
} from "../recycling-centers/recycling-center.model.js";

import {
  RecyclingRecord,
} from "../recycling/recycling.model.js";

interface CenterTotals {
  processedRequests: number;
  totalCollected: number;
  totalRecycled: number;
  totalReused: number;
  totalDisposed: number;
}

interface CenterAggregation extends CenterTotals {
  _id: unknown;
  centerName: string;
}

function emptyTotals(): CenterTotals {
  return {
    processedRequests: 0,
    totalCollected: 0,
    totalRecycled: 0,
    totalReused: 0,
    totalDisposed: 0,
  };
}

function calculateMetrics(totals: CenterTotals) {
  const recoveredWeight =
    totals.totalRecycled +
    totals.totalReused;

  return {
    processedRequests:
      totals.processedRequests,

    totalCollected:
      totals.totalCollected,

    totalRecycled:
      totals.totalRecycled,

    totalReused:
      totals.totalReused,

    totalDisposed:
      totals.totalDisposed,

    recoveredWeight,

    recoveryRate:
      totals.totalCollected > 0
        ? Math.round(
            recoveredWeight /
            totals.totalCollected *
            10000
          ) / 100
        : null,
  };
}

export async function getCenterAnalytics() {
  const [centers, records] =
    await Promise.all([

      RecyclingCenter.find()
        .select("_id name city active")
        .lean(),

      RecyclingRecord.aggregate<CenterAggregation>([
        {
          $sort: {
            processedAt: -1,
            _id: -1,
          },
        },

        {
          $group: {
            _id: {
              $ifNull: ["$centerId", null],
            },

            centerName: {
              $first: "$centerName",
            },

            processedRequests: {
              $sum: 1,
            },

            totalCollected: {
              $sum: "$totalCollected",
            },

            totalRecycled: {
              $sum: "$totalRecycled",
            },

            totalReused: {
              $sum: "$totalReused",
            },

            totalDisposed: {
              $sum: "$totalDisposed",
            },
          },
        },
      ]),

    ]);

  const recordMap = new Map(
    records
      .filter(record => record._id != null)
      .map(record => [
        String(record._id),
        record,
      ])
  );

  const knownIds = new Set(
    centers.map(center => String(center._id))
  );

  const facilities = centers.map(center => {
    const centerId = String(center._id);

    return {
      centerId,
      centerName: center.name,
      city: center.city,
      active: center.active,
      archived: false,

      ...calculateMetrics(
        recordMap.get(centerId) ??
        emptyTotals()
      ),
    };
  });

  // Preserve historical processing records
  // even if their facility no longer exists.
  for (const record of records) {
    if (record._id == null) continue;

    const centerId = String(record._id);

    if (knownIds.has(centerId)) continue;

    facilities.push({
      centerId,

      centerName:
        record.centerName ||
        "Historical facility",

      city: "",
      active: false,
      archived: true,

      ...calculateMetrics(record),
    });
  }

  facilities.sort(
    (a, b) =>
      b.totalCollected - a.totalCollected ||
      a.centerName.localeCompare(b.centerName)
  );

  const unassigned = calculateMetrics(
    records.find(record => record._id == null) ??
    emptyTotals()
  );

  const totals = records.reduce(
    (sum, record) => ({
      processedRequests:
        sum.processedRequests +
        record.processedRequests,

      totalCollected:
        sum.totalCollected +
        record.totalCollected,

      totalRecycled:
        sum.totalRecycled +
        record.totalRecycled,

      totalReused:
        sum.totalReused +
        record.totalReused,

      totalDisposed:
        sum.totalDisposed +
        record.totalDisposed,
    }),
    emptyTotals()
  );

  return {
    period: "all-time",

    totalCenters:
      centers.length,

    activeCenters:
      centers.filter(center => center.active)
        .length,

    inactiveCenters:
      centers.filter(center => !center.active)
        .length,

    historicalCenters:
      facilities.filter(center => center.archived)
        .length,

    ...calculateMetrics(totals),

    facilities,
    unassigned,
  };
}
