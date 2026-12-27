import "dotenv/config";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected
} from "./src/config/database.ts";

async function main() {
  try {
    await connectDatabase();

    console.log("Connection:", isDatabaseConnected());
    console.log("DATABASE INTEGRATION PASSED");
  } catch (error) {
    console.error("DATABASE INTEGRATION FAILED");
    console.error("Error type:", error.name);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

main();
