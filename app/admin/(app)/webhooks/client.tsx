"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "../../_components/toast";
import css from "./webhooks.module.css";

type SecretResult = { ok: true; secret: string } | { ok: false; error: string };

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  return (
    <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied.", "success"), () => toast("Could not copy. Select the text instead.", "error"))}>
      {label}
    </button>
  );
}

/** Runs an action that returns a new secret and shows it once. Used for create and rotate. */
export function SecretForm({ action, children, confirm, label, reset }: { action: (fd: FormData) => Promise<SecretResult>; children: ReactNode; confirm?: string; label: string; reset?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [secret, setSecret] = useState<string | null>(null);
  return (
    <>
      <form aria-label={label} aria-busy={pending} className={reset ? undefined : "inline"} onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget, fd = new FormData(form);
        start(async () => {
          const r = await action(fd).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
          if (!r.ok) { toast(r.error, "error"); return; }
          setSecret(r.secret);
          if (reset) form.reset();
          router.refresh();
        });
      }}>
        <fieldset disabled={pending} className="bare">{children}</fieldset>
      </form>
      {secret && (
        <div className={css.secret} role="alert">
          <p><strong>Signing secret.</strong> Copy it now. It will not be shown again.</p>
          <div className="row"><code>{secret}</code><CopyButton text={secret} /></div>
          <button type="button" className="btn sm ghost" onClick={() => setSecret(null)}>I have saved it</button>
        </div>
      )}
    </>
  );
}
