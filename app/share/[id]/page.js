import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { getSubmission, getFormSchema } from "@/lib/db";
import { campaignPosterData } from "@/lib/campaignPoster";
import { siteUrl } from "@/lib/reportEmail";
import { chainOf } from "@/lib/hotels";

// Public landing page for a shared poster. LinkedIn reads its og: tags to
// show the poster as the post's preview. Shows only what's on the poster:
// no phone, email or report details.

export const dynamic = "force-dynamic";

async function load(id) {
  const submission = await getSubmission(id);
  if (!submission) return null;
  return campaignPosterData(submission, await getFormSchema());
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const data = await load(id);
  if (!data) return { title: "AED Readiness Campaign by Think Health" };
  const base = siteUrl({ headers: await headers() });
  const title = `${data.hotel || "We"} pledged for a safer world · AED Readiness Campaign`;
  const description =
    data.score != null
      ? `${data.hotel} scored ${data.score}/100 in the AED Readiness audit by Think Health.`
      : `${data.hotel} completed the AED Readiness audit by Think Health.`;
  const image = { url: `${base}/api/poster/${id}`, width: 2400, height: 1350, alt: title };
  return {
    title,
    description,
    openGraph: { title, description, url: `${base}/share/${id}`, siteName: "Think Health", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function SharePage({ params }) {
  const { id } = await params;
  const data = await load(id);
  if (!data) return notFound();
  const home = chainOf(data.hotel) === "oberoi" ? "/oberoi" : "/";
  return (
    <main className="sh-page">
      <div className="sh-inner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sh-poster" src={`/api/poster/${id}?preview=1`} alt={`${data.hotel} pledged for a safer world`} width={1200} height={675} />
        <h1>
          {data.name ? `${data.name} of ` : ""}
          {data.hotel} pledged for a <em>safer world.</em>
        </h1>
        <p>Every second matters in a cardiac emergency. Find out how ready your property is with a free AED readiness audit.</p>
        <Link href={home} className="btn btn-primary">Take the AED readiness audit</Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sh-logo" src="/brand/thinkhealth-logo.png" alt="Think Health" width={120} height={54} />
      </div>
    </main>
  );
}
