import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isPrivateIp, isSafeWebhookUrl, signPayload, verifyElevenLabsSignature, verifyMetaSignature, verifyRazorpaySignature, verifySignature } from "@/lib/crm/signature";

const now = 1_800_000_000_000;
const ts = String(now / 1000);
const body = JSON.stringify({ event: "lead.created", data: { id: 1 } });
const hex = (s: string, d: string) => createHmac("sha256", s).update(d).digest("hex");

describe("our signature", () => {
  const sig = signPayload("whsec_a", ts, body);
  it("round trips", () => expect(verifySignature("whsec_a", ts, body, sig, 300, now)).toBe(true));
  it("rejects wrong secret", () => expect(verifySignature("whsec_b", ts, body, sig, 300, now)).toBe(false));
  it("rejects tampered body", () => expect(verifySignature("whsec_a", ts, body + " ", sig, 300, now)).toBe(false));
  it("rejects stale and future timestamps", () => {
    expect(verifySignature("whsec_a", ts, body, sig, 300, now + 301_000)).toBe(false);
    expect(verifySignature("whsec_a", ts, body, sig, 300, now - 301_000)).toBe(false);
  });
  it("rejects malformed headers", () => {
    for (const h of [null, "", "sha256=", "sha1=" + sig.slice(7), sig.slice(7), "sha256=zz" + sig.slice(9)]) {
      expect(verifySignature("whsec_a", ts, body, h, 300, now)).toBe(false);
    }
    expect(verifySignature("whsec_a", "abc", body, sig, 300, now)).toBe(false);
  });
});

describe("vendor signatures", () => {
  it("Meta", () => {
    expect(verifyMetaSignature("app", body, `sha256=${hex("app", body)}`)).toBe(true);
    expect(verifyMetaSignature("app", body, `sha256=${hex("other", body)}`)).toBe(false);
    expect(verifyMetaSignature("app", body, null)).toBe(false);
  });
  it("Razorpay", () => {
    expect(verifyRazorpaySignature("rz", body, hex("rz", body))).toBe(true);
    expect(verifyRazorpaySignature("rz", body + "x", hex("rz", body))).toBe(false);
  });
  it("ElevenLabs", () => {
    const good = `t=${ts},v0=${hex("el", `${ts}.${body}`)}`;
    expect(verifyElevenLabsSignature("el", body, good, 1800, now)).toBe(true);
    expect(verifyElevenLabsSignature("el", body, good, 1800, now + 1801_000)).toBe(false);
    expect(verifyElevenLabsSignature("xx", body, good, 1800, now)).toBe(false);
    expect(verifyElevenLabsSignature("el", body, "v0=abc", 1800, now)).toBe(false);
  });
});

describe("SSRF guard", () => {
  it("allows public https", () => expect(isSafeWebhookUrl("https://hooks.zapier.com/x", true)).toBe(true));
  it("blocks http, loopback, private and metadata hosts in production", () => {
    for (const u of ["http://example.com", "https://localhost/x", "https://127.0.0.1", "https://10.0.0.5", "https://192.168.1.1", "https://172.16.4.4", "https://169.254.169.254", "https://[::1]/", "https://0.0.0.0", "ftp://x.com", "nope"]) {
      expect(isSafeWebhookUrl(u, true)).toBe(false);
    }
  });
  it("allows http://localhost outside production only", () => expect(isSafeWebhookUrl("http://localhost:4000/h", false)).toBe(true));
});

describe("isPrivateIp", () => {
  it("classifies resolved addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "0.0.0.0"]) expect(isPrivateIp(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) expect(isPrivateIp(ip)).toBe(false);
  });
});
