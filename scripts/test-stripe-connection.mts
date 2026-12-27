import "dotenv/config";

import {
  getStripe,
  PAYMENT_CURRENCY
} from "../src/config/stripe.js";

async function main() {
  const stripe = getStripe();
  const balance = await stripe.balance.retrieve();

  if (balance.livemode) {
    throw new Error("Live mode is not allowed");
  }

  console.log("PASS: Stripe authentication");
  console.log("PASS: Test mode verified");
  console.log("Configured currency:", PAYMENT_CURRENCY);
  console.log("STRIPE CONNECTION SUCCESSFUL");
}

main().catch(() => {
  console.error("Stripe connection failed. Check test configuration.");
  process.exitCode = 1;
});
