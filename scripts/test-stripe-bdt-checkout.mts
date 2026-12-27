import "dotenv/config";
import assert from "node:assert/strict";

import {
  getStripe,
  PAYMENT_CURRENCY
} from "../src/config/stripe.js";

async function main() {

  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({

    mode: "payment",

    allowed_payment_method_types: ["card"],

    line_items: [
      {
        price_data: {
          currency: PAYMENT_CURRENCY,
          product_data: {
            name: "EcoLoop Test Collection"
          },
          unit_amount: 12650
        },
        quantity: 1
      }
    ],

    success_url:
      "https://ecoloop-client-ten.vercel.app/dashboard/payments",

    cancel_url:
      "https://ecoloop-client-ten.vercel.app/dashboard/payments",

    metadata: {
      purpose: "ecoloop_currency_verification"
    }
  });

  try {

    assert.equal(session.livemode, false);
    assert.equal(session.currency, "bdt");
    assert.equal(session.amount_total, 12650);
    assert.equal(session.payment_status, "unpaid");
    assert.ok(session.url);

    console.log("PASS: Stripe test checkout created");
    console.log("PASS: BDT currency accepted");
    console.log("PASS: BDT 126.50 amount verified");
    console.log("PASS: No payment collected");

  } finally {

    await stripe.checkout.sessions.expire(session.id);

    console.log("PASS: Test session expired");
  }

  console.log("BDT CHECKOUT VERIFICATION SUCCESSFUL");
}

main().catch(error => {

  console.error(
    "Checkout verification failed:",
    error instanceof Error ? error.message : "Unknown error"
  );

  process.exitCode = 1;
});

