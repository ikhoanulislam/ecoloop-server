import {
  settleZeroFeePayment
} from "./payment-zero-fee.service.js";

import {
  reconcileCustomerPayment
} from "./payment-reconciliation.service.js";

import { Router } from "express";

import {
  requireAuth
} from "../../middlewares/require-auth.js";

import {
  requireRole
} from "../../middlewares/require-role.js";

import {
  checkoutSchema,
  paymentQuerySchema
} from "./payment.schema.js";

import {
  CheckoutError,
  createCustomerCheckout
} from "./payment.service.js";

import {
  Payment
} from "./payment.model.js";

const router = Router();

router.use(
  requireAuth,
  requireRole("customer")
);

router.post("/checkout", async (req, res, next) => {

  const parsed = checkoutSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid checkout request"
    });
  }

  try {

    const data = await createCustomerCheckout(
      parsed.data.requestId,
      req.user!.id
    );

    return res.json({
      success: true,
      data
    });

  } catch (error) {

    if (error instanceof CheckoutError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    }

    next(error);
  }
});

router.get("/", async (req, res, next) => {

  const parsed = paymentQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid payment query"
    });
  }

  try {

    const { page, limit, status } = parsed.data;

    const filter = {
      customerId: req.user!.id,
      ...(status === "all" ? {} : { status })
    };

    const [data, total] = await Promise.all([

      Payment.find(filter)
        .select(
          "requestId requestNumber amountMinor currency " +
          "provider status paidAt createdAt updatedAt"
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Payment.countDocuments(filter)
    ]);

    return res.json({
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

router.post("/reconcile", async (req, res, next) => {

  const parsed = checkoutSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid reconciliation request"
    });
  }

  try {

    const data = await reconcileCustomerPayment(
      parsed.data.requestId,
      req.user!.id
    );

    return res.json({
      success: true,
      data
    });

  } catch (error) {

    if (error instanceof CheckoutError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    }

    next(error);
  }
});

router.post("/settle-free", async (req, res, next) => {

  const parsed = checkoutSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid settlement request"
    });
  }

  try {

    const data = await settleZeroFeePayment(
      parsed.data.requestId,
      req.user!.id
    );

    return res.json({
      success: true,
      data
    });

  } catch (error) {

    if (error instanceof CheckoutError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
    }

    next(error);
  }
});

export default router;


