import { Router } from "express";
import { Types } from "mongoose";

import { RecyclingCenter } from "./recycling-center.model.js";

import { getCenterPerformance } from "./center-performance.service.js";

import {
  createCenterSchema,
  updateCenterSchema,
  centerQuerySchema
} from "./recycling-center.schema.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

router.get("/", async (req, res) => {
  const parsed = centerQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid recycling center filters"
    });
  }

  const { search, status, page, limit } = parsed.data;

  const filter: Record<string, unknown> = {};

  if (status !== "all") {
    filter.active = status === "active";
  }

  if (search) {
    const escaped = search.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    const regex = new RegExp(escaped, "i");

    filter.$or = [
      { name: regex },
      { city: regex },
      { address: regex }
    ];
  }

  const [centers, total] = await Promise.all([
    RecyclingCenter.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    RecyclingCenter.countDocuments(filter)
  ]);

  return res.json({
    success: true,
    data: centers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  });
});

router.post("/", async (req, res) => {
  const parsed = createCenterSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid recycling center information"
    });
  }

  const center = await RecyclingCenter.create(parsed.data);

  return res.status(201).json({
    success: true,
    message: "Recycling center created successfully",
    data: center
  });
});

router.patch("/:id", async (req, res) => {
  const id = req.params.id;
  const parsed = updateCenterSchema.safeParse(req.body);

  if (
    typeof id !== "string" ||
    !Types.ObjectId.isValid(id) ||
    !parsed.success
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid recycling center update"
    });
  }

  const center = await RecyclingCenter.findByIdAndUpdate(
    id,
    { $set: parsed.data },
    {
      new: true,
      runValidators: true
    }
  );

  if (!center) {
    return res.status(404).json({
      success: false,
      message: "Recycling center not found"
    });
  }

  return res.json({
    success: true,
    message: "Recycling center updated successfully",
    data: center
  });
});

router.get("/:id/performance", async (req, res, next) => {

  try {

    const id = req.params.id;

    if (

      typeof id !== "string" ||

      !/^[a-fA-F0-9]{24}$/.test(id)

    ) {

      return res.status(400).json({

        success: false,

        message: "Invalid recycling center ID"

      });

    }

    const center = await RecyclingCenter.findById(id).lean();

    if (!center) {

      return res.status(404).json({

        success: false,

        message: "Recycling center not found"

      });

    }

    const performance = await getCenterPerformance(id);

    res.setHeader(

      "Cache-Control",

      "private, no-store"

    );

    return res.json({

      success: true,

      data: {

        centerId: String(center._id),

        centerName: center.name,

        city: center.city,

        active: center.active,

        ...performance

      }

    });

  } catch (error) {

    next(error);

  }

});

export default router;
