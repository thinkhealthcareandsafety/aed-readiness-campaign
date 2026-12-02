// Turns a personal link's ?h=<hotel key> into the hotel it names: an option
// in the form's hotel list, or a hotel the team added or invited from the
// calling list (its name is saved on the outreach record when the link is
// sent). Unknown keys resolve to null and the page behaves as the plain link.
import { hotelKey, HOTEL_KEY_PATTERN } from "./hotelMatch";
import { getOutreach } from "./outreach";

export async function resolveCampaignHotel(schema, h) {
  if (typeof h !== "string" || !HOTEL_KEY_PATTERN.test(h)) return null;
  for (const s of schema.sections) {
    for (const q of s.questions) {
      if (q.fieldRole !== "hotel") continue;
      const opt = q.options.find((o) => !o.allowFreeText && hotelKey(o.label) === h);
      if (opt) return { key: h, name: opt.label, optionValue: opt.value };
    }
  }
  const o = await getOutreach(h).catch(() => null);
  return o?.name ? { key: h, name: o.name, optionValue: null } : null;
}
