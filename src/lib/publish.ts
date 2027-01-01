import { writeAudit } from "./audit";
import { deleteCloudinaryAfterPublish, deleteMediaFromCloudinary } from "./cloudinary";
import { ensureFreshAccessToken, readAccessToken } from "./connectors";
import { getDb, nowIso } from "./db";
import { errorText, readJson } from "./http";
import { getMedia, mediaPath } from "./media";
import { readFileSync } from "node:fs";

const GRAPH = "https://graph.facebook.com/v27.0";

type DuePublication = {
  id: string;
  client_id: string;
  content_id: string;
  network: string;
  status: string;
  scheduled_at: string | null;
  automation_suspended: number;
};

type ContentRow = {
  title: string;
  body: string;
  hashtags: string;
  media_id: string | null;
  media_url: string;
  instagram_format: string;
};

function messageOf(content: ContentRow) {
  return [content.body, content.hashtags].filter(Boolean).join("\n\n");
}

function hostedUrl(content: ContentRow) {
  if (content.media_url.startsWith("https://")) return content.media_url;
  if (!content.media_id) return "";
  const media = getMedia(content.media_id);
  if (media?.cloudinary_url.startsWith("https://") && !media.cloudinary_deleted_at) {
    return media.cloudinary_url;
  }
  return "";
}

async function publishFacebook(clientId: string, content: ContentRow) {
  const account = readAccessToken(clientId, "facebook");
  if (!account || account.status !== "connecte" || !account.externalId) {
    return { ok: false as const, error: "Compte Facebook non connecté. Aucun envoi n'a été tenté." };
  }
  const media = content.media_id ? getMedia(content.media_id) : undefined;
  const mediaUrl = hostedUrl(content);
  if (content.media_id && !mediaUrl) {
    return {
      ok: false as const,
      error: "Le média n'a pas d'URL HTTPS Cloudinary. Validez à nouveau après configuration de Cloudinary. Aucun envoi n'a été tenté.",
    };
  }
  if (media?.mime.startsWith("image/") && mediaUrl) {
    const photo = await fetch(`${GRAPH}/${account.externalId}/photos`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        url: mediaUrl,
        caption: messageOf(content),
        access_token: account.token,
      }),
    });
    const posted = await readJson(photo);
    const externalId = typeof posted.post_id === "string" ? posted.post_id : posted.id;
    if (!photo.ok || typeof externalId !== "string") {
      return { ok: false as const, error: errorText(posted, "Meta a refusé la photo Facebook.") };
    }
    return { ok: true as const, externalId };
  }
  if (media?.mime.startsWith("video/") && mediaUrl) {
    const video = await fetch(`${GRAPH}/${account.externalId}/videos`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        file_url: mediaUrl,
        description: messageOf(content),
        access_token: account.token,
      }),
    });
    const posted = await readJson(video);
    if (!video.ok || typeof posted.id !== "string") {
      return { ok: false as const, error: errorText(posted, "Meta a refusé la vidéo Facebook.") };
    }
    return { ok: true as const, externalId: posted.id };
  }
  const response = await fetch(`${GRAPH}/${account.externalId}/feed`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      message: messageOf(content),
      access_token: account.token,
    }),
  });
  const payload = await readJson(response);
  if (!response.ok || typeof payload.id !== "string") {
    return { ok: false as const, error: errorText(payload, "Meta a refusé la publication Facebook.") };
  }
  return { ok: true as const, externalId: payload.id };
}

function instagramFormat(content: ContentRow, mediaUrl: string) {
  if (content.instagram_format === "story" || content.instagram_format === "reel" || content.instagram_format === "photo") {
    return content.instagram_format;
  }
  return /\.(mp4|mov|webm)(\?|$)/i.test(mediaUrl) ? "reel" : "photo";
}

