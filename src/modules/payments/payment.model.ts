import { Schema, model } from "mongoose";

import {
  PAYMENT_ATTEMPT_STATUSES
} from "./payment.constants.js";

const paymentSchema = new Schema(
  {

    requestId: {
      type: Schema.Types.ObjectId,
      ref: "WasteRequest",
      required: true,
      immutable: true
    },

    requestNumber: {
      type: String,
      required: true,
      immutable: true
    },

    customerId: {
      type: String,
      required: true,
      immutable: true
    },

    amountMinor: {
      type: Number,
      required: true,
      immutable: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Amount must be a safe integer"
      }
    },

    currency: {
      type: String,
      enum: ["bdt"],
      default: "bdt",
      required: true,
      immutable: true
    },

    provider: {
      type: String,
      enum: ["STRIPE", "NO_CHARGE"],
      required: true,
      immutable: true
    },

    status: {
      type: String,
      enum: PAYMENT_ATTEMPT_STATUSES,
      default: "CREATING",
      required: true
    },

    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },

    stripeSessionId: {
      type: String
    },

    stripePaymentIntentId: {
      type: String
    },

    failureReason: {
      type: String,
      maxlength: 500,
      default: ""
    },

    expiresAt: Date,

    paidAt: Date

  },
  {
    timestamps: true,
    versionKey: false
  }
);

paymentSchema.index({
  customerId: 1,
  createdAt: -1
});

paymentSchema.index({
  requestId: 1,
  createdAt: -1
});

paymentSchema.index(
  { requestId: 1 },
  {
    name: "one_active_payment_per_request",
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ["CREATING", "PENDING"]
      }
    }
  }
);

paymentSchema.index(
  { requestId: 1 },
  {
    name: "one_paid_payment_per_request",
    unique: true,
    partialFilterExpression: {
      status: "PAID"
    }
  }
);

paymentSchema.index(
  { stripeSessionId: 1 },
  {
    unique: true,
    sparse: true
  }
);

paymentSchema.index(
  { stripePaymentIntentId: 1 },
  {
    unique: true,
    sparse: true
  }
);

paymentSchema.index(
  { requestId: 1 },
  {
    name: "one_active_or_paid_payment_per_request",
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ["CREATING", "PENDING", "PAID"]
      }
    }
  }
);

export const Payment = model(
  "Payment",
  paymentSchema
);

