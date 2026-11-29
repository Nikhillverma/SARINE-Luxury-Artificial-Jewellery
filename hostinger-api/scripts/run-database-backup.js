import { runBackupCli } from "../databaseBackups.js";

runBackupCli().catch((error) => {
  console.error("[SARINE backup] Failed:", error.message);
  process.exitCode = 1;
});
