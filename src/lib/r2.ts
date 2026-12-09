import "server-only";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Brak zmiennej środowiskowej ${name}.`);
  return v;
}

let client: S3Client | undefined;
function s3() {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env("R2_ACCESS_KEY_ID"),
      secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
    },
  });
  return client;
}

export function photoKey(id: string, width: number, ext: string) {
  return `photos/${id}/${width}.${ext}`;
}

/** Short-lived URL that only accepts this exact content type and size. */
export async function presignPut(key: string, contentType: string, size: number) {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: env("R2_BUCKET"),
      Key: key,
      ContentType: contentType,
      ContentLength: size,
      CacheControl: "public, max-age=31536000, immutable",
    }),
    { expiresIn: 300, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

export async function objectExists(key: string) {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: env("R2_BUCKET"), Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function deleteObjects(keys: string[]) {
  if (!keys.length) return;
  await s3().send(
    new DeleteObjectsCommand({
      Bucket: env("R2_BUCKET"),
      Delete: { Objects: keys.map((Key) => ({ Key })) },
    }),
  );
}
