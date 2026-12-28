import mongoose from "mongoose";

import { env } from "../../config/env.js";

export class OperatorTransactionError extends Error {

  constructor(

    public readonly status: number,

    message: string

  ) {

    super(message);

    this.name = "OperatorTransactionError";

  }

}

export async function withOperatorTransaction<T>(

  operation: (
    session: mongoose.ClientSession
  ) => Promise<T>

): Promise<T> {

  if (mongoose.connection.readyState !== 1) {

    throw new Error(
      "Database connection unavailable"
    );

  }

  if (
    mongoose.connection.name !== env.MONGODB_DB_NAME
  ) {

    throw new Error(
      "Operator database configuration mismatch"
    );

  }

  const session = await mongoose.startSession();

  try {

    return await session.withTransaction(

      () => operation(session),

      {

        readPreference: "primary",

        readConcern: {
          level: "snapshot"
        },

        writeConcern: {
          w: "majority"
        }

      }

    );

  } finally {

    await session.endSession();

  }

}

export async function lockOperator(

  id: string,

  session: mongoose.ClientSession,

  requireActive = true

) {

  if (!/^[a-fA-F0-9]{24}$/.test(id)) {

    throw new OperatorTransactionError(
      400,
      "Invalid operator ID"
    );

  }

  if (!session.inTransaction()) {

    throw new Error(
      "Operator coordination requires a transaction"
    );

  }

  const db = mongoose.connection.db;

  if (!db) {

    throw new Error(
      "Database connection unavailable"
    );

  }

  // Use the same MongoClient that owns the session.

  const users = db.collection("user");

  const operatorId = new mongoose.Types.ObjectId(id);

  const operator = await users.findOneAndUpdate(

    {

      _id: operatorId,

      role: "operator",

      ...(requireActive

        ? { active: { $ne: false } }

        : {})

    },

    {

      $inc: {

        assignmentVersion: 1

      }

    },

    {

      session,

      returnDocument: "after",

      includeResultMetadata: false,

      projection: {

        name: 1,

        role: 1,

        active: 1

      }

    }

  );

  if (!operator) {

    throw new OperatorTransactionError(

      requireActive ? 409 : 404,

      requireActive

        ? "Operator is unavailable. Select another operator."

        : "Operator not found"

    );

  }

  return operator;

}
