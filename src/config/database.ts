import mongoose from "mongoose";
import { env } from "./env.js";

mongoose.set("bufferCommands", false);

let connectionPromise: Promise<void> | null = null;

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose.connect(env.MONGODB_URI, {
      dbName: env.MONGODB_DB_NAME,
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
      minPoolSize: 0
    }).then(() => {
      console.log("[Database] MongoDB connected");
    }).finally(() => {
      connectionPromise = null;
    });
  }

  await connectionPromise;
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  connectionPromise = null;
}

mongoose.connection.on("disconnected", () => {
  console.warn("[Database] Disconnected");
});

mongoose.connection.on("reconnected", () => {
  console.log("[Database] Reconnected");
});

mongoose.connection.on("error", () => {
  console.error("[Database] Connection error");
});
