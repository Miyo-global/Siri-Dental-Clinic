export const FILE_KINDS = [
  { id: "xray", label: "X-ray" },
  { id: "photo", label: "Photo" },
  { id: "document", label: "Document" },
] as const;
export type FileKind = (typeof FILE_KINDS)[number]["id"];
export const FILE_KIND_IDS = FILE_KINDS.map((k) => k.id) as [FileKind, ...FileKind[]];
export const fileKindLabel = (k: string) => FILE_KINDS.find((x) => x.id === k)?.label ?? k;

/** Files go through our server, and Vercel caps a request at 4.5 MB. Bigger photos are shrunk in the browser first. */
export const MAX_PATIENT_FILE_BYTES = 4 * 1024 * 1024;
export const PATIENT_FILE_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type PatientFileMime = (typeof PATIENT_FILE_MIME)[number];
export const FILE_EXT: Record<PatientFileMime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export const isImageMime = (m: string) => m.startsWith("image/");

/** First bytes of the file, so a renamed text file is caught before it is stored. */
export function sniffMime(b: Uint8Array): PatientFileMime | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, j) => b[i + j] === x);
  const ascii = (i: number, s: string) => at(i, ...[...s].map((c) => c.charCodeAt(0)));
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  if (ascii(0, "%PDF-")) return "application/pdf";
  return null;
}

export const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
