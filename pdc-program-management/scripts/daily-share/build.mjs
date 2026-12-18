import { mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import nextEnv from "@next/env";

const base = fileURLToPath(new URL(".", import.meta.url));
if (!process.argv[2]) throw Error("Specify an output directory for the Apps Script project.");
const out = resolve(process.argv[2]);
nextEnv.loadEnvConfig(resolve(base, "../.."), false, {info() {}, error() {}});
const config = {
  database: process.env.PDC_DATABASE_ID, roadmap: process.env.ROADMAP_SPREADSHEET_ID,
  settings: process.env.ACCESS_REQUESTS_SPREADSHEET_ID,
  destination: "15eNwOk-mOKFhISCPwh0EMiSjN5lYpYcN2X28TckRX6U",
};
if (!Object.values(config).every(id => typeof id === "string" && /^[\w-]+$/.test(id)) ||
    Object.values(config).slice(0, 3).includes(config.destination)) throw Error("Invalid workbook configuration.");
mkdirSync(out, {recursive: true});
execFileSync("esbuild", [resolve(base, "model.mjs"), "--bundle", "--format=iife",
  "--global-name=DailyShare", "--target=es2020", "--define:structuredClone=cloneDailyValue",
  "--outfile=" + resolve(out, "Model.js")], {stdio: "inherit"});
writeFileSync(resolve(out, "Config.js"), "const DAILY_SHARE = " + JSON.stringify(config) +
  ";\nfunction cloneDailyValue(value) { return JSON.parse(JSON.stringify(value)); }\n");
copyFileSync(resolve(base, "Sync.gs"), resolve(out, "Sync.js"));
copyFileSync(resolve(base, "appsscript.json"), resolve(out, "appsscript.json"));
