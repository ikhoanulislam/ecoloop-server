import {
  notifyRecipients,
  notifyAdmins,
  type CreateNotificationInput,
  type NotificationRecipient,
} from "./notification.service.js";

type RequestEvent =

  | "REQUEST_CREATED"

  | "REQUEST_APPROVED"

  | "REQUEST_REJECTED"

  | "REQUEST_CANCELLED"

  | "OPERATOR_REASSIGNED"

  | "COLLECTION_SCHEDULED"

  | "WASTE_COLLECTED"

  | "PAYMENT_REQUIRED";

interface RequestSnapshot {

  _id: unknown;

  requestNumber: string;

  customerId: string;

  operatorId?: string | null;

  updatedAt: Date;

}

type EventPayload = Omit<
  CreateNotificationInput,
  "recipientId" | "recipientRole"
>;

export async function notifyRequestEvent(

  event: RequestEvent,

  request: RequestSnapshot,

  actorId: string,

  previousOperatorId?: string | null

): Promise<void> {

  // Business operations have already succeeded.
  // Notification failures must not turn a successful
  // request update into a failed HTTP response.

  try {

    const requestId = String(request._id);

    const reference = request.requestNumber;

    const eventVersion =
      request.updatedAt.toISOString();

    const base = {

      requestId,

      actorId,

    };

    const customer: NotificationRecipient = {

      id: request.customerId,

      role: "customer",

    };

    const operator: NotificationRecipient[] =
      request.operatorId

        ? [{
            id: request.operatorId,
            role: "operator",
          }]

        : [];

    function payload(

      type: EventPayload["type"],

      title: string,

      message: string,

      priority: EventPayload["priority"] = "normal",

      suffix = type

    ): EventPayload {

      return {

        ...base,

        type,

        title,

        message,

        priority,

        eventKey:
          `request:${requestId}:${suffix}:${eventVersion}`,

      };

    }

    switch (event) {

      case "REQUEST_CREATED":

        await notifyAdmins(

          payload(

            "REQUEST_CREATED",

            "New pickup request",

            `A new waste pickup request (${reference}) is awaiting review.`

          )

        );

        break;

      case "REQUEST_APPROVED":

        await Promise.all([

          notifyRecipients(

            [customer],

            payload(

              "REQUEST_APPROVED",

              "Pickup request approved",

              `Your pickup request ${reference} has been approved and assigned to an operator.`

            )

          ),

          notifyRecipients(

            operator,

            payload(

              "OPERATOR_ASSIGNED",

              "New pickup assignment",

              `Pickup request ${reference} has been assigned to you.`,

              "high"

            )

          ),

        ]);

        break;

      case "REQUEST_REJECTED":

        await Promise.all([

          notifyRecipients(

            [customer],

            payload(

              "REQUEST_REJECTED",

              "Pickup request rejected",

              `Your pickup request ${reference} was rejected. Open the request for details.`

            )

          ),

          notifyRecipients(

            operator,

            payload(

              "REQUEST_REJECTED",

              "Pickup request rejected",

              `Assigned request ${reference} has been rejected. No collection is required.`

            )

          ),

        ]);

        break;

      case "REQUEST_CANCELLED":

        await Promise.all([

          notifyAdmins(

            payload(

              "REQUEST_CANCELLED",

              "Pickup request cancelled",

              `The customer cancelled pickup request ${reference}.`

            )

          ),

          notifyRecipients(

            operator,

            payload(

              "REQUEST_CANCELLED",

              "Assigned pickup cancelled",

              `Pickup request ${reference} has been cancelled. No collection is required.`,

              "high"

            )

          ),

        ]);

        break;

      case "OPERATOR_REASSIGNED":

        await Promise.all([

          notifyRecipients(

            operator,

            payload(

              "OPERATOR_ASSIGNED",

              "New pickup assignment",

              `Pickup request ${reference} has been assigned to you.`,

              "high"

            )

          ),

          notifyRecipients(

            [customer],

            payload(

              "OPERATOR_ASSIGNED",

              "Pickup operator updated",

              `A different operator has been assigned to your pickup request ${reference}.`

            )

          ),

          notifyRecipients(

            previousOperatorId &&
            previousOperatorId !== request.operatorId

              ? [{
                  id: previousOperatorId,
                  role: "operator",
                }]

              : [],

            payload(

              "SYSTEM",

              "Pickup assignment removed",

              `Pickup request ${reference} is no longer assigned to you.`

            )

          ),

        ]);

        break;

      case "COLLECTION_SCHEDULED":

        await notifyRecipients(

          [customer],

          payload(

            "COLLECTION_SCHEDULED",

            "Collection scheduled",

            `Your pickup request ${reference} has been scheduled. Open the request to view the date and time.`

          )

        );

        break;

      case "WASTE_COLLECTED":

        await notifyRecipients(

          [customer],

          payload(

            "WASTE_COLLECTED",

            "Waste collection recorded",

            `Actual collection weights and the final fee for ${reference} have been recorded.`

          )

        );

        break;

      case "PAYMENT_REQUIRED":

        await notifyRecipients(

          [customer],

          payload(

            "PAYMENT_REQUIRED",

            "Collection payment required",

            `The final collection fee for ${reference} is ready. Open your request to complete payment.`,

            "high"

          )

        );

        break;

    }

  } catch (error) {

    console.error(

      "[notification] Request event delivery failed",

      {

        event,

        errorName:
          error instanceof Error

            ? error.name

            : "UnknownError",

      }

    );

  }

}
