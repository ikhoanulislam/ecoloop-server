import { Schema, model } from "mongoose";

const weightField = {
  type: Number,
  required: true,
  min: 0,
  max: 1000,
  validate: {
    validator: (value: number) => Number.isFinite(value),
    message: "Weight must be finite"
  }
};

const materialSchema = new Schema(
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

    collectedWeight: weightField,
    recycledWeight: weightField,
    reusedWeight: weightField,
    disposedWeight: weightField
  },
  { _id: false }
);

const recyclingSchema = new Schema(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: "WasteRequest",
      required: true,
      unique: true,
      immutable: true
    },

    requestNumber: {
      type: String,
      required: true,
      immutable: true
    },

    operatorId: {
      type: String,
      required: true,
      immutable: true
    },

    customerId: {
      type: String,
      required: true,
      immutable: true
    },

    centerId: {
      type: Schema.Types.ObjectId,
      ref: "RecyclingCenter",
      default: null,
      immutable: true
    },

    centerName: {
      type: String,
      default: "",
      immutable: true
    },

    materials: {
      type: [materialSchema],
      required: true,
      immutable: true,
      validate: {
        validator: (items: unknown[]) =>
          items.length >= 1 && items.length <= 50,
        message: "Invalid material count"
      }
    },

    totalCollected: {
      type: Number,
      required: true,
      min: 0,
      max: 50000,
      immutable: true
    },

    totalRecycled: {
      type: Number,
      required: true,
      min: 0,
      max: 50000,
      immutable: true
    },

    totalReused: {
      type: Number,
      required: true,
      min: 0,
      max: 50000,
      immutable: true
    },

    totalDisposed: {
      type: Number,
      required: true,
      min: 0,
      max: 50000,
      immutable: true
    },

    recoveryRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      immutable: true
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
      immutable: true
    },

    processedAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

recyclingSchema.index({
  operatorId: 1,
  processedAt: -1
});

recyclingSchema.index({
  customerId: 1,
  processedAt: -1
});

recyclingSchema.index({
  centerId: 1,
  processedAt: -1
});

recyclingSchema.index({
  "materials.categoryId": 1
});

export const RecyclingRecord = model(
  "RecyclingRecord",
  recyclingSchema
);
