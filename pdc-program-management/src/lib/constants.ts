/** Roadmap 默认 Price 列表(从上到下,数值从大到小) */
export const DEFAULT_PRICES = [
  "1899", "1599", "1499", "999", "899", "799", "699", "599", "565", "499",
  "449", "399", "349", "299", "280", "279", "249", "229", "199", "179",
  "176", "162", "159", "149", "129", "99", "89", "79", "69", "49",
  "39", "29", "21",
];

/** Roadmap 默认年月范围 */
export const DEFAULT_MONTH_START = "2020-01";
export const DEFAULT_MONTH_END = "2027-12";

/** 生成默认年月序列:2020-01 ~ 2027-12(每个月) */
export function generateDefaultMonths(): string[] {
  const [sy, sm] = DEFAULT_MONTH_START.split("-").map(Number);
  const [ey, em] = DEFAULT_MONTH_END.split("-").map(Number);
  const months: string[] = [];
  for (let y = sy; y <= ey; y++) {
    const mStart = y === sy ? sm : 1;
    const mEnd = y === ey ? em : 12;
    for (let m = mStart; m <= mEnd; m++) {
      months.push(`${y}-${String(m).padStart(2, "0")}`);
    }
  }
  return months;
}

/** Schedule 横向固定阶段(用户需求) */
export const PHASES = [
  "PCL",
  "ID Fix",
  "PEL Exit",
  "TR",
  "EVB",
  "EVT",
  "DVT1",
  "DVT2",
  "DVT Exit",
  "PVT",
  "PVT Exit",
  "CF",
  "LE",
  "TA",
  "Pilot",
  "Ramp",
  "OK2Ship",
] as const;

/** Schedule 纵向维度:Gap 由前端自动计算,不存储 */
export const DIMENSIONS = ["POR", "CWV", "Gap"] as const;
export type Dimension = (typeof DIMENSIONS)[number];

/** 工作表名非法字符清洗(Google Sheets 表名不能含 / \ : * ? " < > |) */
export function sanitizeSheetTitle(name: string): string {
  return name.replace(/[/\\:*?"<>|]/g, "_").slice(0, 100);
}
