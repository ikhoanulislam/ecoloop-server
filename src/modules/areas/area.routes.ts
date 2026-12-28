import { Router } from "express";
import { Types } from "mongoose";

import { ServiceArea } from "./area.model.js";

import { getAreaDependencies } from "./area-dependency.service.js";

import {
  createAreaSchema,
  updateAreaSchema,
  areaQuerySchema
} from "./area.schema.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

const router = Router();

const adminOnly = [
  requireAuth,
  requireRole("admin")
];

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDuplicate(error: unknown) {
  return (error as { code?: number })?.code === 11000;
}

async function listAreas(query: unknown, admin: boolean) {

  const {
    search,
    page,
    limit,
    status,
    sort
  } = areaQuerySchema.parse(query);

  const filter: Record<string, unknown> = {};

  if (!admin || status === "active") {
    filter.active = true;
  } else if (status === "inactive") {
    filter.active = false;
  }

  if (search) {
    const pattern = escapeRegex(search);

    filter.$or = [
      { name: { $regex: pattern, $options: "i" } },
      { city: { $regex: pattern, $options: "i" } },
      { description: { $regex: pattern, $options: "i" } }
    ];
  }

  const sortBy: Record<string, 1 | -1> =
    sort === "name"
      ? { name: 1, _id: 1 }
      : sort === "city"
        ? { city: 1, name: 1, _id: 1 }
        : { createdAt: -1, _id: -1 };

  const [data, total] = await Promise.all([
    ServiceArea.find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    ServiceArea.countDocuments(filter)
  ]);

  return {
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

router.get("/", async (req, res, next) => {
  try {
    const parsed = areaQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid service area query"
      });
      return;
    }

    res.json(await listAreas(parsed.data, false));
  } catch (error) {
    next(error);
  }
});

router.get("/admin", ...adminOnly, async (req, res, next) => {
  try {
    const parsed = areaQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid service area query"
      });
      return;
    }

    res.json(await listAreas(parsed.data, true));
  } catch (error) {
    next(error);
  }
});

router.post("/", ...adminOnly, async (req, res, next) => {
  try {
    const parsed = createAreaSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid service area information",
        errors: parsed.error.flatten()
      });
      return;
    }

    await ServiceArea.init();

    const area = await ServiceArea.create(parsed.data);

    res.status(201).json({
      success: true,
      message: "Service area created successfully",
      data: area
    });

  } catch (error) {
    if (isDuplicate(error)) {
      res.status(409).json({
        success: false,
        message: "This service area already exists in the city"
      });
      return;
    }

    next(error);
  }
});

router.patch("/:id", ...adminOnly, async (req, res, next) => {
  try {
    const id = req.params.id;

    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid service area ID"
      });
      return;
    }

    const parsed = updateAreaSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid service area update"
      });
      return;
    }

    await ServiceArea.init();

    const area = await ServiceArea.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    );

    if (!area) {
      res.status(404).json({
        success: false,
        message: "Service area not found"
      });
      return;
    }

    res.json({
      success: true,
      message: "Service area updated successfully",
      data: area
    });

  } catch (error) {
    if (isDuplicate(error)) {
      res.status(409).json({
        success: false,
        message: "This service area already exists in the city"
      });
      return;
    }

    next(error);
  }
});

router.get("/:id/dependencies", ...adminOnly, async (req, res, next) => {

  try {

    const id = req.params.id;

    if (

      typeof id !== "string" ||

      !/^[a-fA-F0-9]{24}$/.test(id)

    ) {

      res.status(400).json({

        success: false,

        message: "Invalid service area ID"

      });

      return;

    }

    const area = await ServiceArea.findById(id).lean();

    if (!area) {

      res.status(404).json({

        success: false,

        message: "Service area not found"

      });

      return;

    }

    const dependencies = await getAreaDependencies(id);

    res.setHeader(

      "Cache-Control",

      "private, no-store"

    );

    res.json({

      success: true,

      data: {

        areaId: String(area._id),

        areaName: area.name,

        city: area.city,

        active: area.active,

        ...dependencies

      }

    });

  } catch (error) {

    next(error);

  }

});

router.delete("/:id", ...adminOnly, async (req, res, next) => {
  try {
    const id = req.params.id;

    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid service area ID"
      });
      return;
    }

    const area = await ServiceArea.findByIdAndUpdate(
      id,
      { $set: { active: false } },
      { new: true }
    );

    if (!area) {
      res.status(404).json({
        success: false,
        message: "Service area not found"
      });
      return;
    }

    res.json({
      success: true,
      message: "Service area deactivated successfully",
      data: area
    });

  } catch (error) {
    next(error);
  }
});

export default router;
