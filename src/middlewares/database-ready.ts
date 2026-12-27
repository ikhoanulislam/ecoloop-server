import type {
  Request,
  Response,
  NextFunction
} from "express";

import { connectDatabase } from "../config/database.js";
import { authMongoClient } from "../modules/auth/auth.js";

export async function databaseReady(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await Promise.all([
      connectDatabase(),
      authMongoClient.connect()
    ]);

    next();
  } catch (error) {
    console.error(
      "[Database] Readiness failed:",
      error instanceof Error ? error.name : "Unknown error"
    );

    res.status(503).json({
      success: false,
      message: "Database temporarily unavailable"
    });
  }
}
