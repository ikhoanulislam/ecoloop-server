import { Schema, model } from "mongoose";

const areaSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },
    active: {
      type: Boolean,
      default: true
    },
    referenceVersion: {
      type: Number,
      default: 0,
      min: 0,
      select: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

areaSchema.index(
  { city: 1, name: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 }
  }
);

areaSchema.index({ active: 1, city: 1, name: 1 });

export const ServiceArea = model(
  "ServiceArea",
  areaSchema
);
