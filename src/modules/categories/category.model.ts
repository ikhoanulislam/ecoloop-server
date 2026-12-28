import { Schema, model } from "mongoose";

const categorySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      required: true,
      maxlength: 2000
    },
    examples: {
      type: [String],
      default: []
    },
    pricePerKg: {
      type: Number,
      required: true,
      min: 0
    },
    image: {
      type: String,
      required: true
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

categorySchema.index({ active: 1, name: 1 });

export const Category = model("Category", categorySchema);
