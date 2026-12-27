import { Schema, model } from "mongoose";

import {
  REQUEST_STATUSES,
  PAYMENT_STATUSES,
  PROCESSING_STATUSES
} from "./request.constants.js";

const itemSchema = new Schema(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true
    },

    categoryName: {
      type: String,
      required: true
    },

    estimatedWeight: {
      type: Number,
      required: true,
      min: 0.1,
      max: 1000
    },

    actualWeight: {
      type: Number,
      min: 0,
      max: 1000
    },

    pricePerKg: {
      type: Number,
      required: true,
      min: 0
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    image: {
      type: String,
      default: ""
    }
  },
  { _id: false }
);

const historySchema = new Schema(
  {
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      required: true
    },

    timestamp: {
      type: Date,
      default: Date.now
    },

    actorId: {
      type: String,
      required: true
    },

    note: {
      type: String,
      maxlength: 1000,
      default: ""
    }
  },
  { _id: false }
);

const requestSchema = new Schema(
  {
    requestNumber: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },

    customerId: {
      type: String,
      required: true,
      immutable: true
    },

    customerName: {
      type: String,
      required: true
    },

    operatorId: {
      type: String,
      default: null
    },

    operatorName: {
      type: String,
      default: ""
    },

    items: {
      type: [itemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) =>
          items.length >= 1 && items.length <= 50,
        message: "Select between 1 and 50 waste categories"
      }
    },

    areaId: {
      type: Schema.Types.ObjectId,
      ref: "ServiceArea",
      required: true
    },

    areaName: {
      type: String,
      required: true
    },

    city: {
      type: String,
      required: true
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },

    preferredDate: {
      type: String,
      required: true
    },

    preferredTime: {
      type: String,
      required: true,
      enum: ["09:00-12:00", "12:00-15:00", "15:00-18:00"]
    },

    scheduledDate: {
      type: String
    },

    scheduledTime: {
      type: String
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    image: {
      type: String,
      default: ""
    },

    estimatedFee: {
      type: Number,
      required: true,
      min: 0
    },

    finalFee: {
      type: Number,
      min: 0
    },

    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: "REQUESTED"
    },

    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "UNPAID"
    },

    processingStatus: {
      type: String,
      enum: PROCESSING_STATUSES,
      default: "PENDING"
    },

    collectedAt: Date,
    paidAt: Date,
    completedAt: Date,

    history: {
      type: [historySchema],
      default: []
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

requestSchema.index({ customerId: 1, createdAt: -1 });
requestSchema.index({ customerId: 1, status: 1 });
requestSchema.index({ operatorId: 1, status: 1 });
requestSchema.index({ status: 1, createdAt: -1 });
requestSchema.index({ areaId: 1, createdAt: -1 });
requestSchema.index({ "items.categoryId": 1 });

export const WasteRequest = model(
  "WasteRequest",
  requestSchema
);


