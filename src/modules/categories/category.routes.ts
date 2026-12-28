import { Router } from "express";
import { Types } from "mongoose";

import { Category } from "./category.model.js";
import { WasteRequest } from "../requests/request.model.js";
import { RecyclingRecord } from "../recycling/recycling.model.js";

import {
  createCategorySchema,
  updateCategorySchema,
  categoryQuerySchema
} from "./category.schema.js";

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

async function listCategories(
  query: unknown,
  admin: boolean
) {
  const parsed = categoryQuerySchema.parse(query);

  const { search, page, limit, sort, status } = parsed;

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
      { description: { $regex: pattern, $options: "i" } }
    ];
  }

  const sortBy: Record<string, 1 | -1> =
    sort === "name"
      ? { name: 1, _id: 1 }
      : sort === "price-low"
        ? { pricePerKg: 1, _id: 1 }
        : sort === "price-high"
          ? { pricePerKg: -1, _id: -1 }
          : { createdAt: -1, _id: -1 };

  const [data, total] = await Promise.all([
    Category.find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Category.countDocuments(filter)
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

// Public active categories

router.get("/", async (req, res, next) => {
  try {
    const parsed = categoryQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category query"
      });
      return;
    }

    res.json(await listCategories(parsed.data, false));
  } catch (error) {
    next(error);
  }
});

// Admin category list

router.get("/admin", ...adminOnly, async (req, res, next) => {
  try {
    const parsed = categoryQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category query"
      });
      return;
    }

    res.json(await listCategories(parsed.data, true));
  } catch (error) {
    next(error);
  }
});

// Create category

router.post("/", ...adminOnly, async (req, res, next) => {
  try {
    const parsed = createCategorySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid category data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const category = await Category.create(parsed.data);

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      res.status(409).json({
        success: false,
        message: "Category slug already exists"
      });
      return;
    }

    next(error);
  }
});

// Update category

router.patch("/:id", ...adminOnly, async (req, res, next) => {
  try {
    const id = req.params.id;

    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID"
      });
      return;
    }

    const parsed = updateCategorySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid update data"
      });
      return;
    }

    const category = await Category.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    );

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found"
      });
      return;
    }

    res.json({
      success: true,
      message: "Category updated successfully",
      data: category
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      res.status(409).json({
        success: false,
        message: "Category slug already exists"
      });
      return;
    }

    next(error);
  }
});

// Dependency-aware category removal.
// Permanent deletion remains disabled until
// request creation and deletion are coordinated.

router.delete("/:id", ...adminOnly, async (req, res, next) => {
  try {

    const id = req.params.id;

    if (
      typeof id !== "string" ||
      !/^[a-fA-F0-9]{24}$/.test(id)
    ) {

      res.status(400).json({
        success: false,
        message: "Invalid category ID"
      });

      return;

    }

    const categoryId = new Types.ObjectId(id);

    const category = await Category.findByIdAndUpdate(
      categoryId,
      { $set: { active: false } },
      { new: true, runValidators: true }
    );

    if (!category) {

      res.status(404).json({
        success: false,
        message: "Category not found"
      });

      return;

    }

    const [requestReference, recyclingReference] =
      await Promise.all([

        WasteRequest.exists({
          "items.categoryId": categoryId
        }),

        RecyclingRecord.exists({
          "materials.categoryId": categoryId
        })

      ]);

    const hasDependencies = Boolean(
      requestReference || recyclingReference
    );

    res.json({

      success: true,

      message: hasDependencies
        ? "Category deactivated. Historical records preserved."
        : "Unused category deactivated successfully.",

      data: category,

      removal: {

        action: "deactivated",

        hasDependencies,

        dependencies: {

          pickupRequests: Boolean(requestReference),

          recyclingRecords: Boolean(recyclingReference)

        },

        permanentDeletionEnabled: false

      }

    });

  } catch (error) {

    next(error);

  }
});

export default router;
