import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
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
