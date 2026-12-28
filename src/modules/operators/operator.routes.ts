import { operatorStatusSchema, updateOperatorSchema } from "./operator.schema.js";
import { Router } from "express";

import { getOperatorWorkload } from "./operator-workload.service.js";
import { ObjectId } from "mongodb";

import { auth, authMongoClient } from "../auth/auth.js";
import { env } from "../../config/env.js";

import { requireAuth } from "../../middlewares/require-auth.js";
import { requireRole } from "../../middlewares/require-role.js";

import {
  createOperatorSchema,
  operatorQuerySchema
} from "./operator.schema.js";

const router = Router();

const users = authMongoClient
  .db(env.MONGODB_DB_NAME)
  .collection("user");

const projection = {
  name: 1,
  email: 1,
  phone: 1,
  role: 1,
  active: 1,
  createdAt: 1,
  updatedAt: 1
};

router.use(requireAuth, requireRole("admin"));

router.post("/", async (req, res, next) => {
  try {
    const parsed = createOperatorSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid operator information"
      });
      return;
    }

    const { name, email, password, phone } = parsed.data;

    if (await users.findOne({ email })) {
      res.status(409).json({
        success: false,
        message: "Email already registered"
      });
      return;
    }

    const result = await auth.api.signUpEmail({
      body: { name, email, password }
    });

    const id = new ObjectId(result.user.id);

    const update = await users.updateOne(
      {
        _id: id,
        email,
        role: "customer"
      },
      {
        $set: {
          role: "operator",
          active: true,
          phone,
          updatedAt: new Date()
        }
      }
    );

    if (update.modifiedCount !== 1) {
      throw new Error("Operator role assignment failed");
    }

    const operator = await users.findOne(
      { _id: id },
      { projection }
    );

    res.status(201).json({
      success: true,
      message: "Operator created successfully",
      data: operator
    });

  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const parsed = operatorQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid query parameters"
      });
      return;
    }

    const { search, page, limit, sort, status } = parsed.data;

    const escaped = search.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    const filter = {
      role: "operator",
      ...(status === "active"
        ? { active: { $ne: false } }
        : status === "inactive"
          ? { active: false }
          : {}),
      ...(search ? {
        $or: [
          { name: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
          { phone: { $regex: escaped, $options: "i" } }
        ]
      } : {})
    };

    const sortBy: Record<string, 1 | -1> =
      sort === "name"
        ? { name: 1, _id: 1 }
        : sort === "oldest"
          ? { createdAt: 1, _id: 1 }
          : { createdAt: -1, _id: -1 };

    const [data, total] = await Promise.all([
      users.find(filter, { projection })
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),

      users.countDocuments(filter)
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

router.get("/:id/workload", async (req, res, next) => {

  try {

    const id = req.params.id;

    if (
      typeof id !== "string" ||
      !/^[a-fA-F0-9]{24}$/.test(id)
    ) {

      res.status(400).json({

        success: false,

        message: "Invalid operator ID"

      });

      return;

    }

    const operator = await users.findOne({

      _id: new ObjectId(id),

      role: "operator"

    }, { projection });

    if (!operator) {

      res.status(404).json({

        success: false,

        message: "Operator not found"

      });

      return;

    }

    const workload = await getOperatorWorkload(
      new ObjectId(id).toHexString()
    );

    res.setHeader(
      "Cache-Control",
      "private, no-store"
    );

    res.json({

      success: true,

      data: workload

    });

  } catch (error) {

    next(error);

  }

});

router.get("/:id", async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid operator ID"
      });
      return;
    }

    const operator = await users.findOne(
      {
        _id: new ObjectId(req.params.id),
        role: "operator"
      },
      { projection }
    );

    if (!operator) {
      res.status(404).json({
        success: false,
        message: "Operator not found"
      });
      return;
    }

    res.json({
      success: true,
      data: operator
    });

  } catch (error) {
    next(error);
  }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const id = req.params.id;

    if (!ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid operator ID"
      });
      return;
    }

    const parsed = operatorStatusSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid account status"
      });
      return;
    }

    const operatorId = new ObjectId(id);

    const existingOperator = await users.findOne({

      _id: operatorId,

      role: "operator"

    }, { projection });

    if (!existingOperator) {

      res.status(404).json({

        success: false,

        message: "Operator not found"

      });

      return;

    }

    if (!parsed.data.active) {

      const workload = await getOperatorWorkload(
        operatorId.toHexString()
      );

      if (!workload.canDeactivate) {

        res.status(409).json({

          success: false,

          message:
            "Resolve outstanding pickup and recycling assignments before deactivating this operator.",

          data: workload

        });

        return;

      }

    }

    const result = await users.updateOne(
      {
        _id: operatorId,
        role: "operator"
      },
      {
        $set: {
          active: parsed.data.active,
          updatedAt: new Date()
        }
      }
    );

    if (result.matchedCount === 0) {
      res.status(404).json({
        success: false,
        message: "Operator not found"
      });
      return;
    }

    const operator = await users.findOne(
      { _id: operatorId, role: "operator" },
      { projection }
    );

    res.json({
      success: true,
      message: parsed.data.active
        ? "Operator activated successfully"
        : "Operator deactivated successfully",
      data: operator
    });

  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const id = req.params.id;

    if (typeof id !== "string" || !ObjectId.isValid(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid operator ID"
      });
      return;
    }

    const parsed = updateOperatorSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid operator update",
        errors: parsed.error.flatten()
      });
      return;
    }

    const filter = {
      _id: new ObjectId(id),
      role: "operator"
    };

    const result = await users.updateOne(
      filter,
      {
        $set: {
          ...parsed.data,
          updatedAt: new Date()
        }
      }
    );

    if (!result.matchedCount) {
      res.status(404).json({
        success: false,
        message: "Operator not found"
      });
      return;
    }

    const operator = await users.findOne(
      filter,
      { projection }
    );

    res.json({
      success: true,
      message: "Operator updated successfully",
      data: operator
    });
  } catch (error) {
    next(error);
  }
});

export default router;