async function waitForInstagramContainer(containerId: string, token: string) {
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const response = await fetch(
      `${GRAPH}/${containerId}?fields=status_code&access_token=${encodeURIComponent(token)}`,
    );
    const payload = await readJson(response);
    const status = typeof payload.status_code === "string" ? payload.status_code : "";
    if (status === "FINISHED" || status === "PUBLISHED") return { ok: true as const };
    if (status === "ERROR" || status === "EXPIRED") {
      return { ok: false as const, error: `Le conteneur Instagram est ${status}. Aucune publication n'a été confirmée.` };
    }
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  return { ok: false as const, error: "Instagram n'a pas terminé le traitement du média à temps. Aucun identifiant de publication n'a été reçu." };
}

async function publishInstagram(clientId: string, content: ContentRow) {
  const account = readAccessToken(clientId, "instagram");
  if (!account || account.status !== "connecte" || !account.externalId) {
    return { ok: false as const, error: "Compte Instagram non connecté. Aucun envoi n'a été tenté." };
  }
  const mediaUrl = hostedUrl(content);
  if (!mediaUrl.startsWith("https://")) {
    return {
      ok: false as const,
      error: "Instagram exige une URL HTTPS publique du média. Le fichier local n'est pas accessible par Meta. Aucun envoi n'a été tenté.",
    };
  }
  const limitResponse = await fetch(
    `${GRAPH}/${account.externalId}/content_publishing_limit?fields=quota_usage,config&access_token=${encodeURIComponent(account.token)}`,
  );
  const limitPayload = await readJson(limitResponse);
  const usageRows = Array.isArray(limitPayload.data) ? (limitPayload.data as { quota_usage?: number; config?: { quota_total?: number } }[]) : [];
  const quotaUsage = usageRows[0]?.quota_usage;
  const quotaTotal = usageRows[0]?.config?.quota_total;
  if (typeof quotaUsage === "number" && typeof quotaTotal === "number" && quotaUsage >= quotaTotal) {
    return {
      ok: false as const,
      error: `Limite Instagram atteinte : ${quotaUsage}/${quotaTotal} publications API sur 24 h. Aucun envoi n'a été tenté.`,
    };
  }
  const format = instagramFormat(content, mediaUrl);
  const media = content.media_id ? getMedia(content.media_id) : undefined;
  const isVideo = Boolean(media?.mime.startsWith("video/") || /\.(mp4|mov|webm)(\?|$)/i.test(mediaUrl));
  if (format === "photo" && isVideo) {
    return { ok: false as const, error: "Une photo Instagram exige une image. Aucun envoi n'a été tenté." };
  }
  if (format === "reel" && !isVideo) {
    return { ok: false as const, error: "Un Reel Instagram exige une vidéo. Aucun envoi n'a été tenté." };
  }
  if (format === "photo" && media && media.mime !== "image/jpeg") {
    return { ok: false as const, error: "Instagram n'accepte que le JPEG pour une photo. Aucun envoi n'a été tenté." };
  }
  const body: Record<string, string> = {
    access_token: account.token,
    caption: format === "story" ? "" : messageOf(content),
  };
  if (format === "story") {
    body.media_type = "STORIES";
    if (isVideo) body.video_url = mediaUrl;
    else body.image_url = mediaUrl;
  } else if (format === "reel") {
    body.media_type = "REELS";
    body.video_url = mediaUrl;
  } else {
    body.image_url = mediaUrl;
  }
  const create = await fetch(`${GRAPH}/${account.externalId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const created = await readJson(create);
  if (!create.ok || typeof created.id !== "string") {
    return { ok: false as const, error: errorText(created, "Création du conteneur Instagram refusée.") };
  }
  if (isVideo || format === "reel" || format === "story") {
    const ready = await waitForInstagramContainer(created.id, account.token);
    if (!ready.ok) return ready;
  }
  const publish = await fetch(`${GRAPH}/${account.externalId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: created.id, access_token: account.token }),
  });
  const published = await readJson(publish);
  if (!publish.ok || typeof published.id !== "string") {
    return { ok: false as const, error: errorText(published, "Publication Instagram refusée.") };
  }
  return { ok: true as const, externalId: published.id };
}

