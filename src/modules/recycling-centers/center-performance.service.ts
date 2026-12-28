import { Types } from "mongoose";

import { RecyclingRecord } from "../recycling/recycling.model.js";

type PerformanceTotals = {
  processedRequests: number;
  totalCollected: number;
  totalRecycled: number;
  totalReused: number;
  totalDisposed: number;
  lastProcessedAt: Date | null;
};

export async function getCenterPerformance(id: string) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new Error("Invalid recycling center ID");

  }

  const centerId = new Types.ObjectId(id);

  const [result] =
    await RecyclingRecord.aggregate<PerformanceTotals>([

      {

        $match: { centerId }

      },

      {

        $group: {

          _id: null,

          processedRequests: { $sum: 1 },

          totalCollected: {
            $sum: "$totalCollected"
          },

          totalRecycled: {
            $sum: "$totalRecycled"
          },

          totalReused: {
            $sum: "$totalReused"
          },

          totalDisposed: {
            $sum: "$totalDisposed"
          },

          lastProcessedAt: {
            $max: "$processedAt"
          }

        }

      },

      {

        $project: { _id: 0 }

      }

    ]);

  const totals: PerformanceTotals = result ?? {

    processedRequests: 0,

    totalCollected: 0,

    totalRecycled: 0,

    totalReused: 0,

    totalDisposed: 0,

    lastProcessedAt: null

  };

  const totalRecovered =

    totals.totalRecycled +

    totals.totalReused;

  const recoveryRate = totals.totalCollected > 0

    ? totalRecovered / totals.totalCollected * 100

    : 0;

  return {

    ...totals,

    totalRecovered,

    recoveryRate,

    hasHistoricalRecords:
      totals.processedRequests > 0,

    eligibleForPermanentDeletion:
      totals.processedRequests === 0,

    permanentDeletionEnabled: false,

    canPermanentlyDelete: false

  };

}
