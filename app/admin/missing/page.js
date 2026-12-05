import { redirect } from "next/navigation";
import { isAdminAuthed } from "@/lib/adminAuth";
import MissingContacts from "@/components/MissingContacts";

export const dynamic = "force-dynamic";

export const metadata = { title: "Missing contact details · AED Readiness Campaign" };

export default async function MissingPage() {
  if (!(await isAdminAuthed())) redirect("/admin/login");
  return <MissingContacts />;
}
