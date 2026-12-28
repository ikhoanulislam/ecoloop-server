import { Schema, model } from "mongoose";

const recyclingCenterSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },

    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },

    contact: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    active: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

recyclingCenterSchema.index({
  active: 1,
  city: 1,
  name: 1
});

export const RecyclingCenter = model(
  "RecyclingCenter",
  recyclingCenterSchema
);
