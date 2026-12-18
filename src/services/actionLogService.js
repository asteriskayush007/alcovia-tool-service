import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

const LOG_FILE_PATH = path.resolve(currentDir, "../../actions_log.jsonl");

export function getActionLogPath() {
  return LOG_FILE_PATH;
}

export function appendActionLog(entry) {
  const serialized = JSON.stringify(entry);
  fs.appendFileSync(LOG_FILE_PATH, `${serialized}\n`, "utf-8");
}

export function clearActionLog() {
  fs.writeFileSync(LOG_FILE_PATH, "", "utf-8");
}
