import { headers } from "next/headers";
import AuditWizard from "@/components/AuditWizard";
import { getFormSchema } from "@/lib/db";
import { detectCityFromIp, getClientIp } from "@/lib/geoCity";
import { resolveCampaignHotel } from "@/lib/campaignLink";
import { chainOf, schemaForChain } from "@/lib/hotels";

// One page for every hotel group: the plain link is the Marriott campaign,
// /oberoi passes chain="oberoi". A personal ?h= link picks the group of the
// hotel it names, so an Oberoi hotel's own link never shows Marriott hotels.
export async function renderCampaign({ searchParams, chain: forcedChain }) {
  const { h } = await searchParams;
  const schema = await getFormSchema();
  const headersList = await headers();
  const [detectedCity, campaignHotel] = await Promise.all([
    detectCityFromIp(getClientIp(headersList)),
    resolveCampaignHotel(schema, h),
  ]);
  const chain = campaignHotel ? chainOf(campaignHotel.name) : forcedChain || "marriott";
  return <AuditWizard schema={schemaForChain(schema, chain)} detectedCity={detectedCity} campaignHotel={campaignHotel} chain={chain} />;
}
