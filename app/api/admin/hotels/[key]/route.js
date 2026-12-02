import { NextResponse } from "next/server";
import { isAdminAuthed } from "@/lib/adminAuth";
import { updateOutreach } from "@/lib/outreach";
import { outreachSummary } from "@/lib/hotelBoard";

// One call outcome or edit from the calling list.
export async function PATCH(request, { params }) {
  if (!(await isAdminAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { key } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  const { by, ...patch } = body;
  try {
    const doc = await updateOutreach(key, patch, by);
    return NextResponse.json({ outreach: outreachSummary(doc) });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
