// Single source of truth for the post-submission spin-to-win reward, shared
// by the server (POST /api/submissions picks one at random — see
// app/api/submissions/route.js) and the client (components/PrizeWheel.jsx
// renders these same 5 slices). Order matters: it fixes each prize's slice
// position on the wheel, which the server's random index must agree with.
//
// Colors are drawn from the app's own brand palette (--structure/--accent/
// --ink in app/globals.css), not an unrelated gold-casino jewel-tone set —
// a "wheel of fortune" aesthetic bolted onto an otherwise restrained
// editorial-serif healthcare-audit tool read as a jarring, cheaper detour
// rather than premium, no matter how well the casino styling itself was
// executed. Fixed hex (not theme variables) so the reveal still reads the
// same regardless of the site's light/dark theme, same reasoning as
// before — just sourced from the brand's own light-theme values instead of
// invented gold/jewel tones.
// requiresDelivery: false only for the subscription lead — nothing to
// ship, so the report's delivery-address prompt (see
// app/report/[id]/DeliveryAddressForm.jsx) never shows for it.
export const PRIZES = [
  { id: "pads", short: "Electrode pads", label: "Replacement electrode pads", icon: "🩹", image: "/prizes/pads.jpg", color: "#2f5d5a", requiresDelivery: true },
  { id: "battery", short: "Battery pack", label: "AED battery pack", icon: "🔋", image: "/prizes/battery.jpg", color: "#1c2430", requiresDelivery: true },
  { id: "buyaed_voucher", short: "₹500 voucher", label: "₹500 off at BuyAEDIndia", icon: "🎟️", image: "/prizes/voucher.jpg", color: "#dcd6c8", requiresDelivery: false },
  { id: "first_aid_kit", short: "Response kit", label: "Fast Response Kit", icon: "🧰", image: "/prizes/first-aid.jpg", color: "#a6540f", requiresDelivery: true },
  { id: "aedsmartx", short: "1 yr AEDSmartX", label: "1-year AEDSmartX subscription", icon: "📲", image: "/prizes/subscription.jpg", color: "#1e3f3d", requiresDelivery: false },
];

// Gifts no longer on the wheel but already won by earlier audits.
const RETIRED = [{ id: "stretcher", label: "Folding rescue stretcher", requiresDelivery: true }];
const find = (id) => PRIZES.find((p) => p.id === id) || RETIRED.find((p) => p.id === id);

export function prizeLabel(id) {
  return find(id)?.label || null;
}

export function prizeRequiresDelivery(id) {
  return find(id)?.requiresDelivery || false;
}

// AEDSmartX is billed at ₹10 per AED per day.
export const SMARTX_PER_AED_PER_DAY = 10;
export const VOUCHER_VALUE = 500;

export function smartxYearValue(aedCount) {
  return SMARTX_PER_AED_PER_DAY * 365 * Math.max(1, aedCount || 1);
}

export function formatInr(n) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

// One line for the report, under "Prize Unlocked".
export function prizeNote(id, aedCount) {
  if (id === "aedsmartx") {
    const n = Math.max(1, aedCount || 1);
    return `A full year of AEDSmartX for ${n} AED${n > 1 ? "s" : ""}, worth ${formatInr(smartxYearValue(n))}, free. Our team will call to set it up.`;
  }
  if (id === "buyaed_voucher") return `${formatInr(VOUCHER_VALUE)} off your next order at BuyAEDIndia: pads, batteries, AEDs or accessories. Our team will share your voucher code.`;
  return null;
}