async function publishLinkedin(clientId: string, content: ContentRow) {
  const account = readAccessToken(clientId, "linkedin");
  if (!account || account.status !== "connecte" || !account.externalId) {
    return { ok: false as const, error: "Compte LinkedIn non connecté. Aucun envoi n'a été tenté." };
  }
  const response = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${account.token}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "Linkedin-Version": "202511",
    },
    body: JSON.stringify({
      author: account.externalId,
      commentary: messageOf(content),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  const payload = await readJson(response);
  const postId = response.headers.get("x-restli-id");
  if (!response.ok || !postId) {
    return { ok: false as const, error: errorText(payload, "LinkedIn a refusé la publication.") };
  }
  return { ok: true as const, externalId: postId };
}

async function publishTiktok(clientId: string, content: ContentRow) {
  const account = await ensureFreshAccessToken(clientId, "tiktok");
  if (!account || account.status !== "connecte") {
    return { ok: false as const, error: "Compte TikTok non connecté. Aucun envoi n'a été tenté." };
  }
  if (!content.media_id) {
    return { ok: false as const, error: "TikTok exige un fichier vidéo. Aucun envoi n'a été tenté." };
  }
  const media = getMedia(content.media_id);
  if (!media || !media.mime.startsWith("video/")) {
    return { ok: false as const, error: "Le média associé n'est pas une vidéo. Aucun envoi n'a été tenté." };
  }
  const bytes = readFileSync(mediaPath(media.client_id, media.stored_name));
  const init = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${account.token}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      post_info: {
        title: messageOf(content).slice(0, 150),
        privacy_level: "SELF_ONLY",
        disable_duet: false,
        disable_comment: false,
        disable_stitch: false,
      },
      source_info: {
        source: "FILE_UPLOAD",
        video_size: bytes.length,
        chunk_size: bytes.length,
        total_chunk_count: 1,
      },
    }),
  });
  const started = await readJson(init);
  const data = started.data as { publish_id?: string; upload_url?: string } | undefined;
  if (!init.ok || !data?.publish_id || !data.upload_url) {
    return { ok: false as const, error: errorText(started, "TikTok a refusé l'initialisation de l'envoi.") };
  }
  const upload = await fetch(data.upload_url, {
    method: "PUT",
    headers: {
      "Content-Type": media.mime,
      "Content-Length": String(bytes.length),
      "Content-Range": `bytes 0-${bytes.length - 1}/${bytes.length}`,
    },
    body: bytes,
  });
  if (!upload.ok) {
    return { ok: false as const, error: `TikTok a refusé le fichier vidéo (${upload.status}).` };
  }
  const statusResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${account.token}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({ publish_id: data.publish_id }),
  });
  const statusPayload = await readJson(statusResponse);
  const status = (statusPayload.data as { status?: string } | undefined)?.status;
  if (!statusResponse.ok || (status !== "PUBLISH_COMPLETE" && status !== "SEND_TO_USER_INBOX")) {
    return {
      ok: false as const,
      error: `TikTok n'a pas confirmé la publication. Statut reçu : ${status || "inconnu"}.`,
    };
  }
  return { ok: true as const, externalId: data.publish_id };
}

async function attemptPublish(clientId: string, network: string, content: ContentRow) {
  if (network === "facebook") return publishFacebook(clientId, content);
  if (network === "instagram") return publishInstagram(clientId, content);
  if (network === "linkedin") return publishLinkedin(clientId, content);
  if (network === "tiktok") return publishTiktok(clientId, content);
  return { ok: false as const, error: "Réseau inconnu. Aucun envoi n'a été tenté." };
}

