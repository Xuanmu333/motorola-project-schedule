import { test } from "node:test";
import assert from "node:assert/strict";
import { summaryTab } from "../scripts/weekly-workbooks/summary.mjs";
import { readIssueDocument } from "../src/lib/issue-rich-text.ts";

test("one rich-text cell preserves section breaks, nested lists and partial-line marks", () => {
  const txt = (text, ...marks) => ({type:"text",text,marks});
  const paragraph = (...content) => ({type:"paragraph",content});
  const item = (...content) => ({type:"listItem",content});
  const doc = {type:"doc",content:[{type:"bulletList",content:[item(
    paragraph(txt("📌 [S2]",{type:"bold"}),txt(" Follow up",{type:"underline"})),
    {type:"orderedList",attrs:{start:3},content:[item(paragraph(txt("Red",{type:"textStyle",attrs:{color:"rgb(255, 0, 0)"}}),
      {type:"hardBreak"},txt("normal")))]}
  )]},paragraph(),paragraph(txt("Last line"))]};
  const tab = summaryTab([{title:"Schedule",risk:"Low-Risk",doc},{title:"Key Issue and Risk",risk:null,doc:readIssueDocument("A\n\nB","")}]);
  const [body] = tab.header;
  assert.deepEqual(tab.rows,[]);
  assert.equal(body.replaceAll("\u00a0"," "),"Executive Summary\n\nSchedule: Low-Risk\n •   📌 [S2] Follow up\n       3.   Red\nnormal\n\nLast line\n\nKey Issue and Risk\nA\n\nB");
  assert.ok(body.includes("\n\u00a0•" + "\u00a0".repeat(3) + "📌"));
  assert.ok(body.includes("\n" + "\u00a0".repeat(7) + "3." + "\u00a0".repeat(3) + "Red"));
  const style = word => tab.formats.runs.filter(r=>r.startIndex<=body.indexOf(word)).at(-1).format;
  assert.equal(style("[S2]").bold,true);
  assert.equal(style("Follow up").underline,true);
  assert.equal(style("Follow up").bold,undefined);
  assert.deepEqual(style("Red").foregroundColorStyle.rgbColor,{red:1,green:0,blue:0});
  assert.deepEqual(style("normal"),{});
  for (const [risk,hex] of [["Low-Risk","1d7248"],["Mid-Risk","8f6600"],["High-Risk","b6333b"]]) {
    const riskTab = summaryTab([{title:"Risk",risk,doc:readIssueDocument("","")}]);
    const color = riskTab.formats.runs.at(-1).format.foregroundColorStyle.rgbColor;
    assert.equal(Object.values(color).map(n=>Math.round(n*255).toString(16).padStart(2,"0")).join(""),hex);
  }
  assert.equal(summaryTab([]).header[0],"Executive Summary\n\nNo summary recorded for this week.");
});
