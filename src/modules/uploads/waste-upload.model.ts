import { Schema, model } from "mongoose";

const wasteUploadSchema = new Schema(
  {
    customerId: {
      type: String,
      required: true,
      immutable: true
    },

    publicId: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },

    url: {
      type: String,
      required: true,
      immutable: true
    },

    width: {
      type: Number,
      required: true
    },

    height: {
      type: Number,
      required: true
    },

    bytes: {
      type: Number,
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

wasteUploadSchema.index({
  customerId: 1,
  createdAt: -1
});

export const WasteUpload = model(
  "WasteUpload",
  wasteUploadSchema
);
