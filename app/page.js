import { headers } from "next/headers";
import AuditWizard from "@/components/AuditWizard";
import { getFormSchema } from "@/lib/db";
import { detectCityFromIp, getClientIp } from "@/lib/geoCity";
import { resolveCampaignHotel } from "@/lib/campaignLink";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }) {
  const { h } = await searchParams;
  const schema = await getFormSchema();
  const headersList = await headers();
  const [detectedCity, campaignHotel] = await Promise.all([
    detectCityFromIp(getClientIp(headersList)),
    resolveCampaignHotel(schema, h),
  ]);
  return <AuditWizard schema={schema} detectedCity={detectedCity} campaignHotel={campaignHotel} />;
}
