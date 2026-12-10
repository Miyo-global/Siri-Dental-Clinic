// Public site content for Siri Dental Hospital, Miyapur. Source: sample UI UX content, 10 Dec 2026.
// Rules: no prices, no doctors, no "best", "painless", "guaranteed", testimonials or before-after claims.
import { BUSINESS } from "./site";

export type QA = { q: string; a: string };
export type Treatment = {
  slug: string;
  name: string; // "Braces"
  card: string; // one line on the card
  intro: string; // direct answer, first paragraph
  helps: string[];
  optionsHeading: string;
  options: { name: string; text: string }[];
  steps: string[];
  faqs: QA[];
};

const AT = "At Siri Dental Hospital, Allwyn X Roads, Miyapur,";
const TIME = "We will tell you the expected time after a check-up and X-ray.";
const COST = (factors: string) =>
  `It depends on ${factors}. We tell you the final cost after an examination, in writing, before treatment starts.`;
const BOOK = (what: string) =>
  `Call or WhatsApp ${BUSINESS.phone}, or use the callback form on this page. Tell us you are asking about ${what}, and we will confirm a time that suits you.`;

export const TREATMENTS: Treatment[] = [
  {
    slug: "braces-in-miyapur",
    name: "Braces",
    card: "Straighter teeth for teens and adults.",
    intro: `Braces straighten teeth for teens and adults. ${AT} we check your teeth and X-ray first, explain the options in plain words, and plan the visits with you before treatment starts.`,
    helps: ["Crowded teeth", "Gaps between teeth", "Teeth that do not meet properly when you bite", "Teens and adults who want straighter teeth"],
    optionsHeading: "Types of braces",
    options: [
      { name: "Metal braces", text: "Strong, common and visible." },
      { name: "Ceramic braces", text: "Tooth-coloured and less visible." },
      { name: "Clear aligners", text: "Removable and nearly invisible. They need discipline to wear as instructed." },
    ],
    steps: [
      "Check-up and X-ray.",
      "Plan explained in plain words, with the visits and care at home.",
      "Braces fitted, with time to ask questions.",
      "Regular review visits, adjustments and cleaning advice.",
      "Retainer phase after braces, to hold the new position.",
    ],
    faqs: [
      { q: "How long do braces take?", a: `It depends on how much the teeth need to move. ${TIME}` },
      { q: "Do braces hurt?", a: "Teeth often feel sore for a few days after braces are fitted and after each adjustment. Soft food and the advice we give you help. Tell us if anything rubs or pokes, and we will fix it." },
      { q: "Can adults get braces?", a: "Yes. Healthy teeth can be moved at any age. We check your gums and teeth first, because they need to be healthy before braces go on." },
      { q: "Braces or clear aligners, how do I choose?", a: "Braces stay on all the time and suit most cases. Aligners come out to eat and clean, but only work if you wear them for the hours we ask. After a check-up we tell you which suits your teeth, and you decide." },
      { q: "What decides the cost of braces?", a: COST("the type of braces, how much movement is needed, the number of visits, retainers, and any other treatment needed first") },
      { q: "How do I book a braces check-up in Miyapur?", a: BOOK("braces") },
    ],
  },
  {
    slug: "clear-aligners-in-miyapur",
    name: "Clear Aligners",
    card: "Nearly invisible aligners, planned step by step.",
    intro: `Clear aligners are thin, removable trays that move teeth a little at a time. ${AT} we check whether aligners suit your teeth, show you the plan, and tell you honestly if braces would work better.`,
    helps: ["Mild to moderate crowding", "Small gaps between teeth", "Adults who prefer a less visible option", "Teeth that moved back after old braces"],
    optionsHeading: "What to know before you choose",
    options: [
      { name: "Removable", text: "You take them out to eat, brush and floss." },
      { name: "Wear time matters", text: "They only work when worn for the hours we ask, most of the day and night." },
      { name: "Not for every case", text: "Some bite problems move better with fixed braces. We tell you after the check-up." },
    ],
    steps: [
      "Check-up and X-ray.",
      "Plan explained in plain words: how many trays, and how often you change them.",
      "First aligners fitted, with time to practise putting them in and out.",
      "Review visits to check the teeth are moving as planned.",
      "Retainer after treatment, to hold the new position.",
    ],
    faqs: [
      { q: "How long does aligner treatment take?", a: `It depends on how much the teeth need to move and how well the trays are worn. ${TIME}` },
      { q: "Can people see clear aligners?", a: "They are hard to notice from a normal talking distance, but they are not completely invisible up close." },
      { q: "Can I eat with aligners in?", a: "No. Take them out to eat or drink anything except plain water, then brush before you put them back." },
      { q: "What decides the cost of aligners?", a: COST("how many trays you need, how complex the movement is, the number of visits, and retainers") },
      { q: "How do I book an aligner check-up in Miyapur?", a: BOOK("clear aligners") },
    ],
  },
  {
    slug: "root-canal-treatment-in-miyapur",
    name: "Root Canal Treatment",
    card: "Save the tooth, with proper numbing first.",
    intro: `Root canal treatment cleans the inside of a tooth when the nerve is infected or inflamed, so you can keep your own tooth. ${AT} we numb the area properly before we start and explain each step as we go.`,
    helps: ["Toothache that lingers after hot or cold", "Pain when biting", "Swelling near a tooth", "A deep cavity or a cracked tooth"],
    optionsHeading: "What happens to the tooth",
    options: [
      { name: "Cleaning inside", text: "The infected nerve is removed and the canals are cleaned and sealed." },
      { name: "Filling or crown", text: "A tooth after root canal often needs a crown to protect it from breaking. We tell you if yours does." },
      { name: "If it cannot be saved", text: "Sometimes a tooth is too broken to save. We say so honestly and explain the other choices." },
    ],
    steps: [
      "Check-up and X-ray to see the root.",
      "Plan explained, including whether you need a crown afterwards.",
      "Area numbed well, then the inside of the tooth is cleaned.",
      "Canals sealed, in one or more visits.",
      "Filling or crown placed to protect the tooth.",
    ],
    faqs: [
      { q: "Does a root canal hurt?", a: "We numb the tooth well before we begin, and we check in with you during treatment. Most people feel pressure rather than pain. The tooth may be tender for a few days afterwards." },
      { q: "How many visits does a root canal need?", a: `Some teeth are done in one visit, some need two or more. ${TIME}` },
      { q: "Do I need a crown after root canal?", a: "Back teeth often do, because they take the force of chewing. We look at how much tooth is left and tell you." },
      { q: "What decides the cost of a root canal?", a: COST("which tooth it is, how many canals it has, the number of visits, and whether a crown is needed") },
      { q: "How do I book for a toothache in Miyapur?", a: BOOK("a toothache or root canal") },
    ],
  },
  {
    slug: "dental-implants-in-miyapur",
    name: "Dental Implants",
    card: "A fixed tooth, explained stage by stage.",
    intro: `A dental implant is a small post placed in the jaw that holds a fixed replacement tooth. ${AT} we check your bone and gums first, explain each stage, and only plan an implant if it suits you.`,
    helps: ["One missing tooth", "Several missing teeth", "Loose dentures that need support", "People who do not want to cut nearby teeth for a bridge"],
    optionsHeading: "Choices for a missing tooth",
    options: [
      { name: "Implant", text: "A fixed tooth on a post in the jaw. Needs enough healthy bone." },
      { name: "Bridge", text: "A fixed tooth held by the teeth on either side, which are shaped to hold it." },
      { name: "Denture", text: "A removable plate. Simpler, and often a choice when many teeth are missing." },
    ],
    steps: [
      "Check-up, X-ray and scan of the bone.",
      "Plan explained stage by stage, with healing time.",
      "Implant placed with the area numbed.",
      "Healing time while the implant joins the bone.",
      "Crown fitted on the implant, then review visits.",
    ],
    faqs: [
      { q: "How long does an implant take?", a: `The bone needs time to heal around the implant before the tooth goes on. ${TIME}` },
      { q: "Is implant placement painful?", a: "The area is numbed first. Afterwards there may be some soreness or swelling for a few days, and we explain how to manage it." },
      { q: "Can everyone get an implant?", a: "Not always. It depends on the bone, gums and general health. Smoking and uncontrolled diabetes can affect healing. We check and tell you." },
      { q: "What decides the cost of an implant?", a: COST("the number of implants, the type of crown, any bone grafting needed, and the number of visits") },
      { q: "How do I book an implant check-up in Miyapur?", a: BOOK("dental implants") },
    ],
  },
  {
    slug: "teeth-cleaning-in-miyapur",
    name: "Teeth Cleaning",
    card: "Gentle cleaning and honest advice.",
    intro: `Teeth cleaning removes hard build-up (tartar) and stains that brushing cannot. ${AT} we check your gums, clean gently, and tell you plainly what we see.`,
    helps: ["Gums that bleed when brushing", "Bad breath", "Tartar and stains", "Anyone due for a routine check-up"],
    optionsHeading: "What a cleaning includes",
    options: [
      { name: "Gum check", text: "We look at the gums for bleeding and pockets." },
      { name: "Scaling", text: "Tartar is removed above and just below the gum line." },
      { name: "Polishing and advice", text: "Teeth are polished and we show you what to focus on when brushing." },
    ],
    steps: [
      "Check-up of teeth and gums.",
      "What we see explained in plain words.",
      "Gentle scaling to remove tartar.",
      "Polishing and brushing advice.",
      "Next check-up time agreed with you.",
    ],
    faqs: [
      { q: "Does teeth cleaning damage the enamel?", a: "No. Scaling removes tartar, not enamel. Teeth may feel sensitive for a day or two afterwards." },
      { q: "How often should I get a cleaning?", a: "Many people need one every six months. If your gums need more care, we tell you." },
      { q: "Why do my gums bleed after cleaning?", a: "Gums that were already swollen may bleed a little. This usually settles as they heal and you keep brushing well." },
      { q: "What decides the cost of a cleaning?", a: COST("how much build-up there is and whether deeper gum cleaning is needed") },
      { q: "How do I book a cleaning in Miyapur?", a: BOOK("teeth cleaning") },
    ],
  },
  {
    slug: "kids-dentistry-in-miyapur",
    name: "Kids Dentistry",
    card: "Short, friendly first visits for children.",
    intro: `Kids dentistry is dental care for babies, children and teenagers, at a pace they are comfortable with. ${AT} we keep first visits short and friendly, and parents are welcome in the room.`,
    helps: ["A child's first dental visit", "Cavities in milk teeth", "Thumb sucking and other habits", "Checking how adult teeth are coming in"],
    optionsHeading: "Common care for children",
    options: [
      { name: "Check-ups", text: "A gentle look, with time for your child to get used to the chair." },
      { name: "Sealants and fluoride", text: "Protect back teeth from decay. We explain them before we do anything." },
      { name: "Fillings in milk teeth", text: "Milk teeth hold space for adult teeth, so we treat decay early." },
    ],
    steps: [
      "Short, friendly first visit.",
      "Check-up, and X-ray only when needed.",
      "What we see explained to you and, simply, to your child.",
      "Treatment in small steps, with breaks.",
      "Home care tips and the next check-up.",
    ],
    faqs: [
      { q: "When should my child first see a dentist?", a: "Around the first birthday, or when the first teeth come in. An early visit is usually just a look and a chat." },
      { q: "My child is scared. What do you do?", a: "We go slowly, explain in simple words, and stop when your child needs a break. You can stay in the room." },
      { q: "Do milk teeth need treatment if they will fall out?", a: "Often yes. Decay in milk teeth can cause pain and infection, and early loss can affect where adult teeth come in." },
      { q: "What decides the cost of children's treatment?", a: COST("what treatment is needed and how many teeth are involved") },
      { q: "How do I book a visit for my child in Miyapur?", a: BOOK("a visit for your child") },
    ],
  },
  {
    slug: "tooth-filling-in-miyapur",
    name: "Tooth Filling",
    card: "Tooth-coloured fillings that blend in.",
    intro: `A filling repairs a tooth where decay or a small break has made a hole. ${AT} we use tooth-coloured fillings where they suit, numb the area if needed, and explain the options before we start.`,
    helps: ["Cavities", "Small chips or breaks", "Food getting stuck in a tooth", "Sensitivity to sweet or cold"],
    optionsHeading: "Filling options",
    options: [
      { name: "Tooth-coloured filling", text: "Matches the colour of your tooth. Suits most small and medium cavities." },
      { name: "Other materials", text: "For some teeth another material may last better. We explain why." },
      { name: "Larger damage", text: "If too much tooth is lost, a crown may protect it better than a filling." },
    ],
    steps: [
      "Check-up, and X-ray if needed.",
      "Options explained in plain words.",
      "Area numbed if needed, decay removed.",
      "Filling placed and shaped to your bite.",
      "Bite checked and care advice given.",
    ],
    faqs: [
      { q: "Does getting a filling hurt?", a: "For most fillings we numb the area first, so you feel pressure rather than pain. Tell us any time you need a break." },
      { q: "How long does a filling take?", a: "Most single fillings are done in one visit." },
      { q: "How long do fillings last?", a: "It depends on the size, the tooth, and your brushing and diet. We check fillings at your routine visits." },
      { q: "What decides the cost of a filling?", a: COST("the size of the cavity, the material, and the number of teeth") },
      { q: "How do I book a filling in Miyapur?", a: BOOK("a filling") },
    ],
  },
  {
    slug: "wisdom-tooth-removal-in-miyapur",
    name: "Wisdom Tooth Removal",
    card: "Clear explanation before, calm care after.",
    intro: `Wisdom teeth that are stuck, decayed or causing pain may need to come out. ${AT} we use an X-ray to see the tooth and roots, explain the procedure and recovery in plain words, and numb the area before we begin.`,
    helps: ["Pain or swelling at the back of the mouth", "A wisdom tooth that is partly through the gum", "Food trapped behind the last tooth", "Decay in a wisdom tooth"],
    optionsHeading: "What we may suggest",
    options: [
      { name: "Watch it", text: "A wisdom tooth that causes no trouble may only need checking." },
      { name: "Simple removal", text: "A tooth that has come through fully is usually simpler to remove." },
      { name: "Surgical removal", text: "A tooth stuck in the bone needs a small procedure. We explain it fully first." },
    ],
    steps: [
      "Check-up and X-ray of the tooth and roots.",
      "Plan and recovery explained in plain words.",
      "Area numbed well, then the tooth is removed.",
      "Aftercare instructions, written down for you.",
      "Review visit if needed.",
    ],
    faqs: [
      { q: "Do all wisdom teeth need removal?", a: "No. Only those causing problems, or likely to. We tell you after the X-ray." },
      { q: "How long is recovery?", a: "Swelling and soreness are common for a few days. We give you clear aftercare steps and tell you what is normal." },
      { q: "What should I eat after removal?", a: "Soft, cool food for the first day or two. Avoid very hot drinks, smoking and drinking through a straw." },
      { q: "What decides the cost of wisdom tooth removal?", a: COST("the position of the tooth, whether surgery is needed, and medicines") },
      { q: "How do I book for a wisdom tooth in Miyapur?", a: BOOK("wisdom tooth pain or removal") },
    ],
  },
];

