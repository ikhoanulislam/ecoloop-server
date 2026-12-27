import { randomUUID } from "node:crypto";

import {
  getStripe,
  PAYMENT_CURRENCY
} from "../../config/stripe.js";

import {
  Payment
} from "./payment.model.js";

import {
  WasteRequest
} from "../requests/request.model.js";

import {
  toMinorUnits
} from "./payment.constants.js";

export class CheckoutError extends Error {

  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

function isDuplicateKey(error: unknown): boolean {

  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export async function createCustomerCheckout(
  requestId: string,
  customerId: string
) {

  const request = await WasteRequest.findOne({
    _id: requestId,
    customerId
  }).lean();

  if (!request) {
    throw new CheckoutError("Request not found", 404);
  }

  if (
    request.status !== "AWAITING_PAYMENT" ||
    !["UNPAID", "PENDING", "FAILED"].includes(
      request.paymentStatus
    )
  ) {
    throw new CheckoutError(
      "Request is not eligible for payment",
      409
    );
  }

  if (
    !request.collectedAt ||
    typeof request.finalFee !== "number"
  ) {
    throw new CheckoutError(
      "Final collection fee unavailable",
      409
    );
  }

  const amountMinor = toMinorUnits(request.finalFee);

  if (amountMinor === 0) {
    throw new CheckoutError(
      "This request requires no-charge settlement",
      409
    );
  }

  const stripe = getStripe();

  const clientUrl = process.env.CLIENT_URL;

  if (!clientUrl) {
    throw new Error("Client URL unavailable");
  }

  const origin = new URL(clientUrl).origin;

  const returnUrl =
    `${origin}/dashboard/requests/${requestId}`;

  await Payment.init();

  let payment = await Payment.findOne({
    requestId,
    customerId,
    status: {
      $in: ["CREATING", "PENDING", "PAID"]
    }
  });

  if (!payment) {

    try {

      payment = await Payment.create({
        requestId,
        requestNumber: request.requestNumber,
        customerId,
        amountMinor,
        currency: PAYMENT_CURRENCY,
        provider: "STRIPE",
        status: "CREATING",
        idempotencyKey: randomUUID()
      });

    } catch (error) {

      if (!isDuplicateKey(error)) {
        throw error;
      }

      payment = await Payment.findOne({
        requestId,
        customerId,
        status: {
          $in: ["CREATING", "PENDING", "PAID"]
        }
      });

      if (!payment) {
        throw new CheckoutError(
          "Payment state changed. Please refresh.",
          409
        );
      }
    }
  }

  if (payment.status === "PAID") {
    throw new CheckoutError(
      "This request has already been paid",
      409
    );
  }

  if (
    payment.amountMinor !== amountMinor ||
    payment.currency !== PAYMENT_CURRENCY ||
    payment.provider !== "STRIPE"
  ) {
    throw new CheckoutError(
      "Payment record requires reconciliation",
      409
    );
  }

  if (payment.stripeSessionId) {

    const existing = await stripe.checkout.sessions.retrieve(
      payment.stripeSessionId
    );

    if (
      existing.livemode ||
      existing.currency !== PAYMENT_CURRENCY ||
      existing.amount_total !== amountMinor ||
      existing.metadata?.paymentId !== String(payment._id) ||
      existing.metadata?.requestId !== requestId
    ) {
      throw new CheckoutError(
        "Checkout verification failed",
        409
      );
    }

    if (
      existing.status === "open" &&
      existing.payment_status === "unpaid" &&
      existing.url
    ) {
      return {
        paymentId: String(payment._id),
        checkoutUrl: existing.url,
        amountMinor,
        currency: PAYMENT_CURRENCY
      };
    }

    throw new CheckoutError(
      "Previous checkout requires reconciliation",
      409
    );
  }

  // Do not reuse old idempotency keys indefinitely.
  const age = Date.now() - payment.createdAt.getTime();

  if (age > 12 * 60 * 60 * 1000) {
    throw new CheckoutError(
      "Payment attempt requires reconciliation",
      409
    );
  }

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",

      allowed_payment_method_types: ["card"],

      client_reference_id: requestId,

      line_items: [
        {
          price_data: {
            currency: PAYMENT_CURRENCY,
            product_data: {
              name: `EcoLoop Collection ${request.requestNumber}`
            },
            unit_amount: amountMinor
          },
          quantity: 1
        }
      ],

      success_url:
        `${returnUrl}?payment=success`,

      cancel_url:
        `${returnUrl}?payment=cancelled`,

      metadata: {
        paymentId: String(payment._id),
        requestId,
        customerId
      }
    },
    {
      idempotencyKey: payment.idempotencyKey
    }
  );

  if (
    session.livemode ||
    session.currency !== PAYMENT_CURRENCY ||
    session.amount_total !== amountMinor ||
    session.status !== "open" ||
    session.payment_status !== "unpaid" ||
    !session.url
  ) {
    throw new CheckoutError(
      "Checkout session unavailable",
      503
    );
  }

  const updated = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      status: {
        $in: ["CREATING", "PENDING"]
      },
      $or: [
        { stripeSessionId: { $exists: false } },
        { stripeSessionId: session.id }
      ]
    },
    {
      $set: {
        stripeSessionId: session.id,
        status: "PENDING",
        expiresAt: new Date(session.expires_at * 1000)
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!updated) {
    throw new CheckoutError(
      "Payment state changed. Please refresh.",
      409
    );
  }

  const ready = await WasteRequest.findOneAndUpdate(
    {
      _id: requestId,
      customerId,
      status: "AWAITING_PAYMENT",
      finalFee: request.finalFee,
      paymentStatus: {
        $in: ["UNPAID", "PENDING", "FAILED"]
      }
    },
    {
      $set: {
        paymentStatus: "PENDING"
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (!ready) {
    throw new CheckoutError(
      "Request payment state changed",
      409
    );
  }

  return {
    paymentId: String(updated._id),
    checkoutUrl: session.url,
    amountMinor,
    currency: PAYMENT_CURRENCY
  };
}
