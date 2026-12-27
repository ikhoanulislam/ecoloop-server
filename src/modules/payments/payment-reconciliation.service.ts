import { releaseExpiredPayment } from "./payment-recovery.service.js";
import { getStripe } from "../../config/stripe.js";
import { Payment } from "./payment.model.js";
import { WasteRequest } from "../requests/request.model.js";

import {
  CheckoutError
} from "./payment.service.js";

import {
  settleStripePayment
} from "./payment-settlement.service.js";

export async function reconcileCustomerPayment(
  requestId: string,
  customerId: string
) {

  const request = await WasteRequest.findOne({
    _id: requestId,
    customerId
  }).lean();

  if (!request) {
    throw new CheckoutError(
      "Request not found",
      404
    );
  }

  const payment = await Payment.findOne({
    requestId,
    customerId,
    status: {
      $in: ["CREATING", "PENDING", "PAID"]
    }
  }).lean();

  if (!payment) {
    return {
      state: "NO_ACTIVE_PAYMENT",
      canRetry: request.status === "AWAITING_PAYMENT"
    };
  }

  if (payment.provider === "NO_CHARGE") {

    if (
      payment.status === "PAID" &&
      payment.amountMinor === 0 &&
      request.finalFee === 0 &&
      request.paymentStatus === "PAID" &&
      ["PAID", "COMPLETED"].includes(request.status)
    ) {
      return {
        state: "PAID",
        canRetry: false
      };
    }

    throw new CheckoutError(
      "Free settlement requires review",
      409
    );
  }

  if (!payment.stripeSessionId) {
    return {
      state: "RECONCILIATION_REQUIRED",
      canRetry: false
    };
  }

  const checkout =
    await getStripe().checkout.sessions.retrieve(
      payment.stripeSessionId
    );

  if (
    checkout.livemode ||
    checkout.mode !== "payment" ||
    checkout.currency !== payment.currency ||
    checkout.amount_total !== payment.amountMinor ||
    checkout.client_reference_id !== requestId ||
    checkout.metadata?.paymentId !== String(payment._id) ||
    checkout.metadata?.requestId !== requestId ||
    checkout.metadata?.customerId !== customerId
  ) {
    throw new CheckoutError(
      "Payment verification failed",
      409
    );
  }

  if (checkout.payment_status === "paid") {

    await settleStripePayment(checkout);

    return {
      state: "PAID",
      canRetry: false
    };
  }

  if (payment.status === "PAID") {
    throw new CheckoutError(
      "Payment record requires review",
      409
    );
  }

  if (
    checkout.status === "open" &&
    checkout.payment_status === "unpaid"
  ) {
    return {
      state: "CHECKOUT_OPEN",
      canRetry: false,
      canResume: true
    };
  }

  if (
    checkout.status === "expired" &&
    checkout.payment_status === "unpaid"
  ) {
    return releaseExpiredPayment(
      requestId,
      customerId,
      String(payment._id),
      payment.stripeSessionId
    );
  }

  return {
    state: "PAYMENT_PENDING",
    canRetry: false
  };
}


