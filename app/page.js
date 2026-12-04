import { renderCampaign } from "@/components/CampaignPage";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }) {
  return renderCampaign({ searchParams });
}
