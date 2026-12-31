import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDb, newId, nowIso } from "./db";

const mediaRoot = path.join(process.cwd(), "data", "media");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);

export type MediaFile = {
  id: string;
  client_id: string;
  original_name: string;
  stored_name: string;
  mime: string;
  size: number;
  cloudinary_public_id: string;
  cloudinary_url: string;
  cloudinary_resource_type: string;
  cloudinary_deleted_at: string | null;
};

export function mediaPath(clientId: string, storedName: string) {
  return path.join(mediaRoot, clientId, storedName);
}

function assertMediaSize(mime: string, size: number) {
  if (size <= 0) throw new Error("Fichier vide.");
  if (mime.startsWith("image/") && size > MAX_IMAGE_BYTES) {
    throw new Error("Image supérieure à 10 Mo. Le plan gratuit Cloudinary refuse au-delà.");
  }
  if (mime.startsWith("video/") && size > MAX_VIDEO_BYTES) {
    throw new Error("Vidéo supérieure à 100 Mo. Le plan gratuit Cloudinary refuse au-delà.");
  }
}

export function saveLocalBuffer(clientId: string, originalName: string, mime: string, bytes: Buffer) {
  if (!ALLOWED.has(mime)) throw new Error("Format de visuel refusé.");
  assertMediaSize(mime, bytes.length);
  const id = newId();
  const extension = path.extname(originalName).slice(0, 8) || ".bin";
  const storedName = `${id}${extension}`;
  const folder = path.join(mediaRoot, clientId);
  mkdirSync(folder, { recursive: true });
  writeFileSync(mediaPath(clientId, storedName), bytes);
  getDb()
    .prepare(
      `INSERT INTO media_files (id, client_id, original_name, stored_name, mime, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, clientId, originalName.slice(0, 180), storedName, mime, bytes.length, nowIso());
  return id;
}

export async function saveMedia(clientId: string, file: File) {
  if (!ALLOWED.has(file.type)) {
    throw new Error("Format refusé. Utilisez JPEG, PNG, WEBP, MP4, MOV ou WEBM.");
  }
  assertMediaSize(file.type, file.size);
  const id = newId();
  const extension = path.extname(file.name).slice(0, 8) || "";
  const storedName = `${id}${extension}`;
  const folder = path.join(mediaRoot, clientId);
  mkdirSync(folder, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  writeFileSync(mediaPath(clientId, storedName), buffer);
  getDb()
    .prepare(
      `INSERT INTO media_files (id, client_id, original_name, stored_name, mime, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, clientId, file.name.slice(0, 180), storedName, file.type, file.size, nowIso());
  return id;
}

export function getMedia(mediaId: string) {
  return getDb()
    .prepare(
      `SELECT id, client_id, original_name, stored_name, mime, size,
              cloudinary_public_id, cloudinary_url, cloudinary_resource_type, cloudinary_deleted_at
       FROM media_files WHERE id = ?`,
    )
    .get(mediaId) as MediaFile | undefined;
}
