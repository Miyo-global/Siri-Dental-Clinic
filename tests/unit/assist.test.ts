import { describe, expect, it } from "vitest";
import { draftReply } from "@/lib/crm/assist";

describe("inbox reply drafts", () => {
  it("routes pain to the urgent reply first", () => {
    expect(draftReply("severe pain, how much for root canal?", "QA-TEST Anil Kumar")).toMatch(/^Hello Anil, I am sorry/);
  });
  it("points booking questions to the booking page", () => {
    expect(draftReply("Can I book a slot tomorrow", "Meena")).toContain("siridental.clinic/book");
  });
  it("falls back and handles empty input", () => {
    expect(draftReply("hi", "Ravi")).toContain("Our team will get back");
    expect(draftReply("", "Ravi")).toBeNull();
  });
});
