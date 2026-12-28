import { ObjectId } from "mongodb";
import mongoose from "mongoose";
import { z } from "zod";

import { authMongoClient } from "../auth/auth.js";
import { env } from "../../config/env.js";

import { Notification } from "./notification.model.js";

import {
  NOTIFICATION_TYPES,
  NOTIFICATION_ROLES,
  NOTIFICATION_PRIORITIES,
  type NotificationRole,
} from "./notification.types.js";

const notificationInputSchema = z.object({

  recipientId:
    z.string().trim().min(1).max(128),

  recipientRole:
    z.enum(NOTIFICATION_ROLES),

  type:
    z.enum(NOTIFICATION_TYPES),

  title:
    z.string().trim().min(1).max(160),

  message:
    z.string().trim().min(1).max(1000),

  priority:
    z.enum(NOTIFICATION_PRIORITIES)
      .default("normal"),

  requestId:
    z.string()
      .regex(/^[a-fA-F0-9]{24}$/)
      .optional(),

  actorId:
    z.string().trim().min(1).max(128)
      .optional(),

  eventKey:
    z.string().trim().min(1).max(250),

}).strict();

export type CreateNotificationInput =
  z.input<typeof notificationInputSchema>;

export interface NotificationRecipient {

  id: string;

  role: NotificationRole;

}

export type NotificationDeliveryResult =

  | { status: "created" }

  | { status: "duplicate" }

  | { status: "recipient-unavailable" };

function usersCollection() {

  return authMongoClient
    .db(env.MONGODB_DB_NAME)
    .collection("user");

}

export async function resolveRecipient(

  userId: string,

  role: NotificationRole

): Promise<NotificationRecipient | null> {

  const identityFilter =
    ObjectId.isValid(userId)

      ? {
          $or: [
            { _id: new ObjectId(userId) },
            { id: userId },
          ],
        }

      : { id: userId };

  const user = await usersCollection().findOne(

    {
      ...identityFilter,
      role,
      active: { $ne: false },
    },

    {
      projection: {
        _id: 1,
        id: 1,
        role: 1,
      },
    }

  );

  if (!user) {
    return null;
  }

  return {
    id: userId,
    role,
  };

}

export async function getActiveAdminRecipients():
  Promise<NotificationRecipient[]> {

  const users = await usersCollection()

    .find(
      {
        role: "admin",
        active: { $ne: false },
      },
      {
        projection: {
          _id: 1,
          id: 1,
        },
      }
    )

    .toArray();

  const ids = new Set<string>();

  for (const user of users) {

    const id =
      typeof user.id === "string" &&
      user.id.trim()

        ? user.id

        : String(user._id);

    if (id.length > 0 && id.length <= 128) {

      ids.add(id);

    }

  }

  return [...ids].map(id => ({
    id,
    role: "admin",
  }));

}

export async function createNotification(

  input: CreateNotificationInput

): Promise<NotificationDeliveryResult> {

  const validated =
    notificationInputSchema.parse(input);

  const recipient = await resolveRecipient(

    validated.recipientId,

    validated.recipientRole

  );

  if (!recipient) {

    return {
      status: "recipient-unavailable",
    };

  }

  const filter = {

    recipientId: recipient.id,

    eventKey: validated.eventKey,

  };

  const now = new Date();

  try {

    const result = await Notification.updateOne(

      filter,

      {
        $setOnInsert: {

          ...validated,

          recipientId: recipient.id,

          recipientRole: recipient.role,

          requestId: validated.requestId

            ? new mongoose.Types.ObjectId(
                validated.requestId
              )

            : null,

          actorId:
            validated.actorId ?? null,

          readAt: null,

          createdAt: now,

          updatedAt: now,

        },
      },

      {

        upsert: true,

        runValidators: true,

        setDefaultsOnInsert: true,

        timestamps: false,

      }

    );

    return {

      status:
        result.upsertedCount === 1
          ? "created"
          : "duplicate",

    };

  } catch (error) {

    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error

        ? error.code

        : undefined;

    if (code === 11000) {

      const existing =
        await Notification.exists(filter);

      if (existing) {

        return {
          status: "duplicate",
        };

      }

    }

    throw error;

  }

}

export interface NotificationBatchResult {

  created: number;

  duplicates: number;

  unavailable: number;

  failed: number;

}

export async function notifyRecipients(

  recipients: NotificationRecipient[],

  input: Omit<
    CreateNotificationInput,
    "recipientId" | "recipientRole"
  >

): Promise<NotificationBatchResult> {

  const uniqueRecipients = new Map<

    string,

    NotificationRecipient

  >();

  for (const recipient of recipients) {

    uniqueRecipients.set(
      recipient.id,
      recipient
    );

  }

  const result: NotificationBatchResult = {

    created: 0,

    duplicates: 0,

    unavailable: 0,

    failed: 0,

  };

  const targets = [
    ...uniqueRecipients.values(),
  ];

  const batchSize = 10;

  for (
    let offset = 0;
    offset < targets.length;
    offset += batchSize
  ) {

    const batch = targets.slice(
      offset,
      offset + batchSize
    );

    const deliveries = await Promise.allSettled(

      batch.map(recipient =>

        createNotification({

          ...input,

          recipientId: recipient.id,

          recipientRole: recipient.role,

        })

      )

    );

    for (const delivery of deliveries) {

      if (delivery.status === "rejected") {

        result.failed++;

        console.error(
          "[notification] Delivery failed",
          {
            type: input.type,
            errorName:
              delivery.reason instanceof Error

                ? delivery.reason.name

                : "UnknownError",
          }
        );

        continue;

      }

      switch (delivery.value.status) {

        case "created":

          result.created++;

          break;

        case "duplicate":

          result.duplicates++;

          break;

        case "recipient-unavailable":

          result.unavailable++;

          break;

      }

    }

  }

  return result;

}

export async function notifyAdmins(

  input: Omit<
    CreateNotificationInput,
    "recipientId" | "recipientRole"
  >

): Promise<NotificationBatchResult> {

  const recipients =
    await getActiveAdminRecipients();

  return notifyRecipients(
    recipients,
    input
  );

}
