import { BUSINESS } from "./site";

export type CategoryId = "general" | "implants" | "orthodontics" | "children" | "gums" | "smile";

export type Service = { slug: string; name: string; category: CategoryId; summary: string; leadService: string };

export const CATEGORIES: { id: CategoryId; name: string; intro: string }[] = [
  { id: "general", name: "General care", intro: "Everyday care that keeps teeth healthy and comfortable." },
  { id: "implants", name: "Implants and surgery", intro: "Replacing teeth and minor oral surgery, planned step by step." },
  { id: "orthodontics", name: "Orthodontics", intro: "Straighter teeth and a better bite, at a pace that suits you." },
  { id: "children", name: "Children", intro: "Gentle visits that help children feel at ease with the dentist." },
  { id: "gums", name: "Gums", intro: "Periodontics: care for the gums that hold your teeth in place." },
  { id: "smile", name: "Smile care", intro: "Changes to how your smile looks, discussed openly first." },
];

const s = (category: CategoryId, slug: string, name: string, summary: string, leadService = name): Service =>
  ({ slug, name, category, summary, leadService });

export const SERVICES: Service[] = [
  s("general", "check-up-and-cleaning", "Check-up and cleaning", "A calm look at your teeth and gums, with a clean to remove build-up. We tell you what we see and what, if anything, needs attention."),
  s("general", "fillings", "Fillings", "A filling repairs a tooth where decay or a small break has made a gap. We explain the options for filling material before we start."),
  s("general", "root-canal-treatment", "Root canal treatment", "Root canal treatment cleans the inside of a tooth when the nerve is infected or inflamed. It aims to keep your own tooth, and we go through each step with you."),
  s("general", "crowns-and-bridges", "Crowns and bridges", "A crown covers a weakened tooth, and a bridge fills a gap using the teeth on either side. We help you weigh which suits your situation."),
  s("general", "extractions", "Extractions", "Sometimes a tooth needs to come out. We talk you through why, what to expect on the day and how to look after the area afterwards.", "Tooth extraction"),
  s("general", "dentures", "Dentures", "Dentures replace missing teeth with a removable plate, full or partial. We take time over the fit so they feel as natural as possible."),
  s("implants", "dental-implants", "Dental implants", "An implant is a small post placed in the jaw that holds a replacement tooth. We check whether it suits you and plan each stage before anything begins."),
  s("implants", "wisdom-tooth-removal", "Wisdom tooth removal", "Wisdom teeth that are stuck or causing trouble may need removal. We use an X-ray to plan it and explain the recovery in plain words."),
  s("implants", "maxillofacial-and-orthodontic-surgery", "Maxillofacial and orthodontic surgeries", "Some jaw and bite problems are best treated with surgery, often alongside braces. We explain the plan and who will be involved.", "Maxillofacial or orthodontic surgery"),
  s("orthodontics", "braces", "Braces", "Braces move teeth gradually into a better position. We offer metal, ceramic and lingual braces, and help you choose between them."),
  s("orthodontics", "clear-aligners", "Clear aligners", "Clear aligners are a series of removable trays that move teeth step by step. They suit some cases well, and we tell you honestly if they suit yours."),
  s("orthodontics", "myofunctional-appliances", "Myofunctional appliances", "These appliances guide how a growing child's jaw and muscles develop. They are usually worn for a set time each day."),
  s("orthodontics", "habit-breaking-appliances", "Habit breaking appliances", "A small appliance can help a child stop habits like thumb sucking or tongue thrusting. We fit it gently and check progress at each visit."),
  s("children", "pediatric-dentistry", "Pediatric dentistry", "Dental care for babies, children and teenagers, at a pace they are comfortable with. Parents are welcome in the room."),
  s("children", "preventive-care-for-children", "Preventive care for children", "Pit and fissure sealing, early screening and X-rays when needed help catch problems early. We explain each one before we do it.", "Children's preventive care"),
  s("children", "pulpectomy", "Pulpectomies", "A pulpectomy treats an infected milk tooth so it can stay until the adult tooth is ready. We keep the visit short and calm.", "Pulpectomy"),
  s("gums", "oral-prophylaxis", "Oral prophylaxis", "A thorough professional clean above and below the gum line. It is often the first step when gums bleed or feel sore."),
  s("gums", "flap-surgery", "Flap surgery", "When gum disease has gone deeper, flap surgery lets the dentist clean the roots directly. We only suggest it after explaining the simpler options.", "Gum flap surgery"),
  s("gums", "frenectomy", "Frenectomy", "A frenectomy releases a tight band of tissue under the tongue or lip. It is a short procedure, and we explain the healing time."),
  s("gums", "gingivectomy", "Gingivectomy", "A gingivectomy removes or reshapes extra gum tissue. It can help with gum health or with how the smile looks."),
  s("smile", "teeth-whitening", "Teeth whitening", "Professional whitening lightens the shade of your teeth under a dentist's care. We check your teeth and gums first and talk through what to expect."),
  s("smile", "smile-design", "Smile design", "Smile design plans changes to the shape, shade or line of your teeth as a whole. We show you the plan and agree on it together before any work."),
];

export const servicesIn = (id: CategoryId) => SERVICES.filter((x) => x.category === id);
export const serviceBySlug = (slug: string | null | undefined) => SERVICES.find((x) => x.slug === slug);

/** Click-to-chat link; the preset text marks the website as the lead source. */
export const WHATSAPP_HREF = `${BUSINESS.whatsapp}?text=${encodeURIComponent("Hi Siri Dental, I found you on the website")}`;
export const MAPS_HREF = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Siri Dental Hyderabad")}`;
