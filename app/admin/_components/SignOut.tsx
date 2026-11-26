"use client";

import { authClient } from "@/lib/admin/auth-client";

export function SignOut() {
  return (
    <button
      type="button"
      className="btn ghost sm"
      onClick={async () => {
        await authClient.signOut().catch(() => null);
        window.location.href = "/admin/login";
      }}
    >
      Sign out
    </button>
  );
}
