import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handler = () => toNextJsHandler(auth());

/** Validation errors name internal schema fields ("[body.newPassword] ..."); answer with a plain message instead. */
async function scrub(res: Response): Promise<Response> {
  if (res.status !== 400) return res;
  const body = await res.clone().json().catch(() => null) as { code?: string } | null;
  if (body?.code !== "VALIDATION_ERROR") return res;
  return Response.json({ code: "VALIDATION_ERROR", message: "Invalid request." }, { status: 400 });
}

export const GET = async (req: Request) => scrub(await handler().GET(req));

export const POST = async (req: Request) => {
  if (new URL(req.url).pathname.endsWith("/sign-up/email")) {
    return Response.json({ message: "Use the staff setup page to create an account." }, { status: 403 });
  }
  return scrub(await handler().POST(req));
};
