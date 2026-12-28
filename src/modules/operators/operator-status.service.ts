import mongoose from "mongoose";

import { WasteRequest } from "../requests/request.model.js";

import {

  lockOperator,

  withOperatorTransaction,

  OperatorTransactionError

} from "./operator-transaction.service.js";

const TERMINAL_STATUSES: (
  "COMPLETED" | "REJECTED" | "CANCELLED"
)[] = [
  "COMPLETED",
  "REJECTED",
  "CANCELLED"
];

export async function changeOperatorStatus(

  id: string,

  active: boolean

) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new OperatorTransactionError(

      400,

      "Invalid operator ID"

    );

  }

  return withOperatorTransaction(async session => {

    const operator = await lockOperator(

      id,

      session,

      false

    );

    const operatorId = String(operator._id);

    if (!active) {

      const outstanding = await WasteRequest.countDocuments({

        operatorId,

        status: {

          $nin: TERMINAL_STATUSES

        }

      }).session(session);

      if (outstanding > 0) {

        throw new OperatorTransactionError(

          409,

          `Operator has ${outstanding} outstanding assignment(s). Resolve them before deactivation.`

        );

      }

    }

    const db = mongoose.connection.db;

    if (!db) {

      throw new Error("Database connection unavailable");

    }

    const users = db.collection("user");

    const updated = await users.findOneAndUpdate(

      {

        _id: new mongoose.Types.ObjectId(operatorId),

        role: "operator"

      },

      {

        $set: {

          active,

          updatedAt: new Date()

        }

      },

      {

        session,

        returnDocument: "after",

        includeResultMetadata: false,

        projection: {

          name: 1,

          email: 1,

          phone: 1,

          role: 1,

          active: 1,

          createdAt: 1,

          updatedAt: 1

        }

      }

    );

    if (!updated) {

      throw new OperatorTransactionError(

        404,

        "Operator not found"

      );

    }

    return updated;

  });

}
