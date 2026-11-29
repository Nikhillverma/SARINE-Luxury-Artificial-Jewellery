import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import mysql from "mysql2/promise";

const ACCOUNT_HOME = "/home/u517551008";
export const BACKUP_DIR = process.env.SARINE_BACKUP_DIR || path.join(ACCOUNT_HOME, "sarine-backups");
const CONFIG_FILE = path.join(BACKUP_DIR, ".backup-config.json");
const DAILY_RETENTION = 14;
const PRE_MIGRATION_RETENTION = 30;

const quoteId = (value) => "`" + String(value).replace(/\`/g, "`\`") + "`";
const sqlValue = (value) => {
  if (value === null || value === undefined) return "NULL";
  if (Buffer.isBuffer(value)) return "X'" + value.toString("hex") + "'";
  if (value instanceof Date) return "'" + value.toISOString().slice(0, 23).replace("T", " ") + "'";
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  return "'" + String(value).replace(/\\/g, "\\\\").replace(/\0/g, "\\0").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\x1a/g, "\\Z").replace(/'/g, "\\'") + "'";
};

export async function initializeBackupSystem() {
  await fs.mkdir(BACKUP_DIR, { recursive: true, mode: 0o700 });
  await fs.chmod(BACKUP_DIR, 0o700);
  let cronToken = null;
  try { cronToken = JSON.parse(await fs.readFile(CONFIG_FILE, "utf8")).cronToken || null; } catch {}
  if (!cronToken) cronToken = crypto.randomBytes(32).toString("hex");
  const config = {
    cronToken,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    backupDir: BACKUP_DIR
  };
  for (const key of ["host", "database", "user", "password"]) {
    if (!config[key]) throw new Error("Database backup configuration is missing " + key);
  }
  const temp = CONFIG_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(config), { mode: 0o600 });
  await fs.rename(temp, CONFIG_FILE);
  await fs.chmod(CONFIG_FILE, 0o600);
  return { backupDir: BACKUP_DIR };
}

async function loadConfig() {
  const raw = await fs.readFile(CONFIG_FILE, "utf8");
  const config = JSON.parse(raw);
  if (!config.host || !config.database || !config.user || !config.password || !config.backupDir) {
    throw new Error("Private backup configuration is incomplete.");
  }
  return config;
}

async function buildSqlDump(connection, database) {
  const chunks = [
    "-- SARINE MariaDB backup",
    "-- Created: " + new Date().toISOString(),
    "-- Database: " + database,
    "SET NAMES utf8mb4;",
    "SET FOREIGN_KEY_CHECKS=0;",
    "SET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';",
    ""
  ];
  const [objects] = await connection.query("SHOW FULL TABLES");
  const tableKey = Object.keys(objects[0] || {}).find((key) => key.startsWith("Tables_in_"));
  const typeKey = Object.keys(objects[0] || {}).find((key) => key === "Table_type");
  const tables = objects.filter((row) => !typeKey || row[typeKey] === "BASE TABLE").map((row) => row[tableKey]);
  const views = objects.filter((row) => typeKey && row[typeKey] === "VIEW").map((row) => row[tableKey]);

  for (const table of tables) {
    const [createRows] = await connection.query("SHOW CREATE TABLE " + quoteId(table));
    const createSql = createRows[0]?.["Create Table"] || Object.values(createRows[0] || {})[1];
    if (!createSql) throw new Error("Could not read table definition for " + table);
    chunks.push("DROP TABLE IF EXISTS " + quoteId(table) + ";", createSql + ";");
    const [columns] = await connection.query("SHOW COLUMNS FROM " + quoteId(table));
    const insertable = columns.filter((column) => !/GENERATED/i.test(String(column.Extra || ""))).map((column) => column.Field);
    if (!insertable.length) continue;
    const [rows] = await connection.query("SELECT " + insertable.map(quoteId).join(", ") + " FROM " + quoteId(table));
    const names = insertable.map(quoteId).join(", ");
    for (let offset = 0; offset < rows.length; offset += 100) {
      const batch = rows.slice(offset, offset + 100);
      const values = batch.map((row) => "(" + insertable.map((column) => sqlValue(row[column])).join(", ") + ")").join(",\n");
      chunks.push("INSERT INTO " + quoteId(table) + " (" + names + ") VALUES\n" + values + ";");
    }
    chunks.push("");
  }

  for (const view of views) {
    const [rows] = await connection.query("SHOW CREATE VIEW " + quoteId(view));
    const createSql = rows[0]?.["Create View"] || Object.values(rows[0] || {})[1];
    if (!createSql) throw new Error("Could not read view definition for " + view);
    chunks.push("DROP VIEW IF EXISTS " + quoteId(view) + ";", createSql + ";", "");
  }

  const [triggers] = await connection.query("SHOW TRIGGERS");
  for (const trigger of triggers) {
    const [rows] = await connection.query("SHOW CREATE TRIGGER " + quoteId(trigger.Trigger));
    const createSql = rows[0]?.["SQL Original Statement"] || Object.values(rows[0] || {}).find((value) => typeof value === "string" && /^CREATE/i.test(value));
    if (!createSql) throw new Error("Could not read trigger definition for " + trigger.Trigger);
    chunks.push("DROP TRIGGER IF EXISTS " + quoteId(trigger.Trigger) + ";", "DELIMITER //", createSql + "//", "DELIMITER ;", "");
  }

  chunks.push("SET FOREIGN_KEY_CHECKS=1;", "-- End of SARINE backup");
  return chunks.join("\n") + "\n";
}

