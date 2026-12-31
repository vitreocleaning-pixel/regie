import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { writeAudit } from "./audit";
import { getDb, newId, nowIso } from "./db";
import { saveLocalBuffer } from "./media";
import type { Network } from "./types";
import { NETWORKS } from "./types";

const DAYS = 90;

type Pillar = { key: string; title: string; idea: string };

export function usesExternalContent(name: string, activity: string) {
  return /inkyflash/i.test(`${name} ${activity}`);
}

function pillarsFor(name: string, activity: string): Pillar[] {
  return [
    {
      key: "metier",
      title: name,
      idea: `${name} présente son activité : ${activity}. Le texte décrit le métier, sans chiffre inventé.`,
    },
    {
      key: "preuve",
      title: "Ce que l'on sait faire",
      idea: `Aujourd'hui, ${name} montre un geste concret de ${activity}. Aucun résultat chiffré n'est ajouté sans source.`,
    },
    {
      key: "question",
      title: "La question du jour",
      idea: `Une question simple pour les personnes concernées par ${activity}. La réponse reste dans le message, sans promesse chiffrée.`,
    },
  ];
}

function localMorning(dayOffset: number) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(9, 0, 0, 0);
  return date;
}

function copyFor(network: Network, name: string, pillar: Pillar, when: Date) {
  const date = when.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const hashtags = "";
  if (network === "instagram") {
    return {
      title: pillar.title,
      body: `${pillar.title}\n\n${pillar.idea}\n\n${date}`,
      hashtags,
    };
  }
  if (network === "tiktok") {
    return {
      title: pillar.title,
      body: `${pillar.title}. ${pillar.idea} ${date}.`,
      hashtags,
    };
  }
  if (network === "linkedin") {
    return {
      title: pillar.title,
      body: `${name}\n\n${pillar.idea}\n\n${date}`,
      hashtags: "",
    };
  }
  return {
    title: pillar.title,
    body: `${pillar.title}\n\n${pillar.idea}\n\n${name} · ${date}`,
    hashtags,
  };
}

function stillFor(clientId: string, pillar: Pillar) {
  const folder = mkdtempSync(path.join(tmpdir(), "pubnevo-still-"));
  const image = path.join(folder, `${pillar.key}.png`);
  const safe = pillar.title.replace(/[\\:'%]/g, " ");
  const draw = `drawtext=font='Segoe UI':text='${safe}':fontsize=64:fontcolor=0xF4F1EA:x=(w-text_w)/2:y=(h-text_h)/2`;
  const result = spawnSync(
    "ffmpeg",
    ["-y", "-f", "lavfi", "-i", "color=c=0x1F4D45:s=1080x1350:d=0.1", "-frames:v", "1", "-update", "1", "-vf", draw, image],
    { encoding: "utf8" },
  );
  if (result.status !== 0) return null;
  const bytes = readFileSync(image);
  if (bytes.length < 32) return null;
  return saveLocalBuffer(clientId, `${pillar.key}.png`, "image/png", bytes);
}

export function prepareNinetyDayCampaign(clientId: string, actorId: string) {
  const client = getDb().prepare("SELECT id, name, activity FROM clients WHERE id = ?").get(clientId) as
    | { id: string; name: string; activity: string }
    | undefined;
  if (!client) return { ok: false as const, error: "Client introuvable." };
  if (usesExternalContent(client.name, client.activity)) {
    return {
      ok: false as const,
      error: "Le contenu de ce client est préparé en externe. Pubnevo n'en rédige aucun.",
    };
  }

  const upcoming = getDb()
    .prepare("SELECT COUNT(*) AS count FROM publications WHERE client_id = ? AND scheduled_at >= ?")
    .get(clientId, localMorning(1).toISOString()) as { count: number };
  if (upcoming.count >= DAYS) {
    return { ok: false as const, error: "Une campagne de 90 jours est déjà préparée. Aucun doublon n'a été créé." };
  }

  const pillars = pillarsFor(client.name, client.activity);
  const mediaByPillar = new Map<string, string>();
  for (const pillar of pillars) {
    try {
      const mediaId = stillFor(client.id, pillar);
      if (mediaId) mediaByPillar.set(pillar.key, mediaId);
    } catch {
      // Le texte de la campagne reste créé même si le visuel échoue.
    }
  }

  const stamp = nowIso();
  let created = 0;
  const insertContent = getDb().prepare(
    `INSERT INTO contents (id, client_id, network, title, body, hashtags, status, media_id, media_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'brouillon', ?, '', ?)`,
  );
  const insertPublication = getDb().prepare(
    `INSERT INTO publications
     (id, client_id, content_id, network, scheduled_at, status, last_error, external_post_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'brouillon', '', '', ?, ?)`,
  );

  for (let day = 1; day <= DAYS; day += 1) {
    const when = localMorning(day);
    const pillar = pillars[(day - 1) % pillars.length];
    const mediaId = mediaByPillar.get(pillar.key) ?? null;
    for (const network of NETWORKS) {
      const copy = copyFor(network, client.name, pillar, when);
      const contentId = newId();
      insertContent.run(contentId, client.id, network, copy.title, copy.body, copy.hashtags, mediaId, stamp);
      insertPublication.run(newId(), client.id, contentId, network, when.toISOString(), stamp, stamp);
      created += 1;
    }
  }

  const detail = `${created} brouillons préparés sur ${DAYS} jours. ${mediaByPillar.size} visuel(s) local(aux). Aucun envoi.`;
  writeAudit({ actorId, clientId, action: "campagne.preparee", detail });
  return { ok: true as const, count: created, images: mediaByPillar.size };
}
