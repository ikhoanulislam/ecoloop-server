import { Types } from "mongoose";

import { ServiceArea } from "./area.model.js";

import { WasteRequest } from "../requests/request.model.js";

import { lockServiceArea } from "./area-reference.service.js";

export const PERMANENT_AREA_DELETION_ENABLED: boolean = false;

export async function removeServiceArea(id: string) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new Error("Invalid service area ID");

  }

  const areaId = new Types.ObjectId(id);

  const session = await ServiceArea.startSession();

  try {

    return await session.withTransaction(async () => {

      const area = await lockServiceArea(

        id,

        session,

        false

      );

      if (!area) return null;

      const totalRequests = await WasteRequest.countDocuments({

        areaId

      }).session(session);

      const hasHistoricalRecords = totalRequests > 0;

      if (

        !hasHistoricalRecords &&

        PERMANENT_AREA_DELETION_ENABLED

      ) {

        const result = await ServiceArea.deleteOne(

          { _id: areaId },

          { session }

        );

        if (result.deletedCount !== 1) {

          throw new Error("Service area deletion failed");

        }

        return {

          action: "deleted" as const,

          area,

          totalRequests,

          hasHistoricalRecords,

          permanentDeletionEnabled:
            PERMANENT_AREA_DELETION_ENABLED

        };

      }

      const updated = await ServiceArea.findByIdAndUpdate(

        areaId,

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

        throw new Error("Service area deactivation failed");

      }

      return {

        action: "deactivated" as const,

        area: updated,

        totalRequests,

        hasHistoricalRecords,

        permanentDeletionEnabled:
          PERMANENT_AREA_DELETION_ENABLED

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