export const treatmentBySlug = (slug: string) => TREATMENTS.find((t) => t.slug === slug);
export const treatmentTitle = (t: Treatment) => `${t.name} in Miyapur`;

export const WHY = [
  { h: "Every step explained", p: "You see the X-ray and hear the plan in plain words first." },
  { h: "Pain-aware treatment", p: "We numb well, check in often, and stop when you raise a hand." },
  { h: "Sterilised, every single time", p: "Fresh, sealed instruments for every patient." },
  { h: "No surprise treatment", p: "Only what you agreed to, at your pace, with breaks when you need them." },
];

export const BOOK_STEPS = [
  `Call or WhatsApp ${BUSINESS.phone}.`,
  "Tell us what hurts, or what treatment you are asking about.",
  "We confirm a time that suits you.",
  "Come to Allwyn X Roads, beside Axis Bank. We check, explain, and you decide.",
];

export const HOME_FAQS: QA[] = [
  { q: "Where is Siri Dental Hospital in Miyapur?", a: `${BUSINESS.address}. Look for the Axis Bank at Allwyn X Roads; we are right beside it.` },
  { q: "Do you treat patients from Madinaguda?", a: "Yes. Allwyn X Roads is a short ride from Madinaguda, and we see patients from Madinaguda, Hafeezpet and nearby areas." },
  { q: "How do I book a visit?", a: `Call or WhatsApp ${BUSINESS.phone}, or fill in the callback form. We confirm a time that suits you.` },
  { q: "Does a root canal hurt?", a: "We numb the tooth well before starting and check in with you throughout. Most people feel pressure rather than pain. The tooth can be tender for a few days after." },
  { q: "Do I need an appointment?", a: "Booking ahead means less waiting. If you are in pain, call us and we will try to see you as soon as we can." },
  { q: "Do you treat children?", a: "Yes. We keep first visits short and friendly, and parents are welcome in the room." },
  { q: "How do you keep things clean?", a: "Every patient gets fresh, sealed, sterilised instruments, opened in front of you." },
  { q: "I have not seen a dentist in years. Is that okay?", a: "Yes. Many people feel the same. We start with a simple check-up, explain what we see without judging, and you decide what happens next." },
];

