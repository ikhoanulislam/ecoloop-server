import { Payment } from "../payments/payment.model.js";

import { WasteRequest } from "../requests/request.model.js";

import { toMinorUnits } from "../payments/payment.constants.js";

import {
  notifyPaymentVerified,
} from "./settlement-notification.events.js";

export async function notifyCommittedPayment(

  requestId: string,

  customerId: string,

  paymentId: string

): Promise<void> {

  // This function must only be called after
  // successful payment settlement.

  try {

    const [payment, request] = await Promise.all([

      Payment.findOne({

        _id: paymentId,

        requestId,

        customerId,

        status: "PAID",

        currency: "bdt",

      })

      .read("primary")

      .lean(),

      WasteRequest.findOne({

        _id: requestId,

        customerId,

        paymentStatus: "PAID",

        status: {
          $in: ["PAID", "COMPLETED"],
        },

      })

      .read("primary")

      .lean(),

    ]);

    if (!payment || !request) {

      console.warn(
        "[notification] Committed payment records unavailable"
      );

      return;

    }

    if (

      !request.collectedAt ||

      !request.paidAt ||

      !payment.paidAt ||

      typeof request.finalFee !== "number" ||

      toMinorUnits(request.finalFee) !==
        payment.amountMinor

    ) {

      console.warn(
        "[notification] Payment record consistency check failed"
      );

      return;

    }

    if (payment.provider === "STRIPE") {

      if (

        payment.amountMinor <= 0 ||

        !payment.stripeSessionId ||

        !payment.stripePaymentIntentId

      ) {

        return;

      }

    } else if (payment.provider === "NO_CHARGE") {

      if (payment.amountMinor !== 0) {

        return;

      }

    } else {

      return;

    }

    await notifyPaymentVerified(
      request,
      payment
    );

  } catch (error) {

    // Notification delivery is best-effort.
    // Never invalidate a committed payment.

    console.error(

      "[notification] Post-commit payment delivery failed",

      {

        errorName:
          error instanceof Error

            ? error.name

            : "UnknownError",

      }

    );

  }

}
