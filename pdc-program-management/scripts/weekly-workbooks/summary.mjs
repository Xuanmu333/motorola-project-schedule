import { modeHsl, modeRgb, useMode as registerMode } from "culori/fn";
import { ISSUE_RISK_COLORS, issuePlainText } from "../../src/lib/issue-rich-text.ts";

const rgb = registerMode(modeRgb);
registerMode(modeHsl);
function ink(css) {
  const color = rgb(css);
  if (!color) return {};
  const channel = k => Math.min(1, Math.max(0, 1 - (1 - color[k]) * (color.alpha ?? 1)));
  return {foregroundColorStyle:{rgbColor:{red:channel("r"),green:channel("g"),blue:channel("b")}}};
}

function inlineFormat(node, base) {
  const format = {...base};
  for (const {type,attrs} of node.marks ?? []) {
    if (["bold","italic","underline"].includes(type)) format[type] = true;
    if (type === "strike") format.strikethrough = true;
    if (type === "link") Object.assign(format,{link:{uri:attrs.href},underline:true},ink("#0066ff"));
    if (type === "textStyle") {
      if (attrs.color) Object.assign(format,ink(attrs.color));
      if (attrs.fontSize) {
        const unit = attrs.fontSize.match(/[a-z%]+$/)[0];
        const points = parseFloat(attrs.fontSize) * ({pt:1,px:0.75,rem:12,em:base.fontSize ?? 9.75,"%":(base.fontSize ?? 9.75)/100}[unit]);
        format.fontSize = Math.max(1,Math.round(points));
      }
    }
  }
  return format;
}

export function summaryTab(blocks) {
  let text = "", lastStyle;
  const runs = [];
  function append(value, format = {}) {
    if (!value) return;
    const key = JSON.stringify(format);
    if (key !== lastStyle) {
      runs.push({startIndex:text.length,format});
      lastStyle = key;
    }
    text += value;
  }
  let previousDepth = 0;
  function block(node, depth = 0, prefix = "") {
    if (node.type === "bulletList" || node.type === "orderedList") {
      for (const [i,item] of node.content.entries()) {
        const marker = node.type === "orderedList" ? (node.attrs.start + i) + "." : ["•","○","▪"][Math.min(depth,2)];
        item.content.forEach((child,j) => block(child,depth+1,j === 0 ? marker + "   " : ""));
      }
      return;
    }
    append("\n");
    const base = node.type === "heading"
      ? {bold:true,fontSize:[15,13,12,11,10,10][node.attrs.level-1]} : {};
    if (depth) {
      // Keep the line-height spacer and list indent when rich-text paste collapses ordinary spaces.
      append("\u00a0",{fontSize:previousDepth === depth ? 15 : 18});
      append(("      ".repeat(depth-1) + (prefix || "    ")).replaceAll(" ","\u00a0"));
    }
    previousDepth = depth;
    for (const child of node.content ?? []) {
      if (child.type === "hardBreak") append("\n");
      else append(child.text,inlineFormat(child,base));
    }
  }

  const title = "Executive Summary";
  append(title,{bold:true,fontSize:14,...ink("#152b40")});
  if (!blocks.length) {
    append("\n\n");
    append("No summary recorded for this week.",{fontSize:9,...ink("#596980")});
  }
  for (const {title:section,risk,doc} of blocks) {
    append("\n\n",{fontSize:14});
    previousDepth = 0;
    const heading = {bold:true,fontSize:12};
    append(section + (risk ? ": " : ""),{...heading,...ink("#2c4952")});
    if (risk) append(risk,{...heading,...ink(ISSUE_RISK_COLORS[risk])});
    if (issuePlainText(doc) !== "") doc.content.forEach(node => block(node));
  }
  return {name:title, header:[text], rows:[], formats:{layout:"summary-cell-v2",runs}};
}
