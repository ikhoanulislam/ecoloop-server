import { Types } from "mongoose";

import { WasteRequest } from "../requests/request.model.js";

const PERMANENT_DELETION_ENABLED: boolean = false;

export async function getAreaDependencies(id: string) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new Error("Invalid service area ID");

  }

  const areaId = new Types.ObjectId(id);

  const rows = await WasteRequest.aggregate<{

    _id: string;

    count: number;

  }>([

    {

      $match: { areaId }

    },

    {

      $group: {

        _id: "$status",

        count: { $sum: 1 }

      }

    }

  ]);

  const totalRequests = rows.reduce(

    (sum, row) => sum + row.count,

    0

  );

  const completedRequests = rows.find(

    row => row._id === "COMPLETED"

  )?.count ?? 0;

  const cancelledRequests = rows.find(

    row => row._id === "CANCELLED"

  )?.count ?? 0;

  const rejectedRequests = rows.find(

    row => row._id === "REJECTED"

  )?.count ?? 0;

  const outstandingRequests =

    totalRequests -

    completedRequests -

    cancelledRequests -

    rejectedRequests;

  const hasHistoricalRecords = totalRequests > 0;

  return {

    totalRequests,

    completedRequests,

    cancelledRequests,

    rejectedRequests,

    outstandingRequests,

    hasHistoricalRecords,

    eligibleForPermanentDeletion:

      !hasHistoricalRecords,

    permanentDeletionEnabled:

      PERMANENT_DELETION_ENABLED,

    canPermanentlyDelete:

      PERMANENT_DELETION_ENABLED &&

      !hasHistoricalRecords,

    recommendedAction:

      hasHistoricalRecords

        ? "deactivate"

        : "eligible-for-deletion"

  };

}
