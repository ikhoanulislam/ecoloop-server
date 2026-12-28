import { WasteRequest } from "../requests/request.model.js";
import { Payment } from "../payments/payment.model.js";

interface AreaCollection {
  _id: unknown;
  areaName: string;
  city: string;
  totalRequests: number;
  collectedRequests: number;
  collectedWeight: number;
  completedRequests: number;
  cancelledRequests: number;
}

interface AreaRevenue {
  _id: unknown;
  revenueMinor: number;
  paidRequests: number;
}

export async function getAreaAnalytics() {

  const [collections, payments] =
    await Promise.all([

      WasteRequest.aggregate<AreaCollection>([
        {
          $match: {
            areaId: { $ne: null },
          },
        },

        {
          $sort: {
            createdAt: -1,
            _id: -1,
          },
        },

        {
          $project: {
            areaId: 1,
            areaName: 1,
            city: 1,
            status: 1,

            collected: {
              $eq: [
                { $type: "$collectedAt" },
                "date",
              ],
            },

            actualWeight: {
              $cond: [
                {
                  $eq: [
                    { $type: "$collectedAt" },
                    "date",
                  ],
                },
                { $sum: "$items.actualWeight" },
                0,
              ],
            },
          },
        },

        {
          $group: {
            _id: "$areaId",

            areaName: {
              $first: "$areaName",
            },

            city: {
              $first: "$city",
            },

            totalRequests: {
              $sum: 1,
            },

            collectedRequests: {
              $sum: {
                $cond: ["$collected", 1, 0],
              },
            },

            collectedWeight: {
              $sum: "$actualWeight",
            },

            completedRequests: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "COMPLETED"] },
                  1,
                  0,
                ],
              },
            },

            cancelledRequests: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "CANCELLED"] },
                  1,
                  0,
                ],
              },
            },
          },
        },

        {
          $sort: {
            collectedWeight: -1,
            areaName: 1,
            _id: 1,
          },
        },
      ]),

      Payment.aggregate<AreaRevenue>([
        {
          $match: {
            status: "PAID",
            currency: "bdt",
          },
        },

        {
          $group: {
            _id: "$requestId",

            amountMinor: {
              $sum: "$amountMinor",
            },
          },
        },

        {
          $lookup: {
            from: WasteRequest.collection.name,
            localField: "_id",
            foreignField: "_id",
            as: "request",
          },
        },

        {
          $unwind: "$request",
        },

        {
          $match: {
            "request.areaId": { $ne: null },
          },
        },

        {
          $group: {
            _id: "$request.areaId",

            revenueMinor: {
              $sum: "$amountMinor",
            },

            paidRequests: {
              $sum: 1,
            },
          },
        },
      ]),

    ]);

  const paymentMap = new Map(
    payments.map(item => [
      String(item._id),
      item,
    ])
  );

  const areas = collections.map(item => {

    const areaId = String(item._id);

    const payment = paymentMap.get(areaId);

    return {
      areaId,
      areaName: item.areaName,
      city: item.city,

      totalRequests:
        item.totalRequests,

      collectedRequests:
        item.collectedRequests,

      collectedWeight:
        item.collectedWeight,

      completedRequests:
        item.completedRequests,

      cancelledRequests:
        item.cancelledRequests,

      revenueMinor:
        payment?.revenueMinor ?? 0,

      paidRequests:
        payment?.paidRequests ?? 0,

      completionRate:
        item.totalRequests > 0
          ? Math.round(
              item.completedRequests /
              item.totalRequests *
              10000
            ) / 100
          : null,
    };
  });

  return {
    currency: "bdt",
    period: "all-time",

    totalAreas: areas.length,

    totalCollectedWeight:
      areas.reduce(
        (sum, area) =>
          sum + area.collectedWeight,
        0
      ),

    totalRevenueMinor:
      areas.reduce(
        (sum, area) =>
          sum + area.revenueMinor,
        0
      ),

    areas,
  };
}
