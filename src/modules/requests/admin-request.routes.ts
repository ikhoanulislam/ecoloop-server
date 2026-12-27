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

export default router;
