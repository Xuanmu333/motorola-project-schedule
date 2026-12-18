import { google } from "googleapis";
import { requireViewer } from "@/lib/auth-guard";
import { createReadCache } from "@/lib/read-cache";
import { loadCancelledProjects } from "@/lib/roadmap-project-options";
import { parseNps, parseTcrr } from "@/lib/nps-tcrr";

const sheets = google.sheets({ version: "v4", auth: new google.auth.GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
}) });
const report = createReadCache(30_000, async () => {
  const [{ data }, cancelled] = await Promise.all([
    sheets.spreadsheets.values.batchGet({
      spreadsheetId: "1SwQq8huqFO-R29m-Snw0gYnDRWuelz-vDLZTyD6WMu8",
      ranges: ["'NPS'!A:Z", "'TCRR'!A:L"],
      valueRenderOption: "UNFORMATTED_VALUE",
    }, { timeout: 15_000, retry: false }),
    loadCancelledProjects(),
  ]);
  return {
    NPS: parseNps(data.valueRanges?.[0]?.values ?? [], cancelled),
    TCRR: parseTcrr(data.valueRanges?.[1]?.values ?? [], cancelled),
  };
}, 5_000);

export async function GET() {
  const access = await requireViewer("nps-tcrr");
  if (!access.ok) return access.response;
  try {
    return Response.json(await report.get(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Unable to load NPS and TCRR. Check sheet access and column headers." }, { status: 502 });
  }
}
