import { notifyCommittedPayment } from "../notifications/payment-notification.service.js";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { Payment } from "./payment.model.js";
import { WasteRequest } from "../requests/request.model.js";
import { PAYMENT_CURRENCY } from "../../config/stripe.js";
import { toMinorUnits } from "./payment.constants.js";
import { CheckoutError } from "./payment.service.js";

export async function settleZeroFeePayment(
  requestId: string,
  customerId: string
) {

  await Payment.init();

  const session = await mongoose.startSession();

  try {

    const result = await session.withTransaction(async () => {

      const request = await WasteRequest.findOne({
        _id: requestId,
        customerId
      }).session(session);

      if (!request) {
        throw new CheckoutError(
          "Request not found",
          404
        );
      }

      if (
        !request.collectedAt ||
        typeof request.finalFee !== "number" ||
        toMinorUnits(request.finalFee) !== 0
      ) {
        throw new CheckoutError(
          "Request is not eligible for free settlement",
          409
        );
      }

      const existing = await Payment.findOne({
        requestId,
        status: {
          $in: ["CREATING", "PENDING", "PAID"]
        }
      }).session(session);

      if (existing) {

        if (
          existing.customerId === customerId &&
          existing.status === "PAID" &&
          existing.provider === "NO_CHARGE" &&
          existing.amountMinor === 0 &&
          request.paymentStatus === "PAID" &&
          ["PAID", "COMPLETED"].includes(request.status)
        ) {
          return {
            paymentId: String(existing._id),
            state: "PAID",
            amountMinor: 0,
            currency: PAYMENT_CURRENCY,
            provider: "NO_CHARGE"
          };
        }

        throw new CheckoutError(
          "Existing payment requires reconciliation",
          409
        );
      }

      if (
        request.status !== "AWAITING_PAYMENT" ||
        !["UNPAID", "FAILED"].includes(
          request.paymentStatus
        )
      ) {
        throw new CheckoutError(
          "Invalid payment transition",
          409
        );
      }

      const paidAt = new Date();

      const [payment] = await Payment.create(
        [
          {
            requestId,
            requestNumber: request.requestNumber,
            customerId,
            amountMinor: 0,
            currency: PAYMENT_CURRENCY,
            provider: "NO_CHARGE",
            status: "PAID",
            idempotencyKey: randomUUID(),
            paidAt
          }
        ],
        { session }
      );

      const updated = await WasteRequest.updateOne(
        {
          _id: requestId,
          customerId,
          status: "AWAITING_PAYMENT",
          finalFee: 0,
          paymentStatus: {
            $in: ["UNPAID", "FAILED"]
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
              actorId: customerId,
              note: "Zero-fee collection settled without charge"
            }
          }
        },
        {
          session,
          runValidators: true
        }
      );

      if (updated.modifiedCount !== 1) {
        throw new Error("Free settlement conflict");
      }

      return {
        paymentId: String(payment._id),
        state: "PAID",
        amountMinor: 0,
        currency: PAYMENT_CURRENCY,
        provider: "NO_CHARGE"
      };

    });

    await notifyCommittedPayment(
      requestId,
      customerId,
      result.paymentId
    );

    return result;

  } catch (error) {

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new CheckoutError(
        "Payment state changed. Please refresh.",
        409
      );
    }

    throw error;

  } finally {
    await session.endSession();
  }
}
