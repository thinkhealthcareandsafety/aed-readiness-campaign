import nodemailer from "nodemailer";
import { formatCertificateNumber } from "@/lib/certificateNumber";
import { renderCertificate } from "@/lib/certificateImage";
import { prizeLabel } from "@/lib/prizes";

// Emails the responder their report link (and certificate, when earned)
// right after they submit. Uses the same Gmail account as the AEDSmartX
// inspector, through Gmail's SMTP with an app password.
//
// Render → Environment:
//   SMTP_USER       aedsmartx@gmail.com
//   SMTP_PASSWORD   the 16-character Gmail app password (or SMTP_PASS)
//   SMTP_HOST / SMTP_PORT / SMTP_SECURE  optional, default Gmail 465 SSL
//   SMTP_SENDER_NAME  optional, shown as the "From" name
//   APP_URL           optional, public site address for the report link
//
// With no SMTP_USER/SMTP_PASSWORD set it does nothing, so the form keeps
// working exactly as before until the mailbox is configured.

let transport = null;

// The inspector's Render service calls it SMTP_PASS; accept either name.
const smtpPassword = () => process.env.SMTP_PASSWORD || process.env.SMTP_PASS || "";

export function emailConfigured() {
  return Boolean(process.env.SMTP_USER && smtpPassword());
}

