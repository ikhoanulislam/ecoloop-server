import { notifyCommittedPayment } from "../notifications/payment-notification.service.js";
import mongoose from "mongoose";
import type Stripe from "stripe";

import { Payment } from "./payment.model.js";
import { WasteRequest } from "../requests/request.model.js";
import { toMinorUnits } from "./payment.constants.js";
import { PAYMENT_CURRENCY } from "../../config/stripe.js";

export async function settleStripePayment(
  checkout: Stripe.Checkout.Session
) {

  const paymentId = checkout.metadata?.paymentId;
  const requestId = checkout.metadata?.requestId;
  const customerId = checkout.metadata?.customerId;

  if (
    !paymentId ||
    !requestId ||
    !customerId ||
    !mongoose.Types.ObjectId.isValid(paymentId) ||
    !mongoose.Types.ObjectId.isValid(requestId)
  ) {
    throw new Error("Invalid payment metadata");
  }

  if (
    checkout.livemode ||
    checkout.mode !== "payment" ||
    checkout.status !== "complete" ||
    checkout.payment_status !== "paid" ||
    checkout.currency !== PAYMENT_CURRENCY ||
    checkout.client_reference_id !== requestId ||
    typeof checkout.amount_total !== "number" ||
    !Number.isSafeInteger(checkout.amount_total) ||
    checkout.amount_total <= 0
  ) {
    throw new Error("Checkout payment verification failed");
  }

  const intentId =
    typeof checkout.payment_intent === "string"
      ? checkout.payment_intent
      : checkout.payment_intent?.id;

  if (!intentId) {
    throw new Error("Payment intent unavailable");
  }

  const session = await mongoose.startSession();

  try {

    await session.withTransaction(async () => {

      const payment = await Payment.findOne({
        _id: paymentId,
        requestId,
        customerId,
        provider: "STRIPE"
      }).session(session);

      if (!payment) {
        throw new Error("Payment record not found");
      }

      const recoverableSession =
        payment.status === "CREATING" &&
        !payment.stripeSessionId;

      if (
        (
          payment.stripeSessionId !== checkout.id &&
          !recoverableSession
        ) ||
        payment.currency !== checkout.currency ||
        payment.amountMinor !== checkout.amount_total
      ) {
        throw new Error("Payment record mismatch");
      }

      const request = await WasteRequest.findOne({
        _id: requestId,
        customerId
      }).session(session);

      if (!request) {
        throw new Error("Collection request not found");
      }

      if (
        typeof request.finalFee !== "number" ||
        !request.collectedAt ||
        toMinorUnits(request.finalFee) !== payment.amountMinor
      ) {
        throw new Error("Final fee mismatch");
      }

      // Idempotent handling of repeated webhook deliveries.
      if (payment.status === "PAID") {

        if (
          payment.stripePaymentIntentId !== intentId ||
          request.paymentStatus !== "PAID" ||
          !["PAID", "COMPLETED"].includes(request.status)
        ) {
          throw new Error("Paid record inconsistency");
        }

        return;
      }

      if (
        (
          payment.status !== "PENDING" &&
          !recoverableSession
        ) ||
        request.status !== "AWAITING_PAYMENT" ||
        !["UNPAID", "PENDING", "FAILED"].includes(
          request.paymentStatus
        )
      ) {
        throw new Error("Invalid payment transition");
      }

      const paidAt = new Date();

      const paymentResult = await Payment.updateOne(
        {
          _id: payment._id,
          status: payment.status,
          $or: [
            { stripeSessionId: checkout.id },
            { stripeSessionId: { $exists: false } }
          ]
        },
        {
          $set: {
            status: "PAID",
            stripeSessionId: checkout.id,
            stripePaymentIntentId: intentId,
            paidAt
          }
        },
        {
          session,
          runValidators: true
        }
      );

      if (paymentResult.modifiedCount !== 1) {
        throw new Error("Payment update conflict");
      }

      const requestResult = await WasteRequest.updateOne(
        {
          _id: request._id,
          customerId,
          status: "AWAITING_PAYMENT",
          finalFee: request.finalFee,
          paymentStatus: {
            $in: ["UNPAID", "PENDING", "FAILED"]
          }
        },
        {
          $set: {
            status: "PAID",
            paymentStatus: "PAID",
            paidAt
          },
          $push: {
            history: {
              status: "PAID",
              timestamp: paidAt,
              actorId: "system:stripe",
              note: "Stripe test payment verified"
            }
          }
        },
        {
          session,
          runValidators: true
        }
      );

      if (requestResult.modifiedCount !== 1) {
        throw new Error("Request update conflict");
      }

    });

  } finally {
    await session.endSession();
  }

  await notifyCommittedPayment(
    requestId,
    customerId,
    paymentId
  );
}
