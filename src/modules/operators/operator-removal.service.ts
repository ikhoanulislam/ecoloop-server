import { getOperatorWorkload } from "./operator-workload.service.js";

const PERMANENT_REMOVAL_ENABLED: boolean = false;

export async function getOperatorRemovalPolicy(

  operatorId: string

) {

  const workload = await getOperatorWorkload(operatorId);

  const eligibleForPermanentRemoval =

    !workload.hasHistoricalRecords &&

    workload.canDeactivate;

  const recommendedAction =

    !workload.canDeactivate

      ? "blocked"

      : eligibleForPermanentRemoval

        ? "eligible-for-removal"

        : "deactivate";

  return {

    ...workload,

    eligibleForPermanentRemoval,

    permanentRemovalEnabled:
      PERMANENT_REMOVAL_ENABLED,

    canPermanentlyRemove:

      PERMANENT_REMOVAL_ENABLED &&

      eligibleForPermanentRemoval,

    recommendedAction,

    reason:

      !workload.canDeactivate

        ? "Outstanding assignments must be resolved."

        : workload.hasHistoricalRecords

          ? "Historical records require account preservation."

          : "Permanent removal is pending authentication cleanup verification."

  };

}
