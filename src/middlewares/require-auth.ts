import "../types/express.js";
import type {
  Request,
  Response,
  NextFunction
} from "express";

import {
  createRemoteJWKSet,
  jwtVerify
} from "jose";

import { ObjectId } from "mongodb";
import { authMongoClient } from "../modules/auth/auth.js";
import { env } from "../config/env.js";
import { isUserRole } from "../types/auth.js";

const issuer = process.env.BETTER_AUTH_URL!;

const jwks = createRemoteJWKSet(
  new URL("/api/auth/jwks", issuer)
);

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {

  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required"
    });
    return;
  }

  const token = authorization.slice(7).trim();

  let userId: string;

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: issuer,
      algorithms: ["EdDSA"],
      requiredClaims: ["sub", "exp", "iat"]
    });

    if (!payload.sub) {
      throw new Error("Invalid token subject");
    }

    userId = payload.sub;

  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired access token"
    });
    return;
  }

  try {
    const db = authMongoClient.db(env.MONGODB_DB_NAME);

    const filter = ObjectId.isValid(userId)
      ? {
          $or: [
            { _id: new ObjectId(userId) },
            { id: userId }
          ]
        }
      : { id: userId };

    const user = await db.collection("user").findOne(
      filter,
      {
        projection: {
          name: 1,
          email: 1,
          role: 1,
          active: 1
        }
      }
    );

    if (!user || !isUserRole(user.role)) {
      res.status(401).json({
        success: false,
        message: "User account unavailable"
      });
      return;
    }

    if (user.active === false) {
      res.status(403).json({
        success: false,
        message: "Your account has been deactivated"
      });
      return;
    }

    req.user = {
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role
    };

    next();

  } catch (error) {
    next(error);
  }
}


