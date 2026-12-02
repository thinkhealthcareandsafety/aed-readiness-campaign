import { isAdminAuthed } from "@/lib/adminAuth";
import { buildHotelBoard } from "@/lib/hotelBoard";
import { STATUS_BY_ID } from "@/lib/campaign";

export const dynamic = "force-dynamic";

const STAGE = { completed: "Form completed", started: "Started form", opened: "Opened link", contacted: "Contacted", not_contacted: "Not contacted" };

function csvCell(v) {
  const s = v == null ? "" : String(v);
  // Leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

// The whole calling list as a spreadsheet, with what each hotel needs —
// for the sales team's quotes and for the boss.
export async function GET() {
  if (!(await isAdminAuthed())) return new Response("Unauthorized", { status: 401 });
  const { rows } = await buildHotelBoard();
  const header = [
    "Hotel", "City", "Stage", "Last call outcome", "Next follow-up", "Calls", "Assigned to",
    "Contact name", "Contact phone", "Contact email", "Contact source",
    "Audit date", "PREPARED %", "AEDs (audit)", "Pads expired", "Pads due ≤90d", "Batteries expired", "Batteries due ≤90d",
    "On AED SmartX", "SmartX AEDs", "SmartX next pad expiry", "SmartX next battery expiry", "SmartX last inspection",
    "Units (model · serial · pads · battery)",
  ];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows) {
    const a = r.audit;
    const n = r.needs || {};
    const units = (a?.units || []).map((u) => [u.model, u.serial, u.padsExpiry && `pads ${u.padsExpiry}`, u.batteryExpiry && `battery ${u.batteryExpiry}`].filter(Boolean).join(" · ")).join(" | ");
    lines.push(
      [
        r.name, r.city, STAGE[r.stage], STATUS_BY_ID[r.outreach.status]?.label, r.outreach.nextFollowUp, r.outreach.calls, r.outreach.assignee,
        r.contact?.name, r.contact?.phone, r.contact?.email, r.contact?.source,
        a?.at?.slice(0, 10), a ? a.preparedPct : "", a ? a.aedCount : "", n.padsExpired ?? "", n.padsDue ?? "", n.batteryExpired ?? "", n.batteryDue ?? "",
        r.smartx ? `Yes (${r.smartx.name})` : "No", r.smartx?.aeds, r.smartx?.nextPadExpiry?.slice(0, 10), r.smartx?.nextBatteryExpiry?.slice(0, 10), r.smartx?.lastInspectionAt?.slice(0, 10),
        units,
      ].map(csvCell).join(",")
    );
  }
  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aed-campaign-hotels-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
