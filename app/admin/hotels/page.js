import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { isAdminAuthed } from "@/lib/adminAuth";
import HotelsBoard from "@/components/HotelsBoard";

export const dynamic = "force-dynamic";

export const metadata = { title: "Hotel calling list · AED Readiness Campaign" };

// Where hotels' personal links point. PUBLIC_BASE_URL wins (set it to the
// public campaign address); otherwise the address this page was opened on.
async function publicBaseUrl() {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function HotelsPage() {
  if (!(await isAdminAuthed())) redirect("/admin/login");
  return <HotelsBoard baseUrl={await publicBaseUrl()} />;
}
