import type { Request, Response } from "express";
import type Stripe from "stripe";

import { getStripe } from "../../config/stripe.js";

import {
  settleStripePayment
} from "./payment-settlement.service.js";

export async function stripeWebhook(
  req: Request,
  res: Response
) {

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.get("stripe-signature");

  if (!secret || !secret.startsWith("whsec_")) {
    return res.status(503).json({
      success: false,
      message: "Webhook configuration unavailable"
    });
  }

  if (!signature || !Buffer.isBuffer(req.body)) {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook request"
    });
  }

  let event: Stripe.Event;

  try {

    event = getStripe().webhooks.constructEvent(
      req.body,
      signature,
      secret
    );

  } catch {

    return res.status(400).json({
      success: false,
      message: "Invalid webhook signature"
    });
  }

  if (event.livemode) {
    return res.status(400).json({
      success: false,
      message: "Live payments are not enabled"
    });
  }

  try {

    switch (event.type) {

      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {

        const eventSession = event.data.object;

        // Ignore sessions not created by EcoLoop.
        if (eventSession.metadata?.application !== "ecoloop" || !eventSession.metadata?.paymentId) {
          break;
        }

        const checkout =
          await getStripe().checkout.sessions.retrieve(
            eventSession.id
          );

        if (checkout.payment_status === "paid") {
          await settleStripePayment(checkout);
        }

        break;
      }

      default:
        break;
    }

    return res.status(200).json({
      received: true
    });

  } catch (error) {

    console.error(
      "Stripe webhook processing failed",
      event.id,
      error instanceof Error
        ? error.name
        : "UnknownError"
    );

    return res.status(500).json({
      success: false,
      message: "Webhook processing failed"
    });
  }
}

