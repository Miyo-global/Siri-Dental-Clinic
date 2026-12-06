import { afterEach, describe, expect, it, vi } from "vitest";
import { sendOutbound } from "@/lib/crm/channels";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("email through ZeptoMail", () => {
  it("posts the ZeptoMail shape with the enczapikey header", async () => {
    vi.stubEnv("ZEPTOMAIL_API_TOKEN", "tok");
    vi.stubEnv("EMAIL_FROM_ADDRESS", "noreply@siridental.clinic");
    const fetch = vi.fn(async () => new Response(JSON.stringify({ request_id: "r1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    const r = await sendOutbound({ channel: "email", to: "a@b.in", subject: "Hi", body: "Body" });
    expect(r).toEqual({ status: "sent", externalId: "r1" });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.zeptomail.in/v1.1/email");
    expect((init.headers as Record<string, string>).authorization).toBe("Zoho-enczapikey tok");
    expect(JSON.parse(String(init.body))).toMatchObject({ from: { address: "noreply@siridental.clinic" }, to: [{ email_address: { address: "a@b.in" } }], subject: "Hi", textbody: "Body" });
  });
  it("reports ZeptoMail's error message", async () => {
    vi.stubEnv("ZEPTOMAIL_API_TOKEN", "tok");
    vi.stubEnv("EMAIL_FROM_ADDRESS", "noreply@siridental.clinic");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { details: [{ message: "Invalid API Token found" }] } }), { status: 401 })));
    const r = await sendOutbound({ channel: "email", to: "a@b.in", body: "x" });
    expect(r).toEqual({ status: "failed", error: "ZeptoMail answered 401: Invalid API Token found" });
  });
});
