// Reply drafts for the inbox. Rule based: no model call, no patient data leaves the server.
// Every draft is put in the box for staff to read and edit. Nothing is sent on its own.
const HOURS = "We are open every day from 9:30 AM to 9:00 PM.";
const RULES: { test: RegExp; reply: string }[] = [
  { test: /\b(pain|swell|bleed|broken|emergency|urgent|hurt)/i, reply: "I am sorry you are in pain. Please call us on +91 99667 82031 so we can see you as soon as possible. If there is heavy bleeding or swelling near the eye or throat, please go to the nearest emergency room." },
  { test: /\b(price|cost|charge|fee|how much|rate|emi)/i, reply: "Thank you for asking. The cost depends on what the dentist finds at the check-up. We will share a written estimate before any treatment starts." },
  { test: /\b(book|appointment|slot|visit|consult|available)/i, reply: `Thank you for reaching out. You can pick a free time at siridental.clinic/book, or tell us the day that suits you and our team will fix a time. ${HOURS}` },
  { test: /\b(timing|time|open|hours|sunday|holiday)/i, reply: HOURS },
  { test: /\b(where|address|location|branch|near|map)/i, reply: "We have branches across Andhra Pradesh and Telangana. Tell us your area and we will share the nearest branch and its map link." },
  { test: /\b(insurance|cashless|claim)/i, reply: "Please share your insurer and policy number. Our front desk will check what your policy covers before treatment." },
];

export function draftReply(lastInbound: string | null | undefined, name: string): string | null {
  if (!lastInbound?.trim()) return null;
  const first = name.replace(/^QA-TEST\s+/i, "").trim().split(/\s+/)[0] || "there";
  const hit = RULES.find((r) => r.test.test(lastInbound));
  return `Hello ${first}, ${hit ? hit.reply : "thank you for your message. Our team will get back to you shortly."} Siri Dental`;
}
