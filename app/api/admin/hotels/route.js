import { NextResponse } from "next/server";
import { isAdminAuthed } from "@/lib/adminAuth";
import { buildHotelBoard } from "@/lib/hotelBoard";
import { addManualHotel } from "@/lib/outreach";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!(await isAdminAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  return NextResponse.json(await buildHotelBoard({ freshSmartx: fresh }));
}

// Add a hotel that isn't in the form's hotel list.
export async function POST(request) {
  if (!(await isAdminAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    const key = await addManualHotel({ name: body?.name, city: body?.city }, body?.by);
    return NextResponse.json({ key }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
