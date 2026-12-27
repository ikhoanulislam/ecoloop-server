import { authMongoClient } from "./modules/auth/auth.js";
import app from "./app.js";
import { env } from "./config/env.js";

import {
  connectDatabase,
  disconnectDatabase
} from "./config/database.js";

import type { Server } from "node:http";

let server: Server | undefined;
let shuttingDown = false;

async function startServer(): Promise<void> {
  try {
    await connectDatabase();
    await authMongoClient.connect();

    server = app.listen(env.PORT, () => {
      console.log("================================");
      console.log("       ECOLOOP API SERVER       ");
      console.log("================================");
      console.log(`URL: http://localhost:${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
      console.log("Database: Connected");
      console.log("================================");
    });

    server.on("error", async (error) => {
      console.error("[Server] Startup error:", (error as NodeJS.ErrnoException).code ?? error.name);
      await shutdown(1);
    });

  } catch (error) {
    console.error(
      "[Server] Startup failed:",
      error instanceof Error ? error.name : "Unknown error"
    );

    await shutdown(1);
  }
}

async function shutdown(exitCode = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log("[Server] Shutting down...");

  const timeout = setTimeout(() => {
    process.exit(1);
  }, 10000);

  timeout.unref();

  try {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server!.close(error => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    await authMongoClient.close();
    await disconnectDatabase();

    console.log("[Server] Shutdown complete");

    process.exit(exitCode);

  } catch {
    console.error("[Server] Shutdown failed");
    process.exit(1);
  }
}

if (process.env.VERCEL !== "1") {
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  void startServer();
}

export default app;