function getTransport() {
  if (!transport) {
    const port = Number.parseInt(process.env.SMTP_PORT || "465", 10);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth: { user: process.env.SMTP_USER, pass: smtpPassword() },
    });
  }
  return transport;
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function siteUrl(request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const h = request?.headers;
  const host = h?.get("x-forwarded-host") || h?.get("host");
  if (host && !/^(localhost|127\.)/.test(host)) {
    const proto = (h.get("x-forwarded-proto") || "https").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  return "https://aed-readiness-campaign.onrender.com";
}

export function buildReportEmail({ submission, baseUrl, hasCertificate }) {
  const first = submission.first_name || "there";
  const hotel = submission.hotel || "your property";
  const id = submission._id || submission.id;
  const reportUrl = `${baseUrl}/report/${id}`;
  // The LinkedIn campaign poster (app/api/poster/[id]) and its share page.
  const posterImg = `${baseUrl}/api/poster/${id}?preview=1`;
  const posterDownload = `${baseUrl}/api/poster/${id}?download=1`;
  const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${baseUrl}/share/${id}`)}`;
  const prize = submission.prize ? prizeLabel(submission.prize) : null;
  const pct = submission.prepared_max ? Math.round((submission.prepared_points / submission.prepared_max) * 100) : null;

  const subject = `Your AED Readiness Report – ${hotel}`;

  const lines = [
    `Hi ${first},`,
    "",
    `Thank you for completing the AED Readiness audit for ${hotel}.`,
    pct != null ? `Your PREPARED score: ${pct}%` : null,
    prize ? `You won: ${prize}` : null,
    "",
    `View your full report: ${reportUrl}`,
    hasCertificate ? "Your Good Samaritan Warrior certificate is attached." : null,
    "",
    "Share your pledge on LinkedIn:",
    `Share: ${linkedinUrl}`,
    `Download the poster: ${posterDownload}`,
    "",
    "Team Think Health · AED SmartX",
  ].filter((l) => l !== null);

  const row = (label, value) =>
    `<tr><td style="padding:10px 0;color:#6b6358;font-size:14px;">${label}</td><td style="padding:10px 0;text-align:right;font-weight:700;font-size:15px;color:#1c2430;">${value}</td></tr>`;

  const html = `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1c2430;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e0d4;">
<tr><td style="background:#1e3f3d;padding:22px 28px;color:#ffffff;">
<div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;opacity:.8;">Think Health · AED Readiness Campaign</div>
<div style="font-size:22px;font-weight:700;margin-top:6px;">Your AED Readiness Report</div>
</td></tr>
<tr><td style="padding:26px 28px 8px;font-size:15px;line-height:1.6;">
<p style="margin:0 0 12px;">Hi ${esc(first)},</p>
<p style="margin:0 0 16px;">Thank you for completing the AED Readiness audit for <strong>${esc(hotel)}</strong>. Your full report is ready.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee8dc;border-bottom:1px solid #eee8dc;margin:0 0 20px;">
${pct != null ? row("PREPARED score", `${pct}%`) : ""}
${prize ? row("Prize won", esc(prize)) : ""}
${hasCertificate ? row("Certificate", "Attached") : ""}
</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 22px;"><tr><td style="border-radius:10px;background:#d9731f;">
<a href="${esc(reportUrl)}" style="display:inline-block;padding:14px 28px;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">View your full report →</a>
</td></tr></table>
${hasCertificate ? `<p style="margin:0 0 16px;">Your <strong>Good Samaritan Warrior</strong> certificate is attached to this email.</p>` : ""}
<div style="margin:6px 0 22px;padding:20px 0 0;border-top:1px solid #eee8dc;">
<div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#c8102e;font-weight:700;margin:0 0 6px;">Share your pledge</div>
<div style="font-size:18px;font-weight:700;color:#0f2742;margin:0 0 12px;">Your campaign poster is ready for LinkedIn</div>
<a href="${esc(linkedinUrl)}" style="display:block;text-decoration:none;"><img src="${esc(posterImg)}" width="504" alt="Your AED Readiness Campaign poster" style="display:block;width:100%;max-width:504px;height:auto;border-radius:8px;border:1px solid #e6e0d4;"></a>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 0;"><tr>
<td style="border-radius:10px;background:#0a66c2;"><a href="${esc(linkedinUrl)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">Share on LinkedIn</a></td>
<td style="width:10px;"></td>
<td style="border-radius:10px;border:1px solid #d8d1c3;"><a href="${esc(posterDownload)}" style="display:inline-block;padding:11px 18px;color:#0f2742;font-weight:700;font-size:14px;text-decoration:none;">Download HD image</a></td>
</tr></table>
</div>
<p style="margin:0 0 6px;color:#6b6358;font-size:13px;">If the button doesn't work, open this link:<br><a href="${esc(reportUrl)}" style="color:#1e3f3d;word-break:break-all;">${esc(reportUrl)}</a></p>
</td></tr>
<tr><td style="padding:18px 28px 24px;color:#6b6358;font-size:13px;border-top:1px solid #eee8dc;">Team Think Health · AED SmartX</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text: lines.join("\n"), html, reportUrl };
}

// Never throws: the submission is already saved, so a mail problem must not
// surface to the responder. Returns what happened for the record.
export async function sendReportEmail({ submission, baseUrl, qualifiesForCertificate }) {
  if (!emailConfigured()) return { status: "skipped", reason: "email not configured" };
  if (!submission?.email) return { status: "skipped", reason: "no email" };
  try {
    const hasCertificate = Boolean(qualifiesForCertificate && submission.certificate_number);
    const attachments = [];
    if (hasCertificate) {
      const name = `${submission.first_name || ""} ${submission.last_name || ""}`.trim();
      const certificateNumber = formatCertificateNumber(new Date(submission.created_at), submission.certificate_number);
      attachments.push({
        filename: `good-samaritan-warrior-${submission.certificate_number}.png`,
        content: await renderCertificate({ name, certificateNumber }),
        contentType: "image/png",
      });
    }
    const { subject, text, html } = buildReportEmail({ submission, baseUrl, hasCertificate });
    const info = await getTransport().sendMail({
      from: { name: process.env.SMTP_SENDER_NAME || "AED SmartX · Think Health", address: process.env.SMTP_USER },
      to: submission.email,
      subject,
      text,
      html,
      attachments,
    });
    return { status: "sent", messageId: info.messageId, certificate: hasCertificate };
  } catch (err) {
    console.error("[report-email] failed", submission?._id, err?.message);
    return { status: "failed", reason: String(err?.message || err).slice(0, 300) };
  }
}
