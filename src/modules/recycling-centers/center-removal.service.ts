import { Types } from "mongoose";

import { RecyclingCenter } from "./recycling-center.model.js";

import { RecyclingRecord } from "../recycling/recycling.model.js";

import { lockRecyclingCenter } from "./center-reference.service.js";

import {
  PERMANENT_CENTER_DELETION_ENABLED
} from "./center-removal.policy.js";

export async function removeRecyclingCenter(id: string) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new Error("Invalid recycling center ID");

  }

  const centerId = new Types.ObjectId(id);

  const session = await RecyclingCenter.startSession();

  try {

    return await session.withTransaction(async () => {

      const center = await lockRecyclingCenter(

        id,

        session,

        false

      );

      if (!center) return null;

      const processedRequests =
        await RecyclingRecord.countDocuments({

          centerId

        }).session(session);

      const hasHistoricalRecords =
        processedRequests > 0;

      if (

        !hasHistoricalRecords &&

        PERMANENT_CENTER_DELETION_ENABLED

      ) {

        const result = await RecyclingCenter.deleteOne(

          { _id: centerId },

          { session }

        );

        if (result.deletedCount !== 1) {

          throw new Error("Recycling center deletion failed");

        }

        return {

          action: "deleted" as const,

          center,

          processedRequests,

          hasHistoricalRecords,

          permanentDeletionEnabled:
            PERMANENT_CENTER_DELETION_ENABLED

        };

      }

      const updated =
        await RecyclingCenter.findByIdAndUpdate(

          centerId,

          {

            $set: { active: false }

          },

          {

            session,

            new: true,

            runValidators: true

          }

        ).lean();

      if (!updated) {

        throw new Error("Center deactivation failed");

      }

      return {

        action: "deactivated" as const,

        center: updated,

        processedRequests,

        hasHistoricalRecords,

        permanentDeletionEnabled:
          PERMANENT_CENTER_DELETION_ENABLED

      };

    }, {

      readPreference: "primary",

      readConcern: { level: "snapshot" },

      writeConcern: { w: "majority" }

    });

  } finally {

    await session.endSession();

  }

}
