import { readFileSync } from "node:fs";
import { writeAudit } from "./audit";
import { readAccessToken } from "./connectors";
import { getDb, nowIso } from "./db";
import { errorText, readJson } from "./http";
import { getMedia, mediaPath } from "./media";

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
};

function messageOf(content: ContentRow) {
  return [content.body, content.hashtags].filter(Boolean).join("\n\n");
}

async function publishFacebook(clientId: string, content: ContentRow) {
  const account = readAccessToken(clientId, "facebook");
  if (!account || account.status !== "connecte" || !account.externalId) {
    return { ok: false as const, error: "Compte Facebook non connecté. Aucun envoi n'a été tenté." };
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

async function publishInstagram(clientId: string, content: ContentRow) {
  const account = readAccessToken(clientId, "instagram");
  if (!account || account.status !== "connecte" || !account.externalId) {
    return { ok: false as const, error: "Compte Instagram non connecté. Aucun envoi n'a été tenté." };
  }
  if (!content.media_url.startsWith("https://")) {
    return {
      ok: false as const,
      error: "Instagram exige une URL HTTPS publique du média. Le fichier local n'est pas accessible par Meta. Aucun envoi n'a été tenté.",
    };
  }
  const isVideo = /\.(mp4|mov|webm)(\?|$)/i.test(content.media_url);
  const create = await fetch(`${GRAPH}/${account.externalId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      access_token: account.token,
      caption: messageOf(content),
      ...(isVideo ? { media_type: "REELS", video_url: content.media_url } : { image_url: content.media_url }),
    }),
  });
  const created = await readJson(create);
  if (!create.ok || typeof created.id !== "string") {
    return { ok: false as const, error: errorText(created, "Création du conteneur Instagram refusée.") };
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

async function publishYoutube(clientId: string, content: ContentRow) {
  const account = readAccessToken(clientId, "youtube");
  if (!account || account.status !== "connecte") {
    return { ok: false as const, error: "Compte YouTube non connecté. Aucun envoi n'a été tenté." };
  }
  if (!content.media_id) {
    return { ok: false as const, error: "YouTube exige un fichier vidéo. Aucun envoi n'a été tenté." };
  }
  const media = getMedia(content.media_id);
  if (!media || !media.mime.startsWith("video/")) {
    return { ok: false as const, error: "Le média associé n'est pas une vidéo. Aucun envoi n'a été tenté." };
  }
  const bytes = readFileSync(mediaPath(media.client_id, media.stored_name));
  const start = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${account.token}`,
        "Content-Type": "application/json; charset=utf-8",
        "X-Upload-Content-Length": String(bytes.length),
        "X-Upload-Content-Type": media.mime,
      },
      body: JSON.stringify({
        snippet: { title: content.title.slice(0, 100), description: messageOf(content) },
        status: { privacyStatus: "public" },
      }),
    },
  );
  const location = start.headers.get("location");
  if (!start.ok || !location) {
    const payload = await readJson(start);
    return { ok: false as const, error: errorText(payload, "YouTube a refusé l'ouverture de l'envoi.") };
  }
  const upload = await fetch(location, {
    method: "PUT",
    headers: { "Content-Type": media.mime, "Content-Length": String(bytes.length) },
    body: bytes,
  });
  const payload = await readJson(upload);
  if (!upload.ok || typeof payload.id !== "string") {
    return { ok: false as const, error: errorText(payload, "YouTube a refusé le fichier vidéo.") };
  }
  return { ok: true as const, externalId: payload.id };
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
  const account = readAccessToken(clientId, "tiktok");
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
  if (network === "youtube") return publishYoutube(clientId, content);
  if (network === "linkedin") return publishLinkedin(clientId, content);
  if (network === "tiktok") return publishTiktok(clientId, content);
  return { ok: false as const, error: "Réseau inconnu. Aucun envoi n'a été tenté." };
}

export async function processDuePublications(actorId: string | null) {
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

    const content = db
      .prepare("SELECT title, body, hashtags, media_id, media_url FROM contents WHERE id = ?")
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
