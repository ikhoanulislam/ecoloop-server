import { Router } from "express";

import {
  requireAuth,
} from "../../middlewares/require-auth.js";

import {
  requireRole,
} from "../../middlewares/require-role.js";

import {
  WasteRequest,
} from "../requests/request.model.js";

import {
  Payment,
} from "../payments/payment.model.js";

import {
  RecyclingRecord,
} from "../recycling/recycling.model.js";

const router = Router();

router.use(
  requireAuth,
  requireRole("customer")
);

router.get("/summary", async (req, res, next) => {

  try {

    const customerId = req.user!.id;

    const [
      requestResults,
      paymentResults,
      recyclingResults,
    ] = await Promise.all([

      WasteRequest.aggregate([

        {
          $match: { customerId },
        },

        {
          $facet: {

            overview: [
              {
                $group: {
                  _id: null,

                  totalRequests: {
                    $sum: 1,
                  },

                  completedRequests: {
                    $sum: {
                      $cond: [
                        {
                          $eq: [
                            "$status",
                            "COMPLETED",
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },

                  activeRequests: {
                    $sum: {
                      $cond: [
                        {
                          $in: [
                            "$status",
                            [
                              "REQUESTED",
                              "APPROVED",
                              "SCHEDULED",
                              "COLLECTED",
                              "AWAITING_PAYMENT",
                              "PAID",
                            ],
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },

                  outstandingFee: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            {
                              $eq: [
                                "$status",
                                "AWAITING_PAYMENT",
                              ],
                            },
                            {
                              $ne: [
                                "$paymentStatus",
                                "PAID",
                              ],
                            },
                          ],
                        },
                        {
                          $ifNull: [
                            "$finalFee",
                            0,
                          ],
                        },
                        0,
                      ],
                    },
                  },
                },
              },
            ],

            collection: [
              {
                $match: {
                  collectedAt: {
                    $type: "date",
                  },
                },
              },
              {
                $project: {
                  weight: {
                    $sum: "$items.actualWeight",
                  },
                },
              },
              {
                $group: {
                  _id: null,

                  totalCollectedWeight: {
                    $sum: "$weight",
                  },

                  collectedRequests: {
                    $sum: 1,
                  },
                },
              },
            ],

            statusDistribution: [
              {
                $group: {
                  _id: "$status",
                  count: {
                    $sum: 1,
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  status: "$_id",
                  count: 1,
                },
              },
              {
                $sort: {
                  count: -1,
                  status: 1,
                },
              },
            ],

            materialDistribution: [
              {
                $match: {
                  collectedAt: {
                    $type: "date",
                  },
                },
              },
              {
                $sort: {
                  collectedAt: -1,
                  _id: -1,
                },
              },
              {
                $unwind: "$items",
              },
              {
                $group: {
                  _id: "$items.categoryId",

                  categoryName: {
                    $first:
                      "$items.categoryName",
                  },

                  weight: {
                    $sum: {
                      $ifNull: [
                        "$items.actualWeight",
                        0,
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  categoryId: {
                    $toString: "$_id",
                  },
                  categoryName: 1,
                  weight: 1,
                },
              },
              {
                $sort: {
                  weight: -1,
                  categoryName: 1,
                },
              },
            ],

            recentRequests: [
              {
                $sort: {
                  createdAt: -1,
                  _id: -1,
                },
              },
              {
                $limit: 5,
              },
              {
                $project: {
                  _id: 1,
                  requestNumber: 1,
                  areaName: 1,
                  status: 1,
                  paymentStatus: 1,
                  estimatedFee: 1,
                  finalFee: 1,
                  createdAt: 1,
                  preferredDate: 1,
                  scheduledDate: 1,
                },
              },
            ],

          },
        },
      ]),

      Payment.aggregate([

        {
          $match: {
            customerId,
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

            totalPaidMinor: {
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
          $match: { customerId },
        },

        {
          $group: {
            _id: null,

            processedRequests: {
              $sum: 1,
            },

            processedWeight: {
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

    const requests =
      requestResults[0] ?? {};

    const overview =
      requests.overview?.[0] ?? {};

    const collection =
      requests.collection?.[0] ?? {};

    const payment =
      paymentResults[0] ?? {};

    const recycling =
      recyclingResults[0] ?? {};

    const processedWeight =
      recycling.processedWeight ?? 0;

    const totalRecycled =
      recycling.totalRecycled ?? 0;

    const totalReused =
      recycling.totalReused ?? 0;

    const recoveredWeight =
      totalRecycled + totalReused;

    const recoveryRate =
      processedWeight > 0
        ? Number(
            (
              recoveredWeight /
              processedWeight * 100
            ).toFixed(2)
          )
        : null;

    res.json({

      success: true,

      data: {

        totalRequests:
          overview.totalRequests ?? 0,

        activeRequests:
          overview.activeRequests ?? 0,

        completedRequests:
          overview.completedRequests ?? 0,

        collectedRequests:
          collection.collectedRequests ?? 0,

        totalCollectedWeight:
          collection.totalCollectedWeight ?? 0,

        currency: "bdt",

        totalPaidMinor:
          payment.totalPaidMinor ?? 0,

        paidRequests:
          payment.paidRequests ?? 0,

        outstandingFeeMinor:
          Math.round(
            (overview.outstandingFee ?? 0)
              * 100
          ),

        processedRequests:
          recycling.processedRequests ?? 0,

        processedWeight,

        totalRecycled,

        totalReused,

        totalDisposed:
          recycling.totalDisposed ?? 0,

        recoveredWeight,

        recoveryRate,

        statusDistribution:
          requests.statusDistribution ?? [],

        materialDistribution:
          requests.materialDistribution ?? [],

        recentRequests:
          requests.recentRequests ?? [],

      },
    });

  } catch (error) {
    next(error);
  }

});

export default router;
