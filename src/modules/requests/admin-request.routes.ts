import { notifyRequestEvent } from "../notifications/request-notification.events.js";
import { ObjectId } from "mongodb";
import { authMongoClient } from "../auth/auth.js";
import { env } from "../../config/env.js";

import {
  approveRequestSchema,
  rejectRequestSchema,
  reassignRequestSchema
} from "./admin-request.schema.js";

import { Router } from "express";
import { Types } from "mongoose";

import { WasteRequest } from "./request.model.js";
import { requestQuerySchema } from "./request.schema.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

router.use(
  requireAuth,
  requireRole("admin")
);

router.get("/", async (req, res) => {

  const parsed = requestQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid request filters"
    });
    return;
  }

  const {
    search,
    status,
    sort,
    page,
    limit
  } = parsed.data;

  const filter: Record<string, unknown> = {};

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
      { operatorName: regex },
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

  const request = await WasteRequest.findById(id).lean();

  if (!request) {
    res.status(404).json({
      success: false,
      message: "Pickup request not found"
    });
    return;
  }

  res.json({
    success: true,
    data: request
  });

});


const users = authMongoClient
  .db(env.MONGODB_DB_NAME)
  .collection("user");

async function findActiveOperator(id: string) {

  if (!ObjectId.isValid(id)) return null;

  return users.findOne(
    {
      _id: new ObjectId(id),
      role: "operator",
      active: { $ne: false }
    },
    {
      projection: {
        name: 1,
        role: 1,
        active: 1
      }
    }
  );
}


// APPROVE AND ASSIGN

router.patch("/:id/approve", async (req, res) => {

  const id = req.params.id;
  const parsed = approveRequestSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid approval information"
    });
    return;
  }

  const { operatorId, note } = parsed.data;

  const operator = await findActiveOperator(operatorId);

  if (!operator || typeof operator.name !== "string") {
    res.status(400).json({
      success: false,
      message: "Select an active operator"
    });
    return;
  }

  const request = await WasteRequest.findOneAndUpdate(
    {
      _id: id,
      status: "REQUESTED",
      paymentStatus: "UNPAID",
      collectedAt: null
    },
    {
      $set: {
        status: "APPROVED",
        operatorId: String(operator._id),
        operatorName: operator.name
      },

      $push: {
        history: {
          status: "APPROVED",
          timestamp: new Date(),
          actorId: req.user!.id,
          note: note
            ? `Assigned to ${operator.name}. ${note}`
            : `Approved and assigned to ${operator.name}`
        }
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!request) {

    const exists = await WasteRequest.exists({ _id: id });

    res.status(exists ? 409 : 404).json({
      success: false,
      message: exists
        ? "Request is no longer eligible for approval"
        : "Request not found"
    });

    return;
  }

  await notifyRequestEvent("REQUEST_APPROVED", request, req.user!.id);

  res.json({
    success: true,
    message: "Request approved and operator assigned",
    data: request
  });
});


// REJECT REQUEST

router.patch("/:id/reject", async (req, res) => {

  const id = req.params.id;
  const parsed = rejectRequestSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    res.status(400).json({
      success: false,
      message: "A valid rejection reason is required"
    });
    return;
  }

  const request = await WasteRequest.findOneAndUpdate(
    {
      _id: id,
      status: {
        $in: ["REQUESTED", "APPROVED", "SCHEDULED"]
      },
      paymentStatus: "UNPAID",
      collectedAt: null
    },
    {
      $set: {
        status: "REJECTED"
      },

      $push: {
        history: {
          status: "REJECTED",
          timestamp: new Date(),
          actorId: req.user!.id,
          note: parsed.data.reason
        }
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!request) {

    const exists = await WasteRequest.exists({ _id: id });

    res.status(exists ? 409 : 404).json({
      success: false,
      message: exists
        ? "Request can no longer be rejected"
        : "Request not found"
    });

    return;
  }

  await notifyRequestEvent("REQUEST_REJECTED", request, req.user!.id);

  res.json({
    success: true,
    message: "Request rejected successfully",
    data: request
  });
});


// REASSIGN OPERATOR

router.patch("/:id/reassign", async (req, res) => {

  const id = req.params.id;
  const parsed = reassignRequestSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid reassignment information"
    });
    return;
  }

  const current = await WasteRequest.findById(id).lean();

  if (!current) {
    res.status(404).json({
      success: false,
      message: "Request not found"
    });
    return;
  }

  if (
    !["APPROVED", "SCHEDULED"].includes(current.status) ||
    current.paymentStatus !== "UNPAID" ||
    current.collectedAt
  ) {
    res.status(409).json({
      success: false,
      message: "Request cannot be reassigned"
    });
    return;
  }

  const { operatorId, reason } = parsed.data;

  if (current.operatorId === operatorId) {
    res.status(400).json({
      success: false,
      message: "Select a different operator"
    });
    return;
  }

  const operator = await findActiveOperator(operatorId);

  if (!operator || typeof operator.name !== "string") {
    res.status(400).json({
      success: false,
      message: "Select an active operator"
    });
    return;
  }

  const request = await WasteRequest.findOneAndUpdate(
    {
      _id: id,
      status: current.status,
      operatorId: current.operatorId,
      updatedAt: current.updatedAt,
      paymentStatus: "UNPAID",
      collectedAt: null
    },
    {
      $set: {
        operatorId: String(operator._id),
        operatorName: operator.name
      },

      $push: {
        history: {
          status: current.status,
          timestamp: new Date(),
          actorId: req.user!.id,
          note: `Reassigned from ${current.operatorName || "Unassigned"} to ${operator.name}. ${reason}`
            .slice(0, 1000)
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
      message: "Request changed. Refresh and try again."
    });
    return;
  }

  await notifyRequestEvent("OPERATOR_REASSIGNED", request, req.user!.id, current.operatorId);

  res.json({
    success: true,
    message: "Operator reassigned successfully",
    data: request
  });
});

export default router;
