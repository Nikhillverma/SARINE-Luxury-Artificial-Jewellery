import { Router } from "express";
import { requireOwner } from "./adminPermissions.js";
import { createDatabaseBackup, createScheduledDatabaseBackup, listDatabaseBackups } from "./databaseBackups.js";

const router = Router();

router.get("/", requireOwner, async (_req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    return res.json({ backups: await listDatabaseBackups() });
  } catch (error) { next(error); }
});

router.post("/run", requireOwner, async (req, res, next) => {
  try {
    const type = req.body?.type === "daily" ? "daily" : "pre-migration";
    const result = await createDatabaseBackup(type);
    return res.status(201).json({ success: true, backup: result });
  } catch (error) {
    console.error("[SARINE backup] On-demand backup failed:", error.message);
    return res.status(503).json({ success: false, error: "Backup could not be completed. No database migration should proceed." });
  }
});

export const scheduledBackupRouter = Router();

scheduledBackupRouter.post("/:type", async (req, res) => {
  try {
    const backup = await createScheduledDatabaseBackup(req.get("x-sarine-backup-key"), req.params.type);
    return res.status(201).json({ success: true, backup });
  } catch (error) {
    console.error("[SARINE backup] Scheduled backup failed:", error.message);
    return res.status(503).json({ success: false, error: "Scheduled database backup failed." });
  }
});

export default router;
