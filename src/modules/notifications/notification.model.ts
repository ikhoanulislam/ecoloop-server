import mongoose, {
  Schema,
  type InferSchemaType,
} from "mongoose";

import {
  NOTIFICATION_TYPES,
  NOTIFICATION_ROLES,
  NOTIFICATION_PRIORITIES,
} from "./notification.types.js";

const notificationSchema = new Schema(

  {

    recipientId: {

      type: String,

      required: true,

      trim: true,

      maxlength: 128,

      immutable: true,

    },

    recipientRole: {

      type: String,

      enum: NOTIFICATION_ROLES,

      required: true,

      immutable: true,

    },

    type: {

      type: String,

      enum: NOTIFICATION_TYPES,

      required: true,

      immutable: true,

    },

    title: {

      type: String,

      required: true,

      trim: true,

      maxlength: 160,

      immutable: true,

    },

    message: {

      type: String,

      required: true,

      trim: true,

      maxlength: 1000,

      immutable: true,

    },

    priority: {

      type: String,

      enum: NOTIFICATION_PRIORITIES,

      default: "normal",

      immutable: true,

    },

    requestId: {

      type: Schema.Types.ObjectId,

      ref: "WasteRequest",

      default: null,

      immutable: true,

    },

    actorId: {

      type: String,

      trim: true,

      maxlength: 128,

      default: null,

      immutable: true,

    },

    eventKey: {

      type: String,

      required: true,

      trim: true,

      maxlength: 250,

      immutable: true,

    },

    readAt: {

      type: Date,

      default: null,

    },

  },

  {

    timestamps: true,

    versionKey: false,

    strict: "throw",

    collection: "notifications",

  }

);

// Prevent duplicate delivery of the same
// business event to the same recipient.

notificationSchema.index(

  {
    recipientId: 1,
    eventKey: 1,
  },

  {
    unique: true,
    name: "unique_recipient_event",
  }

);

// Efficient notification inbox pagination.

notificationSchema.index(

  {
    recipientId: 1,
    createdAt: -1,
    _id: -1,
  },

  {
    name: "recipient_recent_notifications",
  }

);

// Efficient unread notification queries.

notificationSchema.index(

  {
    recipientId: 1,
    readAt: 1,
    createdAt: -1,
    _id: -1,
  },

  {
    name: "recipient_unread_notifications",
  }

);

export type NotificationDocument =
  InferSchemaType<typeof notificationSchema>;

export const Notification =

  mongoose.model<NotificationDocument>(

    "Notification",

    notificationSchema

  );
