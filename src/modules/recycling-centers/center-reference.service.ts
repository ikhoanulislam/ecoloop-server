import { Types } from "mongoose";

import type { ClientSession } from "mongoose";

import { RecyclingCenter } from "./recycling-center.model.js";

export async function lockRecyclingCenter(
  id: string,
  session: ClientSession,
  requireActive = true
) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new Error("Invalid recycling center ID");
  }

  if (!session.inTransaction()) {
    throw new Error(
      "Center coordination requires an active transaction"
    );
  }

  return RecyclingCenter.findOneAndUpdate(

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
