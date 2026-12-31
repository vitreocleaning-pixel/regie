import { v2 as cloudinary } from "cloudinary";
import { getDb, getSetting, nowIso, setSetting } from "./db";
import { getMedia, mediaPath } from "./media";

export const CLOUDINARY_FREE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const CLOUDINARY_FREE_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const CLOUDINARY_FREE_CREDITS = 25;
export const CLOUDINARY_CREDIT_ALERT_RATIO = 0.8;

export type CloudinaryUsage = {
  plan: string;
  creditsUsed: number;
  creditsLimit: number;
  creditsPercent: number;
  alert: boolean;
  storageBytes: number | null;
  bandwidthBytes: number | null;
  lastUpdated: string;
};

function envValue(name: string) {
  return (process.env[name] || "").trim();
}

export function cloudinaryConfigured() {
  return Boolean(envValue("CLOUDINARY_CLOUD_NAME") && envValue("CLOUDINARY_API_KEY") && envValue("CLOUDINARY_API_SECRET"));
}

function configureCloudinary() {
  if (!cloudinaryConfigured()) {
    throw new Error("Cloudinary n'est pas configuré. Collez cloud name, API key et API secret dans .env.local.");
  }
  cloudinary.config({
    cloud_name: envValue("CLOUDINARY_CLOUD_NAME"),
    api_key: envValue("CLOUDINARY_API_KEY"),
    api_secret: envValue("CLOUDINARY_API_SECRET"),
    secure: true,
  });
}

export function deleteCloudinaryAfterPublish() {
  return getSetting("delete_cloudinary_after_publish") !== "0";
}

export function setDeleteCloudinaryAfterPublish(enabled: boolean) {
  setSetting("delete_cloudinary_after_publish", enabled ? "1" : "0");
}

function resourceTypeOf(mime: string) {
  if (mime.startsWith("video/")) return "video" as const;
  if (mime.startsWith("image/")) return "image" as const;
  throw new Error("Cloudinary n'accepte ici que les images et les vidéos.");
}

export function cloudinarySizeBlock(mime: string, size: number) {
  if (mime.startsWith("image/") && size > CLOUDINARY_FREE_IMAGE_MAX_BYTES) {
    return `Image trop lourde pour le plan gratuit Cloudinary : ${size} octets, maximum 10 Mo. Aucun envoi n'a été tenté.`;
  }
  if (mime.startsWith("video/") && size > CLOUDINARY_FREE_VIDEO_MAX_BYTES) {
    return `Vidéo trop lourde pour le plan gratuit Cloudinary : ${size} octets, maximum 100 Mo. Aucun envoi n'a été tenté.`;
  }
  return null;
}

function originalSecureUrl(url: string) {
  if (!url.startsWith("https://res.cloudinary.com/")) {
    throw new Error("Cloudinary n'a pas renvoyé une URL HTTPS d'origine.");
  }
  if (/\/(f_auto|q_auto|c_|w_|h_|e_)/.test(url)) {
    throw new Error("L'URL Cloudinary contient une transformation. Pubnevo n'utilise que l'original.");
  }
  return url;
}

export async function uploadMediaOriginal(mediaId: string) {
  const media = getMedia(mediaId);
  if (!media) throw new Error("Média introuvable. Aucun envoi Cloudinary n'a été tenté.");
  if (media.cloudinary_url && media.cloudinary_public_id && !media.cloudinary_deleted_at) {
    return { publicId: media.cloudinary_public_id, url: media.cloudinary_url, reused: true as const };
  }
  const blocked = cloudinarySizeBlock(media.mime, media.size);
  if (blocked) throw new Error(blocked);
  configureCloudinary();
  const resourceType = resourceTypeOf(media.mime);
  const result = await cloudinary.uploader.upload(mediaPath(media.client_id, media.stored_name), {
    resource_type: resourceType,
    folder: `pubnevo/${media.client_id}`,
    public_id: media.id,
    overwrite: false,
    unique_filename: false,
    use_filename: false,
    invalidate: false,
  });
  if (!result.secure_url || !result.public_id) {
    throw new Error("Cloudinary n'a pas confirmé l'enregistrement de l'original.");
  }
  const url = originalSecureUrl(result.secure_url);
  getDb()
    .prepare(
      `UPDATE media_files
       SET cloudinary_public_id = ?, cloudinary_url = ?, cloudinary_resource_type = ?, cloudinary_deleted_at = NULL
       WHERE id = ?`,
    )
    .run(result.public_id, url, resourceType, media.id);
  getDb().prepare("UPDATE contents SET media_url = ? WHERE media_id = ?").run(url, media.id);
  return { publicId: result.public_id, url, reused: false as const };
}

