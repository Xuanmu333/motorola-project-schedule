export const PROJECT_STATUSES = [
  { key: "high_risk", label: "High Risk" },
  { key: "middle_risk", label: "Middle Risk" },
  { key: "on_track", label: "On Track" },
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["key"];

export const PROJECT_PHASES = [
  "Evaluation",
  "TR",
  "EVB",
  "EVT",
  "DVT1",
  "DVT2",
  "PVT",
  "Pilot",
  "Ramp",
  "OK2Ship",
] as const;

export const HW_MILESTONES = [
  "PCL", "ID Fix", "PEL Exit", "TR", "EVB", "EVT", "DVT1", "DVT2",
  "DVT Exit", "PVT", "PVT Exit", "CF", "LE", "TA", "Pilot", "Ramp", "OK2Ship",
] as const;

const SW_BASE_MILESTONES = [
  "MS0 Exit", "MS1 Exit", "Spot Check", "ADR Start", "DF Start",
  "Feature Complete", "SQR3 Exit", "Camera CMS3", "Feature Lock", "SQR4 Exit",
] as const;

const waveMilestones = Array.from({ length: 6 }, (_, index) =>
  ["CF", "LE", "TA"].map((gate) => `Wave${index + 1} ${gate}`),
).flat();

const mrMilestones = Array.from({ length: 13 }, (_, index) =>
  ["CF", "LE", "TA"].map((gate) => `MR${index} ${gate}`),
).flat();

export const SW_MILESTONES = [
  ...SW_BASE_MILESTONES,
  ...waveMilestones,
  ...mrMilestones,
] as const;

export const CAMERA_MILESTONES = [
  "Por Exit", "CMS 1.0", "RT", "CMS 2.0", "BM #1", "FT 2", "BM #2",
  "CMS 2.5", "3rd party Apps tune", "FT 3", "CMS 3.0", "Wave1 CF", "India CF", "MR0",
] as const;

export const HW_HEATMAP_FIELDS = [
  "ME", "BB", "RF", "ANT", "Audio", "Sensor", "Display", "Camera", "BSP/EBL",
  "Thermal", "Charging", "Accessory", "Build", "Material", "ALT/DVT", "Cert",
  "DF/ST", "360", "TITC", "FTY FPY", "Signoff", "CR", "Edart", "NUD",
] as const;

export const SW_HEATMAP_FIELDS = [
  "Overall", "Thermal", "WiSL", "CTS", "A16.R3", "Audio", "Sensor", "Stability",
  "NUDD", "Display", "MME", "BSP/EBL", "AI", "Charging", "Security", "KPI",
  "Camera", "Modem", "Touch", "Performance",
] as const;

export const CAMERA_HEATMAP_GROUPS = {
  HW: ["Module", "Phone", "factory", "supply"],
  IQ: ["KSP Case", "Photo", "Zoom", "Video", "Preview", "3rd App"],
  SW: ["NUDD", "Basic Function", "APP/UI", "CTS/ITS", "SW test"],
  UX: ["KPI", "RAM", "Stability", "Thermal"],
} as const;

export const CAMERA_HEATMAP_FIELDS = Object.entries(CAMERA_HEATMAP_GROUPS).flatMap(
  ([group, fields]) => fields.map((field) => `${group} · ${field}`),
);

export type RiskLevel = "low" | "middle" | "high";

export const ISSUE_FIELDS = {
  "HW Issues": ["Schedule", "Key Issue and Risk"],
  "SW Issues": ["Executive Summary", "Key Issue and Risk"],
  "Camera Issues": [
    "Production Blocker Issues",
    "HW Key Update and Issues",
    "NUDD Key Update and Issues",
    "IQ Key Update and Issues",
    "SW and UX Key Update and Issues",
  ],
} as const;

const issueTableFields = <T extends readonly string[]>(fields: T) =>
  [...fields, ...fields.map((field) => `${field} Format`)];

const SW_REGION_SCHEDULE_FIELDS = ["NA", "PRC", "JP"].flatMap((region) =>
  SW_MILESTONES.flatMap((field) => [`${field} ${region} POR`, `${field} ${region} CWV`]),
);
const SW_REGION_LABEL_FIELDS = ["ROW", "NA", "PRC", "JP"].map((region) => `Region ${region} Label`);

export const SCHEDULE_TABLES = {
  "HW Schedule": ["Project", "Status", "Phase", ...HW_MILESTONES, "Owner", ...HW_MILESTONES.map((field) => `${field} CWV`)],
  "SW Schedule": ["Project", ...SW_MILESTONES, ...SW_MILESTONES.map((field) => `${field} CWV`), "Owner", ...SW_REGION_SCHEDULE_FIELDS, ...SW_REGION_LABEL_FIELDS, "Regions Config"],
  "Camera Schedule": ["Project", ...CAMERA_MILESTONES, ...CAMERA_MILESTONES.map((field) => `${field} CWV`), "Owner"],
  "HW Heatmap": ["Project", ...HW_HEATMAP_FIELDS],
  "SW Heatmap": ["Project", ...SW_HEATMAP_FIELDS, ...SW_HEATMAP_FIELDS.map((field) => `${field} Label`), "Options Config"],
  "Camera Heatmap": ["Project", ...CAMERA_HEATMAP_FIELDS],
  "HW Issues": ["Project", ...issueTableFields(ISSUE_FIELDS["HW Issues"])],
  "SW Issues": ["Project", ...issueTableFields(ISSUE_FIELDS["SW Issues"])],
  "Camera Issues": ["Project", ...issueTableFields(ISSUE_FIELDS["Camera Issues"])],
} as const;

export type ScheduleSheetName = keyof typeof SCHEDULE_TABLES;
export type ScheduleTablesData = Record<
  ScheduleSheetName,
  Record<string, Record<string, string>>
>;

export interface ScheduleDashboardData {
  projects: string[];
  roadmapProjects: string[];
  projectMeta: Record<string, { designTeam: string; productFamily: string; launchYear: string }>;
  tables: ScheduleTablesData;
  canEdit: boolean;
  canEditScopes?: { hw: boolean; sw: boolean; camera: boolean };
  email: string | null;
  syncWarning?: string;
}
