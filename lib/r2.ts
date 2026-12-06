import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"] as const;

export function r2Configured() {
  return !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
}

function client() {
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  });
}

export async function presignPut(key: string, mime: string, size: number) {
  if (!ALLOWED_MIME.includes(mime as (typeof ALLOWED_MIME)[number])) throw new Error("File type not allowed.");
  if (size <= 0 || size > MAX_UPLOAD_BYTES) throw new Error("File is too large (8 MB max).");
  const cmd = new PutObjectCommand({ Bucket: process.env.R2_BUCKET!, Key: key, ContentType: mime, ContentLength: size });
  const url = await getSignedUrl(client(), cmd, { expiresIn: 300, signableHeaders: new Set(["content-type", "content-length"]) });
  return { url, publicUrl: publicUrl(key) };
}

export async function deleteObject(key: string) {
  await client().send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET!, Key: key }));
}

export const publicUrl = (key: string) => `${(process.env.R2_PUBLIC_URL || "").replace(/\/$/, "")}/${key}`;

/**
 * Patient files (X-rays, photos, scans) are private: they go to R2_PRIVATE_BUCKET when set, else R2_BUCKET under
 * a random key, and are only ever read back through the signed-in /api/admin/patient-files route, never a public URL.
 * ponytail: with no R2_PRIVATE_BUCKET the public media domain could serve a leaked key; set a private bucket for production.
 */
const privateBucket = () => process.env.R2_PRIVATE_BUCKET || process.env.R2_BUCKET!;

export async function putPrivate(key: string, body: Uint8Array, mime: string) {
  await client().send(new PutObjectCommand({ Bucket: privateBucket(), Key: key, Body: body, ContentType: mime }));
}

export async function getPrivate(key: string) {
  const r = await client().send(new GetObjectCommand({ Bucket: privateBucket(), Key: key }));
  return r.Body!.transformToWebStream();
}

export const deletePrivate = (key: string) => client().send(new DeleteObjectCommand({ Bucket: privateBucket(), Key: key }));
