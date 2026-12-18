// Usage from the PDC app: node scripts/weekly-workbooks/build.mjs <clasp project directory>
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import nextEnv from "@next/env";

const base=fileURLToPath(new URL(".",import.meta.url));
if (!process.argv[2]) throw Error("Choose a clasp project directory.");
const out=resolve(process.argv[2]);
nextEnv.loadEnvConfig(resolve(base,"../.."), false, {info(){},error(){}});
const config={folder:"18iovzt5NnK6Hq9Bzrmv57gESVtoLw9PD",database:process.env.PDC_DATABASE_ID,
  roadmap:process.env.ROADMAP_SPREADSHEET_ID,settings:process.env.ACCESS_REQUESTS_SPREADSHEET_ID};
if (!Object.values(config).every(id=>typeof id==="string" && /^[a-zA-Z0-9_-]+$/.test(id)))
  throw Error("Missing PDC workbook configuration.");
mkdirSync(out,{recursive:true});
execFileSync("npx",["--yes","esbuild@0.28.2",resolve(base,"report.mjs"),"--bundle","--format=iife",
  "--global-name=WeeklyModel","--target=es2020","--define:structuredClone=cloneWeeklyValue","--outfile="+resolve(out,"Model.js")],{stdio:"inherit"});
writeFileSync(resolve(out,"Config.js"),"const WEEKLY_CONFIG = "+JSON.stringify(config)+";\nfunction cloneWeeklyValue(value){return JSON.parse(JSON.stringify(value));}\n");
copyFileSync(resolve(base,"Sync.gs"),resolve(out,"Sync.js"));
copyFileSync(resolve(base,"appsscript.json"),resolve(out,"appsscript.json"));