export async function createScheduledDatabaseBackup(token, type = "daily") {
  const config = await loadConfig();
  const supplied = Buffer.from(String(token || ""));
  const expected = Buffer.from(String(config.cronToken || ""));
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    throw new Error("Scheduled backup authentication failed.");
  }
  if (!["daily", "pre-migration"].includes(type)) throw new Error("Unsupported scheduled backup type.");
  return createDatabaseBackup(type);
}

export async function createDatabaseBackup(type = "pre-migration") {
  if (!["daily", "pre-migration"].includes(type)) throw new Error("Unsupported backup type.");
  const config = await loadConfig();
  await fs.mkdir(config.backupDir, { recursive: true, mode: 0o700 });
  const connection = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    charset: "utf8mb4",
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: true
  });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = "sarine-" + type + "-" + stamp + ".sql.gz";
  const destination = path.join(config.backupDir, filename);
  const temporary = destination + ".tmp";
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT");
    const sql = await buildSqlDump(connection, config.database);
    await connection.commit();
    const compressed = gzipSync(Buffer.from(sql, "utf8"), { level: 9 });
    const verified = gunzipSync(compressed).toString("utf8");
    if (!verified.includes("-- End of SARINE backup") || !verified.includes("SET FOREIGN_KEY_CHECKS=1;")) {
      throw new Error("Backup verification failed: SQL footer is missing.");
    }
    await fs.writeFile(temporary, compressed, { mode: 0o600, flag: "wx" });
    await fs.rename(temporary, destination);
    await fs.chmod(destination, 0o600);
    const digest = crypto.createHash("sha256").update(compressed).digest("hex");
    await fs.writeFile(destination + ".sha256", digest + "  " + filename + "\n", { mode: 0o600 });
    await pruneBackups(config.backupDir, type);
    return { filename, bytes: compressed.length, sha256: digest, verified: true, createdAt: new Date().toISOString() };
  } catch (error) {
    try { await connection.rollback(); } catch {}
    try { await fs.unlink(temporary); } catch {}
    throw error;
  } finally {
    await connection.end();
  }
}

async function pruneBackups(directory, type) {
  const files = (await fs.readdir(directory)).filter((name) => name.startsWith("sarine-" + type + "-") && name.endsWith(".sql.gz")).sort().reverse();
  const keep = type === "daily" ? DAILY_RETENTION : PRE_MIGRATION_RETENTION;
  for (const name of files.slice(keep)) {
    await fs.unlink(path.join(directory, name));
    try { await fs.unlink(path.join(directory, name + ".sha256")); } catch {}
  }
}

export async function listDatabaseBackups() {
  await fs.mkdir(BACKUP_DIR, { recursive: true, mode: 0o700 });
  const names = (await fs.readdir(BACKUP_DIR)).filter((name) => /^sarine-(daily|pre-migration)-.*\.sql\.gz$/.test(name)).sort().reverse();
  const results = [];
  for (const name of names) {
    const stat = await fs.stat(path.join(BACKUP_DIR, name));
    results.push({ filename: name, bytes: stat.size, modifiedAt: stat.mtime.toISOString() });
  }
  return results;
}

export async function runBackupCli() {
  const result = await createDatabaseBackup(process.argv.includes("--daily") ? "daily" : "pre-migration");
  process.stdout.write(JSON.stringify(result) + os.EOL);
}
