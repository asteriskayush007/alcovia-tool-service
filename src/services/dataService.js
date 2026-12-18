
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

// Project ke root mein data folder ka path
const DATA_DIR = path.resolve(currentDir, "../../data");

const FILES = [
  "students",
  "parents",
  "coaches",
  "roadmaps",
  "sessions",
  "progress_logs",
  "faqs",
  "meta",
  "sample_calls"
];

// JSON file read karne ka common function
function readJson(filename) {
  const filePath = path.join(DATA_DIR, `${filename}.json`);

  const fileContent = fs.readFileSync(filePath, "utf-8");

  return JSON.parse(fileContent);
}

// Saari JSON files load karna
function loadData() {
  const result = {};

  for (const filename of FILES) {
    result[filename] = readJson(filename);
  }

  return result;
}

// Application start hone par baseline snapshot load hoga
const BASELINE_DATA = loadData();
let data = structuredClone(BASELINE_DATA);

function createInitialActionState() {
  return {
    taskCounter: 0,
    feedbackCounter: 0,
    tasks: [],
    feedbacks: [],
    rescheduleCounts: {}
  };
}

let actionState = createInitialActionState();

// Kisi bhi tool ko data access karna ho
export function getData() {
  return data;
}

export function getActionState() {
  return actionState;
}

// Reset ke time original baseline snapshot restore hoga
export function reloadData() {
  data = structuredClone(BASELINE_DATA);
  actionState = createInitialActionState();
  return data;
}
