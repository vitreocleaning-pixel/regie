import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDb, newId, nowIso } from "./db";

const mediaRoot = path.join(process.cwd(), "data", "media");
const MAX_BYTES = 80 * 1024 * 1024;
const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);

export function mediaPath(clientId: string, storedName: string) {
  return path.join(mediaRoot, clientId, storedName);
}

export function saveLocalBuffer(clientId: string, originalName: string, mime: string, bytes: Buffer) {
  if (!ALLOWED.has(mime)) throw new Error("Format de visuel refusé.");
  if (bytes.length <= 0 || bytes.length > MAX_BYTES) throw new Error("Visuel vide ou trop lourd.");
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
  if (file.size <= 0 || file.size > MAX_BYTES) {
    throw new Error("Fichier vide ou supérieur à 80 Mo.");
  }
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
    .prepare("SELECT id, client_id, original_name, stored_name, mime, size FROM media_files WHERE id = ?")
    .get(mediaId) as
    | {
        id: string;
        client_id: string;
        original_name: string;
        stored_name: string;
        mime: string;
        size: number;
      }
    | undefined;
}
