# Siri Dental: Design Package (Tier 1)

## 1. Brand premise
**Calm.** Most people in Hyderabad put off the dentist because they are scared, or unsure what it will cost. Siri Dental's one idea is calm: a visit with no rush, no surprises, every step explained, and prices clear before we begin. The hero walks the visitor in: sunlit curtains part and the camera settles in front of a quiet treatment chair. The visitor has already arrived, calmly, before they ever book. Every section on the page teaches and sells that calm.

## 2. Palette (direction now, exact values from the approved footage)
Morning light in a mint room. Pearl linen, soft mint, light oak, deep teal, with a lotus pink accent used rarely (the CTA and focus states only). The canvas is tinted pearl-mint, never pure white.

```css
:root{
  --canvas:#EEF4F2;
  --panel:#F8FBFA;
  --deep:#0E3B3A;        /* deep teal for headings and dark bands */
  --accent:#C8506A;      /* lotus pink, CTA and focus only */
  --accent-hover:#B23F59;
  --accent-muted:#9ED6C8;/* mint at whisper level: lines, glows, particles */
  --text-secondary:#46625F;
  --text-primary:#0F2423;
}
```

## 3. Type trio
- Display: Bricolage Grotesque 500/700 (soft, friendly, modern; not corporate-cold)
- Body: Figtree 400/600
- Mono labels: IBM Plex Mono 500

## 4. Band map (hero 400vh, starting points)
| Band | Range | Footage moment | Copy (verbatim) | Entrance |
|---|---|---|---|---|
| 1 | 0.00 to 0.22 | Sheer curtains glow, room glimpsed between them | "Siri Dental." / "Calm dental care in Hyderabad." | Drift-down (load ramp) |
| 2 | 0.26 to 0.48 | Camera pushes between the curtains, fabric brushes the lens | "No rush. No surprises." | Halves parting (echoes the curtains) |
| 3 | 0.52 to 0.72 | Room opens up, light beams and chair come clear | "Every step explained before we begin." | Word-punch, "explained" emphasized |
| 4 | 0.78 to 1.00 | Camera settles in front of the chair, space above | "Your smile, in calm hands." / "Check-ups, root canals, braces, implants and smile care. Gentle, clear, and honest about cost." / [Book a visit] [See treatments] | Word-by-word rise into staged settle |

## 5. Static hero copy (phones, reduced motion)
Headline: "Calm dental care in Hyderabad."
Subline: "No rush. No surprises. Every step explained before we begin."
CTA: "Book a visit"

## 6. Below-fold outline (all roads lead to #book)
1. **Promise strip** (4 points): "Pain-aware treatment" / "Every step explained" / "Prices told up front" / "Sterilised, every single time"
2. **Treatments** (6 cards): Check-up and cleaning; Fillings; Root canal treatment; Braces and clear aligners; Dental implants; Smile care and whitening. Plus a line: "Kids welcome. We go slow with little ones."
3. **How a visit works** (3 steps, each with an image): "1. We listen." / "2. We show you." / "3. We treat gently."
4. **Nervous? Most people are.** The interactive moment: press and hold "Breathe" to take one calm breath; a ripple spreads and settles, and the comfort list lights up in sequence. Final line: "That's the whole idea. Calm."
5. **Clear prices** band: "You hear the cost before we start. If the plan changes, we ask first."
6. **FAQ** (buyers' real objections): Does a root canal hurt? / How much will it cost? / Do I need an appointment? / Do you treat children? / How do you keep things clean? / I haven't been to a dentist in years. Is that okay?
7. **Book a visit** form: name, phone, preferred day, what it's about. Submit opens WhatsApp with the message pre-filled to the clinic number (real leads, no backend). Success state says exactly that.
8. **Visit us**: address, hours, phone, map link (placeholders until the clinic confirms).
9. Footer.

Reviews section is intentionally left out until real Google reviews can be quoted.

## 7. Vector layer
- Signature element: **the ripple**. Concentric rings drawn in SVG, calm spreading outward. They divide sections, draw themselves on scroll, and power the Breathe moment.
- Brand mark: a drop inside a ring (inline SVG, also the favicon).
- Whisper particles: tiny mint bubbles rising slowly in the fixed background layer.
- Fixed background: a slow pearl-mint caustic light drift, 70s cycle.

## 8. Engineering
Blob fetch with loading ring, dt-normalized lerp, gated seeks, delta-gated DOM writes, band pacing plus flick test, four-layer legibility, five live static-hero gates, complete without video, quality floor, whole-site-animated standard.

## 9. Copy gate
Every line above ships verbatim. The built page must pass the grep gate (zero em dashes, zero stock words) and the AI-tell sweep before anyone sees it.
