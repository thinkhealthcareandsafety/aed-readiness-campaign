import { renderCampaign } from "@/components/CampaignPage";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "AED Readiness Campaign · The Oberoi Group",
};

export default async function OberoiCampaign({ searchParams }) {
  return renderCampaign({ searchParams, chain: "oberoi" });
}
