import "dotenv/config";
import { auth, authMongoClient } from "../src/modules/auth/auth.js";
import { env } from "../src/config/env.js";
import { ObjectId } from "mongodb";

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!email || !password || password.length < 12) {
    throw new Error("Valid admin credentials required");
  }

  await authMongoClient.connect();

  const db = authMongoClient.db(env.MONGODB_DB_NAME);
  const users = db.collection("user");

  const existingAdmin = await users.findOne({
    role: "admin"
  });

  if (existingAdmin) {
    throw new Error("An admin already exists");
  }

  const existingUser = await users.findOne({ email });

  if (existingUser) {
    throw new Error("Email already registered");
  }

  const result = await auth.api.signUpEmail({
    body: {
      name: "EcoLoop Administrator",
      email,
      password
    }
  });

  const userId = result.user.id;

  const update = await users.updateOne(
    {
      _id: new ObjectId(userId),
      email,
      role: "customer"
    },
    {
      $set: {
        role: "admin",
        updatedAt: new Date()
      }
    }
  );

  if (update.modifiedCount !== 1) {
    throw new Error("Admin role assignment failed");
  }

  const admin = await users.findOne(
    { email },
    {
      projection: {
        name: 1,
        email: 1,
        role: 1
      }
    }
  );

  console.log("ADMIN ACCOUNT CREATED");
  console.log(admin);
}

try {
  await main();
} catch (error) {
  console.error(
    "ADMIN CREATION FAILED:",
    error instanceof Error ? error.name : "Unknown error"
  );
  process.exitCode = 1;
} finally {
  await authMongoClient.close();
}