export async function ensurePublicationMediaHosted(publicationId: string) {
  const row = getDb()
    .prepare(
      `SELECT publications.id, publications.client_id, contents.media_id, contents.media_url
       FROM publications JOIN contents ON contents.id = publications.content_id
       WHERE publications.id = ?`,
    )
    .get(publicationId) as
    | { id: string; client_id: string; media_id: string | null; media_url: string }
    | undefined;
  if (!row) throw new Error("Publication introuvable.");
  if (!row.media_id) return { hosted: false as const, url: row.media_url };
  const uploaded = await uploadMediaOriginal(row.media_id);
  return { hosted: true as const, url: uploaded.url, reused: uploaded.reused };
}

function mediaStillNeeded(mediaId: string) {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS count
       FROM publications JOIN contents ON contents.id = publications.content_id
       WHERE contents.media_id = ? AND publications.status IN ('valide', 'programme', 'envoi')`,
    )
    .get(mediaId) as { count: number };
  return row.count > 0;
}

export async function deleteMediaFromCloudinary(mediaId: string) {
  const media = getMedia(mediaId);
  if (!media?.cloudinary_public_id || media.cloudinary_deleted_at) return { deleted: false as const };
  if (mediaStillNeeded(mediaId)) return { deleted: false as const, reason: "encore_utilise" };
  configureCloudinary();
  const resourceType = media.cloudinary_resource_type === "video" ? "video" : "image";
  const result = await cloudinary.uploader.destroy(media.cloudinary_public_id, {
    resource_type: resourceType,
    invalidate: true,
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary n'a pas confirmé la suppression (${String(result.result || "inconnu")}).`);
  }
  getDb()
    .prepare("UPDATE media_files SET cloudinary_deleted_at = ? WHERE id = ?")
    .run(nowIso(), mediaId);
  return { deleted: true as const };
}

function numberField(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function readCloudinaryUsage(): Promise<CloudinaryUsage | { error: string }> {
  if (!cloudinaryConfigured()) {
    return { error: "Cloudinary n'est pas configuré. Aucune consommation n'a été lue." };
  }
  try {
    configureCloudinary();
    const payload = (await cloudinary.api.usage()) as Record<string, unknown>;
    const credits = (payload.credits && typeof payload.credits === "object" ? payload.credits : {}) as Record<string, unknown>;
    const storage = (payload.storage && typeof payload.storage === "object" ? payload.storage : {}) as Record<string, unknown>;
    const bandwidth = (payload.bandwidth && typeof payload.bandwidth === "object" ? payload.bandwidth : {}) as Record<string, unknown>;
    const creditsUsed = numberField(credits.usage) ?? 0;
    const creditsLimit = numberField(credits.limit) ?? CLOUDINARY_FREE_CREDITS;
    const creditsPercent =
      numberField(credits.used_percent) ?? (creditsLimit > 0 ? (creditsUsed / creditsLimit) * 100 : 0);
    const usage: CloudinaryUsage = {
      plan: typeof payload.plan === "string" ? payload.plan : "inconnu",
      creditsUsed,
      creditsLimit,
      creditsPercent,
      alert: creditsPercent >= CLOUDINARY_CREDIT_ALERT_RATIO * 100,
      storageBytes: numberField(storage.usage),
      bandwidthBytes: numberField(bandwidth.usage),
      lastUpdated: typeof payload.last_updated === "string" ? payload.last_updated : nowIso(),
    };
    setSetting("cloudinary_usage_json", JSON.stringify(usage));
    return usage;
  } catch (error) {
    const cached = getSetting("cloudinary_usage_json");
    if (cached) {
      try {
        return JSON.parse(cached) as CloudinaryUsage;
      } catch {
        // Le cache local est illisible. L'erreur d'origine est renvoyée.
      }
    }
    return { error: error instanceof Error ? error.message : "Lecture de la consommation Cloudinary refusée." };
  }
}
