import { Types } from "mongoose";

import type { ClientSession } from "mongoose";

import { ServiceArea } from "./area.model.js";

export async function lockServiceArea(

  id: string,

  session: ClientSession,

  requireActive = true

) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new Error("Invalid service area ID");

  }

  if (!session.inTransaction()) {

    throw new Error(

      "Service area coordination requires an active transaction"

    );

  }

  return ServiceArea.findOneAndUpdate(

    {

      _id: new Types.ObjectId(id),

      ...(requireActive

        ? { active: true }

        : {})

    },

    {

      $inc: {

        referenceVersion: 1

      }

    },

    {

      session,

      new: true,

      timestamps: false,

      runValidators: true

    }

  ).lean();

}
