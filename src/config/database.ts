import mongoose from "mongoose";
import { env } from "./env.js";

mongoose.set("bufferCommands", false);

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
    minPoolSize: 0
  });

  console.log("[Database] MongoDB connected");
  console.log("[Database] Name:", mongoose.connection.name);
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  console.log("[Database] Connection closed");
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
