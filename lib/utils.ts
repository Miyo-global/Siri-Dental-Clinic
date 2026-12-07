import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Radix portals mount inside the CRM root so they keep its theme variables. */
export const admRoot = () => (typeof document === "undefined" ? undefined : (document.querySelector<HTMLElement>(".adm") ?? undefined));
