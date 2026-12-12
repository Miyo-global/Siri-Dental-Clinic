"use client";

import Script from "next/script";

const KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** Turnstile widget. Renders nothing until the site key is set. It adds a hidden "cf-turnstile-response" input to the form. */
export function Turnstile() {
  if (!KEY) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
      <div className="cf-turnstile" data-sitekey={KEY} data-size="flexible" data-theme="light" />
    </>
  );
}

/** The current token from a form on the page, or undefined. */
export const turnstileToken = (form?: HTMLFormElement | null) =>
  ((form ?? document).querySelector<HTMLInputElement>('[name="cf-turnstile-response"]')?.value) || undefined;
