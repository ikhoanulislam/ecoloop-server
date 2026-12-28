import { notifyRequestEvent } from "../notifications/request-notification.events.js";
import { WasteUpload } from "../uploads/waste-upload.model.js";
import { Router } from "express";
import { Types } from "mongoose";

import { WasteRequest } from "./request.model.js";
import { Category } from "../categories/category.model.js";
import { lockServiceArea } from "../areas/area-reference.service.js";

import {
  createRequestSchema,
  requestQuerySchema,
  cancelRequestSchema
} from "./request.schema.js";

import {
  calculateFee,
  CUSTOMER_CANCELLABLE_STATUSES
} from "./request.constants.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

class PickupValidationError extends Error {}

const router = Router();

router.use(requireAuth, requireRole("customer"));

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

router.post("/", async (req, res, next) => {

  try {

    const user = req.user!;
    const parsed = createRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid pickup request",
        errors: parsed.error.flatten()
      });
      return;
    }

    const input = parsed.data;

    const session = await WasteRequest.startSession();

    try {

    const request = await session.withTransaction(async () => {

    const categoryIds = input.items.map(
      item => new Types.ObjectId(item.categoryId).toHexString()
    );

    if (new Set(categoryIds).size !== categoryIds.length) {
      throw new PickupValidationError("Duplicate waste categories");
    }

    const categories = [];

    for (const categoryId of [...categoryIds].sort()) {

      const category = await Category.findOneAndUpdate(
        { _id: categoryId, active: true },
        { $inc: { referenceVersion: 1 } },
        { session, new: true, timestamps: false }
      ).lean();

      if (!category) {
        throw new PickupValidationError("Waste category unavailable");
      }

      categories.push(category);
    }

    const area = await lockServiceArea(input.areaId, session);

    if (!area) {
      throw new PickupValidationError("Service area unavailable");
    }

    const categoryMap = new Map(
      categories.map(category => [
        String(category._id),
        category
      ])
    );

    const uploadIds = input.items.flatMap(item =>
      item.imageUploadId ? [item.imageUploadId] : []
    );

    if (new Set(uploadIds).size !== uploadIds.length) {
      throw new PickupValidationError("Select a separate photo for each material");
    }

    const uploads = uploadIds.length
      ? await WasteUpload.find({
          _id: { $in: uploadIds },
          customerId: user.id
        }).session(session).lean()
      : [];

    if (uploads.length !== uploadIds.length) {
      throw new PickupValidationError("One or more waste images are unavailable");
    }

    const uploadMap = new Map(
      uploads.map(upload => [
        String(upload._id),
        upload.url
      ])
    );

    const items = input.items.map(item => {

      const category = categoryMap.get(new Types.ObjectId(item.categoryId).toHexString())!;

      return {
        categoryId: category._id,
        categoryName: category.name,
        estimatedWeight: item.estimatedWeight,
        pricePerKg: category.pricePerKg,
        description: item.description,
        image: item.imageUploadId
          ? uploadMap.get(item.imageUploadId) || ""
          : ""
      };
    });

    const estimatedFee = calculateFee(
      items.map(item => ({
        weight: item.estimatedWeight,
        pricePerKg: item.pricePerKg
      }))
    );

    const id = new Types.ObjectId();

    const [created] = await WasteRequest.create([{

      _id: id,
      requestNumber: `ECO-${id.toHexString().toUpperCase()}`,

      customerId: user.id,
      customerName: user.name,

      items,

      areaId: area._id,
      areaName: area.name,
      city: area.city,

      address: input.address,
      preferredDate: input.preferredDate,
      preferredTime: input.preferredTime,
      description: input.description,

      estimatedFee,

      status: "REQUESTED",
      paymentStatus: "UNPAID",
      processingStatus: "PENDING",

      history: [{
        status: "REQUESTED",
        timestamp: new Date(),
        actorId: user.id,
        note: "Pickup request submitted"
      }]

    }], { session });

    return created;

    });

    await notifyRequestEvent("REQUEST_CREATED", request, req.user!.id);

    res.status(201).json({
      success: true,
      message: "Pickup request submitted successfully",
      data: request
    });

    } finally {
      await session.endSession();
    }

  } catch (error) {
    if (error instanceof PickupValidationError) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }
    next(error);
  }

});

router.get("/", async (req, res, next) => {

  try {

    const parsed = requestQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid request query"
      });
      return;
    }

    const {
      search,
      page,
      limit,
      status,
      sort
    } = parsed.data;

    const filter: Record<string, unknown> = {
      customerId: req.user!.id
    };

    if (status !== "all") {
      filter.status = status;
    }

    if (search) {

      const pattern = escapeRegex(search);

      filter.$or = [
        {
          requestNumber: {
            $regex: pattern,
            $options: "i"
          }
        },
        {
          areaName: {
            $regex: pattern,
            $options: "i"
          }
        },
        {
          "items.categoryName": {
            $regex: pattern,
            $options: "i"
          }
        }
      ];
    }

    const sortBy: Record<string, 1 | -1> =
      sort === "oldest"
        ? { createdAt: 1, _id: 1 }
        : sort === "fee-high"
          ? { estimatedFee: -1, _id: -1 }
          : sort === "fee-low"
            ? { estimatedFee: 1, _id: 1 }
            : { createdAt: -1, _id: -1 };

    const [data, total] = await Promise.all([

      WasteRequest.find(filter)
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      WasteRequest.countDocuments(filter)

    ]);

    res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    next(error);
  }

});

router.get("/:id", async (req, res, next) => {

  try {

    const id = req.params.id;

    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid request ID"
      });
      return;
    }

    const request = await WasteRequest.findOne({
      _id: id,
      customerId: req.user!.id
    }).lean();

    if (!request) {
      res.status(404).json({
        success: false,
        message: "Request not found"
      });
      return;
    }

    res.json({
      success: true,
      data: request
    });

  } catch (error) {
    next(error);
  }

});

router.patch("/:id/cancel", async (req, res, next) => {

  try {

    const id = req.params.id;
    const user = req.user!;

    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid request ID"
      });
      return;
    }

    const parsed = cancelRequestSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid cancellation information"
      });
      return;
    }

    const request = await WasteRequest.findOneAndUpdate(

      {
        _id: id,
        customerId: user.id,
        status: {
          $in: CUSTOMER_CANCELLABLE_STATUSES
        },
        paymentStatus: "UNPAID",
        collectedAt: null
      },

      {
        $set: {
          status: "CANCELLED"
        },
        $push: {
          history: {
            status: "CANCELLED",
            timestamp: new Date(),
            actorId: user.id,
            note: parsed.data.reason || "Cancelled by customer"
          }
        }
      },

      {
        new: true,
        runValidators: true
      }

    );

    if (!request) {

      const exists = await WasteRequest.exists({
        _id: id,
        customerId: user.id
      });

      res.status(exists ? 409 : 404).json({
        success: false,
        message: exists
          ? "This request can no longer be cancelled"
          : "Request not found"
      });

      return;
    }

    await notifyRequestEvent("REQUEST_CANCELLED", request, req.user!.id);

    res.json({
      success: true,
      message: "Pickup request cancelled successfully",
      data: request
    });

  } catch (error) {
    next(error);
  }

});

export default router;
