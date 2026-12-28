import {
  notifyRecipients,
  notifyAdmins,
  type NotificationRecipient,
} from "./notification.service.js";

interface SettlementRequest {

  _id: unknown;

  requestNumber: string;

  customerId: string;

  operatorId?: string | null;

  status: string;

  paymentStatus: string;

  processingStatus: string;

}

interface VerifiedPayment {

  _id: unknown;

  requestId: unknown;

  customerId: string;

  amountMinor: number;

  currency: string;

  provider: string;

  status: string;

  paidAt?: Date | null;

}

export async function notifyPaymentVerified(

  request: SettlementRequest,

  payment: VerifiedPayment

): Promise<void> {

  try {

    if (

      payment.status !== "PAID" ||

      request.paymentStatus !== "PAID" ||

      !["PAID", "COMPLETED"].includes(
        request.status
      ) ||

      String(payment.requestId) !==
        String(request._id) ||

      payment.customerId !==
        request.customerId ||

      payment.currency !== "bdt" ||

      !payment.paidAt ||

      !Number.isSafeInteger(
        payment.amountMinor
      ) ||

      payment.amountMinor < 0 ||

      !["STRIPE", "NO_CHARGE"].includes(
        payment.provider
      ) ||

      (
        payment.provider === "STRIPE" &&
        payment.amountMinor <= 0
      ) ||

      (
        payment.provider === "NO_CHARGE" &&
        payment.amountMinor !== 0
      )

    ) {

      return;

    }

    const requestId = String(request._id);

    const paymentId = String(payment._id);

    const amount = new Intl.NumberFormat(

      "en-BD",

      {
        style: "currency",
        currency: "BDT",
        minimumFractionDigits: 2,
      }

    ).format(payment.amountMinor / 100);

    const customer: NotificationRecipient = {

      id: request.customerId,

      role: "customer",

    };

    const operators: NotificationRecipient[] =

      request.operatorId &&
      request.status === "PAID" &&
      request.processingStatus === "PENDING"

        ? [{
            id: request.operatorId,
            role: "operator",
          }]

        : [];

    const base = {

      type: "PAYMENT_VERIFIED" as const,

      requestId,

      eventKey:
        `payment:${paymentId}:verified`,

    };

    await Promise.all([

      notifyRecipients(

        [customer],

        {

          ...base,

          title: payment.provider === "NO_CHARGE"

            ? "No-charge settlement completed"

            : "Test payment verified",

          message: payment.provider === "NO_CHARGE"

            ? `Request ${request.requestNumber} has been settled with no collection charge.`

            : `Your test payment of ${amount} for ${request.requestNumber} has been verified.`,

          priority: "normal",

        }

      ),

      notifyRecipients(

        operators,

        {

          ...base,

          title: "Ready for recycling",

          message:
            `Payment settlement for ${request.requestNumber} is complete. Recycling can now begin.`,

          priority: "high",

        }

      ),

    ]);

  } catch (error) {

    console.error(

      "[notification] Payment event delivery failed",

      {
        errorName:
          error instanceof Error
            ? error.name
            : "UnknownError",
      }

    );

  }

}

export async function notifyRecyclingCompleted(

  request: SettlementRequest,

  recyclingId: string,

  actorId: string

): Promise<void> {

  try {

    if (

      request.status !== "COMPLETED" ||

      request.paymentStatus !== "PAID" ||

      request.processingStatus !== "PROCESSED"

    ) {

      return;

    }

    const base = {

      type: "RECYCLING_COMPLETED" as const,

      requestId: String(request._id),

      actorId,

      eventKey:
        `recycling:${recyclingId}:completed`,

      priority: "normal" as const,

    };

    await Promise.all([

      notifyRecipients(

        [{
          id: request.customerId,
          role: "customer",
        }],

        {

          ...base,

          title: "Recycling completed",

          message:
            `Collected materials from ${request.requestNumber} have been successfully processed. Thank you for supporting responsible waste management.`,

        }

      ),

      notifyAdmins({

        ...base,

        title: "Waste processing completed",

        message:
          `Recycling outcomes for ${request.requestNumber} have been recorded successfully.`,

      }),

    ]);

  } catch (error) {

    console.error(

      "[notification] Recycling event delivery failed",

      {
        errorName:
          error instanceof Error
            ? error.name
            : "UnknownError",
      }

    );

  }

}
