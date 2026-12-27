import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { getStripe } from "../src/config/stripe.js";

const stripe = getStripe();

const secret =
  "whsec_" + randomBytes(32).toString("hex");

const payload = JSON.stringify({
  id: "evt_ecoloop_test",
  object: "event",
  type: "checkout.session.completed",
  livemode: false,
  data: {
    object: {
      id: "cs_test_ecoloop",
      object: "checkout.session"
    }
  }
});

const header = stripe.webhooks.generateTestHeaderString({
  payload,
  secret
});

const event = stripe.webhooks.constructEvent(
  Buffer.from(payload),
  header,
  secret
);

assert.equal(event.id, "evt_ecoloop_test");
console.log("PASS: Valid webhook signature");

assert.throws(() => {
  stripe.webhooks.constructEvent(
    Buffer.from(payload),
    header,
    "whsec_invalid"
  );
});

console.log("PASS: Incorrect signing secret rejected");

assert.throws(() => {
  stripe.webhooks.constructEvent(
    Buffer.from(payload.replace("false", "true")),
    header,
    secret
  );
});

console.log("PASS: Tampered webhook payload rejected");

assert.throws(() => {
  stripe.webhooks.constructEvent(
    Buffer.from(payload),
    "",
    secret
  );
});

console.log("PASS: Missing signature rejected");

const expiredHeader =
  stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
    timestamp: Math.floor(Date.now() / 1000) - 600
  });

assert.throws(() => {
  stripe.webhooks.constructEvent(
    Buffer.from(payload),
    expiredHeader,
    secret,
    300
  );
});

console.log("PASS: Expired signature rejected");

console.log("ALL 5 WEBHOOK SIGNATURE TESTS PASSED");
