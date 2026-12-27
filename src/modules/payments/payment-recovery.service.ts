import mongoose from "mongoose";
import { Payment } from "./payment.model.js";
import { WasteRequest } from "../requests/request.model.js";
import { toMinorUnits } from "./payment.constants.js";
import { getStripe } from "../../config/stripe.js";
import { CheckoutError } from "./payment.service.js";

export async function releaseExpiredPayment(
  requestId: string,
  customerId: string,
  paymentId: string,
  stripeSessionId: string
) {

  const stripe = getStripe();

  const checkout =
    await stripe.checkout.sessions.retrieve(
      stripeSessionId
    );

  if (
    checkout.livemode ||
    checkout.mode !== "payment" ||
    checkout.status !== "expired" ||
    checkout.payment_status !== "unpaid" ||
    checkout.metadata?.paymentId !== paymentId ||
    checkout.metadata?.requestId !== requestId ||
    checkout.metadata?.customerId !== customerId ||
    checkout.client_reference_id !== requestId
  ) {
    throw new CheckoutError(
      "Previous payment is not safe to retry",
      409
    );
  }

  const intentId =
    typeof checkout.payment_intent === "string"
      ? checkout.payment_intent
      : checkout.payment_intent?.id;

  if (intentId) {

    const intent =
      await stripe.paymentIntents.retrieve(intentId);

    if (
      intent.livemode ||
      intent.status !== "canceled" ||
      intent.amount_received !== 0
    ) {
      throw new CheckoutError(
        "Previous payment requires reconciliation",
        409
      );
    }
  }

  const session = await mongoose.startSession();

  try {

    await session.withTransaction(async () => {

      const payment = await Payment.findOne({
        _id: paymentId,
        requestId,
        customerId,
        stripeSessionId,
        provider: "STRIPE"
      }).session(session);

      if (
        !payment ||
        payment.amountMinor !== checkout.amount_total ||
        payment.currency !== checkout.currency
      ) {
        throw new CheckoutError(
          "Payment verification mismatch",
          409
        );
      }

      const request = await WasteRequest.findOne({
        _id: requestId,
        customerId
      }).session(session);

      if (
        !request ||
        request.status !== "AWAITING_PAYMENT" ||
        !["UNPAID", "PENDING", "FAILED"].includes(
          request.paymentStatus
        ) ||
        typeof request.finalFee !== "number" ||
        toMinorUnits(request.finalFee) !== payment.amountMinor
      ) {
        throw new CheckoutError(
          "Request is not eligible for retry",
          409
        );
      }

      if (payment.status !== "PENDING") {
        throw new CheckoutError(
          "Payment state changed. Please refresh.",
          409
        );
      }

      const released = await Payment.updateOne(
        {
          _id: paymentId,
          status: "PENDING",
          stripeSessionId
        },
        {
          $set: {
            status: "EXPIRED",
            failureReason: "Stripe checkout expired without payment"
          }
        },
        {
          session,
          runValidators: true
        }
      );

      if (released.modifiedCount !== 1) {
        throw new Error("Payment recovery conflict");
      }

      const updated = await WasteRequest.updateOne(
        {
          _id: requestId,
          customerId,
          status: "AWAITING_PAYMENT",
          paymentStatus: {
            $in: ["UNPAID", "PENDING", "FAILED"]
          }
        },
        {
          $set: {
            paymentStatus: "FAILED"
          }
        },
        {
          session,
          runValidators: true
        }
      );

      if (updated.matchedCount !== 1) {
        throw new Error("Request recovery conflict");
      }

    });

  } finally {
    await session.endSession();
  }

  return {
    state: "CHECKOUT_EXPIRED",
    canRetry: true
  };
}
