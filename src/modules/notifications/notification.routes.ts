import { Router } from "express";
import { z } from "zod";

import {
  requireAuth,
} from "../../middlewares/require-auth.js";

import {
  Notification,
} from "./notification.model.js";

const router = Router();

router.use(requireAuth);

router.use((_req, res, next) => {

  res.setHeader(
    "Cache-Control",
    "private, no-store"
  );

  next();

});

const listQuerySchema = z.object({

  page: z.coerce.number()
    .int()
    .min(1)
    .max(10000)
    .default(1),

  limit: z.coerce.number()
    .int()
    .min(1)
    .max(50)
    .default(20),

  status: z.enum([
    "all",
    "unread",
    "read",
  ]).default("all"),

}).strict();

const notificationIdSchema =
  z.string().regex(/^[a-fA-F0-9]{24}$/);

const publicFields = [

  "_id",
  "type",
  "title",
  "message",
  "priority",
  "requestId",
  "readAt",
  "createdAt",
  "updatedAt",

].join(" ");

// GET /api/notifications

router.get("/", async (req, res, next) => {

  try {

    const parsed =
      listQuerySchema.safeParse(req.query);

    if (!parsed.success) {

      res.status(400).json({

        success: false,

        message: "Invalid notification query",

      });

      return;

    }

    const {
      page,
      limit,
      status,
    } = parsed.data;

    const ownership = {

      recipientId: req.user!.id,

      recipientRole: req.user!.role,

    };

    const filter = {

      ...ownership,

      ...(status === "unread"

        ? { readAt: null }

        : status === "read"

          ? { readAt: { $ne: null } }

          : {}),

    };

    const skip = (page - 1) * limit;

    const [
      notifications,
      total,
      unreadCount,
    ] = await Promise.all([

      Notification.find(filter)

        .select(publicFields)

        .sort({
          createdAt: -1,
          _id: -1,
        })

        .skip(skip)

        .limit(limit)

        .lean(),

      Notification.countDocuments(filter),

      Notification.countDocuments({

        ...ownership,

        readAt: null,

      }),

    ]);

    res.json({

      success: true,

      data: notifications,

      unreadCount,

      pagination: {

        page,

        limit,

        total,

        totalPages: Math.ceil(
          total / limit
        ),

        hasNextPage:
          page * limit < total,

        hasPreviousPage:
          page > 1,

      },

    });

  } catch (error) {

    next(error);

  }

});

// GET /api/notifications/unread-count

router.get(
  "/unread-count",
  async (req, res, next) => {

    try {

      const unreadCount =
        await Notification.countDocuments({

          recipientId: req.user!.id,

          recipientRole: req.user!.role,

          readAt: null,

        });

      res.json({

        success: true,

        data: {
          unreadCount,
        },

      });

    } catch (error) {

      next(error);

    }

  }
);

// PATCH /api/notifications/read-all

router.patch(
  "/read-all",
  async (req, res, next) => {

    try {

      const result =
        await Notification.updateMany(

          {

            recipientId: req.user!.id,

            recipientRole: req.user!.role,

            readAt: null,

          },

          {

            $set: {
              readAt: new Date(),
            },

          },

          {

            runValidators: true,

          }

        );

      res.json({

        success: true,

        message: "Notifications marked as read",

        data: {

          modifiedCount:
            result.modifiedCount,

        },

      });

    } catch (error) {

      next(error);

    }

  }
);

// PATCH /api/notifications/:id/read

router.patch(
  "/:id/read",
  async (req, res, next) => {

    try {

      const parsed =
        notificationIdSchema.safeParse(
          req.params.id
        );

      if (!parsed.success) {

        res.status(400).json({

          success: false,

          message: "Invalid notification ID",

        });

        return;

      }

      const ownership = {

        _id: parsed.data,

        recipientId: req.user!.id,

        recipientRole: req.user!.role,

      };

      let notification =
        await Notification.findOneAndUpdate(

          {

            ...ownership,

            readAt: null,

          },

          {

            $set: {
              readAt: new Date(),
            },

          },

          {

            new: true,

            runValidators: true,

          }

        )

        .select(publicFields)

        .lean();

      // Already-read notifications are
      // returned without changing readAt.

      if (!notification) {

        notification =
          await Notification.findOne(
            ownership
          )

          .select(publicFields)

          .lean();

      }

      if (!notification) {

        res.status(404).json({

          success: false,

          message: "Notification not found",

        });

        return;

      }

      res.json({

        success: true,

        message: "Notification marked as read",

        data: notification,

      });

    } catch (error) {

      next(error);

    }

  }
);

export default router;
