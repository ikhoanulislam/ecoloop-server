import { getCenterAnalytics } from "./center-analytics.service.js";
import { getAreaAnalytics } from "./area-analytics.service.js";
import { getMonthlyAnalytics } from "./monthly-analytics.service.js";
import { Router } from "express";

import { WasteRequest } from "../requests/request.model.js";
import { Payment } from "../payments/payment.model.js";
import { RecyclingRecord } from "../recycling/recycling.model.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

router.get("/summary", async (_req, res, next) => {
  try {
    const [
      requestResult,
      paymentResult,
      recyclingResult,
    ] = await Promise.all([

      WasteRequest.aggregate([
        {
          $facet: {
            total: [
              { $count: "count" },
            ],

            statuses: [
              {
                $group: {
                  _id: "$status",
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],

            collected: [
              {
                $match: {
                  collectedAt: { $type: "date" },
                },
              },
              { $unwind: "$items" },
              {
                $group: {
                  _id: null,
                  weight: {
                    $sum: "$items.actualWeight",
                  },
                },
              },
            ],

            materials: [
              {
                $match: {
                  collectedAt: { $type: "date" },
                },
              },
              { $unwind: "$items" },
              {
                $group: {
                  _id: "$items.categoryId",
                  categoryName: {
                    $first: "$items.categoryName",
                  },
                  weight: {
                    $sum: "$items.actualWeight",
                  },
                },
              },
              { $sort: { weight: -1 } },
            ],

            recent: [
              {
                $sort: {
                  createdAt: -1,
                  _id: -1,
                },
              },
              { $limit: 5 },
              {
                $project: {
                  requestNumber: 1,
                  customerName: 1,
                  areaName: 1,
                  status: 1,
                  paymentStatus: 1,
                  createdAt: 1,
                },
              },
            ],
          },
        },
      ]),

      Payment.aggregate([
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
          $group: {
            _id: null,
            totalRevenueMinor: {
              $sum: "$amountMinor",
            },
            paidRequests: {
              $sum: 1,
            },
          },
        },
      ]),

      RecyclingRecord.aggregate([
        {
          $group: {
            _id: null,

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

    const requests = requestResult[0];

    const payments = paymentResult[0] ?? {
      totalRevenueMinor: 0,
      paidRequests: 0,
    };

    const recycling = recyclingResult[0] ?? {
      processedRequests: 0,
      totalCollected: 0,
      totalRecycled: 0,
      totalReused: 0,
      totalDisposed: 0,
    };

    const recovered =
      recycling.totalRecycled +
      recycling.totalReused;

    const recoveryRate =
      recycling.totalCollected > 0
        ? Math.round(
            recovered /
            recycling.totalCollected *
            10000
          ) / 100
        : null;

    return res.json({
      success: true,
      data: {
        totalRequests:
          requests?.total?.[0]?.count ?? 0,

        totalCollectedWeight:
          requests?.collected?.[0]?.weight ?? 0,

        currency: "bdt",

        totalRevenueMinor:
          payments.totalRevenueMinor,

        paidRequests:
          payments.paidRequests,

        processedRequests:
          recycling.processedRequests,

        processedWeight:
          recycling.totalCollected,

        totalRecycled:
          recycling.totalRecycled,

        totalReused:
          recycling.totalReused,

        totalDisposed:
          recycling.totalDisposed,

        recoveryRate,

        statusDistribution:
          (requests?.statuses ?? []).map(
            (item: { _id: string; count: number }) => ({
              status: item._id,
              count: item.count,
            })
          ),

        materialDistribution:
          (requests?.materials ?? []).map(
            (item: {
              _id: unknown;
              categoryName: string;
              weight: number;
            }) => ({
              categoryId: String(item._id),
              categoryName: item.categoryName,
              weight: item.weight,
            })
          ),

        recentRequests:
          requests?.recent ?? [],
      },
    });

  } catch (error) {
    return next(error);
  }
});

router.get("/monthly", async (_req, res, next) => {
  try {
    const data = await getMonthlyAnalytics();

    return res.json({
      success: true,
      data,
    });

  } catch (error) {
    return next(error);
  }
});

router.get("/areas", async (_req, res, next) => {
  try {
    const data = await getAreaAnalytics();

    return res.json({
      success: true,
      data,
    });

  } catch (error) {
    return next(error);
  }
});

router.get("/centers", async (_req, res, next) => {
  try {
    const data = await getCenterAnalytics();

    return res.json({
      success: true,
      data,
    });

  } catch (error) {
    return next(error);
  }
});

export default router;
