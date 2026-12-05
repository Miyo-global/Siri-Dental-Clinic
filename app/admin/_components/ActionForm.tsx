"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { toast } from "./toast";

type R = { ok: true; id?: number } | { ok: false; error: string; field?: string };

/** Puts the message under the input it belongs to and moves focus there. Cleared on the next submit. */
function showFieldError(form: HTMLFormElement, field: string | undefined, msg: string): boolean {
  if (!field) return false;
  const el = form.querySelector<HTMLElement>(`[name="${CSS.escape(field)}"]`);
  if (!el) return false;
  const id = `${form.id || "f"}-${field}-err`.replace(/[^\w-]/g, "");
  const p = document.createElement("span");
  p.className = "field-err"; p.id = id; p.setAttribute("role", "alert"); p.textContent = msg;
  const label = el.closest("label");
  if (label) label.append(p); else el.after(p);
  el.setAttribute("aria-invalid", "true");
  el.setAttribute("aria-describedby", id);
  el.focus();
  return true;
}
function clearFieldErrors(form: HTMLFormElement) {
  form.querySelectorAll(".field-err").forEach((n) => n.remove());
  form.querySelectorAll("[aria-invalid]").forEach((n) => { n.removeAttribute("aria-invalid"); n.removeAttribute("aria-describedby"); });
}

export function ActionForm({
  action, children, confirm, success = "Saved.", className, redirectTo, reset = false, label, hideClosest,
}: {
  /** CSS selector of an ancestor to hide at once on success, for example a deleted grid item. */
  hideClosest?: string;
  action: (fd: FormData) => Promise<R>;
  children: ReactNode;
  confirm?: string;
  success?: string;
  className?: string;
  /** Where to go on success. "{id}" is replaced with the id the action returned. */
  redirectTo?: string;
  reset?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className={className}
      aria-label={label}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget;
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const fd = new FormData(form, submitter);
        clearFieldErrors(form);
        start(async () => {
          try {
            const r = await action(fd);
            if (r.ok) {
              toast(success, "success");
              if (hideClosest) (form.closest(hideClosest) as HTMLElement | null)?.setAttribute("hidden", "");
              if (reset) form.reset();
              if (redirectTo) router.push(redirectTo.replace("{id}", String(r.id ?? "")));
              else router.refresh();
            } else if (!showFieldError(form, r.field, r.error)) toast(r.error, "error");
          } catch {
            toast(navigator.onLine ? "Something went wrong. Please try again." : "You are offline. Try again when you are back online.", "error");
          }
        });
      }}
    >
      <fieldset disabled={pending} className="bare">{children}</fieldset>
    </form>
  );
}
