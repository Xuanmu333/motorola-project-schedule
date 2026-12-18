// node scripts/weekly-slides/build.mjs <clasp directory> <blank single-slide template.pptx>
import { execFileSync } from "node:child_process";
import { readFileSync,writeFileSync,copyFileSync,mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";
const base=fileURLToPath(new URL(".",import.meta.url));
const [dest,template,mode]=process.argv.slice(2);
if(mode && mode!=="target")throw Error("Unknown build mode.");
if(!dest||!template)throw Error("Supply a clasp directory and an exported template.");
const slide=execFileSync("unzip",["-p",template,"ppt/slides/slide1.xml"],{encoding:"utf8"});
if(!slide.includes("</p:spTree>")||/<p:(?:sp|graphicFrame|pic|grpSp)>/.test(slide))throw Error("Template page must have no foreground objects.");
const pages=execFileSync("unzip",["-Z1",template],{encoding:"utf8"}).split("\n").filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p));
if(pages.length!==1)throw Error("Expected one template slide.");
const out=resolve(dest);mkdirSync(out,{recursive:true});
nextEnv.loadEnvConfig(resolve(base,"../.."),false,{info(){},error(){}});
const cfg={folder:"18iovzt5NnK6Hq9Bzrmv57gESVtoLw9PD",database:process.env.PDC_DATABASE_ID,
  roadmap:process.env.ROADMAP_SPREADSHEET_ID,settings:process.env.ACCESS_REQUESTS_SPREADSHEET_ID};
if(!Object.values(cfg).every(v=>v&&/^[a-zA-Z0-9_-]+$/.test(v)))throw Error("Missing PDC source configuration.");
const args=[resolve(base,"model.mjs"),"--bundle","--format=iife","--global-name=SlideModel","--target=es2020","--outfile="+resolve(out,"Model.js")];
if(process.env.ESBUILD_BINARY_PATH)execFileSync(process.env.ESBUILD_BINARY_PATH,args,{stdio:"inherit"});
else execFileSync("npx",["--yes","esbuild@0.28.2",...args],{stdio:"inherit"});
writeFileSync(resolve(out,"Config.js"),"const WEEKLY_CONFIG = "+JSON.stringify(cfg)+";\n");
writeFileSync(resolve(out,"Template.js"),"const SLIDE_TEMPLATE = "+JSON.stringify(readFileSync(template).toString("base64"))+";\n");
copyFileSync(resolve(base,"ProgramPage.gs"),resolve(out,"ProgramPage.js"));
if(mode==="target"){
  const schema=JSON.parse(readFileSync(resolve(base,"../../src/lib/slide-sync-schema.json"),"utf8"));
  writeFileSync(resolve(out,"TargetConfig.js"),"const TARGET_CONFIG = "+JSON.stringify({spreadsheetId:schema.spreadsheetId,table:schema.table,headers:Object.keys(schema.fields)})+";\n");
  copyFileSync(resolve(base,"TargetPage.gs"),resolve(out,"Sync.js"));
  copyFileSync(resolve(base,"target-appsscript.json"),resolve(out,"appsscript.json"));
}else{
  copyFileSync(resolve(base,"DeckQueue.gs"),resolve(out,"DeckQueue.js"));
  copyFileSync(resolve(base,"Sync.gs"),resolve(out,"Sync.js"));
  const manifest=JSON.parse(readFileSync(resolve(base,"../weekly-workbooks/appsscript.json"),"utf8"));
  manifest.executionApi={access:"MYSELF"};
  writeFileSync(resolve(out,"appsscript.json"),JSON.stringify(manifest,null,2)+"\n");
}
