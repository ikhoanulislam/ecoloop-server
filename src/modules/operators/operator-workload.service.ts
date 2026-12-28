import { WasteRequest } from "../requests/request.model.js";

import { RecyclingRecord } from "../recycling/recycling.model.js";

const TERMINAL_STATUSES: (
  "COMPLETED" | "REJECTED" | "CANCELLED"
)[] = [
  "COMPLETED",
  "REJECTED",
  "CANCELLED"
];

export async function getOperatorWorkload(
  operatorId: string
) {

  if (!/^[a-fA-F0-9]{24}$/.test(operatorId)) {

    throw new Error("Invalid operator ID");

  }

  const [

    totalAssigned,

    outstandingAssignments,

    completedRequests,

    pendingRecycling,

    recyclingRecords

  ] = await Promise.all([

    WasteRequest.countDocuments({

      operatorId

    }),

    WasteRequest.countDocuments({

      operatorId,

      status: {
        $nin: TERMINAL_STATUSES
      }

    }),

    WasteRequest.countDocuments({

      operatorId,

      status: "COMPLETED"

    }),

    WasteRequest.countDocuments({

      operatorId,

      status: "PAID",

      paymentStatus: "PAID",

      processingStatus: "PENDING"

    }),

    RecyclingRecord.countDocuments({

      operatorId

    })

  ]);

  return {

    totalAssigned,

    outstandingAssignments,

    completedRequests,

    pendingRecycling,

    recyclingRecords,

    hasHistoricalRecords:

      totalAssigned > 0 ||

      recyclingRecords > 0,

    canDeactivate:

      outstandingAssignments === 0 &&

      pendingRecycling === 0

  };

}
