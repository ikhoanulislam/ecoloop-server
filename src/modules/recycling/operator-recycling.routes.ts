import { notifyRecyclingCompleted } from "../notifications/settlement-notification.events.js";
import { Router } from "express";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

import { RecyclingRecord } from "./recycling.model.js";
import { WasteRequest } from "../requests/request.model.js";

import { processRecyclingSchema } from "./recycling.schema.js";
import { RecyclingValidationError } from "./recycling.rules.js";

import {
  completeRecycling,
  RecyclingError
} from "./recycling.service.js";

const router = Router();

router.use(requireAuth, requireRole("operator"));

router.post("/:id", async (req, res, next) => {
  const id = req.params.id;

  if (
    typeof id !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(id)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid request ID"
    });
  }

  const parsed = processRecyclingSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid recycling information"
    });
  }

  try {
    const result = await completeRecycling(
      id,
      req.user!.id,
      parsed.data
    );

    await notifyRecyclingCompleted(
      result.request,
      String(result.recycling._id),
      req.user!.id
    );

    return res.status(201).json({
      success: true,
      message: "Recycling completed successfully",
      data: result
    });

  } catch (error) {
    if (error instanceof RecyclingError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    }

    if (error instanceof RecyclingValidationError) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    return next(error);
  }
});

router.get("/:id", async (req, res) => {
  const id = req.params.id;

  if (
    typeof id !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(id)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid request ID"
    });
  }

  const assigned = await WasteRequest.exists({
    _id: id,
    operatorId: req.user!.id
  });

  if (!assigned) {
    return res.status(404).json({
      success: false,
      message: "Assigned request not found"
    });
  }

  const record = await RecyclingRecord.findOne({
    requestId: id,
    operatorId: req.user!.id
  }).lean();

  if (!record) {
    return res.status(404).json({
      success: false,
      message: "Recycling record not found"
    });
  }

  return res.json({
    success: true,
    data: record
  });
});

export default router;
