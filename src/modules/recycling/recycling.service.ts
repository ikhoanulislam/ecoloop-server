import mongoose from "mongoose";

import { WasteRequest } from "../requests/request.model.js";
import { Payment } from "../payments/payment.model.js";
import { toMinorUnits } from "../payments/payment.constants.js";

import { RecyclingCenter } from "../recycling-centers/recycling-center.model.js";
import { RecyclingRecord } from "./recycling.model.js";

import { calculateRecycling } from "./recycling.rules.js";
import type { ProcessRecyclingInput } from "./recycling.schema.js";

export class RecyclingError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "RecyclingError";
  }
}

export async function completeRecycling(
  requestId: string,
  operatorId: string,
  input: ProcessRecyclingInput
) {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const request = await WasteRequest.findOne({
        _id: requestId,
        operatorId
      }).session(session).lean();

      if (!request) {
        throw new RecyclingError(
          404,
          "Assigned request not found"
        );
      }

      if (
        request.status !== "PAID" ||
        request.paymentStatus !== "PAID" ||
        request.processingStatus !== "PENDING" ||
        !request.collectedAt ||
        !request.paidAt ||
        typeof request.finalFee !== "number"
      ) {
        throw new RecyclingError(
          409,
          "Request is not eligible for recycling"
        );
      }

      const payment = await Payment.findOne({
        requestId: request._id,
        customerId: request.customerId,
        status: "PAID",
        currency: "bdt"
      }).session(session).lean();

      if (
        !payment ||
        !payment.paidAt ||
        payment.amountMinor !== toMinorUnits(request.finalFee) ||
        (
          payment.provider === "STRIPE" &&
          (
            payment.amountMinor <= 0 ||
            !payment.stripeSessionId ||
            !payment.stripePaymentIntentId
          )
        ) ||
        (
          payment.provider === "NO_CHARGE" &&
          payment.amountMinor !== 0
        ) ||
        !["STRIPE", "NO_CHARGE"].includes(payment.provider)
      ) {
        throw new RecyclingError(
          409,
          "Verified payment record required"
        );
      }

      const existing = await RecyclingRecord.exists({
        requestId: request._id
      }).session(session);

      if (existing) {
        throw new RecyclingError(
          409,
          "Request has already been processed"
        );
      }

      let centerName = "";

      if (input.centerId) {
        const center = await RecyclingCenter.findOne({
          _id: input.centerId,
          active: true
        }).session(session).lean();

        if (!center) {
          throw new RecyclingError(
            400,
            "Select an active recycling center"
          );
        }

        centerName = center.name;
      }

      const calculated = calculateRecycling(
        request.items.map(item => ({
          categoryId: String(item.categoryId),
          categoryName: item.categoryName,
          actualWeight: item.actualWeight ?? undefined
        })),
        input.materials
      );

      const processedAt = new Date();

      const [record] = await RecyclingRecord.create(
        [{
          requestId: request._id,
          requestNumber: request.requestNumber,
          operatorId,
          customerId: request.customerId,
          centerId: input.centerId ?? null,
          centerName,
          ...calculated,
          notes: input.notes,
          processedAt
        }],
        { session }
      );

      const completed = await WasteRequest.findOneAndUpdate(
        {
          _id: request._id,
          operatorId,
          status: "PAID",
          paymentStatus: "PAID",
          processingStatus: "PENDING",
          updatedAt: request.updatedAt
        },
        {
          $set: {
            status: "COMPLETED",
            processingStatus: "PROCESSED",
            completedAt: processedAt
          },

          $push: {
            history: {
              status: "COMPLETED",
              timestamp: processedAt,
              actorId: operatorId,
              note: "Waste recycling completed successfully"
            }
          }
        },
        {
          session,
          new: true,
          runValidators: true
        }
      );

      if (!completed) {
        throw new RecyclingError(
          409,
          "Request changed. Refresh before trying again."
        );
      }

      return {
        request: completed.toObject(),
        recycling: record.toObject()
      };
    });

  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new RecyclingError(
        409,
        "Request has already been processed"
      );
    }

    throw error;

  } finally {
    await session.endSession();
  }
}
