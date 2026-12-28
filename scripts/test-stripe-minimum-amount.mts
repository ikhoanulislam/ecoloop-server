import "dotenv/config";
import { getStripe } from "../src/config/stripe.js";

async function main() {
  const stripe = getStripe();

  const amounts = [
    100, 500, 1000, 2000,
    5000, 7500, 10000, 12650
  ];

  for (const amount of amounts) {
    let sessionId: string | undefined;

    try {
      const checkout =
        await stripe.checkout.sessions.create({
          mode: "payment",
          allowed_payment_method_types: ["card"],
          line_items: [{
            price_data: {
              currency: "bdt",
              product_data: {
                name: "EcoLoop test amount"
              },
              unit_amount: amount
            },
            quantity: 1
          }],
          success_url:
            "https://ecoloop-client-ten.vercel.app/dashboard/payments",
          cancel_url:
            "https://ecoloop-client-ten.vercel.app/dashboard/payments",
          metadata: {
            purpose: "amount_verification"
          }
        });

      sessionId = checkout.id;

      if (checkout.livemode) {
        throw new Error("Unexpected live session");
      }

      console.log(
        `ACCEPTED: BDT ${amount / 100}`
      );

    } catch (error) {
      console.log(
        `FAILED: BDT ${amount / 100}`,
        error instanceof Error
          ? error.message
          : "Unknown error"
      );
    } finally {
      if (sessionId) {
        await stripe.checkout.sessions.expire(
          sessionId
        );
      }
    }
  }

  console.log("AMOUNT PROBE COMPLETE");
}

main().catch(error => {
  console.error(error instanceof Error
    ? error.name
    : "UnknownError");
  process.exitCode = 1;
});

