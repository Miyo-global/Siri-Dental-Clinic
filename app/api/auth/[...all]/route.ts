import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handler = () => toNextJsHandler(auth());

export const GET = (req: Request) => handler().GET(req);

export const POST = (req: Request) => {
  if (new URL(req.url).pathname.endsWith("/sign-up/email")) {
    return Response.json({ message: "Use the staff setup page to create an account." }, { status: 403 });
  }
  return handler().POST(req);
};