async function cleanupCloudinary(content: ContentRow, actorId: string | null, clientId: string, publicationId: string) {
  if (!content.media_id || !deleteCloudinaryAfterPublish()) return;
  try {
    const result = await deleteMediaFromCloudinary(content.media_id);
    if (result.deleted) {
      writeAudit({
        actorId,
        clientId,
        action: "cloudinary.supprime",
        detail: `Média de la publication ${publicationId} retiré de Cloudinary après confirmation de l'API.`,
      });
    }
  } catch (error) {
    writeAudit({
      actorId,
      clientId,
      action: "cloudinary.suppression.echec",
      detail: error instanceof Error ? error.message : "Suppression Cloudinary refusée.",
    });
  }
}

let queueRunning = false;

export async function processDuePublications(actorId: string | null) {
  if (queueRunning) {
    return { processed: 0, blocked: 0, failed: 0, published: 0, reason: "Un envoi est déjà en cours. Aucun second envoi n'a été tenté." };
  }
  queueRunning = true;
  try {
    return await processDuePublicationsLocked(actorId);
  } finally {
    queueRunning = false;
  }
}

async function processDuePublicationsLocked(actorId: string | null) {
  const db = getDb();
  const paused = db.prepare("SELECT value FROM settings WHERE key = ?").get("automations_paused") as { value: string };
  if (paused.value === "1") {
    return { processed: 0, blocked: 0, failed: 0, published: 0, reason: "Automatisations suspendues globalement." };
  }

  const due = db
    .prepare(
      `SELECT publications.id, publications.client_id, publications.content_id, publications.network, publications.status,
              publications.scheduled_at, clients.automation_suspended
       FROM publications
       JOIN clients ON clients.id = publications.client_id
       WHERE publications.status = 'programme'
         AND publications.scheduled_at IS NOT NULL
         AND publications.scheduled_at <= ?`,
    )
    .all(nowIso()) as DuePublication[];

  let blocked = 0;
  let failed = 0;
  let published = 0;

  for (const item of due) {
    if (item.automation_suspended === 1) {
      blocked += 1;
      writeAudit({
        actorId,
        clientId: item.client_id,
        action: "publication.bloquee",
        detail: `Publication ${item.id} non envoyée : automatisations du client suspendues.`,
      });
      continue;
    }

    const claimed = db
      .prepare("UPDATE publications SET status = 'envoi', updated_at = ? WHERE id = ? AND status = 'programme'")
      .run(nowIso(), item.id) as { changes: number };
    if (claimed.changes !== 1) continue;

    const content = db
      .prepare("SELECT title, body, hashtags, media_id, media_url, instagram_format FROM contents WHERE id = ?")
      .get(item.content_id) as ContentRow | undefined;
    if (!content) {
      failed += 1;
      db.prepare("UPDATE publications SET status = 'echec', last_error = ?, updated_at = ? WHERE id = ?").run(
        "Contenu introuvable. Aucun envoi n'a été tenté.",
        nowIso(),
        item.id,
      );
      continue;
    }

    const result = await attemptPublish(item.client_id, item.network, content);
    if (result.ok) {
      published += 1;
      db.prepare(
        "UPDATE publications SET status = 'publie', last_error = '', external_post_id = ?, updated_at = ? WHERE id = ?",
      ).run(result.externalId, nowIso(), item.id);
      writeAudit({
        actorId,
        clientId: item.client_id,
        action: "publication.publiee",
        detail: `Publication ${item.id} confirmée par l'API : ${result.externalId}.`,
      });
      await cleanupCloudinary(content, actorId, item.client_id, item.id);
    } else {
      failed += 1;
      db.prepare("UPDATE publications SET status = 'echec', last_error = ?, updated_at = ? WHERE id = ?").run(
        result.error,
        nowIso(),
        item.id,
      );
      writeAudit({
        actorId,
        clientId: item.client_id,
        action: "publication.echec",
        detail: `Publication ${item.id} : ${result.error}`,
      });
    }
  }

  return { processed: due.length, blocked, failed, published, reason: "" };
}
