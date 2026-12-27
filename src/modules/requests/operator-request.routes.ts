import { Router } from "express";
import { Types } from "mongoose";

import { WasteRequest } from "./request.model.js";
import { calculateFee } from "./request.constants.js";
import { requestQuerySchema } from "./request.schema.js";

import {
  scheduleRequestSchema,
  collectRequestSchema,
  awaitPaymentSchema
} from "./operator-request.schema.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

router.use(requireAuth, requireRole("operator"));


// LIST ASSIGNED REQUESTS

router.get("/", async (req, res) => {

  const parsed = requestQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid request filters"
    });
    return;
  }

  const { search, status, sort, page, limit } = parsed.data;

  const filter: Record<string, unknown> = {
    operatorId: req.user!.id
  };

  if (status !== "all") {
    filter.status = status;
  }

  if (search) {

    const escaped = search.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    const regex = new RegExp(escaped, "i");

    filter.$or = [
      { requestNumber: regex },
      { customerName: regex },
      { areaName: regex },
      { city: regex },
      { "items.categoryName": regex }
    ];
  }

  const sortOptions: Record<
    string,
    Record<string, 1 | -1>
  > = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    "fee-high": { estimatedFee: -1, _id: -1 },
    "fee-low": { estimatedFee: 1, _id: 1 }
  };

  const [requests, total] = await Promise.all([

    WasteRequest.find(filter)
      .sort(sortOptions[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    WasteRequest.countDocuments(filter)

  ]);

  res.json({
    success: true,
    data: requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  });

});


// REQUEST DETAILS

router.get("/:id", async (req, res) => {

  const id = req.params.id;

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id)
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid request ID"
    });
    return;
  }

  const request = await WasteRequest.findOne({
    _id: id,
    operatorId: req.user!.id
  }).lean();

  if (!request) {
    res.status(404).json({
      success: false,
      message: "Assigned request not found"
    });
    return;
  }

  res.json({
    success: true,
    data: request
  });

});


// SCHEDULE COLLECTION

router.patch("/:id/schedule", async (req, res) => {

  const id = req.params.id;
  const parsed = scheduleRequestSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid collection schedule"
    });
    return;
  }

  const owner = {
    _id: id,
    operatorId: req.user!.id
  };

  const request = await WasteRequest.findOneAndUpdate(
    {
      ...owner,
      status: "APPROVED",
      paymentStatus: "UNPAID",
      collectedAt: null
    },
    {
      $set: {
        status: "SCHEDULED",
        scheduledDate: parsed.data.scheduledDate,
        scheduledTime: parsed.data.scheduledTime
      },

      $push: {
        history: {
          status: "SCHEDULED",
          timestamp: new Date(),
          actorId: req.user!.id,
          note: parsed.data.note || "Collection schedule confirmed"
        }
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!request) {

    const exists = await WasteRequest.exists(owner);

    res.status(exists ? 409 : 404).json({
      success: false,
      message: exists
        ? "Request is no longer eligible for scheduling"
        : "Assigned request not found"
    });

    return;
  }

  res.json({
    success: true,
    message: "Collection scheduled successfully",
    data: request
  });

});


// RECORD ACTUAL COLLECTION

router.patch("/:id/collect", async (req, res) => {

  const id = req.params.id;
  const parsed = collectRequestSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid collection information"
    });
    return;
  }

  const owner = {
    _id: id,
    operatorId: req.user!.id
  };

  const current = await WasteRequest.findOne(owner).lean();

  if (!current) {
    res.status(404).json({
      success: false,
      message: "Assigned request not found"
    });
    return;
  }

  if (
    current.status !== "SCHEDULED" ||
    current.paymentStatus !== "UNPAID" ||
    current.collectedAt
  ) {
    res.status(409).json({
      success: false,
      message: "Request cannot be collected"
    });
    return;
  }

  const weights = new Map(
    parsed.data.items.map(item => [
      item.categoryId,
      item.actualWeight
    ])
  );

  if (
    weights.size !== current.items.length ||
    current.items.some(
      item => !weights.has(String(item.categoryId))
    )
  ) {
    res.status(400).json({
      success: false,
      message: "Provide actual weight for every requested material"
    });
    return;
  }

  const updatedItems = current.items.map(item => ({
    ...item,
    actualWeight: weights.get(String(item.categoryId))!
  }));

  const finalFee = calculateFee(
    updatedItems.map(item => ({
      weight: item.actualWeight,
      pricePerKg: item.pricePerKg
    }))
  );

  const request = await WasteRequest.findOneAndUpdate(
    {
      ...owner,
      status: "SCHEDULED",
      paymentStatus: "UNPAID",
      collectedAt: null,
      updatedAt: current.updatedAt
    },
    {
      $set: {
        items: updatedItems,
        finalFee,
        status: "COLLECTED",
        collectedAt: new Date()
      },

      $push: {
        history: {
          status: "COLLECTED",
          timestamp: new Date(),
          actorId: req.user!.id,
          note: parsed.data.note || "Actual waste collection recorded"
        }
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!request) {
    res.status(409).json({
      success: false,
      message: "Request changed. Refresh before trying again."
    });
    return;
  }

  res.json({
    success: true,
    message: "Collection recorded and final fee calculated",
    data: request
  });

});


// ENABLE CUSTOMER PAYMENT

router.patch("/:id/await-payment", async (req, res) => {

  const id = req.params.id;
  const parsed = awaitPaymentSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid payment request"
    });
    return;
  }

  const owner = {
    _id: id,
    operatorId: req.user!.id
  };

  const request = await WasteRequest.findOneAndUpdate(
    {
      ...owner,
      status: "COLLECTED",
      paymentStatus: "UNPAID",
      collectedAt: { $type: 9 },
      finalFee: { $gte: 0 }
    },
    {
      $set: {
        status: "AWAITING_PAYMENT"
      },

      $push: {
        history: {
          status: "AWAITING_PAYMENT",
          timestamp: new Date(),
          actorId: req.user!.id,
          note: parsed.data.note || "Final collection fee ready for payment"
        }
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!request) {

    const exists = await WasteRequest.exists(owner);

    res.status(exists ? 409 : 404).json({
      success: false,
      message: exists
        ? "Request is not eligible for payment"
        : "Assigned request not found"
    });

    return;
  }

  res.json({
    success: true,
    message: "Request is awaiting customer payment",
    data: request
  });

});

export default router;