export type Area = { slug: string; name: string; title: string; description: string; h1: string; intro: string; sections: { h: string; p: string }[]; faqs: QA[] };

export const AREAS: Area[] = [
  {
    slug: "dentist-in-miyapur",
    name: "Miyapur",
    title: "Dentist in Miyapur | Siri Dental Hospital, Allwyn X Roads",
    description: "Siri Dental Hospital is a dental clinic at Allwyn X Roads, Miyapur, beside Axis Bank. Braces, root canal, implants, cleaning and kids dentistry, explained first.",
    h1: "Dentist in Miyapur",
    intro: "Siri Dental Hospital is at Allwyn X Roads in Miyapur, beside Axis Bank. We look at your teeth, show you the X-ray, and explain the options in plain words before any treatment starts.",
    sections: [
      { h: "Easy to find at Allwyn X Roads", p: "We are in Mamata Estate, Shop No 8 and 9, right beside Axis Bank at Allwyn X Roads. Use the Maps button below for directions from where you are." },
      { h: "Care for the whole family", p: "From a child's first check-up to braces for teens and implants for adults, most everyday dental care is done here. If you need something we do not offer, we tell you and point you in the right direction." },
      { h: "No rush, no surprise treatment", p: "We only do what you have agreed to. You can ask questions at every step, and you can raise a hand to stop at any time." },
    ],
    faqs: [
      { q: "Where exactly is the clinic?", a: `${BUSINESS.address}.` },
      { q: "Which treatments do you offer in Miyapur?", a: "Braces, clear aligners, root canal treatment, dental implants, teeth cleaning, kids dentistry, tooth fillings and wisdom tooth removal." },
      { q: "Can I come in for just a check-up?", a: "Yes. A check-up is a good first step. We look, we explain, and you decide." },
    ],
  },
  {
    slug: "dentist-in-madinaguda",
    name: "Madinaguda",
    title: "Dentist near Madinaguda | Siri Dental Hospital, Miyapur",
    description: "Looking for a dentist near Madinaguda? Siri Dental Hospital is at Allwyn X Roads, Miyapur, a short ride away. Check-ups, root canal, braces, explained first.",
    h1: "Dentist near Madinaguda",
    intro: "If you live or work in Madinaguda, Siri Dental Hospital is a short ride away at Allwyn X Roads, Miyapur, beside Axis Bank. Our clinic is in Miyapur, not inside Madinaguda, and we are glad to see patients from there.",
    sections: [
      { h: "Getting here from Madinaguda", p: "Head to Allwyn X Roads in Miyapur. We are in Mamata Estate, beside Axis Bank. Use the Maps button below for directions from where you are." },
      { h: "Plan your visit around your day", p: "Call or WhatsApp us first and we will find a time that fits around work, school or other errands, so the trip is worth it." },
      { h: "What to expect at the first visit", p: "A check-up, an X-ray if it is needed, and a plain explanation of what we see. Nothing is started until you agree." },
    ],
    faqs: [
      { q: "Is the clinic in Madinaguda?", a: "No. The clinic is at Allwyn X Roads, Miyapur. It is a short ride from Madinaguda." },
      { q: "Can I get directions from Madinaguda?", a: "Yes. Tap Open in Maps on this page to get directions from your location." },
      { q: "How do I book from Madinaguda?", a: `Call or WhatsApp ${BUSINESS.phone}, or use the callback form. We confirm a time that suits you.` },
    ],
  },
];

export const WHATSAPP = `${BUSINESS.whatsapp}?text=${encodeURIComponent("Hi Siri Dental Hospital, I found you on the website")}`;
